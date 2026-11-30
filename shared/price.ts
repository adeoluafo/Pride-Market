import type { Price } from './types.ts'

function money(minor: number, currency: string): string {
  const hasCents = minor % 100 !== 0
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    minimumFractionDigits: hasCents ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(minor / 100)
}

/**
 * Plan principle: "A clear price label must distinguish fixed price, starting price,
 * range and quote required."
 */
export function formatPrice(price: Price): string {
  const { mode, minor, maxMinor, currency } = price
  switch (mode) {
    case 'free':
      return 'Free'
    case 'quote':
      return 'Request a quote'
    case 'fixed':
      return minor == null ? 'Request a quote' : money(minor, currency)
    case 'starting_at':
      return minor == null ? 'Request a quote' : `From ${money(minor, currency)}`
    case 'range':
      if (minor == null || maxMinor == null) return 'Request a quote'
      return `${money(minor, currency)} – ${money(maxMinor, currency)}`
  }
}
