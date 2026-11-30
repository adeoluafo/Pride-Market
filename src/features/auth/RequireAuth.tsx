import { useEffect, type ReactNode } from 'react'
import { EmptyState, Loading } from '../../components/Status'
import { Page } from '../../components/ui/page'
import { useAuth } from '../../lib/auth'
import { Link, useRouter } from '../../lib/router'
import { ApplyToSell } from './ApplyToSell'

/**
 * Client-side gate for signed-in pages. This is only for UX: the Worker enforces the
 * same rules on every API call, so hiding a page is never the security boundary.
 */
export function RequireAuth({ need, children }: { need: 'admin' | 'seller'; children: ReactNode }) {
  const { user } = useAuth()
  const { navigate, location } = useRouter()

  useEffect(() => {
    if (user === null) {
      navigate(`/signin?next=${encodeURIComponent(location.pathname + location.search)}`, { replace: true })
    }
  }, [user, navigate, location.pathname, location.search])

  if (!user) return <Page><Loading /></Page>

  if (need === 'admin' && user.role !== 'admin') {
    return (
      <Page>
        <EmptyState title="Administrators only">
          This area is for Pride Market administrators. <Link to="/account">Go to your account</Link>.
        </EmptyState>
      </Page>
    )
  }

  if (need === 'seller' && user.studentStatus === 'pending_review' && !user.sellerRequested) {
    return (
      <Page>
        <EmptyState title="Want to sell on Pride Market?">
          Apply to sell and an administrator will confirm you're a current student. Then you can open your
          storefront.
        </EmptyState>
        <ApplyToSell className="mx-auto -mt-2 max-w-60" />
      </Page>
    )
  }

  if (need === 'seller' && user.studentStatus !== 'approved') {
    const pending = user.studentStatus === 'pending_review'
    return (
      <Page>
        <EmptyState title={pending ? "You're almost there" : 'Seller access needed'}>
          {pending
            ? "An administrator is confirming your student status. You'll be able to set up your storefront as soon as you're approved."
            : 'Your account is not approved to sell.'}{' '}
          <Link to="/account">View your account</Link>.
        </EmptyState>
      </Page>
    )
  }

  return <>{children}</>
}
