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

/** At most this many words from a search are used (keeps the SQL query small). */
export const MAX_SEARCH_TERMS = 6
/** At most this many spellings are tried per word (D1 allows 100 bound values per query). */
export const MAX_ALTERNATIVES = 8

/**
 * Everyday words shoppers type → words that actually appear in listings or category names.
 * A search for the key also matches any of these. Add to this list when a search comes up empty
 * for something that should have results. Keys are lowercase and singular.
 *
 * Only list a category name (fashion, beauty, food, services, digital, events) when the word means
 * the whole category: "clothes" = Fashion. A narrower word like "dessert" must not list "food",
 * or every Food listing (wings, plates…) would match a dessert search.
 */
export const SEARCH_SYNONYMS: Record<string, string[]> = {
  // Fashion
  clothes: ['fashion', 'clothing', 'shirt', 'tee', 'hoodie', 'apparel'],
  clothing: ['fashion', 'clothes', 'shirt', 'tee', 'hoodie', 'apparel'],
  apparel: ['fashion', 'clothing', 'clothes', 'shirt', 'tee', 'hoodie'],
  outfit: ['fashion', 'clothing', 'apparel'],
  shirt: ['tee', 't-shirt'],
  merch: ['tee', 'hoodie', 'custom'],
  // Beauty
  hair: ['braid', 'twist', 'locs', 'wig', 'barber', 'haircut'],
  hairstyle: ['hair', 'braid', 'twist', 'locs', 'wig'],
  makeup: ['lashes', 'glam'],
  nail: ['manicure', 'pedicure'],
  // Food
  // Avoid short synonyms that hide inside other words: "plate" would match "template".
  meal: ['food', 'lunch', 'dinner'],
  snack: ['treat', 'chips', 'dessert', 'pudding', 'cookie'],
  dessert: ['pudding', 'cake', 'cookie', 'treat', 'sweet'],
  // Services
  service: ['services'],
  tutor: ['tutoring', 'lesson'],
  photo: ['photography', 'portrait', 'headshot', 'photoshoot'],
  photographer: ['photography', 'portrait', 'headshot', 'photoshoot'],
  // Digital
  template: ['download'],
  resume: ['cv'],
  // Events
  event: ['events'],
  party: ['pop-up', 'event'],
}

/** "hoodies" → "hoodie", "braids" → "braid". Leaves "dress", "class" and short words alone. */
function singular(word: string): string {
  return word.length > 3 && word.endsWith('s') && !word.endsWith('ss') ? word.slice(0, -1) : word
}

/**
 * Splits a search into words: "  Fashion   hoodie " → ["fashion", "hoodie"].
 * Each word is matched separately, so the words don't have to appear side by side.
 */
export function searchTerms(query: string): string[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  return [...new Set(words)].slice(0, MAX_SEARCH_TERMS)
}

/** Partly typed words this long or longer also pick up synonyms: "clot" → clothes. */
export const MIN_PREFIX_LENGTH = 3

/**
 * Every spelling to try for one search word: the word itself, its singular form, and synonyms.
 * "clothes" → ["clothes", "clothe", "fashion", "clothing", "shirt", "tee", "hoodie", "apparel"]
 * Works on half-typed words too: "clot" → ["clot", "clothes", "fashion", "clothing", …]
 */
export function expandTerm(word: string): string[] {
  const one = singular(word)
  // Synonym-list words that match exactly or that start with what's been typed so far.
  // Object.keys only lists our own entries, so words like "constructor" can't hit built-in properties.
  const keys = Object.keys(SEARCH_SYNONYMS).filter(
    (k) => k === word || k === one || (word.length >= MIN_PREFIX_LENGTH && k.startsWith(word)),
  )
  const all = [word, one, ...keys.flatMap((k) => [k, ...SEARCH_SYNONYMS[k]])]
  return [...new Set(all)].slice(0, MAX_ALTERNATIVES)
}

/** Escapes LIKE wildcards so user input is matched literally (used with ESCAPE '\'). */
export function escapeLike(input: string): string {
  return input.replace(/[\\%_]/g, (c) => `\\${c}`)
}
