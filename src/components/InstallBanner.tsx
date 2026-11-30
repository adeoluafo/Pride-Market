import { useEffect, useState } from 'react'
import { dismissInstallBanner, installBannerDismissed, useInstall } from '../lib/install'
import { CloseIcon, ShareIcon } from './icons'
import { Button } from './ui/button'

/**
 * A small card above the phone tab bar inviting people to add Pride Market to their home screen.
 * Shows a few seconds after the splash, never inside the installed app, and stays away for 30 days
 * once dismissed. Android gets a real Install button; iPhone gets where-to-tap instructions.
 */
export function InstallBanner() {
  const install = useInstall()
  const [ready, setReady] = useState(false)
  const [hidden, setHidden] = useState(installBannerDismissed)

  useEffect(() => {
    const t = setTimeout(() => setReady(true), 4500) // after the splash screen
    return () => clearTimeout(t)
  }, [])

  if (!ready || hidden || install.standalone || !(install.canPrompt || install.ios)) return null

  const dismiss = () => {
    dismissInstallBanner()
    setHidden(true)
  }

  return (
    <aside
      aria-label="Install Pride Market"
      className="card fixed inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-30 flex items-start gap-3 p-3 md:hidden"
    >
      <img src="/icons/icon-192.png" alt="" className="size-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="m-0 font-bold text-heading">Get the Pride Market app</p>
        {install.canPrompt ? (
          <p className="m-0 text-muted-foreground">Add it to your home screen. It opens full-screen, like an app.</p>
        ) : (
          <p className="m-0 text-muted-foreground">
            Tap <ShareIcon className="inline align-text-bottom text-primary" /> <strong>Share</strong>, then{' '}
            <strong>Add to Home Screen</strong>.
          </p>
        )}
        {install.canPrompt && (
          <Button
            className="mt-2 min-h-9 px-4 py-1.5 text-sm"
            onClick={async () => {
              await install.prompt()
              setHidden(true)
            }}
          >
            Install
          </Button>
        )}
      </div>
      <button
        type="button"
        onClick={dismiss}
        className="grid size-9 shrink-0 place-items-center rounded-full bg-transparent text-muted-foreground hover:bg-secondary"
        aria-label="Dismiss"
      >
        <CloseIcon />
      </button>
    </aside>
  )
}
