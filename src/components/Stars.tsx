import { useId, useState } from 'react'
import type { RatingSummary } from '../../shared/reviews'
import { cn } from '../lib/utils'
import { StarGlyph } from './glyphs'

const STAR_PATH = 'm12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z'

/** Five stars filled to `value` (supports halves and tenths). Announced as "4.5 out of 5 stars". */
export function Stars({ value, size = 18, className }: { value: number; size?: number; className?: string }) {
  return (
    <span role="img" aria-label={`${value} out of 5 stars`} className={cn('inline-flex shrink-0 gap-px', className)}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.max(0, Math.min(1, value - i))
        return (
          <span key={i} className="relative inline-block" style={{ width: size, height: size }}>
            <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="absolute inset-0 text-border">
              <path d={STAR_PATH} fill="currentColor" />
            </svg>
            <span className="absolute inset-y-0 left-0 overflow-hidden" style={{ width: `${fill * 100}%` }}>
              <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="text-orange">
                <path d={STAR_PATH} fill="currentColor" />
              </svg>
            </span>
          </span>
        )
      })}
    </span>
  )
}

/** Compact "★★★★☆ 4.2 (12)" line, or "No reviews yet". */
export function RatingLine({ rating, className }: { rating: RatingSummary; className?: string }) {
  if (!rating.count || rating.average == null) {
    return <span className={cn('inline-flex items-center gap-1.5 text-sm text-muted-foreground', className)}>
      <StarGlyph size={16} /> No reviews yet
    </span>
  }
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-sm', className)}>
      <Stars value={rating.average} size={16} />
      <span className="font-semibold text-heading" aria-hidden="true">{rating.average.toFixed(1)}</span>
      <span className="text-muted-foreground">
        ({rating.count}
        <span className="sr-only"> review{rating.count === 1 ? '' : 's'}</span>)
      </span>
    </span>
  )
}

const WORDS = ['', 'Poor', 'Fair', 'Good', 'Great', 'Excellent']

/**
 * Star picker built on real radio buttons, so keyboard (arrow keys) and screen readers work as usual.
 * Each star is a 44px target.
 */
export function StarInput({
  value,
  onChange,
  invalid,
  describedBy,
}: {
  value: number
  onChange: (v: number) => void
  invalid?: boolean
  describedBy?: string
}) {
  const name = useId()
  const [hover, setHover] = useState(0)
  const shown = hover || value
  return (
    <fieldset className="m-0 border-0 p-0" aria-describedby={describedBy} aria-invalid={invalid || undefined}>
      <legend className="mb-1 p-0 font-semibold text-heading">Your rating</legend>
      <div className="flex items-center gap-1" onMouseLeave={() => setHover(0)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <label
            key={n}
            onMouseEnter={() => setHover(n)}
            className="m-0 grid size-11 cursor-pointer place-items-center rounded-lg has-focus-visible:shadow-focus"
          >
            <input
              type="radio"
              name={name}
              value={n}
              checked={value === n}
              onChange={() => onChange(n)}
              className="sr-only"
            />
            <span className="sr-only">
              {n} star{n === 1 ? '' : 's'}, {WORDS[n]}
            </span>
            <svg width={32} height={32} viewBox="0 0 24 24" aria-hidden="true" className={n <= shown ? 'text-orange' : 'text-border'}>
              <path d={STAR_PATH} fill="currentColor" />
            </svg>
          </label>
        ))}
        <span className="ml-2 text-sm font-semibold text-muted-foreground" aria-hidden="true">
          {WORDS[shown]}
        </span>
      </div>
    </fieldset>
  )
}
