import { useEffect, useId, useRef, useState, type ChangeEvent } from 'react'
import { ALT_TEXT_MAX, MAX_IMAGES_PER_LISTING, type SellerImage } from '../../../shared/images'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { FieldError } from '../../components/ui/notice'
import { linkButton } from '../../components/ui/variants'
import { imageApi } from '../../lib/api'
import { preparePhoto, type PendingPhoto } from '../../lib/photos'
import { cn } from '../../lib/utils'

type Props =
  | {
      /** Listing already exists: every change is saved immediately. */
      mode: 'saved'
      listingId: string
      images: SellerImage[]
      onImagesChange: (images: SellerImage[]) => void
    }
  | {
      /** New listing: photos are kept in the browser and uploaded when the listing is first saved. */
      mode: 'pending'
      pending: PendingPhoto[]
      onPendingChange: (pending: PendingPhoto[]) => void
    }

const altInput = 'min-h-9 px-2 py-1.5 text-sm'

interface Item {
  key: string
  url: string
  alt: string
}

/** Add, describe, reorder and remove up to 5 photos. The first photo is the cover shown on cards. */
export function PhotoManager(props: Props) {
  const inputId = useId()
  const hintId = useId()
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [removing, setRemoving] = useState<Item | null>(null)

  const items: Item[] =
    props.mode === 'saved'
      ? props.images.map((i) => ({ key: i.id, url: i.url, alt: i.alt }))
      : props.pending.map((p) => ({ key: p.key, url: p.previewUrl, alt: p.alt }))
  const slots = MAX_IMAGES_PER_LISTING - items.length

  // Free the in-memory previews of unsaved photos when the editor closes.
  const pendingRef = useRef<PendingPhoto[]>([])
  useEffect(() => {
    pendingRef.current = props.mode === 'pending' ? props.pending : []
  })
  useEffect(() => () => pendingRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl)), [])

  const addFiles = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    e.target.value = '' // let the same file be picked again later
    if (!files.length) return
    setError(null)
    const chosen = files.slice(0, slots)
    const problems: string[] = []
    if (files.length > slots) {
      problems.push(`Only ${MAX_IMAGES_PER_LISTING} photos per listing, so ${files.length - slots} weren't added.`)
    }

    const pending = props.mode === 'pending' ? [...props.pending] : []
    for (const [i, file] of chosen.entries()) {
      setBusy(chosen.length > 1 ? `Adding photo ${i + 1} of ${chosen.length}…` : 'Adding photo…')
      try {
        const blob = await preparePhoto(file)
        if (props.mode === 'saved') {
          props.onImagesChange(await imageApi.upload(props.listingId, blob, ''))
        } else {
          pending.push({ key: crypto.randomUUID(), blob, previewUrl: URL.createObjectURL(blob), alt: '' })
          props.onPendingChange([...pending])
        }
      } catch (err) {
        problems.push(err instanceof Error ? err.message : `"${file.name}" couldn't be added.`)
      }
    }
    setBusy(null)
    if (problems.length) setError(problems.join(' '))
  }

  const run = async (label: string, action: () => Promise<void>) => {
    setBusy(label)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.')
    } finally {
      setBusy(null)
    }
  }

  const move = (index: number, by: -1 | 1) => {
    const target = index + by
    if (target < 0 || target >= items.length) return
    if (props.mode === 'saved') {
      const order = props.images.map((i) => i.id)
      ;[order[index], order[target]] = [order[target], order[index]]
      void run('Saving order…', async () => props.onImagesChange(await imageApi.reorder(props.listingId, order)))
    } else {
      const next = [...props.pending]
      ;[next[index], next[target]] = [next[target], next[index]]
      props.onPendingChange(next)
    }
  }

  const remove = (item: Item) => {
    if (props.mode === 'saved') {
      setRemoving(item) // saved photos are deleted for real, so confirm first
    } else {
      const gone = props.pending.find((p) => p.key === item.key)
      if (gone) URL.revokeObjectURL(gone.previewUrl)
      props.onPendingChange(props.pending.filter((p) => p.key !== item.key))
    }
  }

  const setAlt = (item: Item, alt: string) => {
    if (props.mode === 'pending') {
      props.onPendingChange(props.pending.map((p) => (p.key === item.key ? { ...p, alt } : p)))
    }
  }
  const commitAlt = (item: Item, alt: string) => {
    if (props.mode !== 'saved' || alt.trim() === item.alt) return
    void run('Saving description…', async () =>
      props.onImagesChange(await imageApi.setAlt(props.listingId, item.key, alt)),
    )
  }

  return (
    <fieldset className="mt-5">
      <legend>
        Photos{' '}
        <span className="font-normal text-muted-foreground">
          ({items.length} of {MAX_IMAGES_PER_LISTING})
        </span>
      </legend>
      <p id={hintId} className="mb-3 text-sm text-muted-foreground">
        The first photo is the cover shown in search results. Clear, well-lit photos get more interest. We shrink
        large photos and remove hidden location data before upload.
      </p>

      {items.length > 0 && (
        <ul role="list" className="m-0 mb-3 grid list-none grid-cols-1 gap-3 p-0 sm:grid-cols-2">
          {items.map((item, i) => (
            <li key={item.key} className="flex gap-3 rounded-lg border border-border bg-card p-2.5">
              <div className="relative w-24 shrink-0">
                <img src={item.url} alt="" className="aspect-4/3 w-full rounded-md object-cover" />
                {i === 0 && (
                  <span className="absolute top-1 left-1 rounded-full bg-navy px-2 py-px text-[0.7rem] font-semibold text-white">
                    Cover
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <label htmlFor={`${inputId}-alt-${item.key}`} className="mt-0 mb-1 text-xs">
                  Describe photo {i + 1}
                </label>
                {props.mode === 'saved' ? (
                  // Saved photos commit on blur; the key remounts the input when the server value changes.
                  <input
                    key={`${item.key}:${item.alt}`}
                    id={`${inputId}-alt-${item.key}`}
                    className={altInput}
                    placeholder="e.g. Black hoodie, front view"
                    maxLength={ALT_TEXT_MAX}
                    defaultValue={item.alt}
                    onBlur={(e) => commitAlt(item, e.target.value)}
                  />
                ) : (
                  <input
                    id={`${inputId}-alt-${item.key}`}
                    className={altInput}
                    placeholder="e.g. Black hoodie, front view"
                    maxLength={ALT_TEXT_MAX}
                    value={item.alt}
                    onChange={(e) => setAlt(item, e.target.value)}
                  />
                )}
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-sm">
                  <button
                    type="button"
                    className={linkButton}
                    disabled={i === 0 || busy !== null}
                    onClick={() => move(i, -1)}
                  >
                    {i === 1 ? 'Make cover' : 'Move earlier'}
                    <span className="sr-only"> (photo {i + 1})</span>
                  </button>
                  <button
                    type="button"
                    className={linkButton}
                    disabled={i === items.length - 1 || busy !== null}
                    onClick={() => move(i, 1)}
                  >
                    Move later<span className="sr-only"> (photo {i + 1})</span>
                  </button>
                  <button
                    type="button"
                    className={cn(linkButton, 'text-destructive hover:text-destructive-dark')}
                    disabled={busy !== null}
                    onClick={() => remove(item)}
                  >
                    Remove<span className="sr-only"> photo {i + 1}</span>
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {slots > 0 && (
        <label
          htmlFor={inputId}
          className={cn(
            'm-0 flex min-h-20 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-lg border-2 border-dashed border-border bg-background px-4 py-4 text-center',
            'hover:border-primary has-focus-visible:shadow-focus',
            busy && 'pointer-events-none opacity-60',
          )}
        >
          <span className="font-semibold text-primary">
            {items.length ? 'Add more photos' : 'Add photos'}
          </span>
          <span className="text-xs font-normal text-muted-foreground">
            JPG, PNG or WebP · up to {slots} more
          </span>
          <input
            id={inputId}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            multiple
            className="sr-only"
            aria-describedby={hintId}
            disabled={busy !== null}
            onChange={addFiles}
          />
        </label>
      )}

      <p role="status" className="mt-2 mb-0 text-sm text-muted-foreground empty:hidden">
        {busy}
      </p>
      {error && <FieldError role="alert">{error}</FieldError>}

      <ConfirmDialog
        open={removing !== null}
        title="Remove this photo?"
        confirmLabel="Remove photo"
        danger
        busy={busy !== null}
        onCancel={() => setRemoving(null)}
        onConfirm={() => {
          const item = removing
          setRemoving(null)
          if (!item || props.mode !== 'saved') return
          void run('Removing photo…', async () => props.onImagesChange(await imageApi.remove(props.listingId, item.key)))
        }}
      >
        <p>It will be deleted from this listing straight away.</p>
      </ConfirmDialog>
    </fieldset>
  )
}
