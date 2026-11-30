/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'

/** "system" follows the device setting; "light"/"dark" are the visitor's explicit choice. */
export type ThemePreference = 'system' | 'light' | 'dark'

const STORAGE_KEY = 'lub-theme' // also read by the inline script in index.html
const QUERY = '(prefers-color-scheme: dark)'

interface ThemeValue {
  preference: ThemePreference
  /** What's actually showing right now. */
  resolved: 'light' | 'dark'
  setPreference: (p: ThemePreference) => void
}

const ThemeContext = createContext<ThemeValue | null>(null)

function readPreference(): ThemePreference {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === 'light' || v === 'dark' ? v : 'system'
  } catch {
    return 'system' // storage blocked (e.g. some private modes)
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [preference, setPref] = useState<ThemePreference>(readPreference)
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(QUERY).matches)

  // Follow the device if it switches (e.g. automatic dark mode at sunset).
  useEffect(() => {
    const mq = window.matchMedia(QUERY)
    const onChange = (e: MediaQueryListEvent) => setSystemDark(e.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const resolved = preference === 'dark' || (preference === 'system' && systemDark) ? 'dark' : 'light'

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolved === 'dark')
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#101d3a' : '#0e2147')
  }, [resolved])

  const value = useMemo<ThemeValue>(
    () => ({
      preference,
      resolved,
      setPreference: (p) => {
        setPref(p)
        try {
          if (p === 'system') localStorage.removeItem(STORAGE_KEY)
          else localStorage.setItem(STORAGE_KEY, p)
        } catch {
          /* still works for this visit */
        }
      },
    }),
    [preference, resolved],
  )
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme(): ThemeValue {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
