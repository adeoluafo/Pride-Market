import { describe, expect, it } from 'vitest'
import { resolveContactTarget } from '../../shared/contact.ts'
import { formatPrice } from '../../shared/price.ts'
import { escapeLike, expandTerm, parseListingQuery, searchTerms } from '../../shared/query.ts'
import { parseReportInput } from '../../shared/report.ts'
import type { Price } from '../../shared/types.ts'

const price = (p: Partial<Price>): Price => ({ mode: 'fixed', minor: null, maxMinor: null, currency: 'USD', ...p })

describe('formatPrice', () => {
  it('distinguishes every price mode', () => {
    expect(formatPrice(price({ mode: 'fixed', minor: 6000 }))).toBe('$60')
    expect(formatPrice(price({ mode: 'fixed', minor: 1250 }))).toBe('$12.50')
    expect(formatPrice(price({ mode: 'starting_at', minor: 4500 }))).toBe('From $45')
    expect(formatPrice(price({ mode: 'range', minor: 3500, maxMinor: 6000 }))).toBe('$35 – $60')
    expect(formatPrice(price({ mode: 'quote' }))).toBe('Request a quote')
    expect(formatPrice(price({ mode: 'free' }))).toBe('Free')
  })

  it('falls back to quote when amounts are missing', () => {
    expect(formatPrice(price({ mode: 'fixed', minor: null }))).toBe('Request a quote')
    expect(formatPrice(price({ mode: 'range', minor: 100, maxMinor: null }))).toBe('Request a quote')
  })
})

describe('resolveContactTarget', () => {
  it('accepts https links and shows the hostname', () => {
    expect(resolveContactTarget('website', 'https://www.example.com/shop')).toEqual({
      ok: true,
      href: 'https://www.example.com/shop',
      label: 'example.com',
    })
  })

  it('turns emails into mailto links', () => {
    expect(resolveContactTarget('email', 'seller@example.com')).toEqual({
      ok: true,
      href: 'mailto:seller@example.com',
      label: 'seller@example.com',
    })
  })

  it.each([
    ['website', 'javascript:alert(1)'],
    ['website', 'data:text/html,hi'],
    ['website', 'http://example.com'],
    ['website', 'https://user:pass@example.com'],
    ['website', 'not a url'],
    ['email', 'not-an-email'],
    ['email', 'a@b.com?subject=x'],
    ['instagram', 'https://evil.example.com/instagram.com'],
  ] as const)('rejects %s %s', (type, value) => {
    expect(resolveContactTarget(type, value).ok).toBe(false)
  })

  it('accepts instagram.com subdomains for instagram contacts', () => {
    expect(resolveContactTarget('instagram', 'https://www.instagram.com/someone').ok).toBe(true)
  })
})

describe('parseListingQuery', () => {
  const parse = (qs: string) => parseListingQuery(new URLSearchParams(qs))

  it('parses the plan example query', () => {
    const r = parse('query=braids&category=beauty&type=service&limit=12')
    expect(r).toEqual({
      ok: true,
      value: {
        query: 'braids',
        category: 'beauty',
        type: 'service',
        priceMode: null,
        maxPriceMinor: null,
        availability: null,
        business: null,
        limit: 12,
        cursor: null,
      },
    })
  })

  it('uses defaults for an empty query', () => {
    const r = parse('')
    expect(r.ok && r.value.limit).toBe(12)
    expect(r.ok && r.value.query).toBeNull()
  })

  it('converts maxPrice dollars to cents', () => {
    const r = parse('maxPrice=25.5')
    expect(r.ok && r.value.maxPriceMinor).toBe(2550)
  })

  it.each([
    ['type=car', 'type'],
    ['limit=0', 'limit'],
    ['limit=1000', 'limit'],
    ['limit=abc', 'limit'],
    ['category=Bad Slug', 'category'],
    ['priceMode=cheap', 'priceMode'],
    ['availability=maybe', 'availability'],
    ['maxPrice=-1', 'maxPrice'],
    [`query=${'x'.repeat(101)}`, 'query'],
  ])('rejects %s', (qs, field) => {
    const r = parse(qs)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.field).toBe(field)
  })
})

describe('escapeLike', () => {
  it('escapes LIKE wildcards', () => {
    expect(escapeLike('100%_off\\')).toBe('100\\%\\_off\\\\')
  })
})

describe('searchTerms', () => {
  it('splits on any whitespace, lowercases and drops blanks', () => {
    expect(searchTerms('  Fashion   Hoodie ')).toEqual(['fashion', 'hoodie'])
  })
  it('removes repeated words', () => {
    expect(searchTerms('tee TEE tee')).toEqual(['tee'])
  })
  it('caps the number of words', () => {
    expect(searchTerms('a b c d e f g h')).toHaveLength(6)
  })
})

describe('expandTerm', () => {
  it('adds synonyms for everyday words', () => {
    expect(expandTerm('clothes')).toContain('fashion')
    expect(expandTerm('hair')).toContain('braid')
  })
  it('adds the singular form and looks synonyms up by it', () => {
    expect(expandTerm('hoodies')).toEqual(['hoodies', 'hoodie'])
    expect(expandTerm('photos')).toContain('portrait')
  })
  it('expands half-typed words once they are 3+ letters', () => {
    expect(expandTerm('clot')).toContain('fashion')
    expect(expandTerm('hai')).toContain('braid')
    expect(expandTerm('cl')).toEqual(['cl'])
  })
  it('leaves double-s words alone', () => {
    expect(expandTerm('dress')).toEqual(['dress'])
  })
  it('stays within the per-word cap', () => {
    for (const w of ['clothes', 'clothing', 'hair', 'dessert']) expect(expandTerm(w).length).toBeLessThanOrEqual(8)
  })
})

describe('parseReportInput', () => {
  it('accepts a valid report', () => {
    const r = parseReportInput({ listingId: 'lst_001', reason: 'scam', details: ' fake ', reporterContact: '' })
    expect(r).toEqual({ ok: true, value: { listingId: 'lst_001', reason: 'scam', details: 'fake', reporterContact: null } })
  })

  it('requires details when reason is other', () => {
    const r = parseReportInput({ listingId: 'lst_001', reason: 'other', details: 'short' })
    expect(r.ok).toBe(false)
  })

  it.each([null, 'string', { listingId: 'lst 1', reason: 'scam' }, { listingId: 'lst_1', reason: 'nope' }])(
    'rejects invalid body %#',
    (body) => {
      expect(parseReportInput(body).ok).toBe(false)
    },
  )
})
