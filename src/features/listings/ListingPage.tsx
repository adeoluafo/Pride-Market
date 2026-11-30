import { useEffect } from 'react'
import { formatPrice } from '../../../shared/price'
import { AVAILABILITY_LABELS, LISTING_TYPE_LABELS } from '../../../shared/types'
import { ContactButton } from '../../components/ContactButton'
import { SellerLinks } from '../../components/SellerLinks'
import { ListingImage } from '../../components/ListingImage'
import { PhotoGallery } from '../../components/PhotoGallery'
import { ReportDialog } from '../../components/ReportDialog'
import { RatingLine } from '../../components/Stars'
import { ShareButton } from '../../components/ShareButton'
import { ErrorState, Loading } from '../../components/Status'
import { Page } from '../../components/ui/page'
import { Tag } from '../../components/ui/tag'
import { buttonVariants } from '../../components/ui/variants'
import { api } from '../../lib/api'
import { formatEventDate } from '../../lib/format'
import { Link } from '../../lib/router'
import { useAsync } from '../../lib/useAsync'

export function ListingPage({ id }: { id: string }) {
  const state = useAsync(() => api.listing(id), `listing:${id}`)

  useEffect(() => {
    if (state.status === 'success') document.title = `${state.data.title} · Pride Market`
  }, [state])

  if (state.status === 'loading') return <Page><Loading /></Page>
  if (state.status === 'error') return <Page><ErrorState error={state.error} onRetry={state.retry} /></Page>

  const l = state.data
  return (
    <Page>
      <nav aria-label="Breadcrumb" className="mb-4 text-sm text-muted-foreground">
        <Link to="/explore">Explore</Link>
        <span aria-hidden="true"> / </span>
        <Link to={`/explore?category=${l.category.slug}`}>{l.category.name}</Link>
      </nav>

      <article className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="card p-4">
          {l.images.length > 0 ? (
            <PhotoGallery photos={l.images} title={l.title} />
          ) : (
            <ListingImage listing={l} large />
          )}
        </div>

        <div className="card p-6 lg:sticky lg:top-20">
          <div className="flex flex-wrap gap-1.5">
            <Tag>{LISTING_TYPE_LABELS[l.type]}</Tag>
            <Tag tone={l.availability === 'sold_out' ? 'danger' : 'caution'}>{AVAILABILITY_LABELS[l.availability]}</Tag>
          </div>
          <h1 className="mt-2.5 text-[1.6rem]">{l.title}</h1>
          <p className="mt-0.5 mb-1 text-2xl font-bold text-primary">{formatPrice(l.price)}</p>
          <p>
            Seller: <Link to={`/b/${l.business.slug}`}>{l.business.name}</Link>{' '}
            <span className="inline-block text-sm font-semibold text-success" title="Seller's student status was reviewed">
              ✓ Verified student
            </span>
            <br />
            <Link to={`/b/${l.business.slug}#reviews`} className="no-underline hover:underline">
              <RatingLine rating={l.sellerRating} />
              <span className="sr-only"> for {l.business.name}, see reviews</span>
            </Link>
          </p>

          {l.type === 'event' && (l.eventStartsAt || l.eventVenue) && (
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg bg-accent px-4 py-3">
              {l.eventStartsAt && (
                <>
                  <dt className="font-bold text-heading">When</dt>
                  <dd>
                    <time dateTime={l.eventStartsAt}>{formatEventDate(l.eventStartsAt)}</time>
                  </dd>
                </>
              )}
              {l.eventVenue && (
                <>
                  <dt className="font-bold text-heading">Where</dt>
                  <dd>{l.eventVenue}</dd>
                </>
              )}
            </dl>
          )}

          <h2 className="mt-5 text-[1.05rem]">About this {LISTING_TYPE_LABELS[l.type].toLowerCase()}</h2>
          <p className="whitespace-pre-wrap">{l.description}</p>

          {l.fulfillmentNotes && (
            <>
              <h2 className="mt-5 text-[1.05rem]">Pickup, delivery &amp; ordering</h2>
              <p className="whitespace-pre-wrap">{l.fulfillmentNotes}</p>
            </>
          )}

          {l.eventRsvpUrl && (
            <p>
              <a
                href={l.eventRsvpUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: 'secondary', block: true })}
              >
                RSVP<span className="sr-only"> (opens in a new tab)</span>
              </a>
            </p>
          )}

          <ContactButton listingId={l.id} contact={l.contact} />
          <SellerLinks links={l.sellerLinks} heading={`More from ${l.business.name}`} />

          <p className="rounded-lg bg-background px-3 py-2.5 text-sm text-muted-foreground">
            Payments happen outside Pride Market. Confirm price, timing and refunds with the seller before paying.
          </p>

          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <ReportDialog listingId={l.id} listingTitle={l.title} />
            <span aria-hidden="true">|</span>
            <ShareButton title={l.title} />
          </div>
        </div>
      </article>
    </Page>
  )
}
