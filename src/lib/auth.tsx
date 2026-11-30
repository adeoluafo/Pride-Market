/* eslint-disable react-refresh/only-export-components */
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { SessionUser } from '../../shared/auth'
import { authApi } from './api'
import { turnOffPush } from './push'

interface AuthValue {
  /** undefined while the session is being checked; null when signed out. */
  user: SessionUser | null | undefined
  setUser: (u: SessionUser | null) => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null | undefined>(undefined)

  useEffect(() => {
    authApi.me().then(setUser, () => setUser(null))
  }, [])

  const signOut = useCallback(async () => {
    try {
      // Stop this device's notifications first, while still signed in.
      await turnOffPush()
      await authApi.logout()
    } finally {
      setUser(null)
    }
  }, [])

  const value = useMemo(() => ({ user, setUser, signOut }), [user, signOut])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}

/** Only allow same-site relative redirects (prevents open redirects via ?next=). */
export function safeNext(raw: string | null, fallback = '/account'): string {
  return raw && raw.startsWith('/') && !raw.startsWith('//') && !raw.startsWith('/\\') ? raw : fallback
}

// Local-dev convenience: when the API runs with EMAIL_MODE=console no email is sent, so the
// latest code is kept in sessionStorage (per email) and shown on the verify page. It survives
// reloads and is replaced whenever a newer code is issued. Never populated in production.
type DevCodePurpose = 'verify' | 'reset'
const devKey = (email: string, purpose: DevCodePurpose = 'verify') =>
  purpose === 'verify' ? `lub_dev_code:${email.toLowerCase()}` : `lub_dev_code:${purpose}:${email.toLowerCase()}`
export const devCode = {
  set(email: string, code: string | undefined, purpose?: DevCodePurpose) {
    if (!code) return
    try {
      sessionStorage.setItem(devKey(email, purpose), code)
    } catch {
      /* storage unavailable */
    }
  },
  get(email: string, purpose?: DevCodePurpose): string | null {
    try {
      return sessionStorage.getItem(devKey(email, purpose))
    } catch {
      return null
    }
  },
  clear(email: string, purpose?: DevCodePurpose) {
    try {
      sessionStorage.removeItem(devKey(email, purpose))
    } catch {
      /* storage unavailable */
    }
  },
}
