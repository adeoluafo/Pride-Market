/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { AppNotification } from '../../shared/notifications'
import { notificationApi } from './api'
import { useAuth } from './auth'
import { useRouter } from './router'

/** How often to check for new activity while the app is open and on screen. */
const POLL_MS = 30_000
/** Once per browser session we show a banner for anything unread when the app opens. */
const OPEN_BANNER_KEY = 'pm-notif-open-banner'

export interface Banner {
  key: string
  title: string
  body: string
  link: string
  /** Notification ids to mark read when the banner is tapped. */
  ids: string[]
}

interface NotificationsValue {
  items: AppNotification[] | undefined
  unread: number
  banner: Banner | null
  dismissBanner: () => void
  refresh: () => Promise<void>
  markRead: (ids?: string[]) => Promise<void>
}

const Ctx = createContext<NotificationsValue | null>(null)

// A grouped notification gets a newer createdAt when it changes, so id + time identifies "this version".
const versionKey = (n: AppNotification) => `${n.id}@${n.createdAt}`

function toBanner(fresh: AppNotification[]): Banner {
  if (fresh.length === 1) {
    const n = fresh[0]
    return { key: versionKey(n), title: n.title, body: n.body, link: n.link, ids: [n.id] }
  }
  return {
    key: fresh.map(versionKey).join('|'),
    title: `${fresh.length} new notifications`,
    body: fresh[0].title,
    link: '/notifications',
    ids: [],
  }
}

/** Sets the number on the home-screen app icon where the device supports it. */
function setAppBadge(n: number) {
  const nav = navigator as Navigator & { setAppBadge?: (n?: number) => Promise<void>; clearAppBadge?: () => Promise<void> }
  try {
    if (n > 0) nav.setAppBadge?.(n)?.catch(() => {})
    else nav.clearAppBadge?.()?.catch(() => {})
  } catch {
    /* unsupported */
  }
}

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  // A fresh state per account: signing out (or switching accounts) starts from scratch.
  return (
    <AccountNotifications key={user?.email ?? 'signed-out'} signedIn={Boolean(user)}>
      {children}
    </AccountNotifications>
  )
}

function AccountNotifications({ signedIn, children }: { signedIn: boolean; children: ReactNode }) {
  const { navigate } = useRouter()
  const [items, setItems] = useState<AppNotification[] | undefined>(undefined)
  const [unread, setUnread] = useState(0)
  const [banner, setBanner] = useState<Banner | null>(null)
  // Versions we've already seen, so only genuinely new activity pops a banner. null = first load.
  const seen = useRef<Set<string> | null>(null)

  const refresh = useCallback(async () => {
    try {
      const r = await notificationApi.list()
      const unreadItems = r.items.filter((n) => !n.read)
      if (seen.current === null) {
        let shownThisSession = false
        try {
          shownThisSession = sessionStorage.getItem(OPEN_BANNER_KEY) === '1'
          sessionStorage.setItem(OPEN_BANNER_KEY, '1')
        } catch {
          /* storage blocked */
        }
        if (unreadItems.length && !shownThisSession) setBanner(toBanner(unreadItems))
      } else {
        const fresh = unreadItems.filter((n) => !seen.current!.has(versionKey(n)))
        if (fresh.length) setBanner(toBanner(fresh))
      }
      seen.current = new Set(r.items.map(versionKey))
      setItems(r.items)
      setUnread(r.unread)
      setAppBadge(r.unread)
    } catch {
      /* offline or signed out: try again on the next tick */
    }
  }, [])

  const markRead = useCallback(async (ids?: string[]) => {
    if (ids && ids.length === 0) return
    // Update the screen straight away; the server catches up.
    setItems((list) => list?.map((n) => (!ids || ids.includes(n.id) ? { ...n, read: true } : n)))
    setUnread((u) => {
      const next = ids ? Math.max(0, u - ids.length) : 0
      setAppBadge(next)
      return next
    })
    try {
      await notificationApi.markRead(ids)
    } catch {
      /* the next refresh shows the true state */
    }
  }, [])

  useEffect(() => {
    if (!signedIn) {
      setAppBadge(0)
      return
    }
    // refresh() only sets state after the network request finishes, so this doesn't cascade renders.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh()
    const tick = () => {
      if (document.visibilityState === 'visible') void refresh()
    }
    const timer = window.setInterval(tick, POLL_MS)
    // The service worker says something new arrived (a push while the app is open).
    const onMessage = (e: MessageEvent) => {
      if (e.data?.type === 'pm:notifications') void refresh()
      // A phone notification was tapped while the app was already open: go to what it's about.
      const link = e.data?.type === 'pm:navigate' ? String(e.data.link ?? '') : ''
      if (link.startsWith('/') && !link.startsWith('//')) {
        navigate(link)
        void refresh()
      }
    }
    navigator.serviceWorker?.addEventListener('message', onMessage)
    document.addEventListener('visibilitychange', tick)
    window.addEventListener('focus', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
      window.removeEventListener('focus', tick)
      navigator.serviceWorker?.removeEventListener('message', onMessage)
    }
  }, [signedIn, refresh, navigate])

  const dismissBanner = useCallback(() => setBanner(null), [])
  const value = useMemo(
    () => ({ items, unread, banner, dismissBanner, refresh, markRead }),
    [items, unread, banner, dismissBanner, refresh, markRead],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useNotifications(): NotificationsValue {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('useNotifications must be used inside NotificationsProvider')
  return ctx
}
