import { useEffect } from 'react'
import { Layout } from './components/Layout'
import { EmptyState, Loading } from './components/Status'
import { Page } from './components/ui/page'
import { ExplorePage } from './features/discovery/ExplorePage'
import { HomePage } from './features/discovery/HomePage'
import { AboutPage } from './features/AboutPage'
import { GuidelinesPage } from './features/GuidelinesPage'
import { ListingPage } from './features/listings/ListingPage'
import { SellPage } from './features/seller/SellPage'
import { SellersPage } from './features/storefronts/SellersPage'
import { StorefrontPage } from './features/storefronts/StorefrontPage'
import { AdminPage } from './features/admin/AdminPage'
import { AccountPage } from './features/auth/AccountPage'
import { DashboardPage } from './features/seller/DashboardPage'
import { ListingEditorPage } from './features/seller/ListingEditorPage'
import { SellerStorefrontPage } from './features/seller/StorefrontPage'
import { ForgotPasswordPage, ResetPasswordPage } from './features/auth/PasswordResetPages'
import { SignInPage } from './features/auth/SignInPage'
import { SignUpPage } from './features/auth/SignUpPage'
import { VerifyEmailPage } from './features/auth/VerifyEmailPage'
import { AuthProvider, useAuth } from './lib/auth'
import { NotificationsProvider } from './lib/notifications'
import { NotificationsPage } from './features/NotificationsPage'
import { ThemeProvider } from './lib/theme'
import { TourProvider } from './lib/tour'
import { Link, matchPath, RouterProvider, useRouter } from './lib/router'

// Sitemap (plan §07): Home/Explore -> Listing detail, Business storefront.
// Seller dashboard and admin moderation are added in Sprints 3–4.
const STATIC_TITLES: Record<string, string> = {
  '/': 'Pride Market · Student-owned businesses',
  '/explore': 'Explore · Pride Market',
  '/sellers': 'Sellers · Pride Market',
  '/sell': 'Sell · Pride Market',
  '/guidelines': 'Guidelines & safety · Pride Market',
  '/about': 'About · Pride Market',
  '/signin': 'Sign in · Pride Market',
  '/signup': 'Join Pride Market',
  '/verify': 'Verify your email · Pride Market',
  '/forgot': 'Reset your password · Pride Market',
  '/reset': 'Choose a new password · Pride Market',
  '/account': 'Your account · Pride Market',
  '/notifications': 'Notifications · Pride Market',
  '/admin': 'Seller approvals · Pride Market',
  '/dashboard': 'Seller dashboard · Pride Market',
  '/dashboard/storefront': 'Storefront · Pride Market',
  '/dashboard/listings/new': 'New listing · Pride Market',
}

// Pages anyone can open. Everything else (browsing included) needs a signed-in Lincoln student.
const OPEN_PATHS = new Set(['/signin', '/signup', '/verify', '/forgot', '/reset', '/about', '/guidelines'])

function Routes() {
  const { location, navigate } = useRouter()
  const { user } = useAuth()
  const path = location.pathname
  const locked = !OPEN_PATHS.has(path) && !user

  // Signed out: go to sign-up, then come back here (e.g. a storefront link shared in GroupMe).
  // The Worker enforces the same rule on every browsing API call; this is only the friendly redirect.
  useEffect(() => {
    if (!locked || user === undefined) return
    const next = path === '/' ? '/' : path + location.search + window.location.hash
    navigate(`/signup?${new URLSearchParams({ next })}`, { replace: true })
  }, [locked, user, path, location.search, navigate])

  useEffect(() => {
    const title = STATIC_TITLES[path]
    if (title) document.title = title
  }, [path])

  if (locked) return <Page><Loading /></Page>
  if (path === '/') return <HomePage />
  if (path === '/explore') return <ExplorePage />
  if (path === '/sellers') return <SellersPage />
  if (path === '/sell') return <SellPage />
  if (path === '/guidelines') return <GuidelinesPage />
  if (path === '/about') return <AboutPage />
  if (path === '/signin') return <SignInPage />
  if (path === '/signup') return <SignUpPage />
  if (path === '/verify') return <VerifyEmailPage />
  if (path === '/forgot') return <ForgotPasswordPage />
  if (path === '/reset') return <ResetPasswordPage />
  if (path === '/account') return <AccountPage />
  if (path === '/notifications') return <NotificationsPage />
  if (path === '/admin') return <AdminPage />
  if (path === '/dashboard') return <DashboardPage />
  if (path === '/dashboard/storefront') return <SellerStorefrontPage />
  if (path === '/dashboard/listings/new') return <ListingEditorPage key="new" />

  const editListing = matchPath('/dashboard/listings/:id/edit', path)
  if (editListing) return <ListingEditorPage key={editListing.id} id={editListing.id} />

  const listing = matchPath('/listings/:id', path)
  if (listing) return <ListingPage key={listing.id} id={listing.id} />

  const business = matchPath('/b/:slug', path)
  if (business) return <StorefrontPage key={business.slug} slug={business.slug} />

  return (
    <Page>
      <EmptyState title="Page not found">
        <Link to="/">Go to the homepage</Link> or <Link to="/explore">explore listings</Link>.
      </EmptyState>
    </Page>
  )
}

export default function App() {
  return (
    <ThemeProvider>
      <RouterProvider>
        <AuthProvider>
          <NotificationsProvider>
            <TourProvider>
              <Layout>
                <Routes />
              </Layout>
            </TourProvider>
          </NotificationsProvider>
        </AuthProvider>
      </RouterProvider>
    </ThemeProvider>
  )
}
