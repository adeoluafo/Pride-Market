import type { ParseResult } from './query.ts'

export const PASSWORD_MIN = 10
export const PASSWORD_MAX = 128
export const NAME_MAX = 80
export const CODE_LENGTH = 6

export type StudentStatus = 'unverified' | 'pending_review' | 'approved' | 'rejected'

/** What the browser is allowed to know about the signed-in user. */
export interface SessionUser {
  email: string
  fullName: string
  role: 'student' | 'admin'
  studentStatus: StudentStatus
  /** Admin's note to the student (e.g. rejection reason). */
  reviewNote: string | null
  /** Asked to sell (at sign-up or later). Only these students are in the admin approval queue. */
  sellerRequested: boolean
  /** Profile picture URL, or null to show the initial instead. */
  avatarUrl: string | null
}

const EMAIL_RE = /^[a-z0-9._%+-]+@([a-z0-9-]+\.)+[a-z]{2,}$/

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

export function parseAllowedDomains(raw: string | undefined): string[] {
  return (raw ?? '')
    .split(',')
    .map((d) => d.trim().toLowerCase().replace(/^@/, ''))
    .filter(Boolean)
}

/** True if the email's domain is an allowed institutional domain (or a subdomain of one). */
export function isInstitutionalEmail(email: string, allowedDomains: string[]): boolean {
  const domain = email.split('@')[1] ?? ''
  return allowedDomains.some((d) => domain === d || domain.endsWith(`.${d}`))
}

export function validateEmail(raw: unknown, allowedDomains: string[]): ParseResult<string> {
  if (typeof raw !== 'string' || raw.trim() === '') {
    return { ok: false, field: 'email', message: 'Enter your university email address' }
  }
  const email = normalizeEmail(raw)
  if (email.length > 254 || !EMAIL_RE.test(email)) {
    return { ok: false, field: 'email', message: 'Enter a valid email address' }
  }
  if (allowedDomains.length > 0 && !isInstitutionalEmail(email, allowedDomains)) {
    const list = allowedDomains.map((d) => `@${d}`).join(' or ')
    return { ok: false, field: 'email', message: `Use your university email address (${list})` }
  }
  return { ok: true, value: email }
}

export function validatePassword(raw: unknown, email?: string): ParseResult<string> {
  if (typeof raw !== 'string' || raw.length < PASSWORD_MIN) {
    return { ok: false, field: 'password', message: `Password must be at least ${PASSWORD_MIN} characters` }
  }
  if (raw.length > PASSWORD_MAX) {
    return { ok: false, field: 'password', message: `Password must be ${PASSWORD_MAX} characters or fewer` }
  }
  if (email && raw.toLowerCase().includes(email.split('@')[0]) && email.split('@')[0].length >= 4) {
    return { ok: false, field: 'password', message: 'Password should not contain your email name' }
  }
  if (/^(.)\1+$/.test(raw)) {
    return { ok: false, field: 'password', message: 'Choose a less predictable password' }
  }
  return { ok: true, value: raw }
}

export function validateFullName(raw: unknown): ParseResult<string> {
  const name = typeof raw === 'string' ? raw.trim().replace(/\s+/g, ' ') : ''
  if (name.length < 2) return { ok: false, field: 'fullName', message: 'Enter your name' }
  if (name.length > NAME_MAX) {
    return { ok: false, field: 'fullName', message: `Name must be ${NAME_MAX} characters or fewer` }
  }
  return { ok: true, value: name }
}

export function validateCode(raw: unknown): ParseResult<string> {
  const code = typeof raw === 'string' ? raw.replace(/\s|-/g, '') : ''
  if (!new RegExp(`^\\d{${CODE_LENGTH}}$`).test(code)) {
    return { ok: false, field: 'code', message: `Enter the ${CODE_LENGTH}-digit code from your email` }
  }
  return { ok: true, value: code }
}
