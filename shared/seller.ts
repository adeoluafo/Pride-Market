// Contracts + validation for the seller dashboard and admin review screens.
// Used by the Worker (authoritative checks) and the React forms (instant feedback).

import { resolveContactTarget } from './contact.ts'
import { parseLinks, type BusinessLinkInput } from './links.ts'
import type { ParseResult } from './query.ts'
import {
  AVAILABILITY_STATUSES,
  CONTACT_TYPES,
  LISTING_TYPES,
  PRICE_MODES,
  type AvailabilityStatus,
  type ContactType,
  type ListingType,
  type PriceMode,
} from './types.ts'
import type { StudentStatus } from './auth.ts'

// ---------- Limits ----------
export const BUSINESS_NAME_MIN = 2
export const BUSINESS_NAME_MAX = 60
export const BUSINESS_BIO_MAX = 500
/** Bios are kept short and scannable: at most this many words. */
export const BUSINESS_BIO_MAX_WORDS = 25

export function countWords(text: string): number {
  const t = text.trim()
  return t ? t.split(/\s+/).length : 0
}
export const TITLE_MIN = 3
export const TITLE_MAX = 120
export const DESCRIPTION_MAX = 2000
export const DESCRIPTION_MIN_TO_PUBLISH = 20
export const NOTES_MAX = 500
export const VENUE_MAX = 120
export const MAX_PRICE_DOLLARS = 10_000
export const MAX_ACTIVE_LISTINGS = 50
export const REVIEW_NOTE_MAX = 500

// ---------- Shapes ----------
export type ListingStatus = 'draft' | 'pending_review' | 'published' | 'suspended' | 'archived'
export type BusinessStatus = 'pending_review' | 'published' | 'suspended'

export interface SellerBusiness {
  id: string
  slug: string
  name: string
  bio: string
  contactType: ContactType
  contactValue: string
  status: BusinessStatus
  /** Extra links shown under the main contact button (TikTok, booking page…). */
  links: BusinessLinkInput[]
}

export interface SellerListing {
  id: string
  title: string
  type: ListingType
  categorySlug: string
  categoryName: string
  description: string
  priceMode: PriceMode
  priceMinor: number | null
  priceMaxMinor: number | null
  currency: string
  availability: AvailabilityStatus
  fulfillmentNotes: string
  eventStartsAt: string | null
  eventVenue: string | null
  eventRsvpUrl: string | null
  status: ListingStatus
  views: number
  contactClicks: number
  updatedAt: string
  publishedAt: string | null
  /** First photo (the cover), or null if the listing has no photos yet. */
  coverUrl: string | null
}

export interface SellerStats {
  activeListings: number
  views: number
  contactClicks: number
  contactClicks30d: number
}

export interface ReviewUser {
  id: string
  email: string
  fullName: string
  studentStatus: StudentStatus
  createdAt: string
  emailVerifiedAt: string | null
  reviewedAt: string | null
  reviewNote: string | null
}

export interface BusinessInput {
  name: string
  bio: string
  contactType: ContactType
  contactValue: string
  links: BusinessLinkInput[]
}

export interface ListingInput {
  title: string
  type: ListingType
  categorySlug: string
  description: string
  priceMode: PriceMode
  priceMinor: number | null
  priceMaxMinor: number | null
  availability: AvailabilityStatus
  fulfillmentNotes: string
  eventStartsAt: string | null
  eventVenue: string | null
  eventRsvpUrl: string | null
}

/** Status changes a seller may request, keyed by current status. */
export const SELLER_TRANSITIONS: Record<ListingStatus, ListingStatus[]> = {
  draft: ['published', 'archived'],
  pending_review: ['draft', 'archived'],
  published: ['draft', 'archived'],
  archived: ['draft'],
  suspended: [], // only an administrator can lift a suspension
}

export function canTransition(from: ListingStatus, to: ListingStatus): boolean {
  return SELLER_TRANSITIONS[from].includes(to)
}

// ---------- Helpers ----------
type R<T> = ParseResult<T>
const fail = <T>(field: string, message: string): R<T> => ({ ok: false, field, message })

function str(v: unknown): string {
  return typeof v === 'string' ? v.trim() : ''
}

function oneOf<T extends string>(allowed: readonly T[], v: unknown): T | null {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : null
}

/** "45", "45.5", "$1,250.00" → cents. Returns null for blank, NaN for invalid. */
export function parseDollars(raw: unknown): number | null {
  if (typeof raw === 'number') return Number.isFinite(raw) ? Math.round(raw * 100) : Number.NaN
  const s = str(raw).replace(/[$,\s]/g, '')
  if (s === '') return null
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return Number.NaN
  return Math.round(Number(s) * 100)
}

export function centsToInput(minor: number | null): string {
  if (minor == null) return ''
  return minor % 100 === 0 ? String(minor / 100) : (minor / 100).toFixed(2)
}

export function slugify(name: string): string {
  return (
    name
      .normalize('NFKD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50)
      .replace(/-+$/g, '') || 'shop'
  )
}

// ---------- Validators ----------
export function parseBusinessInput(body: unknown): R<BusinessInput> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const name = str(b.name).replace(/\s+/g, ' ')
  if (name.length < BUSINESS_NAME_MIN) return fail('name', 'Enter your business name')
  if (name.length > BUSINESS_NAME_MAX) return fail('name', `Name must be ${BUSINESS_NAME_MAX} characters or fewer`)

  const bio = str(b.bio)
  if (bio.length > BUSINESS_BIO_MAX) return fail('bio', `Bio must be ${BUSINESS_BIO_MAX} characters or fewer`)
  const words = countWords(bio)
  if (words > BUSINESS_BIO_MAX_WORDS) {
    return fail('bio', `Keep your bio to ${BUSINESS_BIO_MAX_WORDS} words or fewer (it has ${words})`)
  }

  const contactType = oneOf(CONTACT_TYPES, b.contactType)
  if (!contactType) return fail('contactType', 'Choose how customers should contact you')

  const contactValue = str(b.contactValue)
  if (!contactValue) return fail('contactValue', 'Enter your contact email or link')
  const target = resolveContactTarget(contactType, contactValue)
  if (!target.ok) return fail('contactValue', target.reason)

  const links = parseLinks(b.links)
  if (!links.ok) return fail(links.field, links.message)

  return { ok: true, value: { name, bio, contactType, contactValue, links: links.value } }
}

