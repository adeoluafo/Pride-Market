import { useEffect, useState, type SubmitEvent } from 'react'
import { ListingGrid } from '../../components/ListingCard'
import { EmptyState, ErrorState, Loading } from '../../components/Status'
import { Steps } from '../../components/Steps'
import { CategoryGlyph, ChatGlyph, DetailsGlyph, SearchGlyph, StarGlyph } from '../../components/glyphs'
import { Lead, SectionHead } from '../../components/ui/page'
import { buttonVariants } from '../../components/ui/variants'
import { api } from '../../lib/api'
import { Link, useRouter } from '../../lib/router'
import { useAsync } from '../../lib/useAsync'
import { SEARCH_DELAY_MS } from '../../lib/utils'
import { SearchBar } from './SearchBar'

export function HomePage() {
  const { navigate } = useRouter()
  const [query, setQuery] = useState('')
  const categories = useAsync(api.categories, 'categories')
  const featured = useAsync(() => api.listings(new URLSearchParams({ limit: '6' })), 'featured')
  const events = useAsync(() => api.listings(new URLSearchParams({ type: 'event', limit: '3' })), 'events')

  // Search as you type: once the user pauses, open Explore with what they've typed so far and
  // put the cursor in Explore's search box, so they can keep typing there without clicking.
  useEffect(() => {
    const q = query.trim()
    if (!q) return
    const timer = window.setTimeout(() => {
      navigate(`/explore?${new URLSearchParams({ query: q })}`, { focus: 'explore-search' })
    }, SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [query, navigate])

  const onSearch = (e: SubmitEvent) => {
    e.preventDefault()
    const q = query.trim()
    navigate(q ? `/explore?${new URLSearchParams({ query: q })}` : '/explore')
  }

  return (
    <>
      <section className="bg-linear-to-b from-hero to-background pt-12 pb-8">
        <div className="wrapper">
          <h1 className="hero-title">Discover student-owned businesses</h1>
          <Lead>Shop local. Support student creativity. Braids, hoodies, portraits, tutoring, food and events, all from fellow students.</Lead>
          <SearchBar
            id="home-search"
            label="Search products, services and events"
            placeholder="Search products, services and events…"
            value={query}
            onChange={setQuery}
            onSubmit={onSearch}
          />
          {categories.status === 'success' && (
            <nav aria-label="Categories">
              {/* Phones: an even 3-column grid with room between chips. Larger screens: a wrapping row. */}
              <ul className="mt-6 mb-0 grid list-none grid-cols-3 gap-3 p-0 sm:flex sm:flex-wrap" role="list">
                {categories.data.map((c) => (
                  <li key={c.slug}>
                    <Link
                      className={
                        // Phones: square-ish tiles with the icon above the name. Larger screens: pills with the icon inline.
                        'flex flex-col items-center gap-1.5 rounded-2xl border border-border bg-card px-2 py-3 text-center font-medium text-heading no-underline ' +
                        'hover:border-primary hover:text-primary sm:flex-row sm:gap-2 sm:rounded-full sm:py-2.5 sm:pr-5 sm:pl-3.5'
                      }
                      to={`/explore?category=${c.slug}`}
                    >
                      <CategoryGlyph slug={c.slug} className="text-orange-dark" size={26} />
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          )}
        </div>
      </section>

      <section className="wrapper py-6" aria-labelledby="featured-heading">
        <SectionHead>
          <h2 id="featured-heading">New on Pride Market</h2>
          <Link to="/explore">See all</Link>
        </SectionHead>
        {featured.status === 'loading' && <Loading />}
        {featured.status === 'error' && <ErrorState error={featured.error} onRetry={featured.retry} />}
        {featured.status === 'success' &&
          (featured.data.items.length ? (
            <ListingGrid listings={featured.data.items} />
          ) : (
            <EmptyState title="No listings yet">Student sellers are setting up shop. Check back soon.</EmptyState>
          ))}
      </section>

      {events.status === 'success' && events.data.items.length > 0 && (
        <section className="wrapper py-6" aria-labelledby="events-heading">
          <SectionHead>
            <h2 id="events-heading">Upcoming events</h2>
            <Link to="/explore?type=event">All events</Link>
          </SectionHead>
          <ListingGrid listings={events.data.items} />
        </section>
      )}

      <section className="wrapper py-6" aria-labelledby="how-heading">
        <h2 id="how-heading">How it works</h2>
        <Steps
          items={[
            { icon: SearchGlyph, title: 'Browse and search', body: 'Every seller is a Lincoln student.' },
            { icon: DetailsGlyph, title: 'Check the details', body: 'Price, availability and pickup, up front.' },
            { icon: StarGlyph, title: 'See the ratings', body: 'Reviews from other Lincoln students.' },
            { icon: ChatGlyph, title: 'Contact the seller', body: 'Arrange payment and pickup directly.' },
          ]}
        />
      </section>

      <section className="wrapper py-6">
        <div className="flex flex-wrap items-center justify-between gap-6 rounded-xl bg-navy p-8 text-nav-text">
          <div>
            <h2 className="text-white">Run a business on campus?</h2>
            <p className="m-0 max-w-[55ch]">
              Get a free storefront with a permanent link to share in GroupMe, on flyers and in your Instagram bio.
            </p>
          </div>
          <Link to="/sell" className={buttonVariants({ variant: 'orange' })}>
            Start selling
          </Link>
        </div>
      </section>
    </>
  )
}
