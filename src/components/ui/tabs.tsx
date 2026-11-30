import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/** Row of tab buttons. Give it an aria-label describing what the tabs filter. */
export function TabList({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      role="tablist"
      className={cn('mb-4 flex gap-1 overflow-x-auto border-b border-border', className)}
      {...props}
    />
  )
}

export function Tab({
  selected,
  count,
  small = false,
  children,
  className,
  ...props
}: Omit<ComponentProps<'button'>, 'role'> & { selected: boolean; count?: number; small?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={selected}
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap border-b-3 border-transparent bg-transparent font-semibold text-muted-foreground',
        small ? 'px-3 py-1.5 text-sm' : 'px-3.5 py-2.5',
        selected && 'border-primary text-primary',
        className,
      )}
      {...props}
    >
      {children}
      {count !== undefined && (
        <span className="rounded-full bg-secondary px-2 py-px text-xs text-heading">{count}</span>
      )}
    </button>
  )
}
