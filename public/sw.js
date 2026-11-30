// Pride Market service worker: phone/browser notifications only (no offline caching).
// A push from the server is just a "something new" signal. This worker then asks Pride Market for the
// newest notification (signed in, same site) and shows it, so private text never travels through the
// push services.

const IS_SAFARI = /Safari/.test(self.navigator.userAgent) && !/Chrome|Chromium|CriOS|Edg|Firefox|FxiOS/.test(self.navigator.userAgent)

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const visible = windows.find((w) => w.visibilityState === 'visible')
      // App open on screen: it shows its own banner. (Safari requires a system notification for every
      // push, so there we show both.)
      if (visible) {
        visible.postMessage({ type: 'pm:notifications' })
        if (!IS_SAFARI) return
      }

      let title = 'Pride Market'
      let body = 'You have a new notification.'
      let link = '/notifications'
      let id = null
      try {
        const res = await fetch('/api/v1/me/notifications', { credentials: 'same-origin', headers: { accept: 'application/json' } })
        if (res.status === 401) {
          // Signed out on this device: stop notifications here.
          const sub = await self.registration.pushManager.getSubscription()
          await sub?.unsubscribe()
          body = 'Sign in to see your notifications.'
          link = '/signin'
        } else if (res.ok) {
          const data = await res.json()
          const newest = data.items.find((n) => !n.read)
          if (newest) ({ title, body, link, id } = newest)
          if (self.navigator.setAppBadge) self.navigator.setAppBadge(data.unread).catch(() => {})
        }
      } catch {
        /* offline: show the generic message */
      }
      await self.registration.showNotification(title, {
        body,
        tag: id ?? 'pride-market',
        renotify: true,
        icon: '/icons/icon-192.png',
        badge: '/icons/icon-192.png',
        data: { link, id },
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const { link = '/notifications', id = null } = event.notification.data ?? {}
  event.waitUntil(
    (async () => {
      if (id) {
        await fetch('/api/v1/me/notifications/read', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ ids: [id] }),
        }).catch(() => {})
      }
      const url = new URL(link, self.location.origin).href
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin)
      if (open) {
        await open.focus()
        open.postMessage({ type: 'pm:navigate', link })
        return
      }
      await self.clients.openWindow(url)
    })(),
  )
})
