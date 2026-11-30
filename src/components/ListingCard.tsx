import { formatPrice } from '../../shared/price'
import { AVAILABILITY_LABELS, LISTING_TYPE_LABELS, type ListingSummary } from '../../shared/types'
import { Link } from '../lib/router'
import { formatEventDate } from '../lib/format'
import { cn } from '../lib/utils'
import { ListingImage } from './ListingImage'
import { Tag } from './ui/tag'

export function ListingCard({
  listing,
  showBusiness = true,
  preview = false,
}: {
  listing: ListingSummary
  showBusiness?: boolean
  /** Render without a link (used for the live preview in the listing editor). */
  preview?: boolean
}) {
  const soldOut = listing.availability === 'sold_out'
  return (
    <article
      className={cn(
        'card relative flex h-full flex-col overflow-hidden transition focus-within:shadow-focus',
        !preview && 'hover:-translate-y-0.5 hover:shadow-lift',
      )}
    >
      <ListingImage listing={listing} />
      <div className="px-4 pt-3.5 pb-4">
        <div className="flex flex-wrap gap-1.5">
          <Tag>{LISTING_TYPE_LABELS[listing.type]}</Tag>
          {listing.availability !== 'available' && (
            <Tag tone={soldOut ? 'danger' : 'caution'}>{AVAILABILITY_LABELS[listing.availability]}</Tag>
          )}
        </div>
        <h3 className="mt-1.5 mb-1">
          {/* Whole card is clickable via the stretched link; one link per card for screen readers. */}
          {preview ? (
            listing.title
          ) : (
            <Link to={`/listings/${listing.id}`} className="stretched-link text-heading no-underline hover:text-heading">
              {listing.title}
            </Link>
          )}
        </h3>
        {listing.type === 'event' && listing.eventStartsAt && (
          <p className="m-0 text-sm text-muted-foreground">{formatEventDate(listing.eventStartsAt)}</p>
        )}
        <p className="mt-0.5 mb-1 font-bold text-primary">{formatPrice(listing.price)}</p>
        {showBusiness && <p className="m-0 text-sm text-muted-foreground">by {listing.business.name}</p>}
      </div>
    </article>
  )
}

/** Responsive grid: 1 column on phones, 2 on tablets, 3 on desktop. */
export const gridClass = 'm-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3'

export function ListingGrid({ listings, showBusiness }: { listings: ListingSummary[]; showBusiness?: boolean }) {
  return (
    <ul className={gridClass} role="list">
      {listings.map((l) => (
        <li key={l.id}>
          <ListingCard listing={l} showBusiness={showBusiness} />
        </li>
      ))}
    </ul>
  )
}
