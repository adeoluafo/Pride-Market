import {
  parseReplyInput,
  parseReviewInput,
  parseReviewReport,
  reviewerName,
  summarise,
  type PublicReview,
  type ReviewViewer,
  type ReviewsResponse,
} from '../../shared/reviews.ts'
import { ApiError, json, newId, nowIso, readJson, type RequestContext } from '../lib/http.ts'
import { clientIp, getSessionUser, requireUser, takeRateLimit, type UserRow } from '../services/auth.ts'
import { notify, notifyAdmins } from '../services/notifications.ts'
import { avatarUrl } from '../../shared/images.ts'
import { snippet } from '../../shared/notifications.ts'

// Reviews depend on who is looking (your own review, seller replies), so they are never cached.
const NO_STORE = { 'cache-control': 'no-store' }
const ID_RE = /^[\w-]{1,64}$/
const SLUG_RE = /^[a-z0-9-]{1,80}$/

interface ReviewRow {
  id: string
  author_id: string
  rating: number
  body: string
  reply: string | null
  replied_at: string | null
  created_at: string
  updated_at: string
  full_name: string
  avatar_id: string | null
}

const REVIEW_COLUMNS = `r.id, r.author_id, r.rating, r.body, r.reply, r.replied_at, r.created_at, r.updated_at, u.full_name, u.avatar_id`

function toPublic(r: ReviewRow, viewerId: string | null): PublicReview {
  return {
    id: r.id,
    rating: r.rating,
    body: r.body,
    authorName: reviewerName(r.full_name),
    authorAvatarUrl: avatarUrl(r.avatar_id),
    createdAt: r.created_at,
    edited: r.updated_at !== r.created_at,
    reply: r.reply && r.replied_at ? { body: r.reply, at: r.replied_at } : null,
    mine: viewerId === r.author_id,
  }
}

async function publishedBusiness(db: D1Database, slug: string) {
  if (!SLUG_RE.test(slug)) throw new ApiError('NOT_FOUND', 'Business not found')
  const biz = await db
    .prepare(`SELECT id, owner_id, name, slug FROM businesses WHERE slug = ? AND status = 'published'`)
    .bind(slug)
    .first<{ id: string; owner_id: string; name: string; slug: string }>()
  if (!biz) throw new ApiError('NOT_FOUND', 'Business not found')
  return biz
}

// GET /api/v1/businesses/:slug/reviews
export async function listReviews(c: RequestContext) {
  const db = c.env.DB
  const biz = await publishedBusiness(db, c.params.slug)
  const viewer = await getSessionUser(c)

  const [{ results }, counts] = await Promise.all([
    db
      .prepare(
        `SELECT ${REVIEW_COLUMNS} FROM reviews r JOIN users u ON u.id = r.author_id
         WHERE r.business_id = ? AND r.status = 'visible'
         ORDER BY r.created_at DESC, r.id DESC LIMIT 100`,
      )
      .bind(biz.id)
      .all<ReviewRow>(),
    db
      .prepare(`SELECT rating, COUNT(*) AS n FROM reviews WHERE business_id = ? AND status = 'visible' GROUP BY rating`)
      .bind(biz.id)
      .all<{ rating: number; n: number }>(),
  ])
  const items = results.map((r) => toPublic(r, viewer?.id ?? null))

  let me: ReviewViewer = { kind: 'signed_out' }
  if (viewer?.email_verified_at) {
    if (viewer.id === biz.owner_id) me = { kind: 'owner' }
    else {
      // Includes a review an admin hid, so the author still sees (and can edit or delete) it.
      const mine = await db
        .prepare(`SELECT ${REVIEW_COLUMNS} FROM reviews r JOIN users u ON u.id = r.author_id WHERE r.business_id = ? AND r.author_id = ?`)
        .bind(biz.id, viewer.id)
        .first<ReviewRow>()
      me = { kind: 'reviewer', myReview: mine ? toPublic(mine, viewer.id) : null }
    }
  }

  const body: ReviewsResponse = {
    summary: summarise(Object.fromEntries(counts.results.map((r) => [r.rating, r.n]))),
    items,
    viewer: me,
  }
  return json(body, { headers: NO_STORE }, c.requestId)
}

async function requireReviewer(c: RequestContext): Promise<UserRow> {
  const user = await requireUser(c)
  if (!user.email_verified_at) throw new ApiError('EMAIL_NOT_VERIFIED', 'Confirm your university email first')
  return user
}

