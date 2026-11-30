import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/**
 * Styled native <dialog>. Open it with ref.current.showModal(): the browser then traps focus,
 * closes on Esc and makes the rest of the page inert, which is everything WCAG needs here.
 */
export function Dialog({ className, ...props }: ComponentProps<'dialog'>) {
  return (
    <dialog
      className={cn(
        'm-auto w-[min(520px,calc(100vw-2rem))] rounded-xl border-0 bg-card p-0 text-foreground shadow-dialog',
        'backdrop:bg-navy/55',
        className,
      )}
      {...props}
    />
  )
}

export function DialogBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('p-6 [&_h2]:text-xl', className)} {...props} />
}

export function DialogActions({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mt-5 flex justify-end gap-3', className)} {...props} />
}
