import type { ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { Link, useRouter } from '../lib/router'
import { cn } from '../lib/utils'
import { Avatar } from './Avatar'
import { InstallBanner } from './InstallBanner'
import { MobileTabBar } from './MobileNav'
import { NotificationBanner, NotificationBell } from './Notifications'
import { ThemeSelect, ThemeToggle } from './ThemeControls'
import { Wordmark } from './Wordmark'

const navLink =
  'rounded-lg px-3 py-2 font-medium text-nav-text no-underline hover:bg-navy-light hover:text-white ' +
  'aria-[current=page]:bg-navy-light aria-[current=page]:text-white'

const navCta =
  'ml-2 bg-orange text-center font-bold text-navy hover:bg-orange-light hover:text-navy ' +
  'aria-[current=page]:bg-orange aria-[current=page]:text-navy'

/**
 * Round profile photo in the top bar that opens the account page.
 * Same 40px size as the bell and theme buttons so the three line up.
 */
function ProfileButton({ name, avatarUrl }: { name: string; avatarUrl: string | null }) {
  const label = `Your account: ${name}`
  return (
    <Link
      to="/account"
      aria-label={label}
      title={label}
      className="grid size-10 place-items-center rounded-full no-underline ring-2 ring-navy-line hover:ring-orange aria-[current=page]:ring-orange"
    >
      <Avatar name={name} src={avatarUrl} size="sm" />
    </Link>
  )
}

/** Sign-in style pages: a focused view without the tab bar or footer links. */
const FOCUSED_PATHS = ['/signin', '/signup', '/verify', '/forgot', '/reset']

export function Layout({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { location } = useRouter()
  const focused = FOCUSED_PATHS.includes(location.pathname)

  return (
    <>
      <a
        className="absolute -top-12 left-4 z-100 rounded-lg bg-card px-4 py-2 font-semibold focus:top-4"
        href="#main"
      >
        Skip to content
      </a>
      {/* pt = iPhone notch area when opened from the home screen (full-screen app mode). */}
      <header className="sticky top-0 z-20 bg-navy pt-[env(safe-area-inset-top)] text-white">
        <div className="wrapper flex min-h-16 items-center justify-between gap-4">
          <Link to="/" className="no-underline" aria-label="Pride Market home">
            <Wordmark size="1.45rem" />
          </Link>
          <div className="flex items-center gap-2">
            {/* Tablet and up: links in the header. Phones use the bottom tab bar instead. */}
            <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
              {/* Browsing needs an account, so these only show once signed in. */}
              {user && (
                <>
                  <Link to="/explore" className={navLink}>
                    Explore
                  </Link>
                  <Link to="/sellers" className={navLink}>
                    Sellers
                  </Link>
                </>
              )}
              <Link to="/about" className={navLink}>
                About
              </Link>
              {user ? (
                <>
                  {user.role === 'admin' && (
                    <Link to="/admin" className={navLink}>
                      Admin
                    </Link>
                  )}
                  {user.studentStatus === 'approved' && (
                    <Link to="/dashboard" className={navLink}>
                      Dashboard
                    </Link>
                  )}
                </>
              ) : (
                <>
                  <Link to="/signin" className={navLink}>
                    Sign in
                  </Link>
                  <Link to="/signup" className={cn(navLink, navCta)}>
                    Join
                  </Link>
                </>
              )}
            </nav>
            <ThemeToggle />
            {user && <NotificationBell />}
            {/* Profile sits right next to the bell on every screen size (phones included). */}
            {user && <ProfileButton name={user.fullName} avatarUrl={user.avatarUrl} />}
          </div>
        </div>
      </header>

      {/* On phones, room at the bottom so the tab bar never covers the end of the page. */}
      <main id="main" tabIndex={-1} className={cn(!focused && 'pb-[calc(3.5rem+env(safe-area-inset-bottom))] md:pb-0')}>
        {children}
      </main>

      {/* Tablet/desktop footer: logo, links and theme. Phones have these under "More"; sign-in pages skip it.
          The "independent student project" notice lives on the About page only. */}
      {!focused && (
        <footer className="mt-8 hidden border-t border-border bg-card py-8 md:block">
          <div className="wrapper flex flex-wrap justify-between gap-6">
            <div>
              <p className="mb-3">
                <Wordmark size="1.25rem" onSurface />
              </p>
              <p className="text-muted-foreground">A student-built marketplace for student-owned businesses.</p>
            </div>
            <div className="flex flex-col items-end gap-4">
              <nav aria-label="Footer" className="flex flex-wrap gap-4">
                <Link to="/explore">Explore</Link>
                <Link to="/sellers">Sellers</Link>
                <Link to="/sell">Sell</Link>
                <Link to="/about">About</Link>
                <Link to="/guidelines">Guidelines &amp; safety</Link>
              </nav>
              <ThemeSelect />
            </div>
          </div>
        </footer>
      )}

      {user && <NotificationBanner />}

      {!focused && (
        <>
          <MobileTabBar />
          <InstallBanner />
        </>
      )}
    </>
  )
}
