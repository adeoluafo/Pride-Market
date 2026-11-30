import { useState, type SubmitEvent } from 'react'
import { PASSWORD_MIN } from '../../../shared/auth'
import { Field } from '../../components/Field'
import { Button } from '../../components/ui/button'
import { FieldError, FormError } from '../../components/ui/notice'
import { ApiRequestError, authApi } from '../../lib/api'
import { devCode, safeNext, useAuth } from '../../lib/auth'
import { Link, useRouter, useSearchParams } from '../../lib/router'
import { AlreadySignedIn, AuthShell, SmallPrint } from './AuthShell'

type Errors = Partial<Record<'fullName' | 'email' | 'password' | 'acceptGuidelines' | 'form', string>>

export function SignUpPage() {
  const { user } = useAuth()
  const { navigate } = useRouter()
  // Where to go once the email is confirmed (e.g. the storefront link they opened). Default: start browsing.
  const next = safeNext(useSearchParams().get('next'), '/')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [accept, setAccept] = useState(false)
  const [wantsToSell, setWantsToSell] = useState(false)
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)

  if (user) return <AlreadySignedIn />

  const validate = (): Errors => {
    const e: Errors = {}
    if (fullName.trim().length < 2) e.fullName = 'Enter your name'
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) e.email = 'Enter your university email address'
    if (password.length < PASSWORD_MIN) e.password = `Password must be at least ${PASSWORD_MIN} characters`
    if (!accept) e.acceptGuidelines = 'Please agree to the community guidelines'
    return e
  }

  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault()
    const local = validate()
    setErrors(local)
    if (Object.keys(local).length) {
      // Move focus to the first invalid field.
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setBusy(true)
    try {
      const res = await authApi.signup({ fullName, email, password, acceptGuidelines: accept, wantsToSell })
      devCode.set(res.email, res.devCode)
      // Sellers land on their account page (approval status); shoppers go straight to browsing.
      const after = wantsToSell && next === '/' ? '/account' : next
      navigate(`/verify?${new URLSearchParams({ email: res.email, next: after })}`)
    } catch (err) {
      if (err instanceof ApiRequestError && err.field) setErrors({ [err.field]: err.message })
      else setErrors({ form: err instanceof Error ? err.message : 'Something went wrong' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <AuthShell
      title="Join Pride Market"
      intro={
        <>
          Pride Market is for Lincoln students. Create a free account with your university email to browse student
          businesses, rate sellers, or open your own storefront.
        </>
      }
      footer={
        <>
          Already have an account? <Link to={`/signin?${new URLSearchParams({ next })}`}>Sign in</Link>
        </>
      }
    >
      <form onSubmit={submit} noValidate>
        <Field
          label="Full name"
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          error={errors.fullName}
          maxLength={80}
          required
        />
        <Field
          label="University email"
          type="email"
          autoComplete="email"
          inputMode="email"
          hint="We use this to confirm you're a current student. It's never shown publicly."
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
          required
        />
        <Field
          label="Password"
          type="password"
          autoComplete="new-password"
          hint={`At least ${PASSWORD_MIN} characters. A short phrase works well.`}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          error={errors.password}
          maxLength={128}
          required
        />

        <div className="mt-4 flex items-start gap-2.5">
          <input
            id="accept-guidelines"
            type="checkbox"
            className="mt-1 size-[1.15rem] shrink-0 accent-primary"
            checked={accept}
            onChange={(e) => setAccept(e.target.checked)}
            aria-invalid={errors.acceptGuidelines ? true : undefined}
            aria-describedby={errors.acceptGuidelines ? 'accept-error' : undefined}
          />
          <label htmlFor="accept-guidelines" className="m-0 text-base font-normal text-foreground">
            I'm a current student and I agree to the{' '}
            <a href="/guidelines" target="_blank" rel="noopener">
              community guidelines<span className="sr-only"> (opens in a new tab)</span>
            </a>
            .
          </label>
        </div>
        {errors.acceptGuidelines && <FieldError id="accept-error">{errors.acceptGuidelines}</FieldError>}

        <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-border bg-background p-3">
          <input
            id="wants-to-sell"
            type="checkbox"
            className="mt-1 size-[1.15rem] shrink-0 accent-primary"
            checked={wantsToSell}
            onChange={(e) => setWantsToSell(e.target.checked)}
            aria-describedby="wants-to-sell-hint"
          />
          <span>
            <label htmlFor="wants-to-sell" className="m-0 text-base">
              I also want to sell <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <span id="wants-to-sell-hint" className="block text-sm text-muted-foreground">
              An administrator approves sellers before they can open a storefront. You can also ask later from your
              account.
            </span>
          </span>
        </div>

        {errors.form && <FormError role="alert">{errors.form}</FormError>}

        <Button type="submit" block className="mt-5" disabled={busy}>
          {busy ? 'Creating account…' : 'Create account'}
        </Button>
        <SmallPrint>
          Next, we'll email you a code to confirm your address. Then you're in.
        </SmallPrint>
      </form>
    </AuthShell>
  )
}
