import { useRef, useState } from 'react'
import { Avatar } from '../../components/Avatar'
import { CameraGlyph } from '../../components/glyphs'
import { Button } from '../../components/ui/button'
import { FormError } from '../../components/ui/notice'
import { authApi } from '../../lib/api'
import { useAuth } from '../../lib/auth'
import { prepareAvatar } from '../../lib/photos'

/** Profile picture on the account page: tap the photo (or the button) to add or change it. */
export function ProfilePhoto() {
  const { user, setUser } = useAuth()
  const input = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  if (!user) return null

  async function pick(file: File | undefined) {
    if (!file) return
    setBusy(true)
    setError('')
    setStatus('')
    try {
      setUser(await authApi.uploadAvatar(await prepareAvatar(file)))
      setStatus('Profile photo updated.')
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't save that photo. Please try again.")
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  async function remove() {
    setBusy(true)
    setError('')
    try {
      setUser(await authApi.removeAvatar())
      setStatus('Profile photo removed.')
    } catch (e) {
      setError(e instanceof Error ? e.message : "We couldn't remove the photo. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  const has = Boolean(user.avatarUrl)
  return (
    <div className="mb-5 flex items-center gap-4">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label={has ? 'Change profile photo' : 'Add profile photo'}
        className="relative shrink-0 rounded-full border-0 bg-transparent p-0"
      >
        <Avatar name={user.fullName || user.email} src={user.avatarUrl} size="xl" className={busy ? 'opacity-50' : undefined} />
        <span
          aria-hidden="true"
          className="absolute -right-0.5 -bottom-0.5 grid size-9 place-items-center rounded-full border-3 border-card bg-orange text-navy"
        >
          <CameraGlyph size={18} />
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-lg font-semibold text-heading">{user.fullName || 'Your profile'}</p>
        {/* Equal-width buttons in one tidy column (phones), side by side on wider screens. */}
        <div className="mt-1.5 grid max-w-72 gap-2 sm:grid-flow-col sm:auto-cols-fr">
          <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={() => input.current?.click()} disabled={busy}>
            {busy ? 'Saving…' : has ? 'Change photo' : 'Add photo'}
          </Button>
          {has && (
            <Button variant="secondary" className="px-3 py-1.5 text-sm" onClick={remove} disabled={busy}>
              Remove
            </Button>
          )}
        </div>
        <p className="sr-only" role="status">
          {status}
        </p>
        {error && <FormError className="mt-2">{error}</FormError>}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
        className="hidden"
        onChange={(e) => void pick(e.target.files?.[0])}
      />
    </div>
  )
}
