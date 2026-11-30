import { useEffect, useState } from 'react'
import { KindIcon } from '../components/Notifications'
import { PushCard } from './PushCard'
import { EmptyState, Loading } from '../components/Status'
import { Page, PageHead } from '../components/ui/page'
import { timeAgo } from '../lib/format'
import { useNotifications } from '../lib/notifications'
import { Link } from '../lib/router'
import { cn } from '../lib/utils'

/** Activity list behind the header bell. Opening it marks everything as read (new items stay highlighted). */
export function NotificationsPage() {
  const { items, unread, refresh, markRead } = useNotifications()
  // Items that were unread when they appeared here keep their highlight while the page is open.
  const [fresh, setFresh] = useState<Set<string>>(() => new Set())

  useEffect(() => {
    void refresh()
  }, [refresh])

  // Remember newly arrived unread items (React's "adjust state while rendering" pattern).
  const unreadIds = items?.filter((n) => !n.read).map((n) => n.id) ?? []
  if (unreadIds.some((id) => !fresh.has(id))) setFresh(new Set([...fresh, ...unreadIds]))

  useEffect(() => {
    if (unread > 0) void markRead()
  }, [unread, markRead])

  return (
    <Page narrow>
      <PageHead>
        <h1>Notifications</h1>
      </PageHead>
      <PushCard />
      {items === undefined ? (
        <Loading />
      ) : items.length === 0 ? (
        <EmptyState title="You're all caught up">
          Reviews, replies and students reaching out about your listings will show up here.
        </EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {items.map((n) => {
            const isNew = fresh.has(n.id)
            return (
              <li key={n.id}>
                <Link
                  to={n.link}
                  className={cn(
                    'flex items-start gap-3 rounded-2xl border border-border bg-card p-3 text-foreground no-underline hover:border-primary',
                    isNew && 'border-orange/60 bg-accent',
                  )}
                >
                  <KindIcon kind={n.kind} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-heading">
                        {isNew && <span className="sr-only">New: </span>}
                        {n.title}
                      </span>
                      <span className="shrink-0 text-xs text-muted-foreground">{timeAgo(n.createdAt)}</span>
                    </span>
                    {n.body && <span className="line-clamp-2 block text-sm">{n.body}</span>}
                  </span>
                  {isNew && <span aria-hidden="true" className="mt-1.5 size-2.5 shrink-0 rounded-full bg-[#d70015]" />}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </Page>
  )
}
