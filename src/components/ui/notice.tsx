import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Highlighted message with a coloured left edge. `tone="success"` for confirmations. */
export function Notice({ tone = 'info', className, ...props }: ComponentProps<'p'> & { tone?: 'info' | 'success' }) {
  return (
    <p
      className={cn(
        'my-6 rounded-lg border-l-4 px-[1.1rem] py-4',
        tone === 'success' ? 'my-4 border-success bg-success-tint' : 'border-orange bg-caution-tint',
        className,
      )}
      {...props}
    />
  )
}

/** Error summary for a form or action. Pass role="alert" when it appears after user input. */
export function FormError({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('mt-4 rounded-lg bg-destructive-tint px-3 py-2.5 text-destructive', className)} {...props} />
}

/** Error message under a single field. */
export function FieldError({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('mt-1.5 mb-0 text-sm font-semibold text-destructive', className)} {...props} />
}
