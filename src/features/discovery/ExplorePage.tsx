import { useEffect, useState, type SubmitEvent } from 'react'
import {
  AVAILABILITY_LABELS,
  AVAILABILITY_STATUSES,
  LISTING_TYPE_LABELS,
  LISTING_TYPES,
  type ListingSummary,
} from '../../../shared/types'
import { ListingGrid } from '../../components/ListingCard'
import { EmptyState, ErrorState, Loading } from '../../components/Status'
import { Button } from '../../components/ui/button'
import { Page, PageHead } from '../../components/ui/page'
import { linkButton } from '../../components/ui/variants'
import { api } from '../../lib/api'
import { useRouter, useSearchParams } from '../../lib/router'
import { useAsync } from '../../lib/useAsync'
import { cn } from '../../lib/utils'
import { SearchBar } from './SearchBar'

const PRICE_MODE_OPTIONS = [
  { value: '', label: 'Any pricing' },
  { value: 'fixed', label: 'Fixed price' },
  { value: 'starting_at', label: 'Starting price' },
  { value: 'range', label: 'Price range' },
  { value: 'quote', label: 'Request a quote' },
  { value: 'free', label: 'Free' },
]

const FILTER_KEYS = ['query', 'category', 'type', 'priceMode', 'maxPrice', 'availability'] as const
const PAGE_SIZE = '12'
/** How long to wait after the last keystroke before searching. */
const SEARCH_DELAY_MS = 300

