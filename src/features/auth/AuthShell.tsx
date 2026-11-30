import type { ReactNode } from 'react'
import { Page } from '../../components/ui/page'
import { Link } from '../../lib/router'

/** Shared centered card layout for sign-in, sign-up and verification. */
export function AuthShell({
  title,
  intro,
  footer,
  children,
}: {
  title: string
  intro?: ReactNode
  footer?: ReactNode
  children: ReactNode
}) {
  return (
    <Page className="flex flex-col items-center">
      <div className="card w-full max-w-[460px] px-7 py-8">
        <h1 className="text-[1.6rem]">{title}</h1>
        {intro && <p className="text-muted-foreground">{intro}</p>}
        {children}
      </div>
      {footer && <p className="mt-5 text-center">{footer}</p>}
    </Page>
  )
}

/** Small print under a form ("Forgot your password?…"). */
export function SmallPrint({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-sm text-muted-foreground">{children}</p>
}

export function AlreadySignedIn() {
  return (
    <AuthShell title="You're signed in">
      <p>
        Go to <Link to="/account">your account</Link> or <Link to="/explore">explore listings</Link>.
      </p>
    </AuthShell>
  )
}
