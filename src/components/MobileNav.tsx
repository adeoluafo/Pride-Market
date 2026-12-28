import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { useInstall } from '../lib/install'
import { Link, useRouter } from '../lib/router'
import { useTour } from '../lib/tour'
import { cn } from '../lib/utils'
import { ChevronIcon, CloseIcon, GridIcon, HomeIcon, MoreIcon, SearchIcon, ShareIcon, StoreIcon, TagIcon } from './icons'
import { ThemeSelect } from './ThemeControls'

/*
 * Phone navigation (hidden from tablet width up): an iPhone-style tab bar fixed to the bottom of the
 * screen, plus a "More" sheet that slides up with the less-used pages and settings.
 */

const tab =
  'flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 bg-transparent px-1 pt-1.5 pb-1 ' +
  'text-[0.68rem] font-semibold text-muted-foreground no-underline hover:text-heading'
const activeTab = 'text-primary hover:text-primary'

export function MobileTabBar() {
  const { user } = useAuth()
  const { location } = useRouter()
  const path = location.pathname
  const [moreOpen, setMoreOpen] = useState(false)
  const seller = user?.studentStatus === 'approved'

  const is = {
    home: path === '/',
    explore: path === '/explore' || path.startsWith('/listings/'),
    sellers: path === '/sellers' || path.startsWith('/b/'),
    sell: path === '/sell' || path.startsWith('/dashboard'),
    more: ['/account', '/about', '/guidelines', '/admin'].includes(path),
  }
  // tourId: the guided tour finds the tab by this name (see Tour.tsx).
  const item = (to: string, active: boolean, icon: ReactNode, label: string, tourId?: string) => (
    <Link to={to} className={cn(tab, active && activeTab)} aria-current={active ? 'page' : undefined} data-tour={tourId}>
      {icon}
      {label}
    </Link>
  )

  return (
    <>
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-border bg-card/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        {item('/', is.home, <HomeIcon />, 'Home')}
        {item('/explore', is.explore, <SearchIcon />, 'Explore', 'explore')}
        {item('/sellers', is.sellers, <StoreIcon />, 'Sellers', 'sellers')}
        {seller
          ? item('/dashboard', is.sell, <GridIcon />, 'Dashboard', 'sell')
          : item('/sell', is.sell, <TagIcon />, 'Sell', 'sell')}
        <button
          type="button"
          data-tour="more"
          className={cn(tab, (is.more || moreOpen) && activeTab)}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={() => setMoreOpen(true)}
        >
          <MoreIcon />
          More
        </button>
      </nav>
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} />
    </>
  )
}

const row =
  'flex min-h-12 w-full items-center justify-between gap-3 rounded-xl bg-transparent px-4 py-3 text-left text-base font-semibold text-heading no-underline hover:bg-secondary hover:text-heading'

function MoreSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const { user, signOut } = useAuth()
  const { navigate } = useRouter()
  const install = useInstall()
  const tour = useTour()
  const [showIosHelp, setShowIosHelp] = useState(false)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  const close = () => {
    setShowIosHelp(false)
    onClose()
  }
  const go = (to: string) => () => {
    close()
    navigate(to)
  }
  const linkRow = (to: string, label: ReactNode) => (
    <li>
      <button type="button" className={row} onClick={go(to)}>
        <span>{label}</span>
        <ChevronIcon />
      </button>
    </li>
  )

  return (
    <dialog
      ref={ref}
      aria-label="More"
      onClose={close}
      // Tap outside the sheet (on the dimmed backdrop) to close it.
      onClick={(e) => e.target === e.currentTarget && close()}
      className={cn(
        'mx-0 mt-auto mb-0 max-h-[85svh] w-full max-w-none overflow-y-auto rounded-t-2xl border-0 bg-card p-0 text-foreground shadow-dialog',
        'backdrop:bg-navy/55 md:hidden',
      )}
    >
      <div className="px-3 pt-2 pb-[calc(1rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-border" aria-hidden="true" />
        <div className="flex items-center justify-between px-4 pb-1">
          <h2 className="m-0 text-lg">More</h2>
          <button
            type="button"
            onClick={close}
            className="grid size-10 place-items-center rounded-full bg-secondary text-heading"
            aria-label="Close"
          >
            <CloseIcon />
          </button>
        </div>

        <ul role="list" className="m-0 grid list-none gap-0.5 p-0">
          {user ? (
            <>
              {linkRow('/account', <>Your account <span className="font-normal text-muted-foreground">· {user.fullName.split(' ')[0]}</span></>)}
              {user.role === 'admin' && linkRow('/admin', 'Admin: seller approvals')}
            </>
          ) : (
            <>
              {linkRow('/signin', 'Sign in')}
              {linkRow('/signup', 'Create an account')}
            </>
          )}
          {linkRow('/about', 'About Pride Market')}
          {linkRow('/guidelines', 'Guidelines & safety')}
          {user && (
            <li>
              <button
                type="button"
                className={row}
                onClick={() => {
                  close()
                  tour.start()
                }}
              >
                <span>Take the tour</span>
                <ChevronIcon />
              </button>
            </li>
          )}

          {!install.standalone && (install.canPrompt || install.ios) && (
            <li>
              <button
                type="button"
                className={row}
                onClick={async () => {
                  if (install.canPrompt) {
                    await install.prompt()
                    close()
                  } else setShowIosHelp((s) => !s)
                }}
                aria-expanded={install.ios ? showIosHelp : undefined}
              >
                <span>Add to Home Screen</span>
                <ChevronIcon />
              </button>
              {showIosHelp && <IosInstallSteps className="mx-4 mb-2" />}
            </li>
          )}
        </ul>

        <div className="mt-3 border-t border-border px-4 pt-4">
          <ThemeSelect />
        </div>

        {user && (
          <button
            type="button"
            className={cn(row, 'mt-2 text-destructive hover:text-destructive')}
            onClick={async () => {
              close()
              await signOut()
              navigate('/', { replace: true })
            }}
          >
            Sign out
          </button>
        )}
      </div>
    </dialog>
  )
}

/** iPhone install instructions; Safari offers no install button that a website can trigger. */
export function IosInstallSteps({ className }: { className?: string }) {
  return (
    <ol className={cn('m-0 rounded-xl bg-secondary py-3 pr-3 pl-8 text-sm text-foreground', className)}>
      <li>
        Tap the <strong>Share</strong> button <ShareIcon className="inline align-text-bottom text-primary" /> in your
        browser's toolbar.
      </li>
      <li>
        Scroll down and tap <strong>Add to Home Screen</strong>.
      </li>
      <li>
        Tap <strong>Add</strong>. Pride Market opens like an app from your home screen.
      </li>
    </ol>
  )
}
