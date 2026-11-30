import type { ComponentProps } from 'react'
import { cn } from '@/lib/utils'
import { buttonVariants, type ButtonVariants } from './variants'

/** Standard button. Defaults to type="button" so it never submits a form by accident. */
export function Button({ className, variant, block, type = 'button', ...props }: ComponentProps<'button'> & ButtonVariants) {
  return <button type={type} className={cn(buttonVariants({ variant, block }), className)} {...props} />
}
