import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { tagVariants, type TagTone } from './variants'

/** Small rounded label: listing type, availability, status. */
export function Tag({ tone, className, ...props }: ComponentProps<'span'> & { tone?: TagTone }) {
  return <span className={cn(tagVariants({ tone }), className)} {...props} />
}
