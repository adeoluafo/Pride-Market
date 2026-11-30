import { useEffect } from 'react'
import { Avatar } from '../../components/Avatar'
import { ListingGrid } from '../../components/ListingCard'
import { SellerLinks } from '../../components/SellerLinks'
import { ShareButton } from '../../components/ShareButton'
import { RatingLine } from '../../components/Stars'
import { EmptyState, ErrorState, Loading } from '../../components/Status'
import { Page } from '../../components/ui/page'
import { api } from '../../lib/api'
import { useAsync } from '../../lib/useAsync'
import { Reviews } from './Reviews'

export function StorefrontPage({ slug }: { slug: string }) {
  const state = useAsync(() => api.business(slug), `business:${slug}`)

  useEffect(() => {
    if (state.status === 'success') document.title = `${state.data.name} · Pride Market`
  }, [state])

  if (state.status === 'loading') return <Page><Loading /></Page>
  if (state.status === 'error') return <Page><ErrorState error={state.error} onRetry={state.retry} /></Page>

  const b = state.data
  return (
    <Page>
      <header className="card grid items-start gap-5 p-6 sm:grid-cols-[auto_1fr_auto]">
        <Avatar name={b.name} src={b.avatarUrl} />
        <div>
          <h1 className="mb-0.5">{b.name}</h1>
          <p className="inline-block text-sm font-semibold text-success">✓ Verified student seller</p>
          <p className="mt-0">
            <a href="#reviews" className="no-underline hover:underline">
              <RatingLine rating={b.rating} />
            </a>
          </p>
          <p className="whitespace-pre-wrap">{b.bio}</p>
          <p className="text-muted-foreground">
            Contact via <strong>{b.contact.label}</strong> from any listing below.
          </p>
          <div className="max-w-md">
            <SellerLinks links={b.links} heading="Find us online" />
          </div>
        </div>
        <div>
          <ShareButton title={b.name} />
        </div>
      </header>

      <section className="py-6" aria-labelledby="sf-listings">
        <h2 id="sf-listings">Listings ({b.listings.length})</h2>
        {b.listings.length ? (
          <ListingGrid listings={b.listings} showBusiness={false} />
        ) : (
          <EmptyState title="No active listings">This seller has nothing listed right now.</EmptyState>
        )}
      </section>

      <Reviews slug={b.slug} businessName={b.name} />
    </Page>
  )
}
