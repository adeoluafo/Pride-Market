import type { SubmitEvent } from 'react'
import { Button } from '../../components/ui/button'

/** Search box + button used on the homepage and Explore page. */
export function SearchBar({
  id,
  label,
  placeholder,
  value,
  onChange,
  onSubmit,
}: {
  id: string
  label: string
  placeholder: string
  value: string
  onChange: (value: string) => void
  onSubmit: (e: SubmitEvent) => void
}) {
  return (
    <form className="flex max-w-[680px] gap-2" role="search" onSubmit={onSubmit}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <input
        id={id}
        type="search"
        className="flex-1"
        placeholder={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={100}
      />
      <Button type="submit">Search</Button>
    </form>
  )
}
