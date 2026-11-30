import { useState, type ComponentType, type ReactNode } from 'react'
import {
  BadgeGlyph,
  BanGlyph,
  ChatGlyph,
  CheckGlyph,
  ChevronDownGlyph,
  DetailsGlyph,
  FlagGlyph,
  LockGlyph,
  PencilGlyph,
  PinGlyph,
  ShieldGlyph,
  StarGlyph,
  TruckGlyph,
  WalletGlyph,
  XGlyph,
} from '../components/glyphs'
import { Lead, Page } from '../components/ui/page'
import { Link, useRouter, useSearchParams } from '../lib/router'
import { cn } from '../lib/utils'

type Audience = 'buyers' | 'sellers'
type Glyph = ComponentType<{ className?: string; size?: number }>

const BUYER_TIPS: { icon: Glyph; title: string; body: string }[] = [
  { icon: ChatGlyph, title: 'Agree before you pay', body: 'Price, timing, pickup and refunds.' },
  { icon: PinGlyph, title: 'Meet in public', body: 'Busy campus spots for in-person swaps.' },
  { icon: WalletGlyph, title: 'Pay the seller directly', body: "Pride Market doesn't handle money." },
  { icon: StarGlyph, title: 'Check the ratings', body: 'See what other students say first.' },
]

const SELLER_TIPS: { icon: Glyph; title: string; body: string }[] = [
  { icon: BadgeGlyph, title: 'Students only', body: 'Every seller is a verified current student.' },
  { icon: PencilGlyph, title: 'Be honest', body: 'Keep prices and availability up to date.' },
  { icon: TruckGlyph, title: 'Explain pickup & refunds', body: 'Buyers should know what to expect.' },
  { icon: LockGlyph, title: 'Protect your number', body: 'Use Instagram, email or a site instead.' },
]

const ALLOWED = ['Handmade & resale goods', 'Hair, nails & beauty', 'Food & baked goods (follow campus rules)', 'Tutoring & services', 'Events & tickets']
const NOT_ALLOWED = [
  'Unlawful or unsafe items',
  'Doing others’ assignments',
  'Fake or misleading claims',
  'University logos or “official” claims',
  'Anything banned by campus policy',
]

const CHECKLIST = [
  'I know the total price',
  'I know when and where pickup or delivery happens',
  'I know the refund policy',
  'We’re meeting somewhere public',
]

const FAQ: { q: string; a: ReactNode }[] = [
  {
    q: 'What happens when I report something?',
    a: 'An administrator reviews every report. They can keep the listing or review, ask for changes, or hide it. Reports are confidential and every decision is logged.',
  },
  {
    q: 'Who can leave a review?',
    a: 'Any student signed in with a verified Lincoln email. One review per seller (you can edit it), and sellers can’t review themselves. Sellers can post a public reply.',
  },
  {
    q: 'What do you do with my data?',
    a: 'Only signed-in Lincoln students can browse. University emails are never shown publicly, and reviews show only a first name and last initial. Contact taps are counted anonymously.',
  },
  {
    q: 'Is this run by Lincoln University?',
    a: 'No. Pride Market is an independent student project and is not endorsed by the university.',
  },
]

export function GuidelinesPage() {
  const params = useSearchParams()
  const { navigate } = useRouter()
  const audience: Audience = params.get('for') === 'sellers' ? 'sellers' : 'buyers'
  const setAudience = (a: Audience) => navigate(a === 'sellers' ? '/guidelines?for=sellers' : '/guidelines', { replace: true })

  return (
    <Page narrow>
      <h1>Guidelines &amp; safety</h1>
      <Lead>Simple rules that keep buying and selling on campus safe.</Lead>

      {/* Toggle buttons (aria-pressed) rather than tabs: two choices, no arrow-key pattern needed. */}
      <div role="group" aria-label="Show guidelines for" className="my-5 grid grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-1">
        {(['buyers', 'sellers'] as const).map((a) => (
          <button
            key={a}
            type="button"
            aria-pressed={audience === a}
            onClick={() => setAudience(a)}
            className={cn(
              'min-h-11 rounded-xl bg-transparent font-semibold text-muted-foreground',
              audience === a && 'bg-primary text-primary-foreground',
            )}
          >
            {a === 'buyers' ? 'I’m buying' : 'I’m selling'}
          </button>
        ))}
      </div>

      <TipGrid tips={audience === 'buyers' ? BUYER_TIPS : SELLER_TIPS} />

      {audience === 'buyers' ? <BeforeYouPay /> : <AllowedLists />}

      <section aria-labelledby="report-h" className="card my-6 flex items-center gap-4 p-5">
        <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-destructive-tint text-destructive">
          <FlagGlyph size={26} />
        </span>
        <div>
          <h2 id="report-h" className="m-0 text-lg">See something wrong?</h2>
          <p className="m-0 text-muted-foreground">
            Tap <strong className="text-heading">Report</strong> on any listing or review. It's anonymous.
          </p>
        </div>
      </section>

      <h2 className="mt-8">Quick answers</h2>
      <div className="mt-3 grid gap-2">
        {FAQ.map((f) => (
          <details key={f.q} className="group card overflow-hidden">
            <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-5 py-3 font-semibold text-heading [&::-webkit-details-marker]:hidden">
              {f.q}
              <ChevronDownGlyph className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" size={20} />
            </summary>
            <p className="m-0 px-5 pb-4 text-muted-foreground">{f.a}</p>
          </details>
        ))}
      </div>

      <p className="mt-6 text-sm text-muted-foreground">
        Questions? See <Link to="/about">About Pride Market</Link>.
      </p>
    </Page>
  )
}

