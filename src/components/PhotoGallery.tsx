import { useRef, useState } from 'react'
import { cn } from '../lib/utils'
import { ChevronIcon, CloseIcon } from './icons'

interface Photo {
  url: string
  alt: string
}

/**
 * Listing photos: a large photo plus a strip of every photo. Tapping a photo in the strip shows it large;
 * tapping the large photo opens it full screen, uncropped, where people can swipe between photos.
 */
export function PhotoGallery({ photos, title }: { photos: Photo[]; title: string }) {
  const [index, setIndex] = useState(0)
  const viewer = useRef<HTMLDialogElement>(null)
  const swipeX = useRef<number | null>(null)
  const count = photos.length
  const current = photos[index]
  const go = (step: number) => setIndex((i) => (i + step + count) % count)
  const label = (i: number) => `Photo ${i + 1} of ${count}`

  return (
    <>
      <button
        type="button"
        onClick={() => viewer.current?.showModal()}
        className="group relative block w-full cursor-zoom-in overflow-hidden rounded-xl border-0 bg-transparent p-0"
        aria-label={`${label(index)}: ${current.alt || title}. Open full screen`}
      >
        <img className="aspect-4/3 w-full object-cover" src={current.url} alt="" />
        <span
          aria-hidden="true"
          className="absolute right-2 bottom-2 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white"
        >
          {count > 1 ? `${index + 1} / ${count} · ` : ''}Tap to view
        </span>
      </button>

      {count > 1 && (
        <ul className="mt-3 grid list-none grid-cols-4 gap-2 p-0 sm:grid-cols-5" role="list" aria-label="All photos">
          {photos.map((p, i) => (
            <li key={p.url}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show ${label(i).toLowerCase()}${p.alt ? `: ${p.alt}` : ''}`}
                aria-current={i === index}
                className={cn(
                  'block w-full overflow-hidden rounded-lg border-2 border-transparent bg-transparent p-0 opacity-70 transition',
                  'hover:opacity-100 aria-[current=true]:border-primary aria-[current=true]:opacity-100',
                )}
              >
                <img className="aspect-square w-full object-cover" src={p.url} alt="" loading="lazy" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {/* Full-screen viewer. Native <dialog>: traps focus, Esc closes it. */}
      <dialog
        ref={viewer}
        aria-label={`${title} photos`}
        className="m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-black p-0 text-white backdrop:bg-black"
        onClick={(e) => {
          if (e.target === e.currentTarget) viewer.current?.close()
        }}
        onKeyDown={(e) => {
          if (count > 1 && e.key === 'ArrowRight') go(1)
          if (count > 1 && e.key === 'ArrowLeft') go(-1)
        }}
      >
        <div
          className="flex h-full flex-col pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
          onTouchStart={(e) => (swipeX.current = e.touches[0].clientX)}
          onTouchEnd={(e) => {
            const dx = swipeX.current === null ? 0 : e.changedTouches[0].clientX - swipeX.current
            swipeX.current = null
            if (count > 1 && Math.abs(dx) > 40) go(dx < 0 ? 1 : -1)
          }}
        >
          <div className="flex items-center justify-between gap-3 px-3 py-2">
            <p className="m-0 text-sm font-semibold" aria-live="polite">
              {count > 1 ? label(index) : title}
            </p>
            <button
              type="button"
              onClick={() => viewer.current?.close()}
              aria-label="Close photo"
              className="grid size-11 place-items-center rounded-full border-0 bg-white/15 text-white hover:bg-white/25"
            >
              <CloseIcon />
            </button>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center px-2">
            <img src={current.url} alt={current.alt || title} className="max-h-full max-w-full object-contain" />
            {count > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label="Previous photo"
                  className="absolute left-2 grid size-11 rotate-180 place-items-center rounded-full border-0 bg-black/50 text-white hover:bg-black/70"
                >
                  <ChevronIcon />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label="Next photo"
                  className="absolute right-2 grid size-11 place-items-center rounded-full border-0 bg-black/50 text-white hover:bg-black/70"
                >
                  <ChevronIcon />
                </button>
              </>
            )}
          </div>
          {current.alt && <p className="m-0 px-4 py-3 text-center text-sm text-white/80">{current.alt}</p>}
        </div>
      </dialog>
    </>
  )
}
