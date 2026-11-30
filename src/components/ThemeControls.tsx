import { useTheme, type ThemePreference } from '../lib/theme'
import { cn } from '../lib/utils'

function SunIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
    </svg>
  )
}

function MoonIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  )
}

/** Header button: one tap flips between light and dark. */
export function ThemeToggle() {
  const { resolved, setPreference } = useTheme()
  const next = resolved === 'dark' ? 'light' : 'dark'
  return (
    <button
      type="button"
      onClick={() => setPreference(next)}
      aria-label={`Switch to ${next} theme`}
      title={`Switch to ${next} theme`}
      className="grid size-10 place-items-center rounded-lg border border-navy-line bg-transparent text-nav-text hover:bg-navy-light hover:text-white"
    >
      {resolved === 'dark' ? <SunIcon /> : <MoonIcon />}
    </button>
  )
}

const OPTIONS: { value: ThemePreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

/** Footer setting: System / Light / Dark. "System" follows the device's setting. */
export function ThemeSelect() {
  const { preference, setPreference } = useTheme()
  return (
    <fieldset className="flex flex-wrap items-center gap-2">
      <legend className="float-left mr-1 mb-0 text-sm font-semibold text-heading">Theme</legend>
      <div className="inline-flex rounded-lg border border-border bg-background p-0.5">
        {OPTIONS.map((o) => (
          <label
            key={o.value}
            className={cn(
              'm-0 cursor-pointer rounded-md px-3 py-1 text-sm font-medium text-muted-foreground has-focus-visible:shadow-focus',
              preference === o.value && 'bg-card text-heading shadow-card',
            )}
          >
            <input
              type="radio"
              name="theme"
              value={o.value}
              className="sr-only"
              checked={preference === o.value}
              onChange={() => setPreference(o.value)}
            />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
