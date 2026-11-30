import { Steps } from '../../components/Steps'
import type { ReactNode } from 'react'
import { BadgeGlyph, DetailsGlyph, LinkGlyph, LockGlyph, PencilGlyph, ShieldGlyph, TruckGlyph, WalletGlyph } from '../../components/glyphs'
import { Lead, Page } from '../../components/ui/page'
import { buttonVariants } from '../../components/ui/variants'
import { Link } from '../../lib/router'
import { useAuth } from '../../lib/auth'
import { ApplyToSell } from '../auth/ApplyToSell'

/** The next step depends on where the student is: apply, wait for approval, or open the dashboard. */
function SellCta() {
  const { user } = useAuth()
  if (!user) return null
  if (user.studentStatus === 'approved') {
    return (
      <div className="my-6">
        <Link to="/dashboard" className={buttonVariants()}>
          Go to your dashboard
        </Link>
      </div>
    )
  }
  if (user.studentStatus === 'pending_review' && !user.sellerRequested) {
    return <ApplyToSell className="my-6 sm:max-w-60" />
  }
  return (
    <p className="my-6 rounded-lg bg-accent px-4 py-3 text-accent-foreground">
      {user.studentStatus === 'pending_review'
        ? "You've applied. We'll email you once you're approved. "
        : 'Your application wasn’t approved. '}
      <Link to="/account">View your account</Link>.
    </p>
  )
}

/** "Good to know" as icon tiles: one idea each, a few words. */
const GOOD_TO_KNOW: { Icon: typeof WalletGlyph; title: string; body: ReactNode }[] = [
  { Icon: WalletGlyph, title: 'Free', body: 'No fees, no cut of sales' },
  { Icon: TruckGlyph, title: 'Your terms', body: 'You handle payment and pickup' },
  { Icon: ShieldGlyph, title: 'Play fair', body: <Link to="/guidelines">Follow the guidelines</Link> },
]

export function SellPage() {
  return (
    <Page narrow>
      <h1>Sell on Pride Market</h1>
      <Lead>A free storefront and one link to share.</Lead>

      <SellCta />

      <h2>How it works</h2>
      <Steps
        stacked
        items={[
          { icon: LockGlyph, title: 'Apply', body: 'One tap.' },
          { icon: BadgeGlyph, title: 'Get approved', body: 'We confirm you’re a student.' },
          { icon: PencilGlyph, title: 'Set up your storefront', body: 'Name, bio, how to reach you.' },
          { icon: DetailsGlyph, title: 'Post listings', body: 'Photos, price, availability.' },
          { icon: LinkGlyph, title: 'Share your link', body: 'GroupMe, flyers, your bio.' },
        ]}
      />

      <h2 className="mt-8">Good to know</h2>
      <ul role="list" className="m-0 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-3">
        {GOOD_TO_KNOW.map(({ Icon, title, body }) => (
          <li key={title} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 sm:flex-col sm:text-center">
            <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-orange-dark">
              <Icon size={26} />
            </span>
            <span className="flex flex-col">
              <strong className="text-heading">{title}</strong>
              <span className="text-sm text-muted-foreground">{body}</span>
            </span>
          </li>
        ))}
      </ul>
    </Page>
  )
}
