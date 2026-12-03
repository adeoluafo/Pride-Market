/* eslint-disable react-refresh/only-export-components */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react'

// A deliberately tiny History-API router. Enough for the MVP's handful of public
// pages without adding a dependency; swap for React Router if needs grow.

interface Location {
  pathname: string
  search: string
}

interface NavigateOptions {
  /** Replace the current history entry instead of adding one (Back skips it). */
  replace?: boolean
  /**
   * After a page change, put the cursor in the element with this id instead of the main region.
   * Used when search-as-you-type on the homepage hands over to the Explore page's search box.
   */
  focus?: string
}

interface RouterValue {
  location: Location
  navigate: (to: string, opts?: NavigateOptions) => void
}

const RouterContext = createContext<RouterValue | null>(null)

function readLocation(): Location {
  return { pathname: window.location.pathname, search: window.location.search }
}

export function RouterProvider({ children }: { children: ReactNode }) {
  const [location, setLocation] = useState<Location>(readLocation)

  useEffect(() => {
    const onPop = () => setLocation(readLocation())
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  const navigate = useCallback((to: string, opts?: NavigateOptions) => {
    const target = new URL(to, window.location.href)
    const samePath = target.pathname === window.location.pathname
    if (opts?.replace) window.history.replaceState(null, '', target)
    else window.history.pushState(null, '', target)
    setLocation(readLocation())
    if (!samePath) {
      window.scrollTo(0, 0)
      // Move focus once the new page is on screen: to the requested field, or else to the main
      // region so screen readers announce the new page. When navigate() runs from a timer, React
      // can take a frame or two to draw the new page, so keep looking for the field for a few frames.
      let framesLeft = 10
      const moveFocus = () => {
        const field = opts?.focus ? document.getElementById(opts.focus) : null
        if (field instanceof HTMLInputElement) {
          field.focus()
          // Cursor at the end of the text, so the user carries on typing where they left off.
          field.setSelectionRange(field.value.length, field.value.length)
        } else if (opts?.focus && --framesLeft > 0) {
          requestAnimationFrame(moveFocus)
        } else {
          document.getElementById('main')?.focus()
        }
      }
      requestAnimationFrame(moveFocus)
    }
  }, [])

  const value = useMemo(() => ({ location, navigate }), [location, navigate])
  return <RouterContext.Provider value={value}>{children}</RouterContext.Provider>
}

export function useRouter(): RouterValue {
  const ctx = useContext(RouterContext)
  if (!ctx) throw new Error('useRouter must be used inside RouterProvider')
  return ctx
}

export function useSearchParams(): URLSearchParams {
  const { location } = useRouter()
  return useMemo(() => new URLSearchParams(location.search), [location.search])
}

/** Matches "/listings/:id" style patterns; returns params or null. */
export function matchPath(pattern: string, pathname: string): Record<string, string> | null {
  const p = pattern.split('/').filter(Boolean)
  const s = pathname.split('/').filter(Boolean)
  if (p.length !== s.length) return null
  const params: Record<string, string> = {}
  for (let i = 0; i < p.length; i++) {
    if (p[i].startsWith(':')) params[p[i].slice(1)] = decodeURIComponent(s[i])
    else if (p[i] !== s[i]) return null
  }
  return params
}

type LinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & { to: string }

export function Link({ to, onClick, children, ...rest }: LinkProps) {
  const { navigate, location } = useRouter()
  const handle = (e: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(e)
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    navigate(to)
  }
  const current = location.pathname === to ? 'page' : undefined
  return (
    <a href={to} onClick={handle} aria-current={current} {...rest}>
      {children}
    </a>
  )
}
