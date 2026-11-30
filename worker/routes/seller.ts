import {
  canTransition,
  centsToInput,
  MAX_ACTIVE_LISTINGS,
  parseBusinessInput,
  parseListingInput,
  slugify,
  type BusinessStatus,
  type ListingInput,
  type ListingStatus,
  type SellerBusiness,
  type SellerListing,
  type SellerStats,
} from '../../shared/seller.ts'
import type { AvailabilityStatus, ContactType, ListingType, PriceMode } from '../../shared/types.ts'
import { ApiError, json, newId, nowIso, readJson, type RequestContext } from '../lib/http.ts'
import { requireUser, type UserRow } from '../services/auth.ts'
import { imageUrl } from '../../shared/images.ts'
import type { BusinessLinkInput } from '../../shared/links.ts'
import { listImages } from './images.ts'

const NO_STORE = { 'cache-control': 'no-store' }
const ID_RE = /^[\w-]{1,64}$/

// ---------- Business (storefront) ----------

interface BusinessRow {
  id: string
  slug: string
  name: string
  bio: string
  contact_type: ContactType
  contact_value: string
  status: BusinessStatus
}

const toSellerBusiness = (b: BusinessRow, links: BusinessLinkInput[]): SellerBusiness => ({
  id: b.id,
  slug: b.slug,
  name: b.name,
  bio: b.bio,
  contactType: b.contact_type,
  contactValue: b.contact_value,
  status: b.status,
  links,
})

async function loadLinks(db: D1Database, businessId: string): Promise<BusinessLinkInput[]> {
  const { results } = await db
    .prepare(`SELECT label, url FROM business_links WHERE business_id = ? ORDER BY sort_order, id`)
    .bind(businessId)
    .all<BusinessLinkInput>()
  return results
}

/** Statements that replace a business's extra links with the given (already validated) list. */
function replaceLinks(db: D1Database, businessId: string, links: BusinessLinkInput[]): D1PreparedStatement[] {
  return [
    db.prepare(`DELETE FROM business_links WHERE business_id = ?`).bind(businessId),
    ...links.map((l, i) =>
      db
        .prepare(`INSERT INTO business_links (id, business_id, label, url, sort_order) VALUES (?, ?, ?, ?, ?)`)
        .bind(newId('lnk'), businessId, l.label, l.url, i),
    ),
  ]
}

async function sellerBusinessJson(db: D1Database, ownerId: string): Promise<SellerBusiness | null> {
  const biz = await getOwnBusiness(db, ownerId)
  return biz ? toSellerBusiness(biz, await loadLinks(db, biz.id)) : null
}

async function getOwnBusiness(db: D1Database, ownerId: string): Promise<BusinessRow | null> {
  return db
    .prepare(`SELECT id, slug, name, bio, contact_type, contact_value, status FROM businesses WHERE owner_id = ?`)
    .bind(ownerId)
    .first<BusinessRow>()
}

async function requireOwnBusiness(db: D1Database, user: UserRow): Promise<BusinessRow> {
  const biz = await getOwnBusiness(db, user.id)
  if (!biz) throw new ApiError('FORBIDDEN', 'Create your storefront first')
  return biz
}

async function uniqueSlug(db: D1Database, name: string): Promise<string> {
  const base = slugify(name)
  for (let i = 1; i <= 50; i++) {
    const candidate = i === 1 ? base : `${base}-${i}`
    const taken = await db.prepare(`SELECT 1 FROM businesses WHERE slug = ?`).bind(candidate).first()
    if (!taken) return candidate
  }
  return `${base}-${crypto.randomUUID().slice(0, 6)}`
}

