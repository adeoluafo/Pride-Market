import {
  renderNotification,
  type AppNotification,
  type NotificationData,
  type NotificationKind,
  type NotificationsResponse,
} from '../../shared/notifications.ts'
import { ApiError, json, newId, nowIso, readJson, type RequestContext } from '../lib/http.ts'
import { getVapid, isPushEndpoint } from '../services/push.ts'
import { requireUser } from '../services/auth.ts'

const NO_STORE = { 'cache-control': 'no-store' }
const ID_RE = /^[\w-]{1,64}$/
/** Read notifications older than this are cleaned up. */
const KEEP_DAYS = 90

interface Row {
  id: string
  kind: NotificationKind
  data: string
  link: string
  count: number
  created_at: string
  read_at: string | null
}

function toApp(r: Row): AppNotification {
  let data: NotificationData = {}
  try {
    data = JSON.parse(r.data) as NotificationData
  } catch {
    /* keep empty */
  }
  // Only ever link inside the app.
  const link = r.link.startsWith('/') && !r.link.startsWith('//') ? r.link : '/'
  return { id: r.id, kind: r.kind, ...renderNotification(r.kind, data, r.count), link, createdAt: r.created_at, read: r.read_at !== null }
}

// GET /api/v1/me/notifications
export async function listNotifications(c: RequestContext) {
  const user = await requireUser(c)
  const db = c.env.DB
  const [{ results }, unread] = await Promise.all([
    db
      .prepare(
        `SELECT id, kind, data, link, count, created_at, read_at FROM notifications
         WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT 40`,
      )
      .bind(user.id)
      .all<Row>(),
    db
      .prepare(`SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL`)
      .bind(user.id)
      .first<{ n: number }>(),
  ])
  const cutoff = new Date(Date.now() - KEEP_DAYS * 86_400_000).toISOString()
  c.ctx.waitUntil(
    db
      .prepare(`DELETE FROM notifications WHERE user_id = ? AND read_at IS NOT NULL AND created_at < ?`)
      .bind(user.id, cutoff)
      .run()
      .catch(() => {}),
  )
  const body: NotificationsResponse = { items: results.map(toApp), unread: unread?.n ?? 0 }
  return json(body, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/me/notifications/read  { ids?: string[] }  (no ids = mark everything read)
export async function markNotificationsRead(c: RequestContext) {
  const user = await requireUser(c)
  const b = (await readJson(c.request)) as { ids?: unknown } | null
  const ids = Array.isArray(b?.ids) ? b.ids.filter((x): x is string => typeof x === 'string' && ID_RE.test(x)).slice(0, 100) : null
  const now = nowIso()
  if (ids === null) {
    await c.env.DB.prepare(`UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL`).bind(now, user.id).run()
  } else if (ids.length) {
    await c.env.DB.prepare(
      `UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL AND id IN (${ids.map(() => '?').join(',')})`,
    )
      .bind(now, user.id, ...ids)
      .run()
  }
  return json({ ok: true }, { headers: NO_STORE }, c.requestId)
}

// ---------- Push notifications (phone/browser) ----------

// GET /api/v1/push/key  → { key }  The public key browsers need to subscribe.
export async function pushKey(c: RequestContext) {
  const vapid = await getVapid(c.env)
  if (!vapid) throw new ApiError('SERVICE_UNAVAILABLE', 'Phone notifications are not set up yet')
  return json({ key: vapid.publicKey }, { headers: { 'cache-control': 'public, max-age=3600' } }, c.requestId)
}

function readSubscription(b: unknown): { endpoint: string; p256dh: string; auth: string } {
  const o = (typeof b === 'object' && b !== null ? b : {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } }
  const endpoint = typeof o.endpoint === 'string' ? o.endpoint : ''
  if (!isPushEndpoint(endpoint)) throw new ApiError('VALIDATION_FAILED', 'That notification subscription is not valid')
  const key = (v: unknown) => (typeof v === 'string' && /^[\w-]{1,200}$/.test(v) ? v : '')
  return { endpoint, p256dh: key(o.keys?.p256dh), auth: key(o.keys?.auth) }
}

// POST /api/v1/me/push  { endpoint, keys }  Turn on notifications for this device (signed-in account).
export async function savePushSubscription(c: RequestContext) {
  const user = await requireUser(c)
  const sub = readSubscription(await readJson(c.request))
  const db = c.env.DB
  // A device belongs to whoever signed in on it last.
  await db
    .prepare(
      `INSERT INTO push_subscriptions (id, user_id, endpoint, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth`,
    )
    .bind(newId('psh'), user.id, sub.endpoint, sub.p256dh, sub.auth, nowIso())
    .run()
  // Keep the newest 10 devices per person.
  await db
    .prepare(
      `DELETE FROM push_subscriptions WHERE user_id = ? AND id NOT IN
         (SELECT id FROM push_subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 10)`,
    )
    .bind(user.id, user.id)
    .run()
  return json({ ok: true }, { headers: NO_STORE }, c.requestId)
}

// POST /api/v1/me/push/remove  { endpoint }  Turn off notifications for this device.
export async function removePushSubscription(c: RequestContext) {
  const user = await requireUser(c)
  const b = (await readJson(c.request)) as { endpoint?: unknown } | null
  if (typeof b?.endpoint === 'string') {
    await c.env.DB.prepare(`DELETE FROM push_subscriptions WHERE user_id = ? AND endpoint = ?`).bind(user.id, b.endpoint).run()
  }
  return json({ ok: true }, { headers: NO_STORE }, c.requestId)
}
