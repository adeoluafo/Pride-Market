import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { useRouter } from '../lib/router'
import { useTour } from '../lib/tour'
import { cn } from '../lib/utils'
import { HeartGlyph, UserGlyph } from './glyphs'
import { BellIcon, GridIcon, MoreIcon, SearchIcon, StoreIcon, TagIcon } from './icons'
import { Button } from './ui/button'

/*
 * Guided tour: dims the screen and spotlights one real button at a time, with a short tip.
 * Buttons are found by their data-tour="..." attribute (in Layout.tsx and MobileNav.tsx).
 * Phones and computers have different buttons, so a step is skipped when its button isn't on screen.
 */

interface Step {
  /** data-tour value of the button to spotlight. No target = a card in the middle of the screen. */
  target?: string
  icon: ReactNode
  title: string
  body: string
}

function buildSteps(seller: boolean, phone: boolean): Step[] {
  return [
    { icon: <HeartGlyph />, title: 'Welcome to Pride Market', body: 'A quick look around. It takes 20 seconds.' },
    { target: 'explore', icon: <SearchIcon />, title: 'Explore', body: 'Search every listing. Filter by category or price.' },
    { target: 'sellers', icon: <StoreIcon />, title: 'Sellers', body: 'Every student storefront, with star ratings.' },
    seller
      ? { target: 'sell', icon: <GridIcon />, title: 'Your dashboard', body: 'Edit your storefront, add listings and see your views.' }
      : { target: 'sell', icon: <TagIcon />, title: 'Sell', body: 'Run a business? Apply for a free storefront.' },
    { target: 'bell', icon: <BellIcon />, title: 'Notifications', body: 'New reviews, replies and students who want to reach you.' },
    { target: 'profile', icon: <UserGlyph />, title: 'Your account', body: 'Add a profile photo and manage your account.' },
    { target: 'more', icon: <MoreIcon />, title: 'More', body: 'About, guidelines, light or dark mode, and this tour again.' },
    {
      icon: <HeartGlyph />,
      title: "You're all set",
      body: `Replay this tour any time from ${phone ? 'More' : 'the bottom of any page'}.`,
    },
  ]
}

/** The on-screen copy of a button. Phones and computers each have their own, and the other one is hidden. */
function findTarget(id: string): HTMLElement | null {
  const all = document.querySelectorAll<HTMLElement>(`[data-tour="${id}"]`)
  return Array.from(all).find((el) => el.getClientRects().length > 0) ?? null
}

/** Space between the spotlight ring and the button, and between the spotlight and the tip. */
const RING = 6
const GAP = 14
const GUTTER = 16

/** The ring around the button, kept a few pixels inside the screen so its edge always shows (e.g. the tab bar). */
function spotlightStyle(rect: DOMRect): CSSProperties {
  const edge = 3
  const top = Math.max(rect.top - RING, edge)
  const left = Math.max(rect.left - RING, edge)
  const bottom = Math.min(rect.bottom + RING, window.innerHeight - edge)
  const right = Math.min(rect.right + RING, window.innerWidth - edge)
  return { top, left, width: right - left, height: bottom - top, boxShadow: '0 0 0 200vmax rgb(10 18 40 / 0.7)' }
}