// GET /api/v1/me/business
export async function getMyBusiness(c: RequestContext) {
  const user = await requireUser(c, { approvedSeller: true })
  return json({ business: await sellerBusinessJson(c.env.DB, user.id) }, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/businesses
export async function createBusiness(c: RequestContext) {
  const user = await requireUser(c, { approvedSeller: true })
  const parsed = parseBusinessInput(await readJson(c.request))
  if (!parsed.ok) throw new ApiError('VALIDATION_FAILED', parsed.message, parsed.field)
  const input = parsed.value
  const db = c.env.DB

  if (await getOwnBusiness(db, user.id)) {
    throw new ApiError('VALIDATION_FAILED', 'You already have a storefront', 'name')
  }

  const now = nowIso()
  const id = newId('biz')
  // Approved students publish their storefront immediately; moderation handles abuse.
  const slug = await uniqueSlug(db, input.name)
  await db.batch([
    db
      .prepare(
        `INSERT INTO businesses (id, owner_id, name, slug, bio, contact_type, contact_value, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'published', ?, ?)`,
      )
      .bind(id, user.id, input.name, slug, input.bio, input.contactType, input.contactValue, now, now),
    ...replaceLinks(db, id, input.links),
  ])

  return json({ business: await sellerBusinessJson(db, user.id) }, { status: 201, headers: NO_STORE }, c.requestId)
}

// PATCH /api/v1/businesses/:id
export async function updateBusiness(c: RequestContext) {
  const user = await requireUser(c, { approvedSeller: true })
  const db = c.env.DB
  const biz = await requireOwnBusiness(db, user)
  if (biz.id !== c.params.id) throw new ApiError('NOT_FOUND', 'Business not found')

  const parsed = parseBusinessInput(await readJson(c.request))
  if (!parsed.ok) throw new ApiError('VALIDATION_FAILED', parsed.message, parsed.field)
  const input = parsed.value

  // The slug never changes: it's the permanent link sellers share in GroupMe and on flyers.
  await db.batch([
    db
      .prepare(`UPDATE businesses SET name = ?, bio = ?, contact_type = ?, contact_value = ?, updated_at = ? WHERE id = ?`)
      .bind(input.name, input.bio, input.contactType, input.contactValue, nowIso(), biz.id),
    ...replaceLinks(db, biz.id, input.links),
  ])

  return json({ business: await sellerBusinessJson(db, user.id) }, { headers: NO_STORE }, c.requestId)
}

// ---------- Listings ----------

interface ListingRow {
  id: string
  title: string
  type: ListingType
  category_slug: string
  category_name: string
  description: string
  price_mode: PriceMode
  price_minor: number | null
  price_max_minor: number | null
  currency: string
  availability_status: AvailabilityStatus
  fulfillment_notes: string
  event_starts_at: string | null
  event_venue: string | null
  event_rsvp_url: string | null
  status: ListingStatus
  view_count: number
  contact_clicks: number
  updated_at: string
  published_at: string | null
  cover_image_id: string | null
}

const LISTING_SELECT = `
  SELECT l.id, l.title, l.type, c.slug AS category_slug, c.name AS category_name, l.description,
    l.price_mode, l.price_minor, l.price_max_minor, l.currency, l.availability_status, l.fulfillment_notes,
    l.event_starts_at, l.event_venue, l.event_rsvp_url, l.status, l.view_count, l.updated_at, l.published_at,
    (SELECT COUNT(*) FROM contact_events ce WHERE ce.listing_id = l.id) AS contact_clicks,
    (SELECT li.id FROM listing_images li WHERE li.listing_id = l.id ORDER BY li.sort_order, li.id LIMIT 1) AS cover_image_id
  FROM listings l JOIN categories c ON c.id = l.category_id`

const toSellerListing = (r: ListingRow): SellerListing => ({
  id: r.id,
  title: r.title,
  type: r.type,
  categorySlug: r.category_slug,
  categoryName: r.category_name,
  description: r.description,
  priceMode: r.price_mode,
  priceMinor: r.price_minor,
  priceMaxMinor: r.price_max_minor,
  currency: r.currency,
  availability: r.availability_status,
  fulfillmentNotes: r.fulfillment_notes,
  eventStartsAt: r.event_starts_at,
  eventVenue: r.event_venue,
  eventRsvpUrl: r.event_rsvp_url,
  status: r.status,
  views: r.view_count,
  contactClicks: r.contact_clicks,
  updatedAt: r.updated_at,
  publishedAt: r.published_at,
  coverUrl: r.cover_image_id ? imageUrl(r.cover_image_id) : null,
})

/** Ownership is enforced in SQL: a seller can only ever load listings of their own business. */
async function getOwnListing(db: D1Database, businessId: string, id: string): Promise<ListingRow | null> {
  if (!ID_RE.test(id)) return null
  return db.prepare(`${LISTING_SELECT} WHERE l.id = ? AND l.business_id = ?`).bind(id, businessId).first<ListingRow>()
}

async function categoryId(db: D1Database, slug: string): Promise<string> {
  const row = await db.prepare(`SELECT id FROM categories WHERE slug = ? AND enabled = 1`).bind(slug).first<{ id: string }>()
  if (!row) throw new ApiError('VALIDATION_FAILED', 'Choose a category', 'categorySlug')
  return row.id
}

async function countActive(db: D1Database, businessId: string): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM listings WHERE business_id = ? AND status != 'archived'`)
    .bind(businessId)
    .first<{ n: number }>()
  return row?.n ?? 0
}

function validated(body: unknown, forPublish: boolean): ListingInput {
  const parsed = parseListingInput(body, { forPublish })
  if (!parsed.ok) throw new ApiError('VALIDATION_FAILED', parsed.message, parsed.field)
  return parsed.value
}

/** Re-validates a stored listing (e.g. before publishing a draft without new edits). */
function rowAsInput(r: ListingRow) {
  return {
    title: r.title,
    type: r.type,
    categorySlug: r.category_slug,
    description: r.description,
    priceMode: r.price_mode,
    price: centsToInput(r.price_minor),
    priceMax: centsToInput(r.price_max_minor),
    availability: r.availability_status,
    fulfillmentNotes: r.fulfillment_notes,
    eventStartsAt: r.event_starts_at ?? '',
    eventVenue: r.event_venue ?? '',
    eventRsvpUrl: r.event_rsvp_url ?? '',
  }
}

function assertCanPublish(biz: BusinessRow) {
  if (biz.status !== 'published') {
    throw new ApiError('FORBIDDEN', 'Your storefront is not active, so listings cannot be published right now')
  }
}

// GET /api/v1/me/listings
export async function getMyListings(c: RequestContext) {
  const user = await requireUser(c, { approvedSeller: true })
  const db = c.env.DB
  const biz = await getOwnBusiness(db, user.id)
  if (!biz) {
    const empty: SellerStats = { activeListings: 0, views: 0, contactClicks: 0, contactClicks30d: 0 }
    return json({ items: [], stats: empty }, { headers: NO_STORE }, c.requestId)
  }

  const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
  const [{ results }, recent] = await Promise.all([
    db.prepare(`${LISTING_SELECT} WHERE l.business_id = ? ORDER BY l.updated_at DESC LIMIT 200`).bind(biz.id).all<ListingRow>(),
    db
      .prepare(
        `SELECT COUNT(*) AS n FROM contact_events ce JOIN listings l ON l.id = ce.listing_id
         WHERE l.business_id = ? AND ce.occurred_at > ?`,
      )
      .bind(biz.id, since)
      .first<{ n: number }>(),
  ])

  const items = results.map(toSellerListing)
  const stats: SellerStats = {
    activeListings: items.filter((l) => l.status === 'published').length,
    views: items.reduce((s, l) => s + l.views, 0),
    contactClicks: items.reduce((s, l) => s + l.contactClicks, 0),
    contactClicks30d: recent?.n ?? 0,
  }
  return json({ items, stats }, { headers: NO_STORE }, c.requestId)
}

// GET /api/v1/me/listings/:id
export async function getMyListing(c: RequestContext) {
  const user = await requireUser(c, { approvedSeller: true })
  const biz = await requireOwnBusiness(c.env.DB, user)
  const row = await getOwnListing(c.env.DB, biz.id, c.params.id)
  if (!row) throw new ApiError('NOT_FOUND', 'Listing not found')
  const images = await listImages(c.env.DB, row.id)
  return json({ listing: toSellerListing(row), images }, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/listings   { ...ListingInput fields, publish?: boolean }
export async function createListing(c: RequestContext) {
  const user = await requireUser(c, { approvedSeller: true })
  const db = c.env.DB
  const biz = await requireOwnBusiness(db, user)
  const body = (await readJson(c.request)) as Record<string, unknown>
  const publish = body?.publish === true

  if (publish) assertCanPublish(biz)
  const input = validated(body, publish)
  const catId = await categoryId(db, input.categorySlug)
  if ((await countActive(db, biz.id)) >= MAX_ACTIVE_LISTINGS) {
    throw new ApiError('VALIDATION_FAILED', `You can have up to ${MAX_ACTIVE_LISTINGS} listings. Archive some first.`)
  }

  const now = nowIso()
  const id = newId('lst')
  await db
    .prepare(
      `INSERT INTO listings (id, business_id, category_id, type, title, description, price_mode, price_minor,
         price_max_minor, currency, availability_status, fulfillment_notes, status, event_starts_at, event_venue,
         event_rsvp_url, created_at, updated_at, published_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      id, biz.id, catId, input.type, input.title, input.description, input.priceMode, input.priceMinor,
      input.priceMaxMinor, input.availability, input.fulfillmentNotes, publish ? 'published' : 'draft',
      input.eventStartsAt, input.eventVenue, input.eventRsvpUrl, now, now, publish ? now : null,
    )
    .run()
  await audit(db, user.id, publish ? 'listing.created_published' : 'listing.created_draft', id)

  const row = await getOwnListing(db, biz.id, id)
  return json({ listing: row && toSellerListing(row) }, { status: 201, headers: NO_STORE }, c.requestId)
}

// PATCH /api/v1/listings/:id   { ...content fields? , status? }
export async function updateListing(c: RequestContext) {
  const user = await requireUser(c, { approvedSeller: true })
  const db = c.env.DB
  const biz = await requireOwnBusiness(db, user)
  const current = await getOwnListing(db, biz.id, c.params.id)
  if (!current) throw new ApiError('NOT_FOUND', 'Listing not found')
  if (current.status === 'suspended') {
    throw new ApiError('FORBIDDEN', 'This listing was suspended by a moderator. Contact the Pride Market team.')
  }

  const body = (await readJson(c.request)) as Record<string, unknown>
  if (typeof body !== 'object' || body === null) throw new ApiError('BAD_REQUEST', 'Expected a JSON object')

  const requested = body.status as ListingStatus | undefined
  if (requested !== undefined && requested !== current.status && !canTransition(current.status, requested)) {
    throw new ApiError('VALIDATION_FAILED', `A ${current.status} listing can't be changed to ${String(requested)}`, 'status')
  }
  const target: ListingStatus = requested ?? current.status
  const willPublish = target === 'published'
  if (willPublish) assertCanPublish(biz)

  if (current.status === 'archived' && target !== 'archived' && (await countActive(db, biz.id)) >= MAX_ACTIVE_LISTINGS) {
    throw new ApiError('VALIDATION_FAILED', `You can have up to ${MAX_ACTIVE_LISTINGS} listings. Archive some first.`)
  }

  const hasContent = Object.keys(body).some((k) => k !== 'status')
  const now = nowIso()

  if (hasContent) {
    const input = validated(body, willPublish)
    const catId = await categoryId(db, input.categorySlug)
    await db
      .prepare(
        `UPDATE listings SET category_id = ?, type = ?, title = ?, description = ?, price_mode = ?, price_minor = ?,
           price_max_minor = ?, availability_status = ?, fulfillment_notes = ?, event_starts_at = ?, event_venue = ?,
           event_rsvp_url = ?, status = ?, updated_at = ?,
           published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE published_at END
         WHERE id = ? AND business_id = ?`,
      )
      .bind(
        catId, input.type, input.title, input.description, input.priceMode, input.priceMinor, input.priceMaxMinor,
        input.availability, input.fulfillmentNotes, input.eventStartsAt, input.eventVenue, input.eventRsvpUrl,
        target, now, target, now, current.id, biz.id,
      )
      .run()
  } else {
    if (willPublish && current.status !== 'published') validated(rowAsInput(current), true)
    await db
      .prepare(
        `UPDATE listings SET status = ?, updated_at = ?,
           published_at = CASE WHEN ? = 'published' THEN COALESCE(published_at, ?) ELSE published_at END
         WHERE id = ? AND business_id = ?`,
      )
      .bind(target, now, target, now, current.id, biz.id)
      .run()
  }
  if (target !== current.status) await audit(db, user.id, `listing.${current.status}_to_${target}`, current.id)

  const row = await getOwnListing(db, biz.id, current.id)
  return json({ listing: row && toSellerListing(row) }, { headers: NO_STORE }, c.requestId)
}

async function audit(db: D1Database, actor: string, action: string, listingId: string) {
  await db
    .prepare(
      `INSERT INTO audit_logs (id, actor_user_id, action, entity_type, entity_id, created_at) VALUES (?, ?, ?, 'listing', ?, ?)`,
    )
    .bind(newId('aud'), actor, action, listingId, nowIso())
    .run()
}
