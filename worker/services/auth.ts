import { avatarUrl } from '../../shared/images.ts'
import { CODE_LENGTH, type SessionUser, type StudentStatus } from '../../shared/auth.ts'
import { ApiError, getCookie, newId, serializeCookie, type RequestContext } from '../lib/http.ts'
import { randomDigits, randomToken, sha256Hex } from './crypto.ts'

export const SESSION_COOKIE = 'lub_session'
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30 // 30 days
export const CODE_TTL_MINUTES = 15
export const CODE_MAX_ATTEMPTS = 5
export const RESEND_COOLDOWN_SECONDS = 60
const FAILURE_WINDOW_MINUTES = 15
const MAX_FAILURES_PER_EMAIL = 5
const MAX_FAILURES_PER_IP = 25

export interface UserRow {
  id: string
  email: string
  full_name: string
  role: 'student' | 'admin'
  student_status: StudentStatus
  email_verified_at: string | null
  password_hash: string | null
  review_note: string | null
  seller_requested_at: string | null
  avatar_id: string | null
}

export function toSessionUser(u: UserRow): SessionUser {
  return {
    email: u.email,
    fullName: u.full_name,
    role: u.role,
    studentStatus: u.student_status,
    reviewNote: u.review_note,
    sellerRequested: u.seller_requested_at !== null,
    avatarUrl: avatarUrl(u.avatar_id),
  }
}

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString()
const secondsFromNow = (s: number) => new Date(Date.now() + s * 1000).toISOString()

// ---------- Users ----------

export async function findUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  return db
    .prepare(
      `SELECT id, email, full_name, role, student_status, email_verified_at, password_hash, review_note, seller_requested_at, avatar_id FROM users WHERE email = ?`,
    )
    .bind(email)
    .first<UserRow>()
}

// ---------- Sessions ----------

/** Creates a session and returns the Set-Cookie header value. */
export async function createSession(c: RequestContext, userId: string): Promise<string> {
  const token = randomToken()
  const now = new Date().toISOString()
  await c.env.DB.prepare(`INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)`)
    .bind(await sha256Hex(token), userId, now, secondsFromNow(SESSION_TTL_SECONDS))
    .run()
  return serializeCookie(SESSION_COOKIE, token, { maxAge: SESSION_TTL_SECONDS, secure: c.url.protocol === 'https:' })
}

export function clearSessionCookie(c: RequestContext): string {
  return serializeCookie(SESSION_COOKIE, '', { maxAge: 0, secure: c.url.protocol === 'https:' })
}

/** Returns the signed-in user, or null. Never throws for a missing/expired session. */
export async function getSessionUser(c: RequestContext): Promise<UserRow | null> {
  const token = getCookie(c.request, SESSION_COOKIE)
  if (!token || !/^[\w-]{20,100}$/.test(token)) return null
  return c.env.DB.prepare(
    `SELECT u.id, u.email, u.full_name, u.role, u.student_status, u.email_verified_at, u.password_hash, u.review_note, u.seller_requested_at, u.avatar_id
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = ? AND s.expires_at > ?`,
  )
    .bind(await sha256Hex(token), new Date().toISOString())
    .first<UserRow>()
}

export async function deleteCurrentSession(c: RequestContext): Promise<void> {
  const token = getCookie(c.request, SESSION_COOKIE)
  if (!token) return
  await c.env.DB.prepare(`DELETE FROM sessions WHERE id = ?`).bind(await sha256Hex(token)).run()
}

/** For future seller/admin routes: throws 401/403 unless the caller is allowed. */
export async function requireUser(
  c: RequestContext,
  opts: { approvedSeller?: boolean; admin?: boolean } = {},
): Promise<UserRow> {
  const user = await getSessionUser(c)
  if (!user) throw new ApiError('UNAUTHENTICATED', 'Please sign in')
  if (opts.admin && user.role !== 'admin') throw new ApiError('FORBIDDEN', 'Administrator access required')
  if (opts.approvedSeller && user.student_status !== 'approved') {
    throw new ApiError('FORBIDDEN', 'Seller verification is required')
  }
  return user
}

/**
 * Browsing the marketplace is for signed-in students only: a session whose university email is confirmed.
 * Wraps a route handler so the check can't be forgotten inside it.
 */
export async function requireStudent(c: RequestContext): Promise<UserRow> {
  const user = await requireUser(c)
  if (!user.email_verified_at) throw new ApiError('FORBIDDEN', 'Please confirm your university email first')
  return user
}

export function studentsOnly<C extends RequestContext>(handler: (c: C) => Promise<Response> | Response) {
  return async (c: C) => {
    await requireStudent(c)
    return handler(c)
  }
}

// ---------- Verification codes ----------

async function codeHash(code: string, userId: string) {
  return sha256Hex(`${code}:${userId}`)
}

/** What a one-time code is for. Codes of one purpose never affect the other. */
export type CodePurpose = 'verify' | 'reset'

