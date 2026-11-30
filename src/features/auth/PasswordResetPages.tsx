import { useState, type SubmitEvent } from 'react'
import { CODE_LENGTH, PASSWORD_MIN } from '../../../shared/auth'
import { Field } from '../../components/Field'
import { Button } from '../../components/ui/button'
import { FormError, Notice } from '../../components/ui/notice'
import { linkButton } from '../../components/ui/variants'
import { ApiRequestError, authApi } from '../../lib/api'
import { devCode, useAuth } from '../../lib/auth'
import { Link, useRouter, useSearchParams } from '../../lib/router'
import { AuthShell, SmallPrint } from './AuthShell'

/** Step 1 (/forgot): ask for the account email and send a reset code. */
export function ForgotPasswordPage() {
  const { navigate } = useRouter()
  const [email, setEmail] = useState(useSearchParams().get('email') ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault()
    if (!email.trim()) {
      setError('Enter the email you signed up with')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await authApi.forgot(email.trim())
      devCode.set(email.trim(), res.devCode, 'reset')
      navigate(`/reset?${new URLSearchParams({ email: email.trim() })}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Reset your password"
      intro="Enter the university email you use for Pride Market. We'll email you a 6-digit code to set a new password."
      footer={
        <>
          Remembered it? <Link to="/signin">Back to sign in</Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <Field
          label="University email"
          type="email"
          autoComplete="username"
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={error ?? undefined}
          required
        />
        <Button type="submit" block className="mt-5" disabled={busy}>
          {busy ? 'Sending…' : 'Send reset code'}
        </Button>
      </form>
    </AuthShell>
  )
}

type Errors = Partial<Record<'code' | 'password' | 'form', string>>

/** Step 2 (/reset?email=): enter the emailed code and a new password. Signs the seller in on success. */
export function ResetPasswordPage() {
  const { setUser } = useAuth()
  const { navigate } = useRouter()
  const email = useSearchParams().get('email') ?? ''
  const [shownDevCode, setShownDevCode] = useState<string | null>(() => devCode.get(email, 'reset'))
  const [code, setCode] = useState('')
  const [password, setPassword] = useState('')
  const [errors, setErrors] = useState<Errors>({})
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!email) {
    return (
      <AuthShell title="Reset your password">
        <p>
          Start from <Link to="/forgot">forgot password</Link>.
        </p>
      </AuthShell>
    )
  }

  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault()
    const local: Errors = {}
    if (code.length !== CODE_LENGTH) local.code = `Enter the ${CODE_LENGTH}-digit code from your email`
    if (password.length < PASSWORD_MIN) local.password = `Password must be at least ${PASSWORD_MIN} characters`
    setErrors(local)
    if (Object.keys(local).length) {
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setBusy(true)
    try {
      const res = await authApi.reset({ email, code, password })
      devCode.clear(email, 'reset')
      setUser(res.user)
      navigate('/account?reset=1', { replace: true })
    } catch (err) {
      if (err instanceof ApiRequestError && (err.field === 'code' || err.field === 'password')) {
        setErrors({ [err.field]: err.message })
      } else {
        setErrors({ form: err instanceof Error ? err.message : 'Something went wrong' })
      }
    } finally {
      setBusy(false)
    }
  }

  const resend = async () => {
    setErrors({})
    setNotice(null)
    try {
      const res = await authApi.forgot(email)
      if (res.devCode) {
        devCode.set(email, res.devCode, 'reset')
        setShownDevCode(res.devCode)
      }
      setCode('')
      setNotice('If that email has an account, a new code is on its way. Older codes no longer work.')
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Something went wrong' })
    }
  }

  return (
    <AuthShell
      title="Choose a new password"
      intro={
        <>
          If <strong className="wrap-anywhere">{email}</strong> has a Pride Market account, we've emailed it a {CODE_LENGTH}-digit code. It
          expires in 15 minutes.
        </>
      }
      footer={
        <>
          Wrong email? <Link to={`/forgot?${new URLSearchParams({ email })}`}>Start over</Link>
        </>
      }
    >
      {shownDevCode && (
        <Notice role="note">
          <strong>Local development mode:</strong> no email is actually sent. Your reset code is{' '}
          <code className="text-lg font-bold tracking-[0.15em]">{shownDevCode}</code>
        </Notice>
      )}
      <form onSubmit={submit} noValidate>
        <Field
          label="Reset code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="[0-9]*"
          maxLength={CODE_LENGTH + 2}
          className="text-center text-2xl tracking-[0.4em] tabular-nums"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/[^\d]/g, ''))}
          error={errors.code}
          required
        />
        <Field
          label="New password"
          type="password"
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN} characters. A short phrase works well.`}
          maxLength={128}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          required
        />
        {notice && (
          <p className="mt-3 text-muted-foreground" role="status">
            {notice}
          </p>
        )}
        {errors.form && <FormError role="alert">{errors.form}</FormError>}
        <Button type="submit" block className="mt-5" disabled={busy}>
          {busy ? 'Saving…' : 'Set new password'}
        </Button>
      </form>
      <SmallPrint>
        Didn't get it? Check your Junk or spam folder, or{' '}
        <button type="button" className={linkButton} onClick={resend}>
          send a new code
        </button>
        . You'll be signed out on your other devices once the password changes.
      </SmallPrint>
    </AuthShell>
  )
}
