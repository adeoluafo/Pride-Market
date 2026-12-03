import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Joins class names; when two Tailwind classes conflict (e.g. `p-4` and `p-6`) the later one wins. */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** Search as you type: how long to wait after the last keystroke before searching (home + Explore). */
export const SEARCH_DELAY_MS = 300
