import { Avatar } from '../../components/Avatar'
import { gridClass } from '../../components/ListingCard'
import { EmptyState, ErrorState, Loading } from '../../components/Status'
import { RatingLine } from '../../components/Stars'
import { Lead, Page, PageHead } from '../../components/ui/page'
import { api } from '../../lib/api'
import { Link } from '../../lib/router'
import { useAsync } from '../../lib/useAsync'

export function SellersPage() {
  const state = useAsync(api.businesses, 'businesses')

  return (
    <Page>
      <PageHead>
        <h1>Student sellers</h1>
        <Lead>Every storefront belongs to a verified student entrepreneur.</Lead>
      </PageHead>
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <ErrorState error={state.error} onRetry={state.retry} />}
      {state.status === 'success' &&
        (state.data.length === 0 ? (
          <EmptyState title="No storefronts yet" />
        ) : (
          <ul className={gridClass} role="list">
            {state.data.map((b) => (
              <li key={b.slug}>
                <article className="card relative flex h-full gap-4 p-[1.1rem] focus-within:shadow-focus">
                  <Avatar name={b.name} src={b.avatarUrl} small />
                  <div>
                    <h2 className="mt-0 mb-1 text-[1.05rem]">
                      <Link to={`/b/${b.slug}`} className="stretched-link text-heading no-underline hover:text-heading">
                        {b.name}
                      </Link>
                    </h2>
                    <RatingLine rating={b.rating} className="mb-1" />
                    <p className="line-clamp-2 text-sm text-muted-foreground">{b.bio}</p>
                    <p className="m-0 text-sm text-muted-foreground">
                      {b.listingCount} listing{b.listingCount === 1 ? '' : 's'}
                    </p>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        ))}
    </Page>
  )
}
