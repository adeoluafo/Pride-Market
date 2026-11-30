import { useSyncExternalStore } from 'react'

/*
 * "Add to Home Screen" support.
 * - Android/Chrome fire `beforeinstallprompt`; we keep that event so our own Install button can show the
 *   browser's install dialog.
 * - iPhone/iPad never allow that: people must tap Share → "Add to Home Screen", so we show instructions.
 */

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // we show our own button instead of Chrome's mini bar
    deferred = e as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
}

/** True when the site was opened from the home-screen icon (running like an app). */
export function isStandalone(): boolean {
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

/** iPhone, iPod or iPad (iPadOS reports itself as a Mac with a touch screen). */
export function isIOS(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

export function useInstall() {
  const canPrompt = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => deferred !== null,
  )
  return {
    /** Browser can show its own install dialog (Android/Chrome). */
    canPrompt,
    /** Needs manual Share → Add to Home Screen instructions. */
    ios: isIOS(),
    standalone: isStandalone(),
    async prompt(): Promise<boolean> {
      if (!deferred) return false
      const e = deferred
      deferred = null
      notify()
      await e.prompt()
      return (await e.userChoice).outcome === 'accepted'
    },
  }
}

const DISMISS_KEY = 'pm-install-dismissed'
const DISMISS_DAYS = 30

export function installBannerDismissed(): boolean {
  try {
    const at = Number(localStorage.getItem(DISMISS_KEY) ?? 0)
    return Date.now() - at < DISMISS_DAYS * 86_400_000
  } catch {
    return false
  }
}

export function dismissInstallBanner() {
  try {
    localStorage.setItem(DISMISS_KEY, String(Date.now()))
  } catch {
    /* storage blocked: it just shows again next visit */
  }
}
