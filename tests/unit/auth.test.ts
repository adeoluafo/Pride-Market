import { describe, expect, it } from 'vitest'
import {
  isInstitutionalEmail,
  parseAllowedDomains,
  validateCode,
  validateEmail,
  validateFullName,
  validatePassword,
} from '../../shared/auth.ts'

const domains = parseAllowedDomains('lincoln.edu, @Example.edu')

describe('parseAllowedDomains', () => {
  it('normalizes the configured list', () => {
    expect(domains).toEqual(['lincoln.edu', 'example.edu'])
    expect(parseAllowedDomains(undefined)).toEqual([])
  })
})

describe('validateEmail', () => {
  it('accepts and lowercases institutional emails', () => {
    expect(validateEmail('  Jane.Doe@Lincoln.EDU ', domains)).toEqual({ ok: true, value: 'jane.doe@lincoln.edu' })
  })

  it('accepts subdomains of an allowed domain', () => {
    expect(isInstitutionalEmail('a@students.lincoln.edu', domains)).toBe(true)
  })

  it.each(['someone@gmail.com', 'a@notlincoln.edu', 'a@lincoln.edu.evil.com', 'not-an-email', ''])(
    'rejects %s',
    (email) => {
      expect(validateEmail(email, domains).ok).toBe(false)
    },
  )
})

describe('validatePassword', () => {
  it('accepts a reasonable passphrase', () => {
    expect(validatePassword('purple lions run fast').ok).toBe(true)
  })

  it.each([
    ['short', undefined],
    ['aaaaaaaaaaaa', undefined],
    ['x'.repeat(129), undefined],
    ['janedoe2026!!', 'janedoe@lincoln.edu'],
  ])('rejects %s', (pw, email) => {
    expect(validatePassword(pw, email).ok).toBe(false)
  })
})

describe('validateFullName / validateCode', () => {
  it('collapses whitespace in names', () => {
    expect(validateFullName('  Ada   Lovelace ')).toEqual({ ok: true, value: 'Ada Lovelace' })
    expect(validateFullName('A').ok).toBe(false)
  })

  it('accepts 6-digit codes with spaces or dashes', () => {
    expect(validateCode('123 456')).toEqual({ ok: true, value: '123456' })
    expect(validateCode('123-456')).toEqual({ ok: true, value: '123456' })
    expect(validateCode('12345').ok).toBe(false)
    expect(validateCode('abcdef').ok).toBe(false)
  })
})
