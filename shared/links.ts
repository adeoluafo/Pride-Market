// Extra storefront links (TikTok, booking page, Linktree, portfolio…), shared by the Worker and the forms.

import { resolveContactTarget } from './contact.ts'

export const MAX_BUSINESS_LINKS = 5
export const LINK_LABEL_MAX = 40

/** What the seller types in. The label is optional; we name well-known sites automatically. */
export interface BusinessLinkInput {
  label: string
  url: string
}

/** What visitors get. `href` is validated https; on listing pages use the logged redirect instead. */
export interface PublicLink {
  id: string
  label: string
  /** The destination's domain, shown so visitors know where the link goes (e.g. "tiktok.com"). */
  site: string
  href: string
}

const KNOWN_SITES: [RegExp, string][] = [
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(facebook\.com|fb\.com)$/, 'Facebook'],
  [/(^|\.)(x\.com|twitter\.com)$/, 'X (Twitter)'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)snapchat\.com$/, 'Snapchat'],
  [/(^|\.)linkedin\.com$/, 'LinkedIn'],
  [/(^|\.)pinterest\.com$/, 'Pinterest'],
  [/(^|\.)linktr\.ee$/, 'Linktree'],
  [/(^|\.)calendly\.com$/, 'Book with Calendly'],
  [/(^|\.)(square\.site|squareup\.com)$/, 'Square store'],
  [/(^|\.)myshopify\.com$/, 'Online store'],
  [/(^|\.)etsy\.com$/, 'Etsy'],
  [/(^|\.)depop\.com$/, 'Depop'],
  [/(^|\.)poshmark\.com$/, 'Poshmark'],
  [/(^|\.)eventbrite\.com$/, 'Eventbrite'],
  [/(^|\.)(forms\.gle|docs\.google\.com)$/, 'Order form'],
  [/(^|\.)(spotify\.com|soundcloud\.com)$/, 'Listen'],
  [/(^|\.)(behance\.net|dribbble\.com)$/, 'Portfolio'],
  [/(^|\.)github\.com$/, 'GitHub'],
]

/** Friendly name for a well-known site, else its domain ("crownandcoil.com"). */
export function siteName(hostname: string): string {
  const host = hostname.toLowerCase().replace(/^www\./, '')
  return KNOWN_SITES.find(([re]) => re.test(host))?.[1] ?? host
}

export type LinksResult =
  | { ok: true; value: BusinessLinkInput[] }
  | { ok: false; field: string; message: string }

/**
 * Validates the seller's extra links. Fully blank rows are ignored. Each URL must be https://,
 * duplicates are rejected, and a blank label is filled in from the site (e.g. "TikTok").
 * Error fields are "links.<index>" so the form can show the message on the right row.
 */
export function parseLinks(raw: unknown): LinksResult {
  if (raw === undefined || raw === null) return { ok: true, value: [] }
  if (!Array.isArray(raw)) return { ok: false, field: 'links', message: 'Links must be a list' }

  const rows = raw.map((r) => {
    const o = (typeof r === 'object' && r !== null ? r : {}) as Record<string, unknown>
    return {
      label: typeof o.label === 'string' ? o.label.replace(/\s+/g, ' ').trim() : '',
      url: typeof o.url === 'string' ? o.url.trim() : '',
    }
  })
  const filled = rows.map((r, index) => ({ ...r, index })).filter((r) => r.label || r.url)
  if (filled.length > MAX_BUSINESS_LINKS) {
    return { ok: false, field: 'links', message: `You can add up to ${MAX_BUSINESS_LINKS} extra links` }
  }

  const seen = new Set<string>()
  const value: BusinessLinkInput[] = []
  for (const r of filled) {
    const field = `links.${r.index}`
    if (!r.url) return { ok: false, field, message: 'Add the link, or remove this row' }
    const target = resolveContactTarget('website', r.url)
    if (!target.ok) {
      const message = target.reason === 'Invalid URL' ? 'Enter a full link starting with https://' : target.reason
      return { ok: false, field, message }
    }
    if (seen.has(target.href)) return { ok: false, field, message: 'You already added this link' }
    seen.add(target.href)
    if (r.label.length > LINK_LABEL_MAX) {
      return { ok: false, field, message: `Keep link names under ${LINK_LABEL_MAX} characters` }
    }
    value.push({ label: r.label || siteName(new URL(target.href).hostname), url: target.href })
  }
  return { ok: true, value }
}