// POST /api/v1/businesses/:slug/reviews  { rating, body }  (create or update your review)
export async function saveReview(c: RequestContext) {
  const user = await requireReviewer(c)
  const db = c.env.DB
  const biz = await publishedBusiness(db, c.params.slug)
  if (biz.owner_id === user.id) throw new ApiError('FORBIDDEN', "You can't review your own storefront")

  const parsed = parseReviewInput(await readJson(c.request))
  if (!parsed.ok) throw new ApiError('VALIDATION_FAILED', parsed.message, parsed.field)
  if (!(await takeRateLimit(db, `review:${user.id}`, 20, 60))) {
    throw new ApiError('RATE_LIMITED', 'Too many changes. Try again in a little while.')
  }

  const existing = await db
    .prepare(`SELECT id, status FROM reviews WHERE business_id = ? AND author_id = ?`)
    .bind(biz.id, user.id)
    .first<{ id: string; status: string }>()
  const reviewId = existing?.id ?? newId('rev')

  const now = nowIso()
  // One review per person per storefront: editing replaces the stars and text. An edited review
  // keeps any moderation decision (a hidden review stays hidden).
  await db
    .prepare(
      `INSERT INTO reviews (id, business_id, author_id, rating, body, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (business_id, author_id) DO UPDATE SET rating = excluded.rating, body = excluded.body, updated_at = excluded.updated_at`,
    )
    .bind(reviewId, biz.id, user.id, parsed.value.rating, parsed.value.body, now, now)
    .run()

  // Tell the seller (not for a review an admin hid). Edits replace an unread notice about the same review.
  if (existing?.status !== 'hidden') {
    c.ctx.waitUntil(
      notify(c.env, {
        userId: biz.owner_id,
        kind: existing ? 'review_updated' : 'review_new',
        data: {
          reviewer: reviewerName(user.full_name),
          business: biz.name,
          rating: parsed.value.rating,
          snippet: snippet(parsed.value.body),
        },
        link: `/b/${biz.slug}#reviews`,
        group: { key: `review:${reviewId}`, mode: 'replace' },
      }),
    )
  }
  return json({ ok: true }, { headers: NO_STORE }, c.requestId)
}

