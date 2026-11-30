import type { ContactType } from './types.ts'

const EMAIL_RE = /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[a-z]{2,}$/i

export type ContactTarget =
  | { ok: true; href: string; label: string }
  | { ok: false; reason: string }

/**
 * Validates a seller-chosen contact destination and turns it into a safe href.
 * Only https:// links and plain email addresses (as mailto:) are allowed, so a
 * listing can never send a visitor to javascript:, data:, http:// or similar.
 */
export function resolveContactTarget(type: ContactType, value: string): ContactTarget {
  const trimmed = value.trim()

  if (type === 'email') {
    const address = trimmed.replace(/^mailto:/i, '')
    if (!EMAIL_RE.test(address)) return { ok: false, reason: 'Invalid email address' }
    return { ok: true, href: `mailto:${address}`, label: address }
  }

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return { ok: false, reason: 'Invalid URL' }
  }
  if (url.protocol !== 'https:') return { ok: false, reason: 'Only https:// links are allowed' }
  if (url.username || url.password) return { ok: false, reason: 'Links may not contain credentials' }
  if (type === 'instagram' && !/(^|\.)instagram\.com$/i.test(url.hostname)) {
    return { ok: false, reason: 'Instagram links must point to instagram.com' }
  }
  return { ok: true, href: url.toString(), label: url.hostname.replace(/^www\./, '') }
}
