import { useState } from 'react'
import { Button } from '../../components/ui/button'
import { FormError } from '../../components/ui/notice'
import { authApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { cn } from '../../lib/utils'

/** "Apply to sell": puts a signed-in student in the admin approval queue. */
export function ApplyToSell({ className }: { className?: string }) {
  const { setUser } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  return (
    <div className={cn('grid gap-2', className)}>
      <Button
        disabled={busy}
        onClick={async () => {
          setBusy(true)
          setError('')
          try {
            setUser(await authApi.requestToSell())
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
          } finally {
            setBusy(false)
          }
        }}
      >
        {busy ? 'Sending…' : 'Apply to sell'}
      </Button>
      {error && <FormError role="alert">{error}</FormError>}
    </div>
  )
}
