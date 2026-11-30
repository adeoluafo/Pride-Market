import { useId } from 'react'
import { LINK_LABEL_MAX, MAX_BUSINESS_LINKS } from '../../../shared/links'
import { FieldError } from '../../components/ui/notice'
import { linkButton } from '../../components/ui/variants'
import { cn } from '../../lib/utils'
import { newLinkRow, type LinkRow } from './linkRows'

/**
 * Up to 5 extra links (TikTok, booking page, Linktree, portfolio…) shown under the main contact button.
 * Errors come keyed "links.<index>" (one row) or "links" (the whole list).
 */
export function LinksEditor({
  rows,
  onChange,
  errors,
}: {
  rows: LinkRow[]
  onChange: (rows: LinkRow[]) => void
  errors: Record<string, string | undefined>
}) {
  const id = useId()
  const update = (key: string, patch: Partial<LinkRow>) =>
    onChange(rows.map((r) => (r.key === key ? { ...r, ...patch } : r)))

  return (
    <fieldset className="mt-6">
      <legend>
        More links <span className="font-normal text-muted-foreground">(optional)</span>
      </legend>
      <p id={`${id}-hint`} className="mb-3 text-sm text-muted-foreground">
        Add other places customers can find you: TikTok, a booking page, Linktree, your online store or portfolio. They
        appear under your main contact button. Links must start with https://. Leave the name blank and we'll fill it in
        for well-known sites.
      </p>

      {rows.length > 0 && (
        <ol role="list" className="m-0 grid list-none gap-3 p-0">
          {rows.map((r, i) => {
            const error = errors[`links.${i}`]
            const errId = `${id}-err-${r.key}`
            return (
              <li key={r.key} className="rounded-lg border border-border bg-background p-3">
                <div className="grid gap-x-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
                  <div>
                    <label htmlFor={`${id}-label-${r.key}`} className="mt-0 mb-1 text-xs">
                      Link {i + 1} name
                    </label>
                    <input
                      id={`${id}-label-${r.key}`}
                      className="min-h-10 py-2"
                      placeholder="e.g. Book an appointment"
                      maxLength={LINK_LABEL_MAX}
                      value={r.label}
                      onChange={(e) => update(r.key, { label: e.target.value })}
                    />
                  </div>
                  <div>
                    <label htmlFor={`${id}-url-${r.key}`} className="mt-3 mb-1 text-xs sm:mt-0">
                      Link {i + 1} address
                    </label>
                    <input
                      id={`${id}-url-${r.key}`}
                      type="url"
                      inputMode="url"
                      className="min-h-10 py-2"
                      placeholder="https://…"
                      value={r.url}
                      aria-invalid={error ? true : undefined}
                      aria-describedby={error ? errId : undefined}
                      onChange={(e) => update(r.key, { url: e.target.value })}
                    />
                  </div>
                </div>
                {error && <FieldError id={errId}>{error}</FieldError>}
                <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                  <button
                    type="button"
                    className={linkButton}
                    disabled={i === 0}
                    onClick={() => {
                      const next = [...rows]
                      ;[next[i - 1], next[i]] = [next[i], next[i - 1]]
                      onChange(next)
                    }}
                  >
                    Move up<span className="sr-only"> (link {i + 1})</span>
                  </button>
                  <button
                    type="button"
                    className={cn(linkButton, 'text-destructive hover:text-destructive-dark')}
                    onClick={() => onChange(rows.filter((x) => x.key !== r.key))}
                  >
                    Remove<span className="sr-only"> link {i + 1}</span>
                  </button>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      {errors.links && <FieldError role="alert">{errors.links}</FieldError>}

      {rows.length < MAX_BUSINESS_LINKS && (
        <button
          type="button"
          aria-describedby={`${id}-hint`}
          className="mt-3 w-full rounded-lg border-2 border-dashed border-border bg-transparent px-4 py-3 font-semibold text-primary hover:border-primary"
          onClick={() => onChange([...rows, newLinkRow()])}
        >
          + Add a link{' '}
          <span className="font-normal text-muted-foreground">
            ({MAX_BUSINESS_LINKS - rows.length} left)
          </span>
        </button>
      )}
    </fieldset>
  )
}
