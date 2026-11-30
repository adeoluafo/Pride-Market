import type { ReactNode } from 'react'
import { ApiRequestError } from '../lib/api'
import { Link } from '../lib/router'
import { cn } from '../lib/utils'
import { Button } from './ui/button'

const statusBox = 'flex flex-col items-center gap-3 px-4 py-12 text-center text-muted-foreground'

export function Loading({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className={statusBox} role="status" aria-live="polite">
      <span
        className="size-7 animate-spin rounded-full border-3 border-border border-t-primary"
        aria-hidden="true"
      />
      {label}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  if (error instanceof ApiRequestError && error.status === 404) {
    return (
      <EmptyState title="We couldn't find that">
        It may have been removed or isn't published yet. <Link to="/explore">Browse the marketplace</Link>.
      </EmptyState>
    )
  }
  return (
    <div className={cn(statusBox, 'text-destructive')} role="alert">
      <p>{error.message}</p>
      {onRetry && (
        <Button variant="secondary" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className={statusBox}>
      <h2>{title}</h2>
      {children && <p>{children}</p>}
    </div>
  )
}
