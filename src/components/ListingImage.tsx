import type { ListingSummary } from '../../shared/types'
import { cn } from '../lib/utils'

const CATEGORY_ICON: Record<string, string> = {
  beauty: '✂',
  fashion: '👕',
  food: '🍽',
  services: '🤝',
  digital: '💻',
  events: '📅',
}

// Soft gradient per category for the placeholder art.
const CATEGORY_BG: Record<string, string> = {
  beauty: 'bg-linear-135 from-[#fde6d6] to-[#e3ebf9]',
  fashion: 'bg-linear-135 from-[#dfe7fb] to-[#cfdcf5]',
  food: 'bg-linear-135 from-[#fdecd2] to-[#fbe0d8]',
  services: 'bg-linear-135 from-[#dcf1ea] to-[#dfe7fb]',
  digital: 'bg-linear-135 from-[#e0ecfb] to-[#dcf1ea]',
  events: 'bg-linear-135 from-[#fff1e6] to-[#fde0c8]',
}

/** Shows the listing's first image, or a category placeholder until R2 uploads exist. */
export function ListingImage({ listing, large = false }: { listing: ListingSummary; large?: boolean }) {
  const cls = cn(
    'grid aspect-4/3 place-content-center justify-items-center gap-1 bg-secondary text-navy',
    large && 'rounded-xl',
    CATEGORY_BG[listing.category.slug],
  )
  if (listing.imageUrl) {
    return (
      // The photo is taken out of the layout (absolute) so a tall or wide photo can never stretch the
      // 4:3 frame; object-cover crops it to fill the frame edge to edge.
      <div className={cn(cls, 'relative overflow-hidden')}>
        <img src={listing.imageUrl} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      </div>
    )
  }
  return (
    // Placeholder art is dimmed slightly in dark mode so the pastel doesn't glare.
    <div className={cn(cls, 'dark:brightness-[0.78]')} aria-hidden="true">
      <span className={cn('leading-none', large ? 'text-[4rem]' : 'text-4xl')}>
        {CATEGORY_ICON[listing.category.slug] ?? '★'}
      </span>
      <span className="text-xs font-semibold tracking-[0.08em] uppercase opacity-70">{listing.category.name}</span>
    </div>
  )
}