/** Issues a new code (invalidating older ones of the same purpose). Enforces a resend cooldown. */
export async function issueVerificationCode(
  db: D1Database,
  userId: string,
  purpose: CodePurpose = 'verify',
): Promise<string> {
  const recent = await db
    .prepare(
      `SELECT created_at FROM email_verifications WHERE user_id = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(userId, purpose)
    .first<{ created_at: string }>()
  if (recent && Date.parse(recent.created_at) > Date.now() - RESEND_COOLDOWN_SECONDS * 1000) {
    throw new ApiError('RATE_LIMITED', 'Please wait a minute before requesting another code')
  }

  const code = randomDigits(CODE_LENGTH)
  const now = new Date().toISOString()
  await db.batch([
    db
      .prepare(`UPDATE email_verifications SET consumed_at = ? WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL`)
      .bind(now, userId, purpose),
    db
      .prepare(
        `INSERT INTO email_verifications (id, user_id, code_hash, attempts, created_at, expires_at, purpose)
         VALUES (?, ?, ?, 0, ?, ?, ?)`,
      )
      .bind(newId('ev'), userId, await codeHash(code, userId), now, secondsFromNow(CODE_TTL_MINUTES * 60), purpose),
  ])
  return code
}

/** Checks a code; consumes it on success, counts the attempt on failure. */
export async function checkVerificationCode(
  db: D1Database,
  userId: string,
  code: string,
  purpose: CodePurpose = 'verify',
): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT id, code_hash, attempts FROM email_verifications
       WHERE user_id = ? AND purpose = ? AND consumed_at IS NULL AND expires_at > ?
       ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(userId, purpose, new Date().toISOString())
    .first<{ id: string; code_hash: string; attempts: number }>()

  if (!row || row.attempts >= CODE_MAX_ATTEMPTS) {
    throw new ApiError('VALIDATION_FAILED', 'That code has expired. Request a new one.', 'code')
  }
  if ((await codeHash(code, userId)) !== row.code_hash) {
    await db.prepare(`UPDATE email_verifications SET attempts = attempts + 1 WHERE id = ?`).bind(row.id).run()
    return false
  }
  await db.prepare(`UPDATE email_verifications SET consumed_at = ? WHERE id = ?`).bind(new Date().toISOString(), row.id).run()
  return true
}

// ---------- Brute-force throttling ----------

export function clientIp(request: Request): string {
  return request.headers.get('cf-connecting-ip') ?? 'local'
}

export async function assertNotThrottled(db: D1Database, email: string, ip: string): Promise<void> {
  const since = minutesAgo(FAILURE_WINDOW_MINUTES)
  const row = await db
    .prepare(
      `SELECT
         SUM(CASE WHEN key = ? THEN 1 ELSE 0 END) AS by_email,
         SUM(CASE WHEN key = ? THEN 1 ELSE 0 END) AS by_ip
       FROM auth_failures WHERE key IN (?, ?) AND created_at > ?`,
    )
    .bind(`email:${email}`, `ip:${ip}`, `email:${email}`, `ip:${ip}`, since)
    .first<{ by_email: number | null; by_ip: number | null }>()
  if ((row?.by_email ?? 0) >= MAX_FAILURES_PER_EMAIL || (row?.by_ip ?? 0) >= MAX_FAILURES_PER_IP) {
    throw new ApiError('RATE_LIMITED', `Too many attempts. Try again in ${FAILURE_WINDOW_MINUTES} minutes.`)
  }
}

export async function recordFailure(db: D1Database, email: string, ip: string): Promise<void> {
  const now = new Date().toISOString()
  await db.batch([
    db.prepare(`INSERT INTO auth_failures (id, key, created_at) VALUES (?, ?, ?)`).bind(newId('af'), `email:${email}`, now),
    db.prepare(`INSERT INTO auth_failures (id, key, created_at) VALUES (?, ?, ?)`).bind(newId('af'), `ip:${ip}`, now),
    // Opportunistic cleanup of old rows.
    db.prepare(`DELETE FROM auth_failures WHERE created_at < ?`).bind(minutesAgo(24 * 60)),
  ])
}

/**
 * Simple counter-based limit (reuses the auth_failures table with its own key prefix).
 * Returns false once `max` hits for `key` happened within the window; otherwise records one hit.
 */
export async function takeRateLimit(db: D1Database, key: string, max: number, windowMinutes: number): Promise<boolean> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM auth_failures WHERE key = ? AND created_at > ?`)
    .bind(key, minutesAgo(windowMinutes))
    .first<{ n: number }>()
  if ((row?.n ?? 0) >= max) return false
  await db.prepare(`INSERT INTO auth_failures (id, key, created_at) VALUES (?, ?, ?)`).bind(newId('af'), key, new Date().toISOString()).run()
  return true
}

/** Signs a user out everywhere (e.g. after a password reset). */
export async function deleteAllSessions(db: D1Database, userId: string): Promise<void> {
  await db.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(userId).run()
}

export async function clearFailures(db: D1Database, email: string): Promise<void> {
  await db.prepare(`DELETE FROM auth_failures WHERE key = ?`).bind(`email:${email}`).run()
}

export async function audit(db: D1Database, actor: string | null, action: string, entityId: string) {
  await db
    .prepare(`INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, created_at) VALUES (?, ?, ?, 'user', ?, ?)`)
    .bind(newId('aud'), actor, action, entityId, new Date().toISOString())
    .run()
}
