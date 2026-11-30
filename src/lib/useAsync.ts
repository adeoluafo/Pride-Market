import { useEffect, useState } from 'react'

export type AsyncState<T> =
  | { status: 'loading'; data?: undefined; error?: undefined }
  | { status: 'success'; data: T; error?: undefined }
  | { status: 'error'; data?: undefined; error: Error }

type Settled<T> = { key: string } & ({ ok: true; data: T } | { ok: false; error: Error })

/**
 * Runs `load` whenever `key` changes. Results are tagged with the key they belong to,
 * so a stale response never shows up for a newer request and "loading" is derived
 * rather than set inside the effect.
 */
export function useAsync<T>(load: () => Promise<T>, key: string): AsyncState<T> & { retry: () => void } {
  const [attempt, setAttempt] = useState(0)
  const fullKey = `${key}#${attempt}`
  const [settled, setSettled] = useState<Settled<T> | null>(null)

  useEffect(() => {
    let cancelled = false
    load().then(
      (data) => !cancelled && setSettled({ key: fullKey, ok: true, data }),
      (error: unknown) =>
        !cancelled &&
        setSettled({ key: fullKey, ok: false, error: error instanceof Error ? error : new Error(String(error)) }),
    )
    return () => {
      cancelled = true
    }
    // `load` is intentionally keyed by `key` so callers can pass inline closures.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fullKey])

  const retry = () => setAttempt((n) => n + 1)
  if (!settled || settled.key !== fullKey) return { status: 'loading', retry }
  if (settled.ok) return { status: 'success', data: settled.data, retry }
  return { status: 'error', error: settled.error, retry }
}
