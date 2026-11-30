import { useState, type SubmitEvent } from 'react'
import { CODE_LENGTH } from '../../../shared/auth'
import { Field } from '../../components/Field'
import { Button } from '../../components/ui/button'
import { Notice } from '../../components/ui/notice'
import { linkButton } from '../../components/ui/variants'
import { authApi } from '../../lib/api'
import { devCode, safeNext, useAuth } from '../../lib/auth'
import { Link, useRouter, useSearchParams } from '../../lib/router'
import { AuthShell, SmallPrint } from './AuthShell'

export function VerifyEmailPage() {
  const { setUser } = useAuth()
  const { navigate } = useRouter()
  const params = useSearchParams()
  const email = params.get('email') ?? ''
  const next = safeNext(params.get('next'))
  const resumed = params.get('resumed') === '1'
  const recent = params.get('recent') === '1'

  const [shownDevCode, setShownDevCode] = useState<string | null>(() => devCode.get(email))
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!email) {
    return (
      <AuthShell title="Verify your email">
        <p>
          Start from <Link to="/signup">sign up</Link> or <Link to="/signin">sign in</Link>.
        </p>
      </AuthShell>
    )
  }

  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const res = await authApi.verify({ email, code })
      devCode.clear(email)
      setUser(res.user)
      navigate(next === '/account' ? '/account?welcome=1' : next, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    setError(null)
    setNotice(null)
    try {
      const res = await authApi.resend(email)
      if (res.devCode) {
        devCode.set(email, res.devCode)
        setShownDevCode(res.devCode)
        setNotice('New code issued (shown above). Older codes no longer work.')
      } else {
        setNotice('A new code is on its way. Older codes no longer work, and new ones expire after 15 minutes.')
      }
      setCode('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    }
  }

  return (
    <AuthShell
      title={shownDevCode ? 'Verify your email' : 'Check your email'}
      intro={
        <>
          {resumed ? 'Your email still needs to be confirmed. ' : ''}
          {shownDevCode ? (
            <>
              Enter the {CODE_LENGTH}-digit code for <strong>{email}</strong>.
            </>
          ) : recent ? (
            <>
              We emailed a {CODE_LENGTH}-digit code to <strong>{email}</strong> less than a minute ago. Use that
              code.
            </>
          ) : (
            <>
              We sent a {CODE_LENGTH}-digit code to <strong>{email}</strong>.
            </>
          )}
        </>
      }
      footer={
        <>
          Wrong email? <Link to="/signup">Start over</Link>
        </>
      }
    >
      {shownDevCode ? (
        <Notice role="note">
          <strong>Local development mode:</strong> no email is actually sent. Your code is{' '}
          <code className="text-lg font-bold tracking-[0.15em]">{shownDevCode}</code>
        </Notice>
      ) : (
        import.meta.env.DEV && (
          <Notice role="note">
            <strong>Running locally?</strong> No email is sent in dev mode. Click <em>send a new code</em> below and
            it will appear here. It's also printed in the terminal running <code>npm run dev</code>.
          </Notice>
        )
      )}
      <form onSubmit={submit} noValidate>
        <Field
          label="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={CODE_LENGTH + 2}
          className="text-center text-2xl tracking-[0.4em] tabular-nums"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ''))}
          error={error ?? undefined}
          required
        />
        {notice && (
          <p className="text-muted-foreground" role="status">
            {notice}
          </p>
        )}
        <Button type="submit" block className="mt-5" disabled={busy || code.length !== CODE_LENGTH}>
          {busy ? 'Verifying…' : 'Verify email'}
        </Button>
      </form>
      <SmallPrint>
        Didn't get it? Check your Junk or spam folder, or{' '}
        <button type="button" className={linkButton} onClick={resend}>
          send a new code
        </button>
        .
      </SmallPrint>
    </AuthShell>
  )
}
