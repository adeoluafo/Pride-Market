import {
  parseAllowedDomains,
  validateCode,
  validateEmail,
  validateFullName,
  validatePassword,
  normalizeEmail,
} from '../../shared/auth.ts'
import { ApiError, json, newId, nowIso, readJson, type RequestContext } from '../lib/http.ts'
import {
  assertNotThrottled,
  audit,
  checkVerificationCode,
  clearFailures,
  clearSessionCookie,
  clientIp,
  createSession,
  deleteAllSessions,
  deleteCurrentSession,
  findUserByEmail,
  getSessionUser,
  issueVerificationCode,
  recordFailure,
  requireStudent,
  takeRateLimit,
  toSessionUser,
} from '../services/auth.ts'
import { burnPasswordCheck, hashPassword, verifyPassword } from '../services/crypto.ts'
import { sendPasswordChangedNotice, sendPasswordResetCode, sendVerificationCode } from '../services/email.ts'
import { notify, notifyAdmins } from '../services/notifications.ts'

const NO_STORE = { 'cache-control': 'no-store' }

function body(raw: unknown): Record<string, unknown> {
  if (typeof raw !== 'object' || raw === null) throw new ApiError('BAD_REQUEST', 'Expected a JSON object')
  return raw as Record<string, unknown>
}

function unwrap<T>(r: { ok: true; value: T } | { ok: false; field: string; message: string }): T {
  if (!r.ok) throw new ApiError('VALIDATION_FAILED', r.message, r.field)
  return r.value
}

function assertEmailEnabled(env: Env) {
  if (env.EMAIL_MODE !== 'console' && env.EMAIL_MODE !== 'resend') {
    throw new ApiError('SERVICE_UNAVAILABLE', 'Seller sign-up is not open yet')
  }
}

// POST /api/v1/auth/signup  { fullName, email, password }
export async function signup(c: RequestContext) {
  const b = body(await readJson(c.request))
  const fullName = unwrap(validateFullName(b.fullName))
  const email = unwrap(validateEmail(b.email, parseAllowedDomains(c.env.ALLOWED_EMAIL_DOMAINS)))
  const password = unwrap(validatePassword(b.password, email))
  if (b.acceptGuidelines !== true) {
    throw new ApiError('VALIDATION_FAILED', 'Please agree to the community guidelines', 'acceptGuidelines')
  }
  // Selling is opt-in: only these students go to the admin approval queue.
  const wantsToSell = b.wantsToSell === true
  assertEmailEnabled(c.env)

  const db = c.env.DB
  const existing = await findUserByEmail(db, email)
  if (existing?.email_verified_at) {
    throw new ApiError('VALIDATION_FAILED', 'An account with this email already exists. Sign in instead.', 'email')
  }

  const now = nowIso()
  const passwordHash = await hashPassword(password)
  let userId: string
  if (existing) {
    // Unverified account: whoever proves inbox ownership next owns it, so it's safe to overwrite.
    userId = existing.id
    await db
      .prepare(`UPDATE users SET full_name = ?, password_hash = ?, seller_requested_at = ?, updated_at = ? WHERE id = ?`)
      .bind(fullName, passwordHash, wantsToSell ? now : null, now, userId)
      .run()
  } else {
    userId = newId('usr')
    await db
      .prepare(
        `INSERT INTO users (id, email, full_name, password_hash, role, student_status, seller_requested_at, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'student', 'unverified', ?, ?, ?)`,
      )
      .bind(userId, email, fullName, passwordHash, wantsToSell ? now : null, now, now)
      .run()
  }

  const code = await issueVerificationCode(db, userId)
  const sent = await sendVerificationCode(c.env, email, code)
  return json({ next: 'verify', email, ...sent }, { status: 201, headers: NO_STORE }, c.requestId)
}

