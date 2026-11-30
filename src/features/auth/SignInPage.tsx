import { useState, type SubmitEvent } from 'react'
import { Field } from '../../components/Field'
import { Button } from '../../components/ui/button'
import { FormError } from '../../components/ui/notice'
import { authApi } from '../../lib/api'
import { devCode, safeNext, useAuth } from '../../lib/auth'
import { Link, useRouter, useSearchParams } from '../../lib/router'
import { AlreadySignedIn, AuthShell, SmallPrint } from './AuthShell'

export function SignInPage() {
  const { user, setUser } = useAuth()
  const { navigate } = useRouter()
  const params = useSearchParams()
  const next = safeNext(params.get('next'))
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (user) return <AlreadySignedIn />

  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault()
    if (!email.trim() || !password) {
      setError('Enter your email and password.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const res = await authApi.login({ email, password })
      if ('next' in res) {
        // Password was right but the email isn't confirmed yet.
        devCode.set(res.email, res.devCode)
        const q = new URLSearchParams({ email: res.email, next, resumed: '1' })
        if (res.codeRecentlySent) q.set('recent', '1')
        navigate(`/verify?${q}`)
        return
      }
      setUser(res.user)
      navigate(next, { replace: true })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
      setPassword('')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Sign in"
      intro={
        <>
          Pride Market is for Lincoln students. Sign in with your university email.
        </>
      }
      footer={
        <>
          New here? <Link to={`/signup?${new URLSearchParams({ next })}`}>Create an account</Link>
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
          required
        />
        <Field
          label="Password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
        {error && <FormError role="alert">{error}</FormError>}
        <Button type="submit" block className="mt-5" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
        <SmallPrint>
          <Link to={email.trim() ? `/forgot?${new URLSearchParams({ email: email.trim() })}` : '/forgot'}>
            Forgot your password?
          </Link>
        </SmallPrint>
      </form>
    </AuthShell>
  )
}
