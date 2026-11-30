// In-app notifications ("activity"): what happened, shown under the header bell and as a banner.
// The server stores a kind plus a little data; the wording lives here so it's consistent and testable.

export type NotificationKind =
  | 'welcome'
  | 'review_new'
  | 'review_updated'
  | 'review_reply'
  | 'seller_approved'
  | 'seller_rejected'
  | 'contact'
  | 'admin_seller_request'
  | 'admin_review_report'

export interface NotificationData {
  reviewer?: string
  business?: string
  rating?: number
  snippet?: string
  listing?: string
  name?: string
}

export interface AppNotification {
  id: string
  kind: NotificationKind
  title: string
  body: string
  /** In-app path to open when tapped. */
  link: string
  createdAt: string
  read: boolean
}

export interface NotificationsResponse {
  items: AppNotification[]
  unread: number
}

const quote = (s: string | undefined) => (s ? `“${s}”` : '')

/** Shortens free text for a one-line preview. */
export function snippet(text: string, max = 90): string {
  const t = text.replace(/\s+/g, ' ').trim()
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t
}

const stars = (n: number | undefined) => `${n ?? 0}-star`

export function renderNotification(kind: NotificationKind, d: NotificationData, count = 1): { title: string; body: string } {
  switch (kind) {
    case 'welcome':
      return {
        title: 'Welcome to Pride Market',
        body: 'Browse student businesses and leave reviews. Want to sell? Apply any time from your account.',
      }
    case 'review_new':
      return {
        title: `New ${stars(d.rating)} review`,
        body: d.snippet ? `${d.reviewer} on ${d.business}: ${quote(d.snippet)}` : `${d.reviewer} rated ${d.business}.`,
      }
    case 'review_updated':
      return {
        title: `${d.reviewer} updated their review`,
        body: d.snippet ? `Now ${stars(d.rating)} on ${d.business}: ${quote(d.snippet)}` : `Now ${stars(d.rating)} on ${d.business}.`,
      }
    case 'review_reply':
      return {
        title: `${d.business} replied to your review`,
        body: quote(d.snippet),
      }
    case 'seller_approved':
      return {
        title: "You're approved to sell",
        body: 'Set up your storefront and post your first listing.',
      }
    case 'seller_rejected':
      return {
        title: 'Update on your seller application',
        body: "It wasn't approved this time. Open your account to see why.",
      }
    case 'contact':
      return count > 1
        ? { title: `${count} students want to reach you`, body: `They tapped Contact on ${quote(d.listing)}.` }
        : { title: 'Someone wants to reach you', body: `A student tapped Contact on ${quote(d.listing)}.` }
    case 'admin_seller_request':
      return count > 1
        ? { title: `${count} new seller applications`, body: 'Students are waiting for approval.' }
        : { title: 'New seller application', body: `${d.name} wants to sell on Pride Market.` }
    case 'admin_review_report':
      return count > 1
        ? { title: `${count} reviews were reported`, body: 'Check them in Admin.' }
        : { title: 'A review was reported', body: `On ${d.business}. Check it in Admin.` }
  }
}
