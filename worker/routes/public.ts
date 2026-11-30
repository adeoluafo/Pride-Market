import { resolveContactTarget } from '../../shared/contact.ts'
import { parseListingQuery } from '../../shared/query.ts'
import { parseReportInput } from '../../shared/report.ts'
import {
  getListingContact,
  getListingLink,
  getPublicBusiness,
  getPublicListing,
  isPublicListing,
  listCategories,
  listPublicBusinesses,
  recordContactEvent,
  searchListings,
} from '../db/listings.ts'
import { ApiError, json, newId, nowIso, readJson, type RequestContext } from '../lib/http.ts'
import { getSessionUser } from '../services/auth.ts'
import { notify } from '../services/notifications.ts'

// Private: browsing needs a session, so shared caches (CDN, proxies) must never store these.
const PUBLIC_CACHE = { 'cache-control': 'private, max-age=30' }
const ID_RE = /^[\w-]{1,64}$/

function requireId(raw: string): string {
  if (!ID_RE.test(raw)) throw new ApiError('NOT_FOUND', 'Listing not found')
  return raw
}

// GET /api/v1/categories
export async function getCategories({ env, requestId }: RequestContext) {
  return json({ items: await listCategories(env.DB) }, { headers: PUBLIC_CACHE }, requestId)
}

// GET /api/v1/listings
export async function getListings({ env, url, requestId }: RequestContext) {
  const parsed = parseListingQuery(url.searchParams)
  if (!parsed.ok) throw new ApiError('VALIDATION_FAILED', parsed.message, parsed.field)
  return json(await searchListings(env.DB, parsed.value), { headers: PUBLIC_CACHE }, requestId)
}

// GET /api/v1/listings/:id
export async function getListing({ env, ctx, params, requestId }: RequestContext) {
  const listing = await getPublicListing(env.DB, requireId(params.id))
  if (!listing) throw new ApiError('NOT_FOUND', 'Listing not found')
  // Rough view counter for the seller dashboard (counts page loads, not unique people).
  ctx.waitUntil(
    env.DB.prepare(`UPDATE listings SET view_count = view_count + 1 WHERE id = ?`)
      .bind(listing.id)
      .run()
      .catch(() => undefined),
  )
  return json(listing, { headers: PUBLIC_CACHE }, requestId)
}

// GET /api/v1/listings/:id/contact
// Activity (plan §08): check listing is published -> validate contact target -> log minimal
// click event -> redirect to the external destination. A click is an inquiry signal, not a sale.
/**
 * Tells the seller a student tapped Contact (never who). Repeated taps collapse into one unread
 * notice with a count; the seller's own taps don't count.
 */
async function notifyContact(c: RequestContext, listingId: string): Promise<void> {
  const db = c.env.DB
  const [row, viewer] = await Promise.all([
    db
      .prepare(`SELECT l.title, b.owner_id FROM listings l JOIN businesses b ON b.id = l.business_id WHERE l.id = ?`)
      .bind(listingId)
      .first<{ title: string; owner_id: string }>(),
    getSessionUser(c),
  ])
  if (!row || viewer?.id === row.owner_id) return
  await notify(c.env, {
    userId: row.owner_id,
    kind: 'contact',
    data: { listing: row.title },
    link: `/listings/${listingId}`,
    group: { key: `contact:${listingId}`, mode: 'count' },
  })
}

export async function contactRedirect(c: RequestContext) {
  const { env, ctx, params } = c
  const listingId = requireId(params.id)
  const contact = await getListingContact(env.DB, listingId)
  if (!contact) throw new ApiError('NOT_FOUND', 'Listing not found')

  const target = resolveContactTarget(contact.type, contact.value)
  if (!target.ok) throw new ApiError('NOT_FOUND', 'This seller has no valid contact method')

  ctx.waitUntil(
    recordContactEvent(env.DB, newId('ce'), listingId, nowIso()).catch((err) =>
      console.error(JSON.stringify({ level: 'warn', message: 'contact_event insert failed', error: String(err) })),
    ),
  )
  ctx.waitUntil(notifyContact(c, listingId).catch(() => {}))
  return new Response(null, {
    status: 302,
    headers: { location: target.href, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  })
}

// GET /api/v1/listings/:id/links/:linkId
// Same as the contact redirect, for the seller's extra links: counted as a contact click.
export async function sellerLinkRedirect(c: RequestContext) {
  const { env, ctx, params } = c
  const listingId = requireId(params.id)
  const url = ID_RE.test(params.linkId) ? await getListingLink(env.DB, listingId, params.linkId) : null
  const target = url ? resolveContactTarget('website', url) : null
  if (!target?.ok) throw new ApiError('NOT_FOUND', 'Link not found')

  ctx.waitUntil(
    recordContactEvent(env.DB, newId('ce'), listingId, nowIso(), 'seller_link').catch((err) =>
      console.error(JSON.stringify({ level: 'warn', message: 'contact_event insert failed', error: String(err) })),
    ),
  )
  ctx.waitUntil(notifyContact(c, listingId).catch(() => {}))
  return new Response(null, {
    status: 302,
    headers: { location: target.href, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' },
  })
}

// GET /api/v1/businesses
export async function getBusinesses({ env, requestId }: RequestContext) {
  return json({ items: await listPublicBusinesses(env.DB) }, { headers: PUBLIC_CACHE }, requestId)
}

// GET /api/v1/businesses/:slug
export async function getBusiness({ env, params, requestId }: RequestContext) {
  if (!/^[a-z0-9-]{1,80}$/.test(params.slug)) throw new ApiError('NOT_FOUND', 'Business not found')
  const business = await getPublicBusiness(env.DB, params.slug)
  if (!business) throw new ApiError('NOT_FOUND', 'Business not found')
  return json(business, { headers: PUBLIC_CACHE }, requestId)
}

// POST /api/v1/reports  (public, limited)
export async function createReport({ request, env, requestId }: RequestContext) {
  const body = await readJson(request)

  // Honeypot: real users never see or fill the "website" field.
  if (typeof body === 'object' && body !== null && (body as Record<string, unknown>).website) {
    return json({ ok: true }, { status: 202 }, requestId)
  }

  const parsed = parseReportInput(body)
  if (!parsed.ok) throw new ApiError('VALIDATION_FAILED', parsed.message, parsed.field)
  const input = parsed.value

  if (!(await isPublicListing(env.DB, input.listingId))) {
    throw new ApiError('NOT_FOUND', 'Listing not found')
  }

  // TODO(Sprint 4): add a Cloudflare rate-limiting binding per IP before public launch.
  await env.DB.prepare(
    `INSERT INTO reports (id, listing_id, reporter_contact, reason, details, status, created_at)
     VALUES (?, ?, ?, ?, ?, 'open', ?)`,
  )
    .bind(newId('rpt'), input.listingId, input.reporterContact, input.reason, input.details, nowIso())
    .run()

  return json({ ok: true }, { status: 202 }, requestId)
}
