import { Avatar } from '../components/Avatar'
import {
  AccessGlyph,
  BadgeGlyph,
  ChatGlyph,
  DetailsGlyph,
  FlagGlyph,
  HeartGlyph,
  LinkGlyph,
  LockGlyph,
  OverviewGlyph,
  SearchGlyph,
  ShieldGlyph,
  StoreGlyph,
  WalletGlyph,
} from '../components/glyphs'
import { Page } from '../components/ui/page'
import { buttonVariants } from '../components/ui/variants'
import { Link } from '../lib/router'

type Glyph = typeof StoreGlyph

/** A grid of icon tiles, each with a two-to-four word label. Easy to scan at a glance. */
function IconGrid({ id, title, items }: { id: string; title: string; items: [Glyph, string][] }) {
  return (
    <section aria-labelledby={id} className="mt-8">
      <h2 id={id} className="mb-3 text-xl">
        {title}
      </h2>
      <ul role="list" className="m-0 grid list-none grid-cols-2 gap-3 p-0 sm:grid-cols-4">
        {items.map(([Icon, label]) => (
          <li key={label} className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-card px-2 py-4 text-center">
            <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-accent text-orange-dark">
              <Icon size={26} />
            </span>
            <span className="text-sm font-semibold text-heading">{label}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}

export function AboutPage() {
  return (
    <>
      <section className="bg-linear-to-b from-hero to-background pt-12 pb-6">
        <div className="wrapper max-w-[880px]">
          <p className="mb-2 text-sm font-bold tracking-[0.08em] text-primary uppercase">About Pride Market</p>
          <h1>Lincoln student businesses, all in one place.</h1>
        </div>
      </section>

      <Page className="max-w-[880px] pt-4">
        <IconGrid
          id="sellers"
          title="For sellers"
          items={[
            [StoreGlyph, 'Free storefront'],
            [LinkGlyph, 'One link to share'],
            [BadgeGlyph, 'Verified student badge'],
            [OverviewGlyph, 'See your views'],
          ]}
        />
        <IconGrid
          id="shoppers"
          title="For shoppers"
          items={[
            [SearchGlyph, 'Find it fast'],
            [DetailsGlyph, 'Clear prices'],
            [ChatGlyph, 'Contact sellers directly'],
            [FlagGlyph, 'Report anything'],
          ]}
        />
        <IconGrid
          id="values"
          title="What we stand for"
          items={[
            [ShieldGlyph, 'Safe'],
            [LockGlyph, 'Private'],
            [HeartGlyph, 'Honest'],
            [AccessGlyph, 'For everyone'],
          ]}
        />

        <section aria-labelledby="founder" className="card mt-8 flex items-center gap-4 p-5">
          <Avatar name="Adeoluwa" small />
          <div className="min-w-0">
            <h2 id="founder" className="mb-0.5 text-base">
              Built by Adeoluwa, CS senior
            </h2>
            <p className="m-0 text-sm text-muted-foreground">
              Questions?{' '}
              <a href="mailto:adeoluafolabi7@gmail.com" className="wrap-anywhere">
                adeoluafolabi7@gmail.com
              </a>
            </p>
          </div>
        </section>

        <p className="mt-6 flex items-start gap-3 rounded-xl bg-secondary px-4 py-3 text-sm text-muted-foreground">
          <WalletGlyph size={20} className="mt-0.5 shrink-0" />
          <span>
            An independent student project, not run or endorsed by Lincoln University. Buyers pay sellers directly.{' '}
            <Link to="/guidelines">Guidelines &amp; safety</Link>
          </span>
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:flex">
          <Link to="/explore" className={buttonVariants()}>
            Explore
          </Link>
          <Link to="/sell" className={buttonVariants({ variant: 'secondary' })}>
            Start selling
          </Link>
        </div>
      </Page>
    </>
  )
}
