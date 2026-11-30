import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '../../lib/utils'

/*
 * Class recipes shared by components and by links that should look like buttons:
 *   <Button variant="secondary">…</Button>
 *   <Link to="/sell" className={buttonVariants({ variant: 'orange' })}>…</Link>
 * Kept in a .ts file (not .tsx) so React Fast Refresh stays happy.
 */

const buttonRecipe = cva(
  'inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-transparent px-5 py-2.5 ' +
    'font-semibold no-underline transition-colors disabled:cursor-not-allowed disabled:opacity-60',
  {
    variants: {
      variant: {
        primary: 'bg-primary text-primary-foreground hover:text-primary-foreground hover:not-disabled:bg-primary-dark',
        secondary:
          'border-border bg-card text-heading hover:text-heading hover:not-disabled:border-primary hover:not-disabled:text-primary',
        // Navy text (not "heading") on purpose: orange needs dark text in light AND dark mode.
        orange: 'bg-orange text-navy hover:bg-orange-light hover:text-navy',
        danger:
          'bg-destructive text-destructive-foreground hover:text-destructive-foreground hover:not-disabled:bg-destructive-dark',
      },
      block: { true: 'w-full' },
    },
    defaultVariants: { variant: 'primary' },
  },
)
export type ButtonVariants = VariantProps<typeof buttonRecipe>

/** Button classes with conflicts resolved (e.g. secondary's border colour replaces the base transparent one). */
export const buttonVariants = (props?: ButtonVariants) => cn(buttonRecipe(props))

/** A <button> that looks like an inline text link. */
export const linkButton =
  'bg-transparent p-0 text-primary underline underline-offset-2 hover:text-primary-dark ' +
  'disabled:cursor-not-allowed disabled:opacity-50'

const tagRecipe = cva('inline-block rounded-full px-2 py-0.5 text-xs font-semibold', {
  variants: {
    tone: {
      brand: 'bg-accent text-accent-foreground',
      caution: 'bg-caution-tint text-caution',
      danger: 'bg-destructive-tint text-destructive',
      success: 'bg-success-tint text-success',
      neutral: 'bg-secondary text-heading',
    },
  },
  defaultVariants: { tone: 'brand' },
})
export type TagTone = NonNullable<VariantProps<typeof tagRecipe>['tone']>
export const tagVariants = (props?: VariantProps<typeof tagRecipe>) => cn(tagRecipe(props))
