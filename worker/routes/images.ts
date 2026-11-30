import {
  IMAGE_TYPES,
  imageUrl,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_LISTING,
  parseAltText,
  sniffImageType,
  type ImageType,
  type SellerImage,
} from '../../shared/images.ts'
import { ApiError, json, newId, nowIso, readJson, type RequestContext } from '../lib/http.ts'
import { getSessionUser, requireUser } from '../services/auth.ts'

/*
 * Listing photos.
 * - Files live in the private R2 bucket (binding IMAGES); D1 keeps one row per photo (listing_images).
 * - Photos are served only through GET /api/v1/images/:id, which applies the same visibility rule as
 *   listings: anyone can see photos of public listings; photos of drafts, archived or suspended listings
 *   are visible only to the owner and admins.
 */

const ID_RE = /^[\w-]{1,64}$/
const NO_STORE = { 'cache-control': 'no-store' }

export async function listImages(db: D1Database, listingId: string): Promise<SellerImage[]> {
  const { results } = await db
    .prepare(`SELECT id, alt_text FROM listing_images WHERE listing_id = ? ORDER BY sort_order, id`)
    .bind(listingId)
    .all<{ id: string; alt_text: string }>()
  return results.map((r) => ({ id: r.id, url: imageUrl(r.id), alt: r.alt_text }))
}

/** The caller's own listing (ownership enforced in SQL), or a 404. Suspended listings can't be changed. */
async function requireOwnListing(c: RequestContext): Promise<{ id: string }> {
  const user = await requireUser(c, { approvedSeller: true })
  const id = c.params.id
  const row = ID_RE.test(id)
    ? await c.env.DB.prepare(
        `SELECT l.id, l.status FROM listings l JOIN businesses b ON b.id = l.business_id
         WHERE l.id = ? AND b.owner_id = ?`,
      )
        .bind(id, user.id)
        .first<{ id: string; status: string }>()
    : null
  if (!row) throw new ApiError('NOT_FOUND', 'Listing not found')
  if (row.status === 'suspended') {
    throw new ApiError('FORBIDDEN', 'This listing was suspended by a moderator. Contact the Pride Market team.')
  }
  return row
}

async function requireOwnImage(c: RequestContext, listingId: string): Promise<{ id: string; object_key: string }> {
  const imageId = c.params.imageId
  const row = ID_RE.test(imageId)
    ? await c.env.DB.prepare(`SELECT id, object_key FROM listing_images WHERE id = ? AND listing_id = ?`)
        .bind(imageId, listingId)
        .first<{ id: string; object_key: string }>()
    : null
  if (!row) throw new ApiError('NOT_FOUND', 'Photo not found')
  return row
}

/**
 * Reads the request body, keeping at most `max` bytes in memory. Returns null if it's larger.
 * Oversized bodies are still drained (not kept) before we reply, because answering mid-upload makes
 * some proxies, including local dev, report a dropped connection instead of our error message.
 */
export async function readBodyUpTo(request: Request, max: number): Promise<Uint8Array | null> {
  if (!request.body) return new Uint8Array()
  const reader = request.body.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size <= max) chunks.push(value)
    else chunks.length = 0 // over the limit: stop keeping data, just drain
  }
  if (size > max) return null
  const out = new Uint8Array(size)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.byteLength
  }
  return out
}

const touchListing =(db: D1Database, listingId: string) =>
  db.prepare(`UPDATE listings SET updated_at = ? WHERE id = ?`).bind(nowIso(), listingId)

// GET /api/v1/images/:id
export async function getImage(c: RequestContext) {
  const id = c.params.id
  const row = ID_RE.test(id)
    ? await c.env.DB.prepare(
        `SELECT li.object_key, b.owner_id,
           (l.status = 'published' AND b.status = 'published' AND c.enabled = 1) AS is_public
         FROM listing_images li
         JOIN listings l ON l.id = li.listing_id
         JOIN businesses b ON b.id = l.business_id
         JOIN categories c ON c.id = l.category_id
         WHERE li.id = ?`,
      )
        .bind(id)
        .first<{ object_key: string; owner_id: string; is_public: number }>()
    : null
  if (!row) throw new ApiError('NOT_FOUND', 'Photo not found')

  const isPublic = row.is_public === 1
  if (!isPublic) {
    const user = await getSessionUser(c)
    if (!user || (user.id !== row.owner_id && user.role !== 'admin')) throw new ApiError('NOT_FOUND', 'Photo not found')
  }

  const object = await c.env.IMAGES.get(row.object_key, { onlyIf: c.request.headers })
  if (!object) throw new ApiError('NOT_FOUND', 'Photo not found')

  const headers = new Headers({
    etag: object.httpEtag,
    'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
    // Short public cache so a suspended listing's photos stop being served within the hour.
    'cache-control': isPublic ? 'private, max-age=3600' : 'private, no-store',
    'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'same-origin',
  })
  // R2 returns an object without a body when the browser's cached copy is still current.
  if (!('body' in object)) return new Response(null, { status: 304, headers })
  return new Response(object.body, { headers })
}

