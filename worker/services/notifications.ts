import type { NotificationData, NotificationKind } from '../../shared/notifications.ts'
import { newId, nowIso } from '../lib/http.ts'
import { pushToUser } from './push.ts'

/** Identifies Pride Market to the push services (required by the VAPID standard). */
const PUSH_SUBJECT = 'https://pridemarket.deoluwa.com'
/** A grouped notification that keeps growing (e.g. contact taps) buzzes the phone at most this often. */
const QUIET_MS = 5 * 60_000

interface NotifyInput {
  userId: string
  kind: NotificationKind
  data?: NotificationData
  link: string
  /**
   * Collapses repeats into the existing unread notification with the same key:
   *  - 'count':   bump its count (e.g. "3 students want to reach you")
   *  - 'replace': swap in the newest kind and data (e.g. a review edited twice)
   */
  group?: { key: string; mode: 'count' | 'replace' }
}

/**
 * Records a notification and pings the user's phones. Never throws: a notification failing must not
 * break the action that caused it. Call through ctx.waitUntil() so it doesn't slow down the response.
 */
export async function notify(env: Env, n: NotifyInput): Promise<void> {
  try {
    const db = env.DB
    const now = nowIso()
    const data = JSON.stringify(n.data ?? {})
    let push = true
    let merged = false
    if (n.group) {
      const existing = await db
        .prepare(`SELECT id, created_at FROM notifications WHERE user_id = ? AND group_key = ? AND read_at IS NULL`)
        .bind(n.userId, n.group.key)
        .first<{ id: string; created_at: string }>()
      if (existing) {
        await db
          .prepare(
            n.group.mode === 'count'
              ? `UPDATE notifications SET count = count + 1, data = ?, link = ?, created_at = ? WHERE id = ?`
              : `UPDATE notifications SET kind = ?, data = ?, link = ?, created_at = ? WHERE id = ?`,
          )
          .bind(...(n.group.mode === 'count' ? [] : [n.kind]), data, n.link, now, existing.id)
          .run()
        merged = true
        push = n.group.mode !== 'count' || Date.now() - Date.parse(existing.created_at) > QUIET_MS
      }
    }
    if (!merged) {
      await db
        .prepare(
          `INSERT INTO notifications (id, user_id, kind, data, link, group_key, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(newId('ntf'), n.userId, n.kind, data, n.link, n.group?.key ?? null, now)
        .run()
    }
    if (push) await pushToUser(env, n.userId, PUSH_SUBJECT)
  } catch (err) {
    console.error(JSON.stringify({ level: 'warn', message: 'notification failed', kind: n.kind, error: String(err) }))
  }
}

/** Sends the same notification to every admin. */
export async function notifyAdmins(env: Env, n: Omit<NotifyInput, 'userId'>): Promise<void> {
  try {
    const { results } = await env.DB.prepare(`SELECT id FROM users WHERE role = 'admin'`).all<{ id: string }>()
    await Promise.all(results.map((a) => notify(env, { ...n, userId: a.id })))
  } catch (err) {
    console.error(JSON.stringify({ level: 'warn', message: 'admin notification failed', kind: n.kind, error: String(err) }))
  }
}
