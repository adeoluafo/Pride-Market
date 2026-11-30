import type { ReactNode } from 'react'
import { OverviewGlyph, PlusGlyph, StoreGlyph, UserGlyph } from '../../components/glyphs'
import { Page } from '../../components/ui/page'
import { Link } from '../../lib/router'
import { RequireAuth } from '../auth/RequireAuth'

const NAV = [
  { to: '/dashboard', label: 'Overview', Icon: OverviewGlyph },
  { to: '/dashboard/storefront', label: 'Storefront', Icon: StoreGlyph },
  { to: '/dashboard/listings/new', label: 'Add listing', Icon: PlusGlyph },
  { to: '/account', label: 'Account', Icon: UserGlyph },
]

// Phones: icon on top, short label underneath (like an app's tab bar). Desktop: icon beside the label.
const navLink =
  'flex flex-col items-center gap-1 rounded-xl px-1 py-2 text-center text-xs font-medium text-foreground no-underline ' +
  'md:flex-row md:gap-2.5 md:px-2.5 md:py-2 md:text-left md:text-base ' +
  'hover:bg-background hover:text-foreground ' +
  'aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-accent-foreground'

/** Wireframe W4: seller sidebar + content. Only approved student sellers get past RequireAuth. */
export function DashboardLayout({ children }: { children: ReactNode }) {
  return (
    <RequireAuth need="seller">
      {/* minmax(0, …) columns let wide children (the listings table) scroll instead of widening the page. */}
      <Page className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav className="card p-2 md:sticky md:top-20 md:p-4" aria-label="Seller dashboard">
          <p className="mb-2 hidden font-extrabold text-heading md:block">Seller</p>
          {/* Phones: one row of four icon buttons. Desktop: a sidebar list. */}
          <ul role="list" className="m-0 grid list-none grid-cols-4 gap-1 p-0 md:grid-cols-1 md:gap-0.5">
            {NAV.map(({ to, label, Icon }) => (
              <li key={to}>
                <Link to={to} className={navLink}>
                  <Icon size={24} className="shrink-0 text-orange-dark" />
                  <span className="whitespace-nowrap">{label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        {/* The grid gap handles spacing, so notices and notes (<p>) drop their own margins.
            Only <p> is targeted so confirmation <dialog>s keep the auto margins that centre them. */}
        <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-4 [&>p]:my-0">{children}</div>
      </Page>
    </RequireAuth>
  )
}

/** Panel inside the dashboard content column. */
export const panel = 'card px-6 py-5'
