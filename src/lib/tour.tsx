import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { useAuth } from './auth'
import { useRouter } from './router'
import { FOCUSED_PATHS } from './utils'

/*
 * The guided tour: a few tips that point at the main buttons (tabs, bell, profile).
 * It starts by itself once per person on each device, the first time they're signed in,
 * and anyone can replay it from "More" (phones) or the footer (computers).
 */

interface TourState {
  /** Is the tour showing right now? */
  open: boolean
  /** Show the tour from the beginning (the "Take the tour" buttons). */
  start: () => void
  /** Close the tour and remember it was seen. */
  finish: () => void
}

const TourContext = createContext<TourState>({ open: false, start: () => {}, finish: () => {} })

/** Wait this long after the launch screen goes, so the page has drawn before the tour points at it. */
const START_DELAY_MS = 700

const seenKey = (email: string) => `pm-tour-done:${email}`

function hasSeen(email: string): boolean {
  try {
    // "pm-tour-auto" = "off" stops it starting by itself on this device (used by the browser tests).
    return localStorage.getItem(seenKey(email)) !== null || localStorage.getItem('pm-tour-auto') === 'off'
  } catch {
    return true // storage blocked (e.g. private mode): don't nag on every visit
  }
}

function markSeen(email: string) {
  try {
    localStorage.setItem(seenKey(email), new Date().toISOString())
  } catch {
    /* storage blocked: nothing to remember it in */
  }
}

export function TourProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const { location } = useRouter()
  const [open, setOpen] = useState(false)
  const email = user?.email
  const onAuthPage = FOCUSED_PATHS.includes(location.pathname)

  // First visit while signed in: start after the launch screen has gone.
  useEffect(() => {
    if (!email || open || onAuthPage || hasSeen(email)) return
    let delay: ReturnType<typeof setTimeout> | undefined
    const poll = setInterval(() => {
      if (document.getElementById('splash')) return
      clearInterval(poll)
      delay = setTimeout(() => setOpen(true), START_DELAY_MS)
    }, 150)
    return () => {
      clearInterval(poll)
      clearTimeout(delay)
    }
  }, [email, open, onAuthPage])

  // Signing out (or switching accounts) closes it.
  const [lastEmail, setLastEmail] = useState(email)
  if (email !== lastEmail) {
    setLastEmail(email)
    setOpen(false)
  }

  const start = useCallback(() => setOpen(true), [])
  const finish = useCallback(() => {
    if (email) markSeen(email)
    setOpen(false)
  }, [email])

  const value = useMemo(() => ({ open: open && Boolean(email), start, finish }), [open, email, start, finish])
  return <TourContext.Provider value={value}>{children}</TourContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components -- the hook belongs with its provider
export function useTour() {
  return useContext(TourContext)
}
