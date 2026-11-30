// Phone/browser notifications ("push"): service worker registration, turning them on and off.
import { pushApi } from './api'
import { isIOS, isStandalone } from './install'

export type PushState =
  /** iPhone/iPad in Safari: notifications only work once Pride Market is added to the Home Screen. */
  | 'needs-install'
  /** This browser can't do push at all. */
  | 'unsupported'
  /** The person blocked notifications for Pride Market in their settings. */
  | 'blocked'
  | 'off'
  | 'on'

const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

/** Registers public/sw.js once the page has loaded. Safe to call when unsupported. */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

export async function getPushState(): Promise<PushState> {
  if (!supported()) return isIOS() && !isStandalone() ? 'needs-install' : 'unsupported'
  if (Notification.permission === 'denied') return 'blocked'
  const sub = await currentSubscription()
  if (sub && Notification.permission === 'granted') {
    // Re-link the device to whoever is signed in now (harmless if unchanged).
    pushApi.save(sub.toJSON()).catch(() => {})
    return 'on'
  }
  return 'off'
}

function keyBytes(b64url: string): Uint8Array<ArrayBuffer> {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Must be called from a tap/click: browsers only show the permission prompt in response to one. */
export async function turnOnPush(): Promise<PushState> {
  if (!supported()) return getPushState()
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') return permission === 'denied' ? 'blocked' : 'off'
  const reg = (await navigator.serviceWorker.getRegistration()) ?? (await navigator.serviceWorker.register('/sw.js'))
  await navigator.serviceWorker.ready
  const { key } = await pushApi.key()
  const sub =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(key) }))
  await pushApi.save(sub.toJSON())
  return 'on'
}

/** Stops notifications on this device (also used when signing out). Never throws. */
export async function turnOffPush(): Promise<void> {
  try {
    if (!supported()) return
    const sub = await currentSubscription()
    if (!sub) return
    await pushApi.remove(sub.endpoint).catch(() => {})
    await sub.unsubscribe()
  } catch {
    /* nothing to undo */
  }
}