export function Tour() {
  const { open, finish } = useTour()
  const { user } = useAuth()
  const { navigate, location } = useRouter()
  // From the home page the last button takes you to Explore. Anywhere else (say, a storefront
  // someone shared with you) it just closes, so you stay where you were.
  const onHome = location.pathname === '/'
  const dialog = useRef<HTMLDialogElement>(null)
  const card = useRef<HTMLDivElement>(null)
  const [steps, setSteps] = useState<Step[]>([])
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState<DOMRect | null>(null)
  const [cardHeight, setCardHeight] = useState(0)
  const seller = user?.studentStatus === 'approved'

  // Opening: pick the steps whose buttons are on this screen, then show it as a modal
  // (the browser keeps keyboard focus inside it, and Esc closes it).
  useEffect(() => {
    const d = dialog.current
    if (!d) return
    if (open && !d.open) {
      const phone = findTarget('more') !== null // the More tab only exists on phones
      setSteps(buildSteps(seller, phone).filter((s) => !s.target || findTarget(s.target)))
      setIndex(0)
      d.showModal()
    }
    if (!open && d.open) d.close()
  }, [open, seller])

  const step = steps[index] as Step | undefined
  const last = index === steps.length - 1

  // Measure the spotlighted button, and again whenever the screen size changes.
  useLayoutEffect(() => {
    if (!open || !step) return
    const measure = () => {
      setRect(step.target ? (findTarget(step.target)?.getBoundingClientRect() ?? null) : null)
      setCardHeight(card.current?.offsetHeight ?? 0)
    }
    measure()
    window.addEventListener('resize', measure)
    window.addEventListener('scroll', measure, true)
    return () => {
      window.removeEventListener('resize', measure)
      window.removeEventListener('scroll', measure, true)
    }
  }, [open, step])

  // Each new tip gets keyboard focus, so screen readers read it out.
  useEffect(() => {
    if (open && step) card.current?.focus()
  }, [open, step])

  const next = () => (last ? done(onHome ? '/explore' : undefined) : setIndex((i) => i + 1))
  const back = () => setIndex((i) => Math.max(0, i - 1))
  function done(to?: string) {
    finish()
    if (to) navigate(to)
  }

  // Where the tip goes: under a button near the top of the screen, above one near the bottom.
  let cardStyle: CSSProperties = {}
  if (rect) {
    const vw = window.innerWidth
    const vh = window.innerHeight
    const width = Math.min(340, vw - GUTTER * 2)
    const left = Math.min(Math.max(rect.left + rect.width / 2 - width / 2, GUTTER), vw - GUTTER - width)
    const below = rect.top + rect.height / 2 < vh / 2
    cardStyle = below
      ? { width, left, top: Math.min(rect.bottom + RING + GAP, vh - GUTTER - cardHeight) }
      : { width, left, bottom: Math.min(vh - rect.top + RING + GAP, vh - GUTTER - cardHeight) }
  }

  return (
    <dialog
      ref={dialog}
      aria-label="Guided tour"
      onCancel={() => done()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') next()
        if (e.key === 'ArrowLeft') back()
      }}
      className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none overflow-hidden border-0 bg-transparent p-0 text-foreground backdrop:bg-transparent"
    >
      {/* The dimmed screen with a see-through ring around the button. */}
      {rect ? (
        // The huge shadow dims everything outside the ring. (An outline, not a Tailwind ring:
        // rings are drawn with box-shadow too, and this shadow would replace it.)
        <div
          aria-hidden="true"
          data-tour-spotlight
          className="pointer-events-none fixed rounded-2xl outline-3 outline-orange"
          style={spotlightStyle(rect)}
        />
      ) : (
        <div aria-hidden="true" className="fixed inset-0 bg-[rgb(10_18_40/0.7)]" />
      )}

      {step && (
        <div
          ref={card}
          tabIndex={-1}
          role="group"
          aria-labelledby="tour-title"
          aria-describedby="tour-body"
          style={cardStyle}
          className={cn(
            'fixed rounded-2xl bg-card p-5 shadow-dialog outline-none',
            !rect && 'top-1/2 left-1/2 w-[min(340px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 text-center',
          )}
        >
          <div className={cn('mb-3 flex items-center gap-3', !rect && 'flex-col')}>
            <span
              aria-hidden="true"
              className={cn('grid shrink-0 place-items-center rounded-full bg-orange/15 text-orange', rect ? 'size-11' : 'size-14')}
            >
              {step.icon}
            </span>
            <h2 id="tour-title" className="m-0 text-lg leading-snug">
              {step.title}
            </h2>
          </div>
          <p id="tour-body" className="m-0 text-muted-foreground">
            {step.body}
          </p>

          {/* Progress dots */}
          <p className="sr-only">
            Step {index + 1} of {steps.length}
          </p>
          <div aria-hidden="true" className={cn('mt-4 flex gap-1.5', !rect && 'justify-center')}>
            {steps.map((s, i) => (
              <span key={s.title} className={cn('h-1.5 rounded-full', i === index ? 'w-5 bg-primary' : 'w-1.5 bg-border')} />
            ))}
          </div>

          <div className="mt-4 flex items-center gap-2">
            {!last && (
              <Button variant="secondary" className="mr-auto px-3 py-2 text-sm" onClick={() => done()}>
                Skip tour
              </Button>
            )}
            {index > 0 && !last && (
              <Button variant="secondary" className="px-3 py-2 text-sm" onClick={back}>
                Back
              </Button>
            )}
            <Button className={cn('px-4 py-2 text-sm', last && 'w-full')} onClick={next}>
              {index === 0 ? 'Show me' : last ? (onHome ? 'Start exploring' : 'Done') : 'Next'}
            </Button>
          </div>
        </div>
      )}
    </dialog>
  )
}
