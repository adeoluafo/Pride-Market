import type { ParseResult } from './query.ts'

/** Seller ratings and reviews: shared types and input checks (used by the Worker and the app). */

export const REVIEW_BODY_MAX = 1000
export const REVIEW_REPLY_MAX = 1000
export const REVIEW_REPORT_DETAILS_MAX = 500

export interface RatingSummary {
  /** Average stars rounded to one decimal, or null when there are no reviews yet. */
  average: number | null
  count: number
}

export interface RatingBreakdown extends RatingSummary {
  /** How many reviews gave 5, 4, 3, 2 and 1 stars (in that order). */
  stars: [number, number, number, number, number]
}

export interface PublicReview {
  id: string
  rating: number
  body: string
  /** First name and last initial, e.g. "Jordan T.". Full names and emails are never shown. */
  authorName: string
  /** The reviewer's profile picture, if they added one. */
  authorAvatarUrl: string | null
  createdAt: string
  edited: boolean
  reply: { body: string; at: string } | null
  /** True when the signed-in viewer wrote this review. */
  mine: boolean
}

/** What the signed-in viewer can do on this storefront's reviews. */
export type ReviewViewer =
  | { kind: 'signed_out' }
  | { kind: 'owner' }
  | { kind: 'reviewer'; myReview: PublicReview | null }

export interface ReviewsResponse {
  summary: RatingBreakdown
  items: PublicReview[]
  viewer: ReviewViewer
}

export const REVIEW_REPORT_REASONS = ['fake', 'offensive', 'personal_info', 'spam', 'other'] as const
export type ReviewReportReason = (typeof REVIEW_REPORT_REASONS)[number]
export const REVIEW_REPORT_REASON_LABELS: Record<ReviewReportReason, string> = {
  fake: "Fake or not a real customer",
  offensive: 'Harassment, hate or offensive language',
  personal_info: 'Shares personal information',
  spam: 'Spam or advertising',
  other: 'Something else',
}

/** "Jordan Taylor Smith" -> "Jordan S."; a single name stays as is. */
export function reviewerName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'Lincoln student'
  if (parts.length === 1) return parts[0]
  return `${parts[0]} ${parts[parts.length - 1][0].toUpperCase()}.`
}

/** SQL fragment: a storefront's average stars and review count (visible reviews only). `b` is businesses. */
export const RATING_COLUMNS = `
  (SELECT AVG(rating) FROM reviews rv WHERE rv.business_id = b.id AND rv.status = 'visible') AS rating_avg,
  (SELECT COUNT(*) FROM reviews rv WHERE rv.business_id = b.id AND rv.status = 'visible') AS rating_count`

export function toRating(avg: number | null, count: number): RatingSummary {
  return { average: count && avg != null ? Math.round(avg * 10) / 10 : null, count }
}

/** Builds the summary from per-star counts (index 0 = 1 star ... index 4 = 5 stars). */
export function summarise(countsByStar: Record<number, number>): RatingBreakdown {
  const stars = [5, 4, 3, 2, 1].map((s) => countsByStar[s] ?? 0) as RatingBreakdown['stars']
  const count = stars.reduce((a, b) => a + b, 0)
  const total = stars.reduce((sum, n, i) => sum + n * (5 - i), 0)
  return { average: count ? Math.round((total / count) * 10) / 10 : null, count, stars }
}

const obj = (body: unknown): Record<string, unknown> | null =>
  typeof body === 'object' && body !== null && !Array.isArray(body) ? (body as Record<string, unknown>) : null

/** Collapses runs of blank lines and trims, so a review can't be mostly empty space. */
const tidy = (s: string) => s.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()

export function parseReviewInput(body: unknown): ParseResult<{ rating: number; body: string }> {
  const b = obj(body)
  if (!b) return { ok: false, field: 'body', message: 'Expected a JSON object' }
  if (typeof b.rating !== 'number' || !Number.isInteger(b.rating) || b.rating < 1 || b.rating > 5) {
    return { ok: false, field: 'rating', message: 'Choose a rating from 1 to 5 stars' }
  }
  const text = typeof b.body === 'string' ? tidy(b.body) : ''
  if (text.length > REVIEW_BODY_MAX) {
    return { ok: false, field: 'body', message: `Keep your review to ${REVIEW_BODY_MAX} characters or fewer` }
  }
  return { ok: true, value: { rating: b.rating, body: text } }
}

/** An empty reply removes the seller's reply. */
export function parseReplyInput(body: unknown): ParseResult<{ reply: string | null }> {
  const b = obj(body)
  if (!b || typeof b.reply !== 'string') return { ok: false, field: 'reply', message: 'Write a reply' }
  const text = tidy(b.reply)
  if (text.length > REVIEW_REPLY_MAX) {
    return { ok: false, field: 'reply', message: `Keep your reply to ${REVIEW_REPLY_MAX} characters or fewer` }
  }
  return { ok: true, value: { reply: text || null } }
}

export function parseReviewReport(body: unknown): ParseResult<{ reason: ReviewReportReason; details: string }> {
  const b = obj(body)
  if (!b) return { ok: false, field: 'body', message: 'Expected a JSON object' }
  if (typeof b.reason !== 'string' || !(REVIEW_REPORT_REASONS as readonly string[]).includes(b.reason)) {
    return { ok: false, field: 'reason', message: 'Choose a reason for the report' }
  }
  const details = typeof b.details === 'string' ? tidy(b.details) : ''
  if (details.length > REVIEW_REPORT_DETAILS_MAX) {
    return { ok: false, field: 'details', message: `Details must be ${REVIEW_REPORT_DETAILS_MAX} characters or fewer` }
  }
  return { ok: true, value: { reason: b.reason as ReviewReportReason, details } }
}
