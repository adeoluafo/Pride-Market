import type {
  ApiErrorBody,
  BusinessDetail,
  Category,
  ListingDetail,
  ListingSummary,
  Page,
  ReportReason,
} from '../../shared/types'
import type { SessionUser, StudentStatus } from '../../shared/auth'
import type {
  BusinessInput,
  ListingStatus,
  ReviewUser,
  SellerBusiness,
  SellerListing,
  SellerStats,
} from '../../shared/seller'
import type { AvailabilityStatus, ListingType, PriceMode } from '../../shared/types'
import type { SellerImage } from '../../shared/images'
import type { RatingSummary, ReviewReportReason, ReviewsResponse } from '../../shared/reviews'
import type { NotificationsResponse } from '../../shared/notifications'

export class ApiRequestError extends Error {
  readonly status: number
  readonly code: string
  readonly field?: string

  constructor(status: number, code: string, message: string, field?: string) {
    super(message)
    this.status = status
    this.code = code
    this.field = field
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api/v1${path}`, {
      ...init,
      headers: { accept: 'application/json', ...init?.headers },
    })
  } catch {
    throw new ApiRequestError(0, 'NETWORK', 'Could not reach Pride Market. Check your connection and try again.')
  }
  if (!res.ok) {
    let body: Partial<ApiErrorBody> & { error?: { field?: string } } = {}
    try {
      body = await res.json()
    } catch {
      /* non-JSON error */
    }
    throw new ApiRequestError(
      res.status,
      body.error?.code ?? 'UNKNOWN',
      body.error?.message ?? 'Something went wrong. Please try again.',
      body.error?.field,
    )
  }
  return (await res.json()) as T
}

function post<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/** Returned when the next step is entering an emailed code. `devCode` only appears in local dev. */
export interface VerifyStep {
  next: 'verify'
  email: string
  devCode?: string
  /** Sign-in only: a still-valid code was sent less than a minute ago, so no new one was issued. */
  codeRecentlySent?: boolean
}

export const authApi = {
  me: () => request<{ user: SessionUser | null }>('/auth/me').then((r) => r.user),
  signup: (b: { fullName: string; email: string; password: string; acceptGuidelines: boolean; wantsToSell: boolean }) =>
    post<VerifyStep>('/auth/signup', b),
  /** Ask to sell: puts a signed-in student in the admin approval queue. */
  requestToSell: () => post<{ user: SessionUser }>('/me/seller-request', {}).then((r) => r.user),
  uploadAvatar: (photo: Blob) =>
    request<{ user: SessionUser }>('/me/avatar', { method: 'POST', headers: { 'content-type': photo.type }, body: photo }).then(
      (r) => r.user,
    ),
  removeAvatar: () => request<{ user: SessionUser }>('/me/avatar', { method: 'DELETE' }).then((r) => r.user),
  verify: (b: { email: string; code: string }) => post<{ user: SessionUser }>('/auth/verify', b),
  resend: (email: string) => post<{ ok: true; devCode?: string }>('/auth/resend', { email }),
  login: (b: { email: string; password: string }) => post<{ user: SessionUser } | VerifyStep>('/auth/login', b),
  logout: () => post<{ ok: true }>('/auth/logout', {}),
  /** Emails a reset code if the account exists (same answer either way). `devCode` only in local dev. */
  forgot: (email: string) => post<{ ok: true; devCode?: string }>('/auth/forgot', { email }),
  reset: (b: { email: string; code: string; password: string }) => post<{ user: SessionUser }>('/auth/reset', b),
}

function patch<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'PATCH',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  })
}

/** Form values as typed by the seller; the server parses dollars into cents. */
export interface ListingForm {
  title: string
  type: ListingType
  categorySlug: string
  description: string
  priceMode: PriceMode
  price: string
  priceMax: string
  availability: AvailabilityStatus
  fulfillmentNotes: string
  eventStartsAt: string
  eventVenue: string
  eventRsvpUrl: string
}

export const sellerApi = {
  business: () => request<{ business: SellerBusiness | null }>('/me/business').then((r) => r.business),
  createBusiness: (b: BusinessInput) => post<{ business: SellerBusiness }>('/businesses', b).then((r) => r.business),
  updateBusiness: (id: string, b: BusinessInput) =>
    patch<{ business: SellerBusiness }>(`/businesses/${encodeURIComponent(id)}`, b).then((r) => r.business),
  listings: () => request<{ items: SellerListing[]; stats: SellerStats }>('/me/listings'),
  /** One of my listings plus its photos, for the editor. */
  listing: (id: string) => request<{ listing: SellerListing; images: SellerImage[] }>(`/me/listings/${encodeURIComponent(id)}`),
  createListing: (f: ListingForm & { publish: boolean }) =>
    post<{ listing: SellerListing }>('/listings', f).then((r) => r.listing),
  updateListing: (id: string, f: Partial<ListingForm> & { status?: ListingStatus }) =>
    patch<{ listing: SellerListing }>(`/listings/${encodeURIComponent(id)}`, f).then((r) => r.listing),
}

/** Listing photos. Each call returns the listing's full, ordered photo list. */
export const imageApi = {
  upload: (listingId: string, photo: Blob, alt: string) =>
    request<{ images: SellerImage[] }>(
      `/listings/${encodeURIComponent(listingId)}/images?${new URLSearchParams({ alt })}`,
      { method: 'POST', headers: { 'content-type': photo.type }, body: photo },
    ).then((r) => r.images),
  setAlt: (listingId: string, imageId: string, alt: string) =>
    patch<{ images: SellerImage[] }>(
      `/listings/${encodeURIComponent(listingId)}/images/${encodeURIComponent(imageId)}`,
      { alt },
    ).then((r) => r.images),
  remove: (listingId: string, imageId: string) =>
    request<{ images: SellerImage[] }>(
      `/listings/${encodeURIComponent(listingId)}/images/${encodeURIComponent(imageId)}`,
      { method: 'DELETE' },
    ).then((r) => r.images),
  reorder: (listingId: string, order: string[]) =>
    post<{ images: SellerImage[] }>(`/listings/${encodeURIComponent(listingId)}/images/reorder`, { order }).then(
      (r) => r.images,
    ),
}

export const notificationApi = {
  list: () => request<NotificationsResponse>('/me/notifications'),
  /** No ids = mark everything read. */
  markRead: (ids?: string[]) => post<{ ok: true }>('/me/notifications/read', ids ? { ids } : {}),
}

export const pushApi = {
  key: () => request<{ key: string }>('/push/key'),
  save: (sub: PushSubscriptionJSON) => post<{ ok: true }>('/me/push', sub),
  remove: (endpoint: string) => post<{ ok: true }>('/me/push/remove', { endpoint }),
}

export const adminApi = {
  users: (status: StudentStatus) =>
    request<{ items: ReviewUser[]; counts: Record<string, number> }>(`/admin/users?status=${status}`),
  review: (id: string, decision: 'approve' | 'reject', note: string) =>
    post<{ ok: true }>(`/admin/users/${encodeURIComponent(id)}/review`, { decision, note }),
  reportedReviews: () => request<{ items: ReportedReview[] }>('/admin/review-reports').then((r) => r.items),
  moderateReview: (id: string, action: 'hide' | 'keep') =>
    post<{ ok: true }>(`/admin/reviews/${encodeURIComponent(id)}/moderate`, { action }),
}

export interface BusinessCard {
  slug: string
  name: string
  bio: string
  avatarUrl: string | null
  listingCount: number
  rating: RatingSummary
}

/** Seller ratings and reviews. */
export const reviewApi = {
  list: (slug: string) => request<ReviewsResponse>(`/businesses/${encodeURIComponent(slug)}/reviews`),
  save: (slug: string, b: { rating: number; body: string }) =>
    post<{ ok: true }>(`/businesses/${encodeURIComponent(slug)}/reviews`, b),
  remove: (slug: string) =>
    request<{ ok: true }>(`/businesses/${encodeURIComponent(slug)}/reviews`, { method: 'DELETE' }),
  reply: (id: string, reply: string) => post<{ ok: true }>(`/reviews/${encodeURIComponent(id)}/reply`, { reply }),
  report: (id: string, b: { reason: ReviewReportReason; details: string; website: string }) =>
    post<{ ok: true }>(`/reviews/${encodeURIComponent(id)}/report`, b),
}

export interface ReportedReview {
  id: string
  rating: number
  body: string
  authorName: string
  authorEmail: string
  business: { name: string; slug: string }
  status: 'visible' | 'hidden'
  reports: { reason: string; details: string; createdAt: string }[]
}

export const api = {
  categories: () => request<{ items: Category[] }>('/categories').then((r) => r.items),
  listings: (params: URLSearchParams) => request<Page<ListingSummary>>(`/listings?${params}`),
  listing: (id: string) => request<ListingDetail>(`/listings/${encodeURIComponent(id)}`),
  businesses: () => request<{ items: BusinessCard[] }>('/businesses').then((r) => r.items),
  business: (slug: string) => request<BusinessDetail>(`/businesses/${encodeURIComponent(slug)}`),
  report: (body: {
    listingId: string
    reason: ReportReason
    details: string
    reporterContact: string
    website: string
  }) =>
    request<{ ok: true }>('/reports', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
}

/** Href for the logged, validated contact redirect (opens seller's chosen destination). */
export function contactHref(listingId: string): string {
  return `/api/v1/listings/${encodeURIComponent(listingId)}/contact`
}
