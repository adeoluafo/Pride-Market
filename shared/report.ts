import { REPORT_REASONS, type ReportReason } from './types.ts'
import type { ParseResult } from './query.ts'

export interface ReportInput {
  listingId: string
  reason: ReportReason
  details: string
  reporterContact: string | null
}

export const MAX_REPORT_DETAILS = 1000

/** Validates the public POST /api/v1/reports body. */
export function parseReportInput(body: unknown): ParseResult<ReportInput> {
  if (typeof body !== 'object' || body === null) {
    return { ok: false, field: 'body', message: 'Expected a JSON object' }
  }
  const b = body as Record<string, unknown>

  if (typeof b.listingId !== 'string' || !/^[\w-]{1,64}$/.test(b.listingId)) {
    return { ok: false, field: 'listingId', message: 'Invalid listing' }
  }
  if (typeof b.reason !== 'string' || !(REPORT_REASONS as readonly string[]).includes(b.reason)) {
    return { ok: false, field: 'reason', message: 'Choose a reason for the report' }
  }

  const details = typeof b.details === 'string' ? b.details.trim() : ''
  if (details.length > MAX_REPORT_DETAILS) {
    return { ok: false, field: 'details', message: `Details must be ${MAX_REPORT_DETAILS} characters or fewer` }
  }
  if (b.reason === 'other' && details.length < 10) {
    return { ok: false, field: 'details', message: 'Please describe the problem (at least 10 characters)' }
  }

  let reporterContact: string | null = null
  if (typeof b.reporterContact === 'string' && b.reporterContact.trim() !== '') {
    reporterContact = b.reporterContact.trim()
    if (reporterContact.length > 200) {
      return { ok: false, field: 'reporterContact', message: 'Contact must be 200 characters or fewer' }
    }
  }

  return { ok: true, value: { listingId: b.listingId, reason: b.reason as ReportReason, details, reporterContact } }
}
