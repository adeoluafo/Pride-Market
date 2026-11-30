import type { ComponentType, ReactNode } from 'react'
import { cn } from '../lib/utils'

export interface Step {
  title: string
  body: ReactNode
  /** Optional icon; when given it replaces the number circle (the list itself stays an ordered list for screen readers). */
  icon?: ComponentType<{ className?: string; size?: number }>
}

/** Numbered "how it works" cards. `stacked` keeps them in one column (for narrow reading pages). */
export function Steps({ items, stacked = false }: { items: Step[]; stacked?: boolean }) {
  return (
    <ol
      role="list"
      className={cn('my-4 grid list-none gap-3 p-0 sm:gap-4', !stacked && 'sm:grid-cols-[repeat(auto-fit,minmax(220px,1fr))]')}
    >
      {items.map((s, i) => {
        const Icon = s.icon
        return (
          <li
            key={s.title}
            className={cn(
              'relative flex gap-4 rounded-xl border border-border bg-card p-4',
              Icon && !stacked && 'sm:flex-col sm:gap-3 sm:p-5',
            )}
          >
            {Icon ? (
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-accent text-primary">
                <Icon size={26} />
              </span>
            ) : (
              <span
                aria-hidden="true"
                className="grid size-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-foreground"
              >
                {i + 1}
              </span>
            )}
            <span className="flex min-w-0 flex-col gap-0.5 self-center">
              <strong className="text-heading">{s.title}</strong>
              <span className="text-muted-foreground">{s.body}</span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
