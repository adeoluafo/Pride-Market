// Web Push (the standard behind phone and browser notifications), with VAPID to prove the pushes come
// from Pride Market. Pushes are empty "you have something new" signals: the service worker (public/sw.js)
// then fetches the notification text itself, so no payload encryption is needed and nothing private is
// handed to the push services.

import { isPushEndpoint, loadVapid, vapidToken, type Vapid } from '../../shared/webpush.ts'

export { isPushEndpoint }

/** The server's push keys, or null when the VAPID_PRIVATE_JWK secret isn't set. */
export function getVapid(env: Env): Promise<Vapid | null> {
  return loadVapid(env.VAPID_PRIVATE_JWK)
}

/**
 * Wakes up every device the user turned notifications on for. Devices that have unsubscribed
 * (the push service answers 404/410) are forgotten. Never throws.
 */
export async function pushToUser(env: Env, userId: string, subject: string): Promise<void> {
  try {
    const vapid = await getVapid(env)
    if (!vapid) return
    const { results } = await env.DB.prepare(`SELECT id, endpoint FROM push_subscriptions WHERE user_id = ?`)
      .bind(userId)
      .all<{ id: string; endpoint: string }>()
    await Promise.all(
      results.map(async (s) => {
        if (!isPushEndpoint(s.endpoint)) return
        const res = await fetch(s.endpoint, {
          method: 'POST',
          headers: {
            authorization: `vapid t=${await vapidToken(vapid, s.endpoint, subject)}, k=${vapid.publicKey}`,
            ttl: '86400',
            urgency: 'normal',
            'content-length': '0',
          },
        })
        if (res.status === 404 || res.status === 410) {
          await env.DB.prepare(`DELETE FROM push_subscriptions WHERE id = ?`).bind(s.id).run()
        } else if (!res.ok) {
          console.error(JSON.stringify({ level: 'warn', message: 'push failed', status: res.status, host: new URL(s.endpoint).hostname }))
        }
      }),
    )
  } catch (err) {
    console.error(JSON.stringify({ level: 'warn', message: 'push failed', error: String(err) }))
  }
}
