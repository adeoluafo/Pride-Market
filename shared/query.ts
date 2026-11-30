import {
  AVAILABILITY_STATUSES,
  LISTING_TYPES,
  PRICE_MODES,
  type AvailabilityStatus,
  type ListingType,
  type PriceMode,
} from './types.ts'

export const DEFAULT_LIMIT = 12
export const MAX_LIMIT = 48
export const MAX_QUERY_LENGTH = 100

export interface ListingQuery {
  query: string | null
  category: string | null
  type: ListingType | null
  priceMode: PriceMode | null
  /** Upper bound in minor units; listings priced at or below this (by their lowest price). */
  maxPriceMinor: number | null
  availability: AvailabilityStatus | null
  business: string | null
  limit: number
  cursor: string | null
}

export type ParseResult<T> = { ok: true; value: T } | { ok: false; field: string; message: string }

function oneOf<T extends string>(allowed: readonly T[], raw: string | null): T | null | undefined {
  if (raw == null || raw === '') return null
  return (allowed as readonly string[]).includes(raw) ? (raw as T) : undefined
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Parses and validates GET /api/v1/listings search params. */
export function parseListingQuery(params: URLSearchParams): ParseResult<ListingQuery> {
  const rawQuery = params.get('query')?.trim() ?? ''
  if (rawQuery.length > MAX_QUERY_LENGTH) {
    return { ok: false, field: 'query', message: `Search must be ${MAX_QUERY_LENGTH} characters or fewer` }
  }

  const category = params.get('category') || null
  if (category != null && !SLUG_RE.test(category)) {
    return { ok: false, field: 'category', message: 'Invalid category' }
  }

  const business = params.get('business') || null
  if (business != null && !SLUG_RE.test(business)) {
    return { ok: false, field: 'business', message: 'Invalid business' }
  }

  const type = oneOf(LISTING_TYPES, params.get('type'))
  if (type === undefined) return { ok: false, field: 'type', message: 'Invalid listing type' }

  const priceMode = oneOf(PRICE_MODES, params.get('priceMode'))
  if (priceMode === undefined) return { ok: false, field: 'priceMode', message: 'Invalid price mode' }

  const availability = oneOf(AVAILABILITY_STATUSES, params.get('availability'))
  if (availability === undefined) {
    return { ok: false, field: 'availability', message: 'Invalid availability' }
  }

  let maxPriceMinor: number | null = null
  const rawMax = params.get('maxPrice')
  if (rawMax) {
    const dollars = Number(rawMax)
    if (!Number.isFinite(dollars) || dollars < 0 || dollars > 100_000) {
      return { ok: false, field: 'maxPrice', message: 'Invalid maximum price' }
    }
    maxPriceMinor = Math.round(dollars * 100)
  }

  let limit = DEFAULT_LIMIT
  const rawLimit = params.get('limit')
  if (rawLimit) {
    const n = Number(rawLimit)
    if (!Number.isInteger(n) || n < 1 || n > MAX_LIMIT) {
      return { ok: false, field: 'limit', message: `Limit must be between 1 and ${MAX_LIMIT}` }
    }
    limit = n
  }

  const cursor = params.get('cursor') || null

  return {
    ok: true,
    value: {
      query: rawQuery || null,
      category,
      type,
      priceMode,
      maxPriceMinor,
      availability,
      business,
      limit,
      cursor,
    },
  }
}

/** Escapes LIKE wildcards so user input is matched literally (used with ESCAPE '\'). */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`)
}
