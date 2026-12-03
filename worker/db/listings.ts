import { resolveContactTarget } from '../../shared/contact.ts'
import { avatarUrl, imageUrl } from '../../shared/images.ts'
import { siteName, type PublicLink } from '../../shared/links.ts'
import { escapeLike, expandTerm, searchTerms, type ListingQuery } from '../../shared/query.ts'
import { RATING_COLUMNS, toRating, type RatingSummary } from '../../shared/reviews.ts'
import type {
  AvailabilityStatus,
  BusinessDetail,
  Category,
  ContactType,
  ListingDetail,
  ListingSummary,
  ListingType,
  Page,
  PriceMode,
  PublicContact,
} from '../../shared/types.ts'
import { ApiError } from '../lib/http.ts'

/**
 * Every public read goes through this condition: the listing AND its business must be
 * published, and the category enabled. Drafts, pending, suspended and archived content
 * is never returned to anonymous visitors.
 */
const PUBLIC_WHERE = `l.status = 'published' AND b.status = 'published' AND c.enabled = 1`

const SUMMARY_COLUMNS = `
  l.id, l.title, l.type, l.price_mode, l.price_minor, l.price_max_minor, l.currency,
  l.availability_status, l.event_starts_at, l.published_at,
  c.slug AS category_slug, c.name AS category_name,
  b.slug AS business_slug, b.name AS business_name,
  (SELECT li.id FROM listing_images li WHERE li.listing_id = l.id ORDER BY li.sort_order, li.id LIMIT 1) AS cover_image_id`

const FROM_PUBLIC = `
  FROM listings l
  JOIN businesses b ON b.id = l.business_id
  JOIN categories c ON c.id = l.category_id`

interface SummaryRow {
  id: string
  title: string
  type: ListingType
  price_mode: PriceMode
  price_minor: number | null
  price_max_minor: number | null
  currency: string
  availability_status: AvailabilityStatus
  event_starts_at: string | null
  published_at: string
  category_slug: string
  category_name: string
  business_slug: string
  business_name: string
  cover_image_id: string | null
}

interface DetailRow extends SummaryRow {
  business_id: string
  description: string
  fulfillment_notes: string
  event_venue: string | null
  event_rsvp_url: string | null
  contact_type: ContactType
  contact_value: string
  rating_avg: number | null
  rating_count: number
}

function toSummary(r: SummaryRow): ListingSummary {
  return {
    id: r.id,
    title: r.title,
    type: r.type,
    category: { slug: r.category_slug, name: r.category_name },
    price: { mode: r.price_mode, minor: r.price_minor, maxMinor: r.price_max_minor, currency: r.currency },
    availability: r.availability_status,
    imageUrl: r.cover_image_id ? imageUrl(r.cover_image_id) : null,
    eventStartsAt: r.event_starts_at,
    business: { slug: r.business_slug, name: r.business_name },
    publishedAt: r.published_at,
  }
}

function toPublicContact(type: ContactType, value: string): PublicContact {
  const target = resolveContactTarget(type, value)
  // The raw value is not exposed; the visitor goes through the /contact redirect,
  // which logs the inquiry and re-validates the destination.
  return { type, label: target.ok ? target.label : 'Unavailable' }
}

