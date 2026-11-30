import { useEffect, useState } from 'react'
import { ShareIcon } from '../components/icons'
import { Button } from '../components/ui/button'
import { FormError } from '../components/ui/notice'
import { getPushState, turnOffPush, turnOnPush, type PushState } from '../lib/push'

/** "Get notifications on this phone": turns push notifications on or off for this device. */
export function PushCard() {
  const [state, setState] = useState<PushState | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    getPushState().then(setState, () => setState('unsupported'))
  }, [])

  if (state === null || state === 'unsupported') return null

  async function turnOn() {
    setBusy(true)
    setError('')
    try {
      setState(await turnOnPush())
    } catch {
      setError("We couldn't turn on notifications. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  async function turnOff() {
    setBusy(true)
    await turnOffPush()
    setState('off')
    setBusy(false)
  }

  return (
    <section className="card mb-5 p-4" aria-labelledby="push-title">
      <h2 id="push-title" className="mb-1 text-lg">
        {state === 'on' ? 'Notifications are on' : 'Get notifications on this phone'}
      </h2>
      {state === 'needs-install' && (
        <>
          <p className="mb-2 text-muted-foreground">
            On iPhone, notifications work once Pride Market is on your Home Screen:
          </p>
          <ol className="m-0 flex flex-col gap-1 pl-5">
            <li>
              Tap Share <ShareIcon className="inline align-[-3px]" /> at the bottom of Safari.
            </li>
            <li>Choose “Add to Home Screen”, then Add.</li>
            <li>Open Pride Market from your Home Screen and turn notifications on here.</li>
          </ol>
        </>
      )}
      {state === 'blocked' && (
        <p className="m-0 text-muted-foreground">
          Notifications are blocked for Pride Market. To allow them, open your phone’s Settings, go to
          Notifications, find Pride Market and turn on Allow Notifications.
        </p>
      )}
      {state === 'off' && (
        <>
          <p className="mb-3 text-muted-foreground">
            Find out when someone reviews your business, replies to you or wants to reach you, even when
            Pride Market is closed.
          </p>
          <Button onClick={turnOn} disabled={busy}>
            {busy ? 'Turning on…' : 'Turn on notifications'}
          </Button>
        </>
      )}
      {state === 'on' && (
        <>
          <p className="mb-3 text-muted-foreground">You’ll get them on this device even when Pride Market is closed.</p>
          <Button variant="secondary" onClick={turnOff} disabled={busy}>
            Turn off
          </Button>
        </>
      )}
      {error && <FormError className="mt-2">{error}</FormError>}
    </section>
  )
}
