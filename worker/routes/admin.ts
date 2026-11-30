import type { StudentStatus } from '../../shared/auth.ts'
import { parseReviewDecision, type ReviewUser } from '../../shared/seller.ts'
import { notify } from '../services/notifications.ts'
import { ApiError, json, newId, nowIso, readJson, type RequestContext } from '../lib/http.ts'
import { requireUser } from '../services/auth.ts'
import { sendReviewDecision } from '../services/email.ts'

const NO_STORE = { 'cache-control': 'no-store' }
const REVIEWABLE: StudentStatus[] = ['pending_review', 'approved', 'rejected']

interface ReviewRow {
  id: string
  email: string
  full_name: string
  student_status: StudentStatus
  created_at: string
  email_verified_at: string | null
  reviewed_at: string | null
  review_note: string | null
}

const toReviewUser = (r: ReviewRow): ReviewUser => ({
  id: r.id,
  email: r.email,
  fullName: r.full_name,
  studentStatus: r.student_status,
  createdAt: r.created_at,
  emailVerifiedAt: r.email_verified_at,
  reviewedAt: r.reviewed_at,
  reviewNote: r.review_note,
})

// GET /api/v1/admin/users?status=pending_review
export async function listUsersForReview(c: RequestContext) {
  await requireUser(c, { admin: true })
  const status = (c.url.searchParams.get('status') ?? 'pending_review') as StudentStatus
  if (!REVIEWABLE.includes(status)) throw new ApiError('VALIDATION_FAILED', 'Invalid status', 'status')

  const db = c.env.DB
  // Oldest first for the queue (fair, first-come); newest first for decided lists.
  const order = status === 'pending_review' ? 'email_verified_at ASC' : 'reviewed_at DESC'
  const [{ results }, counts] = await Promise.all([
    db
      .prepare(
        `SELECT id, email, full_name, student_status, created_at, email_verified_at, reviewed_at, review_note
         FROM users
         WHERE student_status = ? AND email_verified_at IS NOT NULL AND password_hash IS NOT NULL
           AND seller_requested_at IS NOT NULL
         ORDER BY ${order} LIMIT 200`,
      )
      .bind(status)
      .all<ReviewRow>(),
    db
      .prepare(
        `SELECT student_status AS status, COUNT(*) AS n FROM users
         WHERE email_verified_at IS NOT NULL AND password_hash IS NOT NULL AND seller_requested_at IS NOT NULL
         GROUP BY student_status`,
      )
      .all<{ status: StudentStatus; n: number }>(),
  ])

  const countMap = Object.fromEntries(REVIEWABLE.map((s) => [s, 0])) as Record<string, number>
  for (const r of counts.results) if (r.status in countMap) countMap[r.status] = r.n

  return json({ items: results.map(toReviewUser), counts: countMap }, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/admin/users/:id/review  { decision: 'approve'|'reject', note? }
export async function reviewUser(c: RequestContext) {
  const admin = await requireUser(c, { admin: true })
  const parsed = parseReviewDecision(await readJson(c.request))
  if (!parsed.ok) throw new ApiError('VALIDATION_FAILED', parsed.message, parsed.field)
  const { decision, note } = parsed.value

  const db = c.env.DB
  const target = await db
    .prepare(`SELECT id, email, full_name, student_status, email_verified_at FROM users WHERE id = ?`)
    .bind(c.params.id)
    .first<{ id: string; email: string; full_name: string; student_status: StudentStatus; email_verified_at: string | null }>()
  if (!target || !target.email_verified_at) throw new ApiError('NOT_FOUND', 'User not found')

  const newStatus: StudentStatus = decision === 'approve' ? 'approved' : 'rejected'
  const now = nowIso()
  const statements = [
    db
      .prepare(
        `UPDATE users SET student_status = ?, reviewed_at = ?, reviewed_by = ?, review_note = ?, updated_at = ? WHERE id = ?`,
      )
      .bind(newStatus, now, admin.id, note, now, target.id),
    db
      .prepare(
        `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, details, created_at)
         VALUES (?, ?, ?, 'user', ?, ?, ?)`,
      )
      .bind(
        newId('aud'),
        admin.id,
        `user.student_${newStatus}`,
        target.id,
        JSON.stringify({ from: target.student_status, note }),
        now,
      ),
  ]
  // Rejecting a previously approved seller hides their storefront; re-approving restores it.
  // (Business-level moderation suspensions don't exist yet; revisit when they do.)
  statements.push(
    newStatus === 'rejected'
      ? db.prepare(`UPDATE businesses SET status = 'suspended', updated_at = ? WHERE owner_id = ?`).bind(now, target.id)
      : db
          .prepare(`UPDATE businesses SET status = 'published', updated_at = ? WHERE owner_id = ? AND status = 'suspended'`)
          .bind(now, target.id),
  )
  await db.batch(statements)

  if (target.student_status !== newStatus) {
    c.ctx.waitUntil(sendReviewDecision(c.env, target.email, target.full_name, decision, note, c.url.origin))
    c.ctx.waitUntil(
      notify(c.env, {
        userId: target.id,
        kind: decision === 'approve' ? 'seller_approved' : 'seller_rejected',
        link: decision === 'approve' ? '/dashboard' : '/account',
      }),
    )
  }

  return json({ ok: true, studentStatus: newStatus }, { headers: NO_STORE }, c.requestId)
}