// POST /api/v1/listings/:id/images?alt=…   (body: the image bytes)
export async function uploadImage(c: RequestContext) {
  const listing = await requireOwnListing(c)
  const db = c.env.DB

  const declared = (c.request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  if (!(IMAGE_TYPES as readonly string[]).includes(declared)) {
    throw new ApiError('VALIDATION_FAILED', 'Photos must be JPG, PNG or WebP', 'images')
  }
  const bytes = await readBodyUpTo(c.request, MAX_IMAGE_BYTES)
  if (!bytes) throw new ApiError('VALIDATION_FAILED', 'That photo is too large (max 3 MB after resizing)', 'images')
  const actual = sniffImageType(bytes)
  if (!actual || actual !== (declared as ImageType)) {
    throw new ApiError('VALIDATION_FAILED', "That file isn't a valid JPG, PNG or WebP photo", 'images')
  }
  const alt = parseAltText(c.url.searchParams.get('alt') ?? '')
  if (!alt.ok) throw new ApiError('VALIDATION_FAILED', alt.message, 'alt')

  const full = () =>
    new ApiError('VALIDATION_FAILED', `A listing can have up to ${MAX_IMAGES_PER_LISTING} photos. Remove one first.`, 'images')
  const count = await db
    .prepare(`SELECT COUNT(*) AS n FROM listing_images WHERE listing_id = ?`)
    .bind(listing.id)
    .first<{ n: number }>()
  if ((count?.n ?? 0) >= MAX_IMAGES_PER_LISTING) throw full()

  const id = newId('img')
  const key = `listings/${listing.id}/${id}`
  await c.env.IMAGES.put(key, bytes, { httpMetadata: { contentType: actual } })

  try {
    // The count check is repeated inside the INSERT so two uploads at once can't exceed the limit.
    const result = await db
      .prepare(
        `INSERT INTO listing_images (id, listing_id, object_key, alt_text, sort_order)
         SELECT ?, ?, ?, ?, COALESCE((SELECT MAX(sort_order) FROM listing_images WHERE listing_id = ?), -1) + 1
         WHERE (SELECT COUNT(*) FROM listing_images WHERE listing_id = ?) < ?`,
      )
      .bind(id, listing.id, key, alt.value, listing.id, listing.id, MAX_IMAGES_PER_LISTING)
      .run()
    if (!result.meta.changes) throw full()
    await touchListing(db, listing.id).run()
  } catch (err) {
    await c.env.IMAGES.delete(key) // don't leave an orphaned file behind
    throw err
  }

  return json({ images: await listImages(db, listing.id) }, { status: 201, headers: NO_STORE }, c.requestId)
}

// PATCH /api/v1/listings/:id/images/:imageId   { alt }
export async function updateImage(c: RequestContext) {
  const listing = await requireOwnListing(c)
  const image = await requireOwnImage(c, listing.id)
  const body = (await readJson(c.request)) as { alt?: unknown }
  const alt = parseAltText(body?.alt)
  if (!alt.ok) throw new ApiError('VALIDATION_FAILED', alt.message, 'alt')
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE listing_images SET alt_text = ? WHERE id = ?`).bind(alt.value, image.id),
    touchListing(c.env.DB, listing.id),
  ])
  return json({ images: await listImages(c.env.DB, listing.id) }, { headers: NO_STORE }, c.requestId)
}

// DELETE /api/v1/listings/:id/images/:imageId
export async function deleteImage(c: RequestContext) {
  const listing = await requireOwnListing(c)
  const image = await requireOwnImage(c, listing.id)
  await c.env.DB.batch([
    c.env.DB.prepare(`DELETE FROM listing_images WHERE id = ?`).bind(image.id),
    touchListing(c.env.DB, listing.id),
  ])
  await c.env.IMAGES.delete(image.object_key)
  return json({ images: await listImages(c.env.DB, listing.id) }, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/listings/:id/images/reorder   { order: [imageId, …] }  (first = cover photo)
export async function reorderImages(c: RequestContext) {
  const listing = await requireOwnListing(c)
  const db = c.env.DB
  const body = (await readJson(c.request)) as { order?: unknown }
  const order = body?.order
  const current = await listImages(db, listing.id)
  const valid =
    Array.isArray(order) &&
    order.length === current.length &&
    new Set(order).size === order.length &&
    order.every((id) => typeof id === 'string' && current.some((img) => img.id === id))
  if (!valid) throw new ApiError('VALIDATION_FAILED', 'Photo order must list each photo exactly once', 'order')

  await db.batch([
    ...(order as string[]).map((id, i) =>
      db.prepare(`UPDATE listing_images SET sort_order = ? WHERE id = ? AND listing_id = ?`).bind(i, id, listing.id),
    ),
    touchListing(db, listing.id),
  ])
  return json({ images: await listImages(db, listing.id) }, { headers: NO_STORE }, c.requestId)
}
