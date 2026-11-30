// Listing photo rules, shared by the Worker (authoritative) and the editor (instant feedback).

export const MAX_IMAGES_PER_LISTING = 5
/** Max stored size. The browser resizes and compresses photos first, so real uploads are usually 150–600 KB. */
export const MAX_IMAGE_BYTES = 3 * 1024 * 1024
/** Max size of the original file a seller picks, before the browser shrinks it. */
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024
/** Longest side, in pixels, after resizing. Sharp on phones and laptops without huge files. */
export const IMAGE_MAX_DIMENSION = 1600
export const ALT_TEXT_MAX = 150

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type ImageType = (typeof IMAGE_TYPES)[number]

export interface SellerImage {
  id: string
  url: string
  alt: string
}

/** Profile pictures: a square, at most 512px, stored like listing photos. */
export const AVATAR_MAX_BYTES = 1024 * 1024
export const AVATAR_SIZE = 512

export function avatarUrl(avatarId: string | null): string | null {
  return avatarId ? `/api/v1/avatars/${encodeURIComponent(avatarId)}` : null
}

export function imageUrl(id: string): string {
  return `/api/v1/images/${encodeURIComponent(id)}`
}

/**
 * Identifies the real file type from its first bytes ("magic numbers") instead of trusting the
 * file name or the Content-Type header, so a renamed script or HTML file can't pass as a photo.
 */
export function sniffImageType(bytes: Uint8Array): ImageType | null {
  const b = bytes
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg'
  if (
    b.length >= 8 &&
    b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 &&
    b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a
  ) {
    return 'image/png'
  }
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to))
  if (b.length >= 12 && ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'image/webp'
  return null
}

/** Trims and validates alt text (the description screen readers announce). Empty is allowed. */
export function parseAltText(value: unknown): { ok: true; value: string } | { ok: false; message: string } {
  if (value === undefined || value === null) return { ok: true, value: '' }
  if (typeof value !== 'string') return { ok: false, message: 'Photo description must be text' }
  const alt = value.replace(/\s+/g, ' ').trim()
  if (alt.length > ALT_TEXT_MAX) return { ok: false, message: `Keep photo descriptions under ${ALT_TEXT_MAX} characters` }
  return { ok: true, value: alt }
}