// DELETE /api/v1/businesses/:slug/reviews  (delete your review)
export async function deleteReview(c: RequestContext) {
  const user = await requireReviewer(c)
  const biz = await publishedBusiness(c.env.DB, c.params.slug)
  await c.env.DB.prepare(`DELETE FROM reviews WHERE business_id = ? AND author_id = ?`).bind(biz.id, user.id).run()
  return json({ ok: true }, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/reviews/:id/reply  { reply }  (storefront owner only; empty reply removes it)
export async function replyToReview(c: RequestContext) {
  const user = await requireUser(c, { approvedSeller: true })
  if (!ID_RE.test(c.params.id)) throw new ApiError('NOT_FOUND', 'Review not found')
  const parsed = parseReplyInput(await readJson(c.request))
  if (!parsed.ok) throw new ApiError('VALIDATION_FAILED', parsed.message, parsed.field)

  const { reply } = parsed.value
  // Ownership is enforced in SQL: the review must belong to a storefront this user owns.
  const res = await c.env.DB.prepare(
    `UPDATE reviews SET reply = ?, replied_at = ?
     WHERE id = ? AND business_id IN (SELECT id FROM businesses WHERE owner_id = ?)`,
  )
    .bind(reply, reply ? nowIso() : null, c.params.id, user.id)
    .run()
  if (!res.meta.changes) throw new ApiError('NOT_FOUND', 'Review not found')

  // Let the reviewer know the seller answered (editing the reply updates the unread notice).
  if (reply) {
    const db = c.env.DB
    c.ctx.waitUntil(
      db
        .prepare(`SELECT r.author_id, b.name, b.slug FROM reviews r JOIN businesses b ON b.id = r.business_id WHERE r.id = ?`)
        .bind(c.params.id)
        .first<{ author_id: string; name: string; slug: string }>()
        .then((r) =>
          r
            ? notify(c.env, {
                userId: r.author_id,
                kind: 'review_reply',
                data: { business: r.name, snippet: snippet(reply) },
                link: `/b/${r.slug}#reviews`,
                group: { key: `reply:${c.params.id}`, mode: 'replace' },
              })
            : undefined,
        )
        .catch(() => {}),
    )
  }
  return json({ ok: true }, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/reviews/:id/report  { reason, details }  (public, no account needed)
export async function reportReview(c: RequestContext) {
  const db = c.env.DB
  const body = await readJson(c.request)
  // Honeypot: real people never fill the hidden "website" field.
  if (typeof body === 'object' && body !== null && (body as Record<string, unknown>).website) {
    return json({ ok: true }, { status: 202 }, c.requestId)
  }
  const parsed = parseReviewReport(body)
  if (!parsed.ok) throw new ApiError('VALIDATION_FAILED', parsed.message, parsed.field)
  if (!ID_RE.test(c.params.id)) throw new ApiError('NOT_FOUND', 'Review not found')

  const exists = await db.prepare(`SELECT 1 AS ok FROM reviews WHERE id = ? AND status = 'visible'`).bind(c.params.id).first()
  if (!exists) throw new ApiError('NOT_FOUND', 'Review not found')
  if (!(await takeRateLimit(db, `review-report-ip:${clientIp(c.request)}`, 10, 60))) {
    throw new ApiError('RATE_LIMITED', 'Too many reports. Try again later.')
  }
  await db
    .prepare(`INSERT INTO review_reports (id, review_id, reason, details, created_at) VALUES (?, ?, ?, ?, ?)`)
    .bind(newId('rrp'), c.params.id, parsed.value.reason, parsed.value.details, nowIso())
    .run()
  c.ctx.waitUntil(
    db
      .prepare(`SELECT b.name FROM reviews r JOIN businesses b ON b.id = r.business_id WHERE r.id = ?`)
      .bind(c.params.id)
      .first<{ name: string }>()
      .then((b) =>
        notifyAdmins(c.env, {
          kind: 'admin_review_report',
          data: { business: b?.name },
          link: '/admin',
          group: { key: 'admin:review_reports', mode: 'count' },
        }),
      )
      .catch(() => {}),
  )
  return json({ ok: true }, { status: 202 }, c.requestId)
}

// ---------- Admin ----------

export interface ReportedReview {
  id: string
  rating: number
  body: string
  authorName: string
  authorEmail: string
  business: { name: string; slug: string }
  status: 'visible' | 'hidden'
  reports: { reason: string; details: string; createdAt: string }[]
}

// GET /api/v1/admin/review-reports  (reviews with open reports, most reported first)
export async function listReportedReviews(c: RequestContext) {
  await requireUser(c, { admin: true })
  const db = c.env.DB
  const { results } = await db
    .prepare(
      `SELECT r.id, r.rating, r.body, r.status, u.full_name, u.email, b.name AS business_name, b.slug,
         rr.reason, rr.details, rr.created_at AS reported_at
       FROM review_reports rr
       JOIN reviews r ON r.id = rr.review_id
       JOIN users u ON u.id = r.author_id
       JOIN businesses b ON b.id = r.business_id
       WHERE rr.status = 'open'
       ORDER BY rr.created_at ASC LIMIT 500`,
    )
    .all<{
      id: string; rating: number; body: string; status: 'visible' | 'hidden'; full_name: string; email: string
      business_name: string; slug: string; reason: string; details: string; reported_at: string
    }>()

  const byReview = new Map<string, ReportedReview>()
  for (const r of results) {
    let item = byReview.get(r.id)
    if (!item) {
      item = {
        id: r.id, rating: r.rating, body: r.body, status: r.status,
        authorName: r.full_name, authorEmail: r.email,
        business: { name: r.business_name, slug: r.slug }, reports: [],
      }
      byReview.set(r.id, item)
    }
    item.reports.push({ reason: r.reason, details: r.details, createdAt: r.reported_at })
  }
  const items = [...byReview.values()].sort((a, b) => b.reports.length - a.reports.length)
  return json({ items }, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/admin/reviews/:id/moderate  { action: 'hide' | 'keep' }
export async function moderateReview(c: RequestContext) {
  const admin = await requireUser(c, { admin: true })
  const body = (await readJson(c.request)) as { action?: unknown }
  if (body?.action !== 'hide' && body?.action !== 'keep') {
    throw new ApiError('VALIDATION_FAILED', 'Choose hide or keep', 'action')
  }
  if (!ID_RE.test(c.params.id)) throw new ApiError('NOT_FOUND', 'Review not found')
  const db = c.env.DB
  const exists = await db.prepare(`SELECT 1 AS ok FROM reviews WHERE id = ?`).bind(c.params.id).first()
  if (!exists) throw new ApiError('NOT_FOUND', 'Review not found')
  const now = nowIso()
  await db.batch([
    db.prepare(`UPDATE reviews SET status = ? WHERE id = ?`).bind(body.action === 'hide' ? 'hidden' : 'visible', c.params.id),
    db.prepare(`UPDATE review_reports SET status = 'resolved', resolved_at = ? WHERE review_id = ? AND status = 'open'`).bind(now, c.params.id),
    db
      .prepare(
        `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, created_at) VALUES (?, ?, ?, 'review', ?, ?)`,
      )
      .bind(newId('aud'), admin.id, `review.${body.action}`, c.params.id, now),
  ])
  return json({ ok: true }, { headers: NO_STORE }, c.requestId)
}