// POST /api/v1/auth/verify  { email, code }
export async function verifyEmail(c: RequestContext) {
  const b = body(await readJson(c.request))
  const email = normalizeEmail(typeof b.email === 'string' ? b.email : '')
  const code = unwrap(validateCode(b.code))
  const db = c.env.DB

  const user = await findUserByEmail(db, email)
  if (!user) throw new ApiError('VALIDATION_FAILED', 'That code is not valid', 'code')
  if (user.email_verified_at) {
    throw new ApiError('VALIDATION_FAILED', 'This email is already verified. Please sign in.', 'code')
  }
  if (!(await checkVerificationCode(db, user.id, code))) {
    throw new ApiError(
      'VALIDATION_FAILED',
      'That code is not correct. Only the most recent code works, since requesting or signing in again replaces older codes.',
      'code',
    )
  }

  const now = nowIso()
  await db
    .prepare(
      `UPDATE users SET email_verified_at = ?, updated_at = ?,
         student_status = CASE WHEN student_status = 'unverified' THEN 'pending_review' ELSE student_status END
       WHERE id = ?`,
    )
    .bind(now, now, user.id)
    .run()
  await audit(db, user.id, 'user.email_verified', user.id)
  c.ctx.waitUntil(notify(c.env, { userId: user.id, kind: 'welcome', link: '/' }))
  // Ticked "I also want to sell" at sign-up: they join the approval queue now that the email is confirmed.
  if (user.seller_requested_at) c.ctx.waitUntil(notifySellerRequest(c.env, user.full_name))

  const cookie = await createSession(c, user.id)
  const fresh = await findUserByEmail(db, email)
  return json({ user: fresh ? toSessionUser(fresh) : null }, { headers: { ...NO_STORE, 'set-cookie': cookie } }, c.requestId)
}

function notifySellerRequest(env: Env, name: string) {
  return notifyAdmins(env, {
    kind: 'admin_seller_request',
    data: { name },
    link: '/admin',
    group: { key: 'admin:seller_requests', mode: 'count' },
  })
}