/**
 * Validates listing content. `forPublish` applies the stricter "every published listing
 * must be meaningful" rules from the plan; drafts may be saved incomplete-but-valid.
 */
export function parseListingInput(body: unknown, opts: { forPublish: boolean }): R<ListingInput> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>

  const title = str(b.title).replace(/\s+/g, ' ')
  if (title.length < TITLE_MIN) return fail('title', `Title must be at least ${TITLE_MIN} characters`)
  if (title.length > TITLE_MAX) return fail('title', `Title must be ${TITLE_MAX} characters or fewer`)

  const type = oneOf(LISTING_TYPES, b.type)
  if (!type) return fail('type', 'Choose a listing type')

  const categorySlug = str(b.categorySlug)
  if (!/^[a-z0-9-]{1,40}$/.test(categorySlug)) return fail('categorySlug', 'Choose a category')

  const description = str(b.description)
  if (description.length > DESCRIPTION_MAX) {
    return fail('description', `Description must be ${DESCRIPTION_MAX} characters or fewer`)
  }
  if (opts.forPublish && description.length < DESCRIPTION_MIN_TO_PUBLISH) {
    return fail('description', `Add a description of at least ${DESCRIPTION_MIN_TO_PUBLISH} characters before publishing`)
  }

  const priceMode = oneOf(PRICE_MODES, b.priceMode)
  if (!priceMode) return fail('priceMode', 'Choose how this is priced')

  let priceMinor: number | null = null
  let priceMaxMinor: number | null = null
  const max = MAX_PRICE_DOLLARS * 100
  if (priceMode === 'fixed' || priceMode === 'starting_at' || priceMode === 'range') {
    priceMinor = parseDollars(b.price)
    if (priceMinor == null) return fail('price', 'Enter a price')
    if (Number.isNaN(priceMinor) || priceMinor < 0 || priceMinor > max) {
      return fail('price', `Enter a price between $0 and $${MAX_PRICE_DOLLARS.toLocaleString('en-US')}`)
    }
  }
  if (priceMode === 'range') {
    priceMaxMinor = parseDollars(b.priceMax)
    if (priceMaxMinor == null) return fail('priceMax', 'Enter the highest price in the range')
    if (Number.isNaN(priceMaxMinor) || priceMaxMinor > max) return fail('priceMax', 'Enter a valid maximum price')
    if (priceMinor != null && priceMaxMinor <= priceMinor) {
      return fail('priceMax', 'The highest price must be more than the lowest')
    }
  }

  const availability = oneOf(AVAILABILITY_STATUSES, b.availability)
  if (!availability) return fail('availability', 'Choose availability')

  const fulfillmentNotes = str(b.fulfillmentNotes)
  if (fulfillmentNotes.length > NOTES_MAX) {
    return fail('fulfillmentNotes', `Notes must be ${NOTES_MAX} characters or fewer`)
  }

  let eventStartsAt: string | null = null
  let eventVenue: string | null = null
  let eventRsvpUrl: string | null = null
  if (type === 'event') {
    const rawStart = str(b.eventStartsAt)
    const ts = Date.parse(rawStart)
    if (!rawStart || Number.isNaN(ts)) return fail('eventStartsAt', 'Enter the event date and time')
    const year = new Date(ts).getUTCFullYear()
    if (year < 2020 || year > 2100) return fail('eventStartsAt', 'Enter a realistic event date')
    eventStartsAt = new Date(ts).toISOString()

    eventVenue = str(b.eventVenue) || null
    if (eventVenue && eventVenue.length > VENUE_MAX) {
      return fail('eventVenue', `Venue must be ${VENUE_MAX} characters or fewer`)
    }
    if (opts.forPublish && !eventVenue) return fail('eventVenue', 'Add where the event takes place')

    const rsvp = str(b.eventRsvpUrl)
    if (rsvp) {
      const target = resolveContactTarget('website', rsvp)
      if (!target.ok) return fail('eventRsvpUrl', target.reason)
      eventRsvpUrl = target.href
    }
  }

  return {
    ok: true,
    value: {
      title,
      type,
      categorySlug,
      description,
      priceMode,
      priceMinor,
      priceMaxMinor,
      availability,
      fulfillmentNotes,
      eventStartsAt,
      eventVenue,
      eventRsvpUrl,
    },
  }
}

export function parseReviewDecision(body: unknown): R<{ decision: 'approve' | 'reject'; note: string | null }> {
  const b = (typeof body === 'object' && body !== null ? body : {}) as Record<string, unknown>
  const decision = b.decision === 'approve' || b.decision === 'reject' ? b.decision : null
  if (!decision) return fail('decision', 'Choose approve or reject')
  const note = str(b.note) || null
  if (note && note.length > REVIEW_NOTE_MAX) return fail('note', `Note must be ${REVIEW_NOTE_MAX} characters or fewer`)
  if (decision === 'reject' && !note) return fail('note', 'Give the student a short reason so they can appeal or fix it')
  return { ok: true, value: { decision, note } }
}
