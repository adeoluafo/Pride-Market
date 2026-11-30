import { describe, expect, it } from 'vitest'
import { ALT_TEXT_MAX, imageUrl, parseAltText, sniffImageType } from '../../shared/images.ts'

const bytes = (...xs: number[]) => new Uint8Array(xs)
const ascii = (s: string) => new Uint8Array([...s].map((c) => c.charCodeAt(0)))

describe('sniffImageType', () => {
  it('recognises JPEG, PNG and WebP by their first bytes', () => {
    expect(sniffImageType(bytes(0xff, 0xd8, 0xff, 0xe0, 0, 0))).toBe('image/jpeg')
    expect(sniffImageType(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('image/png')
    const webp = new Uint8Array(16)
    webp.set(ascii('RIFF'), 0)
    webp.set(ascii('WEBP'), 8)
    expect(sniffImageType(webp)).toBe('image/webp')
  })

  it('rejects anything else, whatever it claims to be', () => {
    expect(sniffImageType(ascii('<html><script>alert(1)</script>'))).toBeNull()
    expect(sniffImageType(ascii('GIF89a......'))).toBeNull()
    expect(sniffImageType(ascii('%PDF-1.7'))).toBeNull()
    expect(sniffImageType(ascii('RIFF....WAVE'))).toBeNull()
    expect(sniffImageType(bytes())).toBeNull()
    expect(sniffImageType(bytes(0xff, 0xd8))).toBeNull()
  })
})

describe('parseAltText', () => {
  it('trims and collapses whitespace', () => {
    expect(parseAltText('  Black hoodie,\n front view ')).toEqual({ ok: true, value: 'Black hoodie, front view' })
  })
  it('allows empty', () => {
    expect(parseAltText(undefined)).toEqual({ ok: true, value: '' })
    expect(parseAltText('')).toEqual({ ok: true, value: '' })
  })
  it('rejects non-text and overly long text', () => {
    expect(parseAltText(42).ok).toBe(false)
    expect(parseAltText('x'.repeat(ALT_TEXT_MAX + 1)).ok).toBe(false)
  })
})

describe('imageUrl', () => {
  it('builds an API path and encodes the id', () => {
    expect(imageUrl('img_abc')).toBe('/api/v1/images/img_abc')
    expect(imageUrl('a/b')).toBe('/api/v1/images/a%2Fb')
  })
})
