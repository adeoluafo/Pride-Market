import { useEffect, useRef, useState } from 'react'
import type { NotificationKind } from '../../shared/notifications'
import { useNotifications } from '../lib/notifications'
import { Link, useRouter } from '../lib/router'
import { cn } from '../lib/utils'
import { BadgeGlyph, ChatGlyph, FlagGlyph, StarGlyph } from './glyphs'
import { BellIcon, CloseIcon } from './icons'

/** How long a banner stays up (paused while hovered or focused). */
const BANNER_MS = 6000

const KIND_ICON: Partial<Record<NotificationKind, typeof StarGlyph>> = {
  review_new: StarGlyph,
  review_updated: StarGlyph,
  review_reply: ChatGlyph,
  contact: ChatGlyph,
  seller_approved: BadgeGlyph,
  seller_rejected: BadgeGlyph,
  admin_seller_request: BadgeGlyph,
  admin_review_report: FlagGlyph,
}

/** The app's icon (orange "P" on Lincoln blue), like the sender icon on a phone notification. */
function AppIcon({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      style={{ fontFamily: "'Graduate', Georgia, serif" }}
      className={cn('grid size-10 shrink-0 place-items-center rounded-xl bg-[#0e2147] text-xl text-[#f58025]', className)}
    >
      P
    </span>
  )
}

export function KindIcon({ kind }: { kind: NotificationKind }) {
  const Icon = KIND_ICON[kind]
  if (!Icon) return <AppIcon />
  return (
    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-orange-dark">
      <Icon size={22} />
    </span>
  )
}

/** Header bell, next to the theme button. Red badge = unread count. */
export function NotificationBell() {
  const { unread } = useNotifications()
  const label = unread ? `Notifications, ${unread} unread` : 'Notifications'
  return (
    <Link
      to="/notifications"
      aria-label={label}
      title={label}
      className="relative grid size-10 place-items-center rounded-lg border border-navy-line text-nav-text no-underline hover:bg-navy-light hover:text-white aria-[current=page]:bg-navy-light aria-[current=page]:text-white"
    >
      <BellIcon />
      {unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-navy bg-[#d70015] px-1 text-[0.7rem] leading-none font-bold text-white"
        >
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  )
}

/**
 * Slides down from the top when new activity arrives, like a message notification on a phone.
 * Tap to open it; it hides itself after a few seconds, or swipe it up / press the X.
 */
export function NotificationBanner() {
  const { banner, dismissBanner, markRead } = useNotifications()
  const { navigate, location } = useRouter()
  const [paused, setPaused] = useState(false)
  const startY = useRef<number | null>(null)
  const onListPage = location.pathname === '/notifications'

  useEffect(() => {
    if (!banner || paused) return
    const t = window.setTimeout(dismissBanner, BANNER_MS)
    return () => window.clearTimeout(t)
  }, [banner, paused, dismissBanner])

  // Already looking at the list: no need for a banner too.
  useEffect(() => {
    if (banner && onListPage) dismissBanner()
  }, [banner, onListPage, dismissBanner])

  if (!banner || onListPage) return null

  const open = () => {
    void markRead(banner.ids)
    dismissBanner()
    navigate(banner.link)
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-[calc(env(safe-area-inset-top)+0.5rem)] z-50 px-3"
    >
      <div
        key={banner.key}
        className="notif-banner relative mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-border bg-card/95 p-3 pr-10 shadow-[0_12px_32px_rgb(0_0_0/0.25)] backdrop-blur-md"
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onTouchStart={(e) => {
          startY.current = e.touches[0].clientY
          setPaused(true)
        }}
        onTouchEnd={(e) => {
          const dy = startY.current === null ? 0 : e.changedTouches[0].clientY - startY.current
          startY.current = null
          setPaused(false)
          if (dy < -30) dismissBanner()
        }}
      >
        <button type="button" onClick={open} className="flex min-w-0 flex-1 items-start gap-3 bg-transparent p-0 text-left">
          <AppIcon />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">
              Pride Market<span className="font-normal normal-case">now</span>
            </span>
            <span className="block font-semibold text-heading">{banner.title}</span>
            {banner.body && <span className="line-clamp-2 block text-sm text-foreground">{banner.body}</span>}
          </span>
        </button>
        <button
          type="button"
          onClick={dismissBanner}
          aria-label="Dismiss notification"
          className="absolute top-2 right-2 grid size-8 place-items-center rounded-full bg-transparent text-muted-foreground hover:bg-muted"
        >
          <CloseIcon />
        </button>
      </div>
    </div>
  )
}