function TipGrid({ tips }: { tips: { icon: Glyph; title: string; body: string }[] }) {
  return (
    <ul role="list" className="m-0 grid list-none grid-cols-2 gap-3 p-0">
      {tips.map(({ icon: Icon, title, body }) => (
        <li key={title} className="card flex flex-col gap-2 p-4">
          <span aria-hidden="true" className="grid size-11 place-items-center rounded-2xl bg-accent text-primary">
            <Icon size={24} />
          </span>
          <strong className="leading-snug text-heading">{title}</strong>
          <span className="text-sm text-muted-foreground">{body}</span>
        </li>
      ))}
    </ul>
  )
}

/** A tick-off checklist; ticks aren't saved anywhere, it's just a quick self-check. */
function BeforeYouPay() {
  const [done, setDone] = useState<boolean[]>(() => CHECKLIST.map(() => false))
  const count = done.filter(Boolean).length
  const all = count === CHECKLIST.length
  return (
    <section aria-labelledby="pay-h" className="card my-6 p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 id="pay-h" className="m-0 flex items-center gap-2 text-lg">
          <ShieldGlyph className="text-primary" size={22} /> Before you pay
        </h2>
        <span className="text-sm font-semibold text-muted-foreground tabular-nums" aria-hidden="true">
          {count}/{CHECKLIST.length}
        </span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
        <div className="h-full rounded-full bg-success transition-[width]" style={{ width: `${(count / CHECKLIST.length) * 100}%` }} />
      </div>
      <ul role="list" className="m-0 mt-3 grid list-none gap-1 p-0">
        {CHECKLIST.map((item, i) => (
          <li key={item}>
            <label className="m-0 flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 font-normal hover:bg-secondary">
              <input
                type="checkbox"
                className="size-5 shrink-0 accent-success"
                checked={done[i]}
                onChange={() => setDone((d) => d.map((v, j) => (j === i ? !v : v)))}
              />
              <span className={cn(done[i] && 'text-muted-foreground line-through')}>{item}</span>
            </label>
          </li>
        ))}
      </ul>
      <p role="status" className={cn('mt-2 mb-0 text-sm font-semibold', all ? 'text-success' : 'sr-only')}>
        {all ? '✓ You’re good to go.' : `${count} of ${CHECKLIST.length} checked`}
      </p>
    </section>
  )
}

function AllowedLists() {
  return (
    <section aria-labelledby="allowed-h" className="my-6">
      <h2 id="allowed-h" className="sr-only">What you can and can’t sell</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="card p-5">
          <h3 className="mt-0 mb-3 flex items-center gap-2 text-base text-success">
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-success-tint">
              <CheckGlyph size={16} />
            </span>
            Welcome
          </h3>
          <ul role="list" className="m-0 grid list-none gap-2 p-0">
            {ALLOWED.map((t) => (
              <li key={t} className="flex gap-2">
                <CheckGlyph className="mt-0.5 shrink-0 text-success" size={18} />
                {t}
              </li>
            ))}
          </ul>
        </div>
        <div className="card p-5">
          <h3 className="mt-0 mb-3 flex items-center gap-2 text-base text-destructive">
            <span aria-hidden="true" className="grid size-7 place-items-center rounded-full bg-destructive-tint">
              <BanGlyph size={16} />
            </span>
            Not allowed
          </h3>
          <ul role="list" className="m-0 grid list-none gap-2 p-0">
            {NOT_ALLOWED.map((t) => (
              <li key={t} className="flex gap-2">
                <XGlyph className="mt-0.5 shrink-0 text-destructive" size={18} />
                {t}
              </li>
            ))}
          </ul>
        </div>
      </div>
      <p className="mt-3 flex items-center gap-2 text-sm text-muted-foreground">
        <DetailsGlyph size={18} /> Breaking these can get a listing hidden or seller access removed.
      </p>
    </section>
  )
}
