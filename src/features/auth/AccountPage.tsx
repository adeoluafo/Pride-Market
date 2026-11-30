import { ProfilePhoto } from './ProfilePhoto'
import { useEffect } from 'react'
import type { StudentStatus } from '../../../shared/auth'
import { Loading } from '../../components/Status'
import { Button } from '../../components/ui/button'
import { Notice } from '../../components/ui/notice'
import { Page } from '../../components/ui/page'
import { Tag } from '../../components/ui/tag'
import { buttonVariants, type TagTone } from '../../components/ui/variants'
import { useAuth } from '../../lib/auth'
import { Link, useRouter, useSearchParams } from '../../lib/router'
import { reviewApi, sellerApi } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { useAsync } from '../../lib/useAsync'
import { cn } from '../../lib/utils'
import { StarGlyph } from '../../components/glyphs'
import { Stars } from '../../components/Stars'
import { ApplyToSell } from './ApplyToSell'

const STATUS_COPY: Record<StudentStatus, { label: string; tone: TagTone; body: string }> = {
  unverified: {
    label: 'Email not verified',
    tone: 'danger',
    body: 'Confirm your university email to continue.',
  },
  pending_review: {
    label: 'Student status: in review',
    tone: 'caution',
    body:
      "Thanks for signing up! An administrator is confirming you're a current student. Once you're approved you can create your storefront and publish listings. We'll email you when that happens.",
  },
  approved: {
    label: 'Verified student seller',
    tone: 'success',
    body: "You're approved to sell. Set up your storefront and listings from your seller dashboard.",
  },
  rejected: {
    label: 'Not approved',
    tone: 'danger',
    body: "We couldn't confirm your student status. If you think this is a mistake, contact the Pride Market team to appeal.",
  },
}

/** The seller's own rating and latest comments: the same reviews buyers see on their storefront. */
function MyRatings({ userKey }: { userKey: string }) {
  const state = useAsync(async () => {
    const business = await sellerApi.business()
    if (!business) return null
    return { business, reviews: await reviewApi.list(business.slug) }
  }, `my-ratings:${userKey}`)

  if (state.status !== 'success' || !state.data) return null
  const { business, reviews } = state.data
  const { average, count } = reviews.summary
  const latest = reviews.items.slice(0, 3)
  const reviewsLink = `/b/${business.slug}#reviews`

  return (
    <section aria-labelledby="my-ratings-heading" className="card mb-6 p-6">
      <h2 id="my-ratings-heading" className="flex items-center gap-2 text-lg">
        <StarGlyph size={22} className="text-orange-dark" /> Your ratings
      </h2>
      {count && average != null ? (
        <>
          <p className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="text-3xl font-bold text-heading" aria-hidden="true">{average.toFixed(1)}</span>
            <Stars value={average} size={22} />
            <span className="text-muted-foreground">
              from {count} review{count === 1 ? '' : 's'}
            </span>
          </p>
          <ul role="list" className="m-0 grid list-none gap-3 p-0">
            {latest.map((r) => (
              <li key={r.id} className="rounded-xl border border-border bg-background p-3">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Stars value={r.rating} size={15} />
                  <strong className="text-sm text-heading">{r.authorName}</strong>
                  <span className="text-xs text-muted-foreground">{formatDate(r.createdAt)}</span>
                </span>
                {r.body && <p className="mt-1.5 mb-0 text-sm">{r.body}</p>}
                {r.reply && <p className="mt-1.5 mb-0 text-xs text-muted-foreground">You replied.</p>}
              </li>
            ))}
          </ul>
          <Link to={reviewsLink} className={cn(buttonVariants({ variant: 'secondary' }), 'mt-4 w-full sm:w-auto')}>
            See all reviews and reply
          </Link>
        </>
      ) : (
        <>
          <p className="text-muted-foreground">
            No reviews yet. When buyers rate {business.name}, their stars and comments show up here and on your storefront.
          </p>
          <Link to={reviewsLink} className={cn(buttonVariants({ variant: 'secondary' }), 'w-full sm:w-auto')}>
            View your storefront reviews
          </Link>
        </>
      )}
    </section>
  )
}

const SHOPPER_COPY = {
  label: 'Lincoln student',
  tone: 'brand' as TagTone,
  body: 'You can browse, contact sellers and leave reviews. Run a business? Apply to sell and an administrator will confirm your student status.',
}

export function AccountPage() {
  const { user, signOut } = useAuth()
  const { navigate } = useRouter()
  const params = useSearchParams()
  const welcome = params.get('welcome') === '1'
  const reset = params.get('reset') === '1'

  useEffect(() => {
    if (user === null) navigate('/signin?next=/account', { replace: true })
  }, [user, navigate])

  if (!user) return <Page><Loading /></Page>

  // Verified students who haven't asked to sell are shoppers, not "in review".
  const shopper = user.studentStatus === 'pending_review' && !user.sellerRequested
  const status = shopper ? SHOPPER_COPY : STATUS_COPY[user.studentStatus]
  return (
    <Page narrow>
      {welcome && (
        <Notice role="status">
          <strong>Email confirmed.</strong> Welcome to Pride Market, {user.fullName.split(' ')[0]}!
        </Notice>
      )}
      {reset && (
        <Notice tone="success" role="status">
          <strong>Password changed.</strong> You're signed in, and any other devices have been signed out.
        </Notice>
      )}
      <h1>Your account</h1>

      <section className="card mt-4 mb-6 p-6">
        <ProfilePhoto />
        <dl className="mb-4 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-[max-content_1fr]">
          <dt className="font-semibold text-heading">University email</dt>
          <dd className="mb-2 wrap-anywhere sm:mb-0">
            {user.email} <span className="text-sm text-muted-foreground">(private)</span>
          </dd>
          <dt className="font-semibold text-heading">Status</dt>
          <dd>
            <Tag tone={status.tone}>{status.label}</Tag>
          </dd>
        </dl>
        <p>{status.body}</p>
        {shopper && <ApplyToSell className="sm:max-w-60" />}
        {user.reviewNote && user.studentStatus === 'rejected' && (
          <p className="mt-1.5 mb-0 rounded-lg bg-background px-2.5 py-1.5 text-sm">Reason: {user.reviewNote}</p>
        )}
      </section>

      {user.studentStatus === 'approved' && <MyRatings userKey={user.email} />}

      {/* Phones: full-width buttons stacked in one even column. Larger screens: one row. */}
      <div className="grid gap-3 sm:flex sm:flex-wrap sm:items-center">
        {user.studentStatus === 'approved' && (
          <Link to="/dashboard" className={buttonVariants()}>
            Go to seller dashboard
          </Link>
        )}
        {user.role === 'admin' && (
          <Link to="/admin" className={buttonVariants({ variant: 'secondary' })}>
            Review sellers
          </Link>
        )}
        <Link to="/explore" className={buttonVariants({ variant: 'secondary' })}>
          Browse marketplace
        </Link>
        <Button
          variant="secondary"
          onClick={async () => {
            await signOut()
            navigate('/', { replace: true })
          }}
        >
          Sign out
        </Button>
      </div>
    </Page>
  )
}