// POST /api/v1/me/seller-request  — a signed-in student asks to sell; they join the admin approval queue.
export async function requestToSell(c: RequestContext) {
  const user = await requireStudent(c)
  if (user.seller_requested_at === null) {
    const now = nowIso()
    await c.env.DB.prepare(`UPDATE users SET seller_requested_at = ?, updated_at = ? WHERE id = ? AND seller_requested_at IS NULL`)
      .bind(now, now, user.id)
      .run()
    await audit(c.env.DB, user.id, 'user.seller_requested', user.id)
    c.ctx.waitUntil(notifySellerRequest(c.env, user.full_name))
  }
  const fresh = await findUserByEmail(c.env.DB, user.email)
  return json({ user: fresh ? toSessionUser(fresh) : null }, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/auth/resend  { email }
export async function resendCode(c: RequestContext) {
  const b = body(await readJson(c.request))
  const email = normalizeEmail(typeof b.email === 'string' ? b.email : '')
  assertEmailEnabled(c.env)

  const user = await findUserByEmail(c.env.DB, email)
  // Same response whether or not the account exists.
  if (!user || user.email_verified_at) return json({ ok: true }, { status: 202, headers: NO_STORE }, c.requestId)

  const code = await issueVerificationCode(c.env.DB, user.id)
  const sent = await sendVerificationCode(c.env, email, code)
  return json({ ok: true, ...sent }, { status: 202, headers: NO_STORE }, c.requestId)
}

// POST /api/v1/auth/login  { email, password }
export async function login(c: RequestContext) {
  const b = body(await readJson(c.request))
  const email = normalizeEmail(typeof b.email === 'string' ? b.email : '')
  const password = typeof b.password === 'string' ? b.password : ''
  if (!email || !password) throw new ApiError('VALIDATION_FAILED', 'Enter your email and password')

  const db = c.env.DB
  const ip = clientIp(c.request)
  await assertNotThrottled(db, email, ip)

  const user = await findUserByEmail(db, email)
  const valid = user?.password_hash ? await verifyPassword(password, user.password_hash) : (await burnPasswordCheck(password), false)
  if (!user || !valid) {
    await recordFailure(db, email, ip)
    throw new ApiError('UNAUTHENTICATED', 'Email or password is incorrect')
  }
  await clearFailures(db, email)

  if (!user.email_verified_at) {
    // Correct password but inbox not confirmed yet: send them to the code step.
    let sent: { devCode?: string; codeRecentlySent?: true }
    try {
      sent = await sendVerificationCode(c.env, email, await issueVerificationCode(db, user.id))
    } catch (err) {
      // A code was sent within the last minute and is still valid; tell the UI to use it.
      if (!(err instanceof ApiError && err.code === 'RATE_LIMITED')) throw err
      sent = { codeRecentlySent: true }
    }
    return json({ next: 'verify', email, ...sent }, { headers: NO_STORE }, c.requestId)
  }

  const cookie = await createSession(c, user.id)
  return json({ user: toSessionUser(user) }, { headers: { ...NO_STORE, 'set-cookie': cookie } }, c.requestId)
}

// POST /api/v1/auth/forgot  { email }
// Always answers the same way, so this can't be used to find out who has an account.
export async function forgotPassword(c: RequestContext) {
  const b = body(await readJson(c.request))
  const email = normalizeEmail(typeof b.email === 'string' ? b.email : '')
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ApiError('VALIDATION_FAILED', 'Enter the email you signed up with', 'email')
  }
  assertEmailEnabled(c.env)

  const db = c.env.DB
  // Stop one device from spraying reset emails at many addresses.
  if (!(await takeRateLimit(db, `reset-ip:${clientIp(c.request)}`, 10, 15))) {
    throw new ApiError('RATE_LIMITED', 'Too many reset requests. Try again in 15 minutes.')
  }

  const user = await findUserByEmail(db, email)
  let sent: { devCode?: string } = {}
  if (user?.password_hash) {
    try {
      sent = await sendPasswordResetCode(c.env, email, await issueVerificationCode(db, user.id, 'reset'))
    } catch (err) {
      // A code was sent less than a minute ago and still works; answer as usual.
      if (!(err instanceof ApiError && err.code === 'RATE_LIMITED')) throw err
    }
  }
  return json({ ok: true, ...sent }, { status: 202, headers: NO_STORE }, c.requestId)
}

// POST /api/v1/auth/reset  { email, code, password }
// Sets a new password, signs the user out everywhere else, and signs them in here.
export async function resetPassword(c: RequestContext) {
  const b = body(await readJson(c.request))
  const email = normalizeEmail(typeof b.email === 'string' ? b.email : '')
  const code = unwrap(validateCode(b.code))
  const password = unwrap(validatePassword(b.password, email))

  const db = c.env.DB
  const ip = clientIp(c.request)
  await assertNotThrottled(db, email, ip)

  const user = await findUserByEmail(db, email)
  const wrong = new ApiError(
    'VALIDATION_FAILED',
    'That code is not correct. Only the most recent code works. Check your email or request a new one.',
    'code',
  )
  if (!user?.password_hash) {
    await recordFailure(db, email, ip)
    throw wrong
  }
  if (!(await checkVerificationCode(db, user.id, code, 'reset'))) {
    await recordFailure(db, email, ip)
    throw wrong
  }

  const now = nowIso()
  await db
    .prepare(
      `UPDATE users SET password_hash = ?, updated_at = ?,
         -- They just proved they own the inbox, so an unverified account counts as verified now.
         email_verified_at = COALESCE(email_verified_at, ?),
         student_status = CASE WHEN student_status = 'unverified' THEN 'pending_review' ELSE student_status END
       WHERE id = ?`,
    )
    .bind(await hashPassword(password), now, now, user.id)
    .run()
  await deleteAllSessions(db, user.id)
  await clearFailures(db, email)
  await audit(db, user.id, 'user.password_reset', user.id)
  c.ctx.waitUntil(sendPasswordChangedNotice(c.env, email, user.full_name, c.url.origin))

  const cookie = await createSession(c, user.id)
  const fresh = await findUserByEmail(db, email)
  return json({ user: fresh ? toSessionUser(fresh) : null }, { headers: { ...NO_STORE, 'set-cookie': cookie } }, c.requestId)
}

// POST /api/v1/auth/logout
export async function logout(c: RequestContext) {
  await deleteCurrentSession(c)
  return json({ ok: true }, { headers: { ...NO_STORE, 'set-cookie': clearSessionCookie(c) } }, c.requestId)
}

// GET /api/v1/auth/me
export async function me(c: RequestContext) {
  const user = await getSessionUser(c)
  return json({ user: user ? toSessionUser(user) : null }, { headers: NO_STORE }, c.requestId)
}
