import { describe, expect, it } from 'vitest'
import { MAX_BUSINESS_LINKS, parseLinks, siteName } from '../../shared/links.ts'
import { parseBusinessInput } from '../../shared/seller.ts'

describe('siteName', () => {
  it('names well-known sites', () => {
    expect(siteName('www.tiktok.com')).toBe('TikTok')
    expect(siteName('linktr.ee')).toBe('Linktree')
    expect(siteName('calendly.com')).toBe('Book with Calendly')
    expect(siteName('m.facebook.com')).toBe('Facebook')
  })
  it('falls back to the domain and is not fooled by look-alikes', () => {
    expect(siteName('www.crownandcoil.com')).toBe('crownandcoil.com')
    expect(siteName('tiktok.com.evil.example')).toBe('tiktok.com.evil.example')
  })
})

describe('parseLinks', () => {
  it('accepts https links, fills blank names and skips empty rows', () => {
    const r = parseLinks([
      { label: '', url: 'https://www.tiktok.com/@crownandcoil' },
      { label: '  Book   now ', url: 'https://calendly.com/crown' },
      { label: '', url: '' },
    ])
    expect(r).toEqual({
      ok: true,
      value: [
        { label: 'TikTok', url: 'https://www.tiktok.com/@crownandcoil' },
        { label: 'Book now', url: 'https://calendly.com/crown' },
      ],
    })
  })

  it('treats a missing list as no links', () => {
    expect(parseLinks(undefined)).toEqual({ ok: true, value: [] })
  })

  it.each([
    ['http://insecure.example.com', 'https'],
    ['javascript:alert(1)', 'https'],
    ['not a link', 'https'],
    ['https://user:pass@example.com', 'credentials'],
  ])('rejects %s', (url, msg) => {
    const r = parseLinks([{ label: 'x', url }])
    expect(r.ok).toBe(false)
    if (!r.ok) {
      expect(r.field).toBe('links.0')
      expect(r.message.toLowerCase()).toContain(msg)
    }
  })

  it('points the error at the right row', () => {
    const r = parseLinks([{ label: '', url: 'https://a.example' }, { label: 'Shop', url: '' }])
    expect(!r.ok && r.field).toBe('links.1')
  })

  it('rejects duplicates and too many links', () => {
    expect(parseLinks([{ label: '', url: 'https://a.example/' }, { label: '', url: 'https://a.example' }]).ok).toBe(false)
    const many = Array.from({ length: MAX_BUSINESS_LINKS + 1 }, (_, i) => ({ label: '', url: `https://s${i}.example` }))
    expect(parseLinks(many)).toMatchObject({ ok: false, field: 'links' })
  })
})

describe('parseBusinessInput with links', () => {
  it('includes validated links', () => {
    const r = parseBusinessInput({
      name: 'Crown & Coil',
      bio: '',
      contactType: 'instagram',
      contactValue: 'https://instagram.com/crown',
      links: [{ label: '', url: 'https://linktr.ee/crown' }],
    })
    expect(r.ok && r.value.links).toEqual([{ label: 'Linktree', url: 'https://linktr.ee/crown' }])
  })
})
