import { describe, expect, it } from 'vitest'
import {
  canTransition,
  centsToInput,
  countWords,
  parseBusinessInput,
  parseDollars,
  parseListingInput,
  parseReviewDecision,
  slugify,
} from '../../shared/seller.ts'

const base = {
  title: 'Knotless braids',
  type: 'service',
  categorySlug: 'beauty',
  description: 'Small, medium or large knotless braids. Hair included.',
  priceMode: 'starting_at',
  price: '45',
  priceMax: '',
  availability: 'available',
  fulfillmentNotes: '',
  eventStartsAt: '',
  eventVenue: '',
  eventRsvpUrl: '',
}

describe('parseDollars / centsToInput', () => {
  it.each([
    ['45', 4500],
    ['45.5', 4550],
    ['$1,250.00', 125000],
    ['0', 0],
    [' ', null],
  ])('%s -> %s', (input, cents) => {
    expect(parseDollars(input)).toBe(cents)
  })
  it.each(['abc', '1.234', '-5', '4 5x'])('rejects %s', (input) => {
    expect(Number.isNaN(parseDollars(input))).toBe(true)
  })
  it('round-trips for the form', () => {
    expect(centsToInput(4500)).toBe('45')
    expect(centsToInput(4550)).toBe('45.50')
    expect(centsToInput(null)).toBe('')
  })
})

describe('slugify', () => {
  it('makes stable URL slugs', () => {
    expect(slugify('Crown & Coil Studio')).toBe('crown-and-coil-studio')
    expect(slugify('  Café   Délice!! ')).toBe('cafe-delice')
    expect(slugify('***')).toBe('shop')
  })
})

describe('parseListingInput', () => {
  it('accepts a complete listing and converts price to cents', () => {
    const r = parseListingInput(base, { forPublish: true })
    expect(r.ok && r.value.priceMinor).toBe(4500)
    expect(r.ok && r.value.priceMaxMinor).toBeNull()
    expect(r.ok && r.value.eventStartsAt).toBeNull()
  })

  it('lets drafts have a short description but not published listings', () => {
    const short = { ...base, description: 'tbd' }
    expect(parseListingInput(short, { forPublish: false }).ok).toBe(true)
    const pub = parseListingInput(short, { forPublish: true })
    expect(!pub.ok && pub.field).toBe('description')
  })

  it('requires a valid range', () => {
    const r = parseListingInput({ ...base, priceMode: 'range', price: '40', priceMax: '30' }, { forPublish: false })
    expect(!r.ok && r.field).toBe('priceMax')
    const ok = parseListingInput({ ...base, priceMode: 'range', price: '30', priceMax: '40' }, { forPublish: false })
    expect(ok.ok && ok.value.priceMaxMinor).toBe(4000)
  })

  it('ignores price for quote/free', () => {
    const r = parseListingInput({ ...base, priceMode: 'quote', price: '99' }, { forPublish: false })
    expect(r.ok && r.value.priceMinor).toBeNull()
  })

  it('requires event date, and venue to publish', () => {
    const ev = { ...base, type: 'event', priceMode: 'free' }
    const noDate = parseListingInput(ev, { forPublish: false })
    expect(!noDate.ok && noDate.field).toBe('eventStartsAt')
    const noVenue = parseListingInput({ ...ev, eventStartsAt: '2026-12-05T23:00:00Z' }, { forPublish: true })
    expect(!noVenue.ok && noVenue.field).toBe('eventVenue')
    const ok = parseListingInput(
      { ...ev, eventStartsAt: '2026-12-05T23:00:00Z', eventVenue: 'Quad', eventRsvpUrl: 'https://example.com/rsvp' },
      { forPublish: true },
    )
    expect(ok.ok && ok.value.eventStartsAt).toBe('2026-12-05T23:00:00.000Z')
  })

  it('drops event fields from non-event listings', () => {
    const r = parseListingInput({ ...base, eventVenue: 'Somewhere' }, { forPublish: false })
    expect(r.ok && r.value.eventVenue).toBeNull()
  })

  it.each([
    [{ title: 'ab' }, 'title'],
    [{ type: 'car' }, 'type'],
    [{ categorySlug: '' }, 'categorySlug'],
    [{ price: '' }, 'price'],
    [{ price: '20000' }, 'price'],
    [{ availability: 'maybe' }, 'availability'],
    [{ type: 'event', eventStartsAt: '2026-12-05T23:00:00Z', eventRsvpUrl: 'javascript:alert(1)' }, 'eventRsvpUrl'],
  ])('rejects %o', (patch, field) => {
    const r = parseListingInput({ ...base, ...patch }, { forPublish: false })
    expect(!r.ok && r.field).toBe(field)
  })
})

describe('parseBusinessInput', () => {
  it('accepts an Instagram storefront', () => {
    const r = parseBusinessInput({
      name: '  Golden  Hour ',
      bio: 'Portraits',
      contactType: 'instagram',
      contactValue: 'https://instagram.com/goldenhour',
    })
    expect(r.ok && r.value.name).toBe('Golden Hour')
  })
  it.each([
    [{ name: 'A' }, 'name'],
    [{ contactType: 'phone' }, 'contactType'],
    [{ contactType: 'instagram', contactValue: 'https://evil.example.com' }, 'contactValue'],
    [{ contactType: 'website', contactValue: 'http://insecure.example.com' }, 'contactValue'],
  ])('rejects %o', (patch, field) => {
    const r = parseBusinessInput({
      name: 'Shop',
      bio: '',
      contactType: 'email',
      contactValue: 'shop@example.com',
      ...patch,
    })
    expect(!r.ok && r.field).toBe(field)
  })
})

describe('listing status transitions', () => {
  it('follows the plan state machine for sellers', () => {
    expect(canTransition('draft', 'published')).toBe(true)
    expect(canTransition('published', 'draft')).toBe(true)
    expect(canTransition('published', 'archived')).toBe(true)
    expect(canTransition('archived', 'draft')).toBe(true)
    expect(canTransition('archived', 'published')).toBe(false)
    expect(canTransition('suspended', 'published')).toBe(false)
    expect(canTransition('suspended', 'draft')).toBe(false)
  })
})

describe('parseReviewDecision', () => {
  it('requires a reason to reject', () => {
    expect(parseReviewDecision({ decision: 'approve' }).ok).toBe(true)
    expect(parseReviewDecision({ decision: 'reject' }).ok).toBe(false)
    expect(parseReviewDecision({ decision: 'reject', note: 'Not a current student' }).ok).toBe(true)
    expect(parseReviewDecision({ decision: 'maybe' }).ok).toBe(false)
  })
})

describe('business bio word limit', () => {
  const base = { name: 'Rae Lashes', contactType: 'instagram', contactValue: 'https://instagram.com/raelashes', links: [] }
  it('counts words, ignoring extra spaces and line breaks', () => {
    expect(countWords('')).toBe(0)
    expect(countWords('   ')).toBe(0)
    expect(countWords(' Lash sets\n near   campus ')).toBe(4)
  })
  it('allows 25 words and refuses 26', () => {
    const words = (n: number) => Array.from({ length: n }, (_, i) => `w${i}`).join(' ')
    expect(parseBusinessInput({ ...base, bio: words(25) }).ok).toBe(true)
    const r = parseBusinessInput({ ...base, bio: words(26) })
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.field).toBe('bio')
      expect(r.message).toContain('25 words')
    }
  })
})
