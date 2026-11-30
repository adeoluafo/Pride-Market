import { AVATAR_MAX_BYTES, IMAGE_TYPES, sniffImageType, type ImageType } from '../../shared/images.ts'
import { ApiError, json, newId, nowIso, type RequestContext } from '../lib/http.ts'
import { findUserByEmail, requireStudent, toSessionUser, type UserRow } from '../services/auth.ts'
import { readBodyUpTo } from './images.ts'

/*
 * Profile pictures. Stored in the private R2 bucket at avatars/<avatar_id> and served only to signed-in
 * students (the route is wrapped in studentsOnly). Each upload gets a new id, so a photo's URL never
 * changes content and can be cached for a long time.
 */

const ID_RE = /^[\w-]{1,64}$/
const NO_STORE = { 'cache-control': 'no-store' }
const key = (avatarId: string) => `avatars/${avatarId}`

async function freshUser(c: RequestContext, user: UserRow) {
  const fresh = await findUserByEmail(c.env.DB, user.email)
  return json({ user: fresh ? toSessionUser(fresh) : null }, { headers: NO_STORE }, c.requestId)
}

// GET /api/v1/avatars/:id
export async function getAvatar(c: RequestContext) {
  const id = c.params.id
  const row = ID_RE.test(id)
    ? await c.env.DB.prepare(`SELECT avatar_id FROM users WHERE avatar_id = ?`).bind(id).first<{ avatar_id: string }>()
    : null
  if (!row) throw new ApiError('NOT_FOUND', 'Photo not found')
  const object = await c.env.IMAGES.get(key(row.avatar_id), { onlyIf: c.request.headers })
  if (!object) throw new ApiError('NOT_FOUND', 'Photo not found')
  const headers = new Headers({
    etag: object.httpEtag,
    'content-type': object.httpMetadata?.contentType ?? 'application/octet-stream',
    'cache-control': 'private, max-age=86400',
    'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'same-origin',
  })
  if (!('body' in object)) return new Response(null, { status: 304, headers })
  return new Response(object.body, { headers })
}

// POST /api/v1/me/avatar   (body: the image bytes)  → { user }
export async function uploadAvatar(c: RequestContext) {
  const user = await requireStudent(c)
  const declared = (c.request.headers.get('content-type') ?? '').split(';')[0].trim().toLowerCase()
  if (!(IMAGE_TYPES as readonly string[]).includes(declared)) {
    throw new ApiError('VALIDATION_FAILED', 'Your photo must be a JPG, PNG or WebP', 'avatar')
  }
  const bytes = await readBodyUpTo(c.request, AVATAR_MAX_BYTES)
  if (!bytes) throw new ApiError('VALIDATION_FAILED', 'That photo is too large (max 1 MB after resizing)', 'avatar')
  const actual = sniffImageType(bytes)
  if (!actual || actual !== (declared as ImageType)) {
    throw new ApiError('VALIDATION_FAILED', "That file isn't a valid JPG, PNG or WebP photo", 'avatar')
  }

  const id = newId('av')
  await c.env.IMAGES.put(key(id), bytes, { httpMetadata: { contentType: actual } })
  await c.env.DB.prepare(`UPDATE users SET avatar_id = ?, updated_at = ? WHERE id = ?`).bind(id, nowIso(), user.id).run()
  if (user.avatar_id) c.ctx.waitUntil(c.env.IMAGES.delete(key(user.avatar_id)).catch(() => {}))
  return freshUser(c, user)
}

// DELETE /api/v1/me/avatar  → { user }
export async function removeAvatar(c: RequestContext) {
  const user = await requireStudent(c)
  if (user.avatar_id) {
    await c.env.DB.prepare(`UPDATE users SET avatar_id = NULL, updated_at = ? WHERE id = ?`).bind(nowIso(), user.id).run()
    c.ctx.waitUntil(c.env.IMAGES.delete(key(user.avatar_id)).catch(() => {}))
  }
  return freshUser(c, user)
}
