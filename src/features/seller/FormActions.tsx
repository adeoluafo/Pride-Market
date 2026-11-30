import type { ReactNode } from 'react'

/**
 * Form buttons. Phones: full-width buttons stacked in one even column, with the main action
 * (last in the list) at the bottom, nearest the thumb. Larger screens: one row on the right.
 */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="mt-6 grid gap-3 sm:flex sm:flex-wrap sm:justify-end">{children}</div>
}
