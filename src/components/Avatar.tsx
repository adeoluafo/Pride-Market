import { cn } from '../lib/utils'

const SIZES = {
  xs: 'size-7 text-sm',
  sm: 'size-10 text-base',
  md: 'size-12 text-xl',
  lg: 'size-16 text-[1.6rem]',
  xl: 'size-24 text-4xl',
} as const

/**
 * Round profile picture, or the name's first letter when there's no photo.
 * Decorative: the name is always shown beside it.
 */
export function Avatar({
  name,
  src = null,
  small = false,
  size,
  className,
}: {
  name: string
  src?: string | null
  /** Older shorthand for size="md". */
  small?: boolean
  size?: keyof typeof SIZES
  className?: string
}) {
  const cls = cn('shrink-0 rounded-full', SIZES[size ?? (small ? 'md' : 'lg')], className)
  if (src) return <img src={src} alt="" aria-hidden="true" loading="lazy" className={cn(cls, 'bg-muted object-cover')} />
  return (
    <div aria-hidden="true" className={cn(cls, 'grid place-items-center bg-primary font-extrabold text-primary-foreground')}>
      {name.charAt(0).toUpperCase()}
    </div>
  )
}
