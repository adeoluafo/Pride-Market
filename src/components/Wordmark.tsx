import { cn } from '../lib/utils'

/**
 * The Pride Market logo lettering (Varsity style). `onSurface` adapts it for light card backgrounds;
 * the default is for the navy header. Screen readers hear "Pride Market".
 */
export function Wordmark({ size = '1.5rem', onSurface = false, className }: { size?: string; onSurface?: boolean; className?: string }) {
  return (
    <span
      className={cn('wordmark', onSurface && 'wordmark-on-surface', className)}
      style={{ '--wm-size': size } as React.CSSProperties}
      role="img"
      aria-label="Pride Market"
    >
      <span className="wordmark-pride" aria-hidden="true">
        PRIDE
      </span>
      <span className="wordmark-market" aria-hidden="true">
        MARKET
      </span>
    </span>
  )
}