// Cursor = base64url("<published_at>|<id>"), matching ORDER BY published_at DESC, id DESC.
export function encodeCursor(publishedAt: string, id: string): string {
  return btoa(`${publishedAt}|${id}`).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export function decodeCursor(cursor: string): { publishedAt: string; id: string } {
  try {
    const decoded = atob(cursor.replace(/-/g, '+').replace(/_/g, '/'))
    const sep = decoded.lastIndexOf('|')
    if (sep <= 0) throw new Error('bad cursor')
    const publishedAt = decoded.slice(0, sep)
    const id = decoded.slice(sep + 1)
    if (Number.isNaN(Date.parse(publishedAt)) || !/^[\w-]+$/.test(id)) throw new Error('bad cursor')
    return { publishedAt, id }
  } catch {
    throw new ApiError('VALIDATION_FAILED', 'Invalid cursor', 'cursor')
  }
}

export async function searchListings(db: D1Database, q: ListingQuery): Promise<Page<ListingSummary>> {
  const where: string[] = [PUBLIC_WHERE]
  const binds: unknown[] = []

  if (q.query) {
    // One block of text per listing: title + description + business name + category name.
    // Including the category is what makes "fashion" find a hoodie listed under Fashion.
    const text = `(l.title || ' ' || l.description || ' ' || b.name || ' ' || c.name)`
    // Every word the user typed must match, but each word can match through any of its
    // spellings or synonyms: "clothes" is satisfied by "clothes" OR "fashion" OR "hoodie"…
    for (const term of searchTerms(q.query)) {
      const options = expandTerm(term)
      where.push(`(${options.map(() => `${text} LIKE ? ESCAPE '\\'`).join(' OR ')})`)
      binds.push(...options.map((o) => `%${escapeLike(o)}%`))
    }
  }
  if (q.category) {
    where.push('c.slug = ?')
    binds.push(q.category)
  }
  if (q.business) {
    where.push('b.slug = ?')
    binds.push(q.business)
  }
  if (q.type) {
    where.push('l.type = ?')
    binds.push(q.type)
  }
  if (q.priceMode) {
    where.push('l.price_mode = ?')
    binds.push(q.priceMode)
  }
  if (q.maxPriceMinor != null) {
    // Free always qualifies; quotes have no comparable price so they are excluded.
    where.push(`(l.price_mode = 'free' OR (l.price_minor IS NOT NULL AND l.price_minor <= ?))`)
    binds.push(q.maxPriceMinor)
  }
  if (q.availability) {
    where.push('l.availability_status = ?')
    binds.push(q.availability)
  }
  if (q.cursor) {
    const c = decodeCursor(q.cursor)
    where.push('(l.published_at < ? OR (l.published_at = ? AND l.id < ?))')
    binds.push(c.publishedAt, c.publishedAt, c.id)
  }

  const sql = `SELECT ${SUMMARY_COLUMNS} ${FROM_PUBLIC}
    WHERE ${where.join(' AND ')}
    ORDER BY l.published_at DESC, l.id DESC
    LIMIT ?`
  binds.push(q.limit + 1)

  const { results } = await db.prepare(sql).bind(...binds).all<SummaryRow>()
  const hasMore = results.length > q.limit
  const rows = hasMore ? results.slice(0, q.limit) : results
  const last = rows.at(-1)

  return {
    items: rows.map(toSummary),
    nextCursor: hasMore && last ? encodeCursor(last.published_at, last.id) : null,
  }
}

export async function getPublicListing(db: D1Database, id: string): Promise<ListingDetail | null> {
  const row = await db
    .prepare(
      `SELECT ${SUMMARY_COLUMNS}, b.id AS business_id, l.description, l.fulfillment_notes, l.event_venue, l.event_rsvp_url,
        b.contact_type, b.contact_value, ${RATING_COLUMNS}
       ${FROM_PUBLIC}
       WHERE ${PUBLIC_WHERE} AND l.id = ?`,
    )
    .bind(id)
    .first<DetailRow>()
  if (!row) return null

  const rsvp = row.event_rsvp_url ? resolveContactTarget('website', row.event_rsvp_url) : null
  const { results: imageRows } = await db
    .prepare(`SELECT id, alt_text FROM listing_images WHERE listing_id = ? ORDER BY sort_order, id`)
    .bind(id)
    .all<{ id: string; alt_text: string }>()
  const images = imageRows.map((img, i) => ({
    url: imageUrl(img.id),
    // Sellers are asked to describe each photo; fall back to something meaningful if they didn't.
    alt: img.alt_text || `${row.title}, photo ${i + 1} of ${imageRows.length}`,
  }))

  return {
    ...toSummary(row),
    description: row.description,
    fulfillmentNotes: row.fulfillment_notes,
    images,
    eventVenue: row.event_venue,
    eventRsvpUrl: rsvp?.ok ? rsvp.href : null,
    contact: toPublicContact(row.contact_type, row.contact_value),
    sellerLinks: await publicLinks(db, row.business_id, row.id),
    sellerRating: toRating(row.rating_avg, row.rating_count),
  }
}

/**
 * A business's extra links, re-validated (only https:// survives). With a listingId, each href is
 * the logged redirect (counts as a contact click for that listing); otherwise it's the direct URL.
 */
async function publicLinks(db: D1Database, businessId: string, listingId?: string): Promise<PublicLink[]> {
  const { results } = await db
    .prepare(`SELECT id, label, url FROM business_links WHERE business_id = ? ORDER BY sort_order, id`)
    .bind(businessId)
    .all<{ id: string; label: string; url: string }>()
  return results.flatMap((r) => {
    const target = resolveContactTarget('website', r.url)
    if (!target.ok) return []
    const host = new URL(target.href).hostname
    return [
      {
        id: r.id,
        label: r.label || siteName(host),
        site: host.replace(/^www\./, ''),
        href: listingId
          ? `/api/v1/listings/${encodeURIComponent(listingId)}/links/${encodeURIComponent(r.id)}`
          : target.href,
      },
    ]
  })
}

/** Destination of one extra link, only if the listing (and so its seller) is publicly visible. */
export async function getListingLink(db: D1Database, listingId: string, linkId: string): Promise<string | null> {
  const row = await db
    .prepare(
      `SELECT bl.url ${FROM_PUBLIC} JOIN business_links bl ON bl.business_id = b.id
       WHERE ${PUBLIC_WHERE} AND l.id = ? AND bl.id = ?`,
    )
    .bind(listingId, linkId)
    .first<{ url: string }>()
  return row?.url ?? null
}

/** Raw contact destination for the logged redirect. Returns null if not publicly visible. */
export async function getListingContact(
  db: D1Database,
  id: string,
): Promise<{ type: ContactType; value: string } | null> {
  const row = await db
    .prepare(
      `SELECT b.contact_type, b.contact_value ${FROM_PUBLIC} WHERE ${PUBLIC_WHERE} AND l.id = ?`,
    )
    .bind(id)
    .first<{ contact_type: ContactType; contact_value: string }>()
  return row ? { type: row.contact_type, value: row.contact_value } : null
}

export async function recordContactEvent(
  db: D1Database,
  id: string,
  listingId: string,
  at: string,
  source: 'listing_page' | 'seller_link' = 'listing_page',
) {
  await db
    .prepare(`INSERT INTO contact_events (id, listing_id, occurred_at, anonymized_source) VALUES (?, ?, ?, ?)`)
    .bind(id, listingId, at, source)
    .run()
}

export async function getPublicBusiness(db: D1Database, slug: string): Promise<BusinessDetail | null> {
  const biz = await db
    .prepare(
      `SELECT b.id, b.slug, b.name, b.bio, b.contact_type, b.contact_value, ${RATING_COLUMNS},
         (SELECT avatar_id FROM users WHERE id = b.owner_id) AS avatar_id
       FROM businesses b WHERE b.slug = ? AND b.status = 'published'`,
    )
    .bind(slug)
    .first<{
      id: string; slug: string; name: string; bio: string; contact_type: ContactType; contact_value: string
      rating_avg: number | null; rating_count: number; avatar_id: string | null
    }>()
  if (!biz) return null

  const { results } = await db
    .prepare(
      `SELECT ${SUMMARY_COLUMNS} ${FROM_PUBLIC}
       WHERE ${PUBLIC_WHERE} AND b.id = ?
       ORDER BY l.published_at DESC, l.id DESC
       LIMIT 100`,
    )
    .bind(biz.id)
    .all<SummaryRow>()

  return {
    slug: biz.slug,
    name: biz.name,
    bio: biz.bio,
    avatarUrl: avatarUrl(biz.avatar_id),
    contact: toPublicContact(biz.contact_type, biz.contact_value),
    links: await publicLinks(db, biz.id),
    listings: results.map(toSummary),
    rating: toRating(biz.rating_avg, biz.rating_count),
  }
}

export async function listPublicBusinesses(
  db: D1Database,
): Promise<Array<{ slug: string; name: string; bio: string; avatarUrl: string | null; listingCount: number; rating: RatingSummary }>> {
  const { results } = await db
    .prepare(
      `SELECT b.slug, b.name, b.bio, COUNT(l.id) AS listing_count, ${RATING_COLUMNS},
         (SELECT avatar_id FROM users WHERE id = b.owner_id) AS avatar_id
       FROM businesses b
       LEFT JOIN listings l ON l.business_id = b.id AND l.status = 'published'
       WHERE b.status = 'published'
       GROUP BY b.id
       HAVING listing_count > 0
       ORDER BY b.name COLLATE NOCASE`,
    )
    .all<{ slug: string; name: string; bio: string; listing_count: number; rating_avg: number | null; rating_count: number; avatar_id: string | null }>()
  return results.map((r) => ({
    slug: r.slug,
    name: r.name,
    bio: r.bio,
    avatarUrl: avatarUrl(r.avatar_id),
    listingCount: r.listing_count,
    rating: toRating(r.rating_avg, r.rating_count),
  }))
}

export async function listCategories(db: D1Database): Promise<Category[]> {
  const { results } = await db
    .prepare(`SELECT slug, name FROM categories WHERE enabled = 1 ORDER BY sort_order, name`)
    .all<Category>()
  return results
}

export async function isPublicListing(db: D1Database, id: string): Promise<boolean> {
  const row = await db.prepare(`SELECT 1 AS ok ${FROM_PUBLIC} WHERE ${PUBLIC_WHERE} AND l.id = ?`).bind(id).first()
  return row != null
}
