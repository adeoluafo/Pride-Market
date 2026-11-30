import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'

/** Standard page column with top/bottom spacing. `narrow` for reading pages (760px). */
export function Page({ narrow = false, className, ...props }: ComponentProps<'div'> & { narrow?: boolean }) {
  return <div className={cn('wrapper pt-8 pb-12', narrow && 'max-w-[760px]', className)} {...props} />
}

/** Page title block: h1 plus optional lead paragraph. */
export function PageHead({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mb-6', className)} {...props} />
}

/** Intro paragraph under a page title. */
export function Lead({ className, ...props }: ComponentProps<'p'>) {
  return <p className={cn('max-w-[60ch] text-lg text-muted-foreground', className)} {...props} />
}

/** Heading row with a link or button on the right ("New listings ... See all"). */
export function SectionHead({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mb-4 flex items-baseline justify-between gap-4', className)} {...props} />
}
