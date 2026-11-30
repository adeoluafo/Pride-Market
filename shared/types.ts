import type { RatingSummary } from './reviews.ts'
import type { PublicLink } from './links.ts'
// Public API contracts shared by the Worker (producer) and the React app (consumer).
// Only fields that are safe to show publicly belong in these types.

export const LISTING_TYPES = ['product', 'service', 'digital', 'event'] as const
export type ListingType = (typeof LISTING_TYPES)[number]

export const PRICE_MODES = ['fixed', 'starting_at', 'range', 'quote', 'free'] as const
export type PriceMode = (typeof PRICE_MODES)[number]

export const AVAILABILITY_STATUSES = ['available', 'limited', 'sold_out', 'by_request'] as const
export type AvailabilityStatus = (typeof AVAILABILITY_STATUSES)[number]

export const CONTACT_TYPES = ['email', 'website', 'instagram', 'other_link'] as const
export type ContactType = (typeof CONTACT_TYPES)[number]

export const REPORT_REASONS = ['prohibited', 'misleading', 'scam', 'offensive', 'not_student', 'other'] as const
export type ReportReason = (typeof REPORT_REASONS)[number]

export interface Category {
  slug: string
  name: string
}

export interface Price {
  mode: PriceMode
  minor: number | null
  maxMinor: number | null
  currency: string
}

export interface BusinessSummary {
  slug: string
  name: string
}

export interface PublicContact {
  type: ContactType
  /** Human-readable destination shown next to the contact button, e.g. "instagram.com". */
  label: string
}

export interface ListingSummary {
  id: string
  title: string
  type: ListingType
  category: Category
  price: Price
  availability: AvailabilityStatus
  imageUrl: string | null
  eventStartsAt: string | null
  business: BusinessSummary
  publishedAt: string
}

export interface ListingImage {
  url: string
  alt: string
}

export interface ListingDetail extends ListingSummary {
  description: string
  fulfillmentNotes: string
  images: ListingImage[]
  eventVenue: string | null
  eventRsvpUrl: string | null
  contact: PublicContact
  /** The seller's extra links; each href is a logged redirect that counts as a contact click. */
  sellerLinks: PublicLink[]
  /** The seller's average stars and review count. */
  sellerRating: RatingSummary
}

export interface BusinessDetail extends BusinessSummary {
  bio: string
  /** The owner's profile picture, if they added one. */
  avatarUrl: string | null
  contact: PublicContact
  links: PublicLink[]
  listings: ListingSummary[]
  rating: RatingSummary
}

export interface Page<T> {
  items: T[]
  nextCursor: string | null
}

export interface ApiErrorBody {
  error: { code: string; message: string; requestId: string }
}

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  prohibited: 'Prohibited or unsafe item/service',
  misleading: 'Misleading price or description',
  scam: 'Suspected scam or fraud',
  offensive: 'Offensive or inappropriate content',
  not_student: 'Seller may not be a current student',
  other: 'Something else',
}

export const LISTING_TYPE_LABELS: Record<ListingType, string> = {
  product: 'Product',
  service: 'Service',
  digital: 'Digital',
  event: 'Event',
}

export const AVAILABILITY_LABELS: Record<AvailabilityStatus, string> = {
  available: 'Available',
  limited: 'Limited availability',
  sold_out: 'Sold out',
  by_request: 'By request',
}