export function ExplorePage() {
  const params = useSearchParams()
  const { navigate } = useRouter()
  const [filtersOpen, setFiltersOpen] = useState(false)
  const urlQuery = params.get('query') ?? ''
  const [queryInput, setQueryInput] = useState(urlQuery)

  // Keep the text box in sync when the URL changes (back/forward, "Clear all").
  // Skip it when the box already says the same thing apart from spaces: that change came from
  // typing, and overwriting would delete the space the user just typed before their next word.
  const [syncedQuery, setSyncedQuery] = useState(urlQuery)
  if (syncedQuery !== urlQuery) {
    setSyncedQuery(urlQuery)
    if (queryInput.trim() !== urlQuery) setQueryInput(urlQuery)
  }

  // Search as you type: once the user pauses for a moment, put the text in the URL, which
  // fetches new results. Each keystroke restarts the timer, so "clothes" makes one request, not seven.
  useEffect(() => {
    const q = queryInput.trim()
    if (q === urlQuery) return
    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(params)
      if (q) next.set('query', q)
      else next.delete('query')
      navigate(`/explore${next.size ? `?${next}` : ''}`, { replace: true })
    }, SEARCH_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [queryInput, urlQuery, params, navigate])

  const apiParams = new URLSearchParams()
  for (const key of FILTER_KEYS) {
    const v = params.get(key)
    if (v) apiParams.set(key, v)
  }
  apiParams.set('limit', PAGE_SIZE)
  const key = apiParams.toString()

  const categories = useAsync(api.categories, 'categories')
  const first = useAsync(() => api.listings(apiParams), key)

  // "Load more" pages appended after the first page; reset whenever filters change.
  const [extra, setExtra] = useState<{ key: string; items: ListingSummary[]; cursor: string | null } | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreError, setMoreError] = useState<Error | null>(null)
  const pages = extra?.key === key ? extra : null
  const items = first.status === 'success' ? [...first.data.items, ...(pages?.items ?? [])] : []
  const nextCursor = pages ? pages.cursor : first.status === 'success' ? first.data.nextCursor : null

  // The last results shown, kept on screen (faded) while the next search loads, so the grid
  // doesn't flash to a spinner on every pause in typing.
  const [lastItems, setLastItems] = useState<ListingSummary[]>([])
  if (first.status === 'success' && lastItems !== first.data.items) setLastItems(first.data.items)
  const refreshing = first.status === 'loading' && lastItems.length > 0

  const loadMore = async () => {
    if (!nextCursor) return
    setLoadingMore(true)
    setMoreError(null)
    try {
      const p = new URLSearchParams(apiParams)
      p.set('cursor', nextCursor)
      const page = await api.listings(p)
      setExtra({ key, items: [...(pages?.items ?? []), ...page.items], cursor: page.nextCursor })
    } catch (err) {
      setMoreError(err instanceof Error ? err : new Error(String(err)))
    } finally {
      setLoadingMore(false)
    }
  }

  const setFilter = (name: (typeof FILTER_KEYS)[number], value: string) => {
    const next = new URLSearchParams(params)
    if (value) next.set(name, value)
    else next.delete(name)
    navigate(`/explore${next.size ? `?${next}` : ''}`, { replace: true })
  }

  const onSearch = (e: SubmitEvent) => {
    e.preventDefault()
    setFilter('query', queryInput.trim())
  }

  const activeFilterCount = FILTER_KEYS.filter((k) => k !== 'query' && params.get(k)).length
  const clearAll = () => navigate('/explore', { replace: true })

  return (
    <Page>
      <PageHead>
        <h1>Explore the marketplace</h1>
        <SearchBar
          id="explore-search"
          label="Search listings"
          placeholder="Search…"
          value={queryInput}
          onChange={setQueryInput}
          onSubmit={onSearch}
        />
      </PageHead>

      <div className="grid items-start gap-5 md:grid-cols-[240px_minmax(0,1fr)]">
        <Button
          variant="secondary"
          className="justify-self-start md:hidden"
          aria-expanded={filtersOpen}
          aria-controls="filters"
          onClick={() => setFiltersOpen((o) => !o)}
        >
          Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
        </Button>

        {/* Phones: collapsed behind the Filters button. Tablet and up: always visible, sticky. */}
        <aside
          id="filters"
          className={cn('card hidden px-[1.1rem] pt-4 pb-5 md:sticky md:top-20 md:block', filtersOpen && 'block')}
          aria-label="Filters"
        >
          <h2 className="m-0 text-lg">Filters</h2>

          <label htmlFor="f-category">Category</label>
          <select id="f-category" value={params.get('category') ?? ''} onChange={(e) => setFilter('category', e.target.value)}>
            <option value="">All categories</option>
            {categories.status === 'success' &&
              categories.data.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
          </select>

          <label htmlFor="f-type">Listing type</label>
          <select id="f-type" value={params.get('type') ?? ''} onChange={(e) => setFilter('type', e.target.value)}>
            <option value="">All types</option>
            {LISTING_TYPES.map((t) => (
              <option key={t} value={t}>
                {LISTING_TYPE_LABELS[t]}
              </option>
            ))}
          </select>

          <label htmlFor="f-pricemode">Pricing</label>
          <select id="f-pricemode" value={params.get('priceMode') ?? ''} onChange={(e) => setFilter('priceMode', e.target.value)}>
            {PRICE_MODE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>

          <label htmlFor="f-maxprice">Max price</label>
          <select id="f-maxprice" value={params.get('maxPrice') ?? ''} onChange={(e) => setFilter('maxPrice', e.target.value)}>
            <option value="">Any price</option>
            <option value="10">Under $10</option>
            <option value="25">Under $25</option>
            <option value="50">Under $50</option>
            <option value="100">Under $100</option>
          </select>

          <label htmlFor="f-availability">Availability</label>
          <select
            id="f-availability"
            value={params.get('availability') ?? ''}
            onChange={(e) => setFilter('availability', e.target.value)}
          >
            <option value="">Any availability</option>
            {AVAILABILITY_STATUSES.map((a) => (
              <option key={a} value={a}>
                {AVAILABILITY_LABELS[a]}
              </option>
            ))}
          </select>

          {(activeFilterCount > 0 || params.get('query')) && (
            <button type="button" className={cn(linkButton, 'mt-4')} onClick={clearAll}>
              Clear all
            </button>
          )}
        </aside>

        <section aria-labelledby="results-heading" aria-busy={first.status === 'loading'}>
          <h2 id="results-heading" className="sr-only">
            Results
          </h2>
          {first.status === 'loading' && !refreshing && <Loading label="Finding listings…" />}
          {refreshing && (
            <>
              <p className="mb-3 text-muted-foreground" role="status">
                Searching…
              </p>
              <div className="opacity-60 transition-opacity">
                <ListingGrid listings={lastItems} />
              </div>
            </>
          )}
          {first.status === 'error' && <ErrorState error={first.error} onRetry={first.retry} />}
          {first.status === 'success' &&
            (items.length === 0 ? (
              <EmptyState title="No listings match">
                Try a different search or{' '}
                <button type="button" className={linkButton} onClick={clearAll}>
                  clear your filters
                </button>
                .
              </EmptyState>
            ) : (
              <>
                <p className="mb-3 text-muted-foreground" role="status">
                  Showing {items.length} listing{items.length === 1 ? '' : 's'}
                </p>
                <ListingGrid listings={items} />
                {moreError && <ErrorState error={moreError} />}
                {nextCursor && (
                  <div className="mt-6 flex justify-center">
                    <Button variant="secondary" onClick={loadMore} disabled={loadingMore}>
                      {loadingMore ? 'Loading…' : 'Load more'}
                    </Button>
                  </div>
                )}
              </>
            ))}
        </section>
      </div>
    </Page>
  )
}
