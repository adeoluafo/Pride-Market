import { Avatar } from '../../components/Avatar'
import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react'
import {
  REVIEW_BODY_MAX,
  REVIEW_REPLY_MAX,
  REVIEW_REPORT_DETAILS_MAX,
  REVIEW_REPORT_REASON_LABELS,
  REVIEW_REPORT_REASONS,
  type PublicReview,
  type ReviewReportReason,
  type ReviewsResponse,
} from '../../../shared/reviews'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { TextAreaField } from '../../components/Field'
import { ChatGlyph, StarGlyph } from '../../components/glyphs'
import { StarInput, Stars } from '../../components/Stars'
import { ErrorState, Loading } from '../../components/Status'
import { Button } from '../../components/ui/button'
import { Dialog, DialogActions, DialogBody } from '../../components/ui/dialog'
import { FormError, Notice } from '../../components/ui/notice'
import { buttonVariants, linkButton } from '../../components/ui/variants'
import { ApiRequestError, reviewApi } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { Link } from '../../lib/router'
import { useAsync } from '../../lib/useAsync'
import { cn } from '../../lib/utils'

const FIRST_PAGE = 5

/** Ratings and reviews for one storefront: summary, the viewer's own review, and the list. */
export function Reviews({ slug, businessName, onChanged }: { slug: string; businessName: string; onChanged?: () => void }) {
  const [version, setVersion] = useState(0)
  const state = useAsync(() => reviewApi.list(slug), `reviews:${slug}:${version}`)
  const [showAll, setShowAll] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  // Arriving from a "see reviews" link (/b/slug#reviews): scroll here once the reviews have loaded.
  const loaded = state.status === 'success'
  useEffect(() => {
    if (loaded && window.location.hash === '#reviews') {
      requestAnimationFrame(() => document.getElementById('reviews')?.scrollIntoView())
    }
  }, [loaded])

  const refresh = (message?: string) => {
    setNotice(message ?? null)
    setVersion((v) => v + 1)
    onChanged?.()
  }

  return (
    <section id="reviews" className="scroll-mt-24 py-6" aria-labelledby="reviews-h">
      <h2 id="reviews-h">Ratings &amp; reviews</h2>
      {state.status === 'loading' && <Loading label="Loading reviews…" />}
      {state.status === 'error' && <ErrorState error={state.error} onRetry={state.retry} />}
      {state.status === 'success' && (
        <div className="grid items-start gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
          <div className="grid gap-4 lg:sticky lg:top-20">
            <Summary data={state.data} />
            <Composer data={state.data} slug={slug} businessName={businessName} onDone={refresh} />
          </div>
          <div className="min-w-0">
            {notice && (
              <Notice tone="success" role="status" className="mb-3">
                {notice}
              </Notice>
            )}
            {state.data.items.length === 0 ? (
              <div className="card grid justify-items-center gap-2 p-8 text-center">
                <span aria-hidden="true" className="grid size-14 place-items-center rounded-full bg-accent text-primary">
                  <ChatGlyph size={28} />
                </span>
                <p className="m-0 font-semibold text-heading">No reviews yet</p>
                <p className="m-0 text-muted-foreground">Bought from {businessName}? Be the first to rate them.</p>
              </div>
            ) : (
              <>
                <ul role="list" className="m-0 grid list-none gap-3 p-0">
                  {(showAll ? state.data.items : state.data.items.slice(0, FIRST_PAGE)).map((r) => (
                    <ReviewItem
                      key={r.id}
                      review={r}
                      businessName={businessName}
                      isOwner={state.data.viewer.kind === 'owner'}
                      onReplied={() => refresh('Reply saved.')}
                    />
                  ))}
                </ul>
                {!showAll && state.data.items.length > FIRST_PAGE && (
                  <Button variant="secondary" className="mt-3 w-full sm:w-auto" onClick={() => setShowAll(true)}>
                    Show all {state.data.items.length} reviews
                  </Button>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </section>
  )
}

function Summary({ data }: { data: ReviewsResponse }) {
  const { average, count, stars } = data.summary
  const max = Math.max(1, ...stars)
  return (
    <div className="card p-5">
      <div className="flex items-center gap-4">
        {average != null && (
          <p className="m-0 text-5xl leading-none font-extrabold text-heading tabular-nums" aria-hidden="true">
            {average.toFixed(1)}
          </p>
        )}
        <div>
          <Stars value={average ?? 0} size={22} />
          <p className="m-0 mt-1 text-sm text-muted-foreground">
            {count ? `${count} review${count === 1 ? '' : 's'}` : 'No reviews yet'}
          </p>
        </div>
      </div>
      {count > 0 && (
        <ul role="list" className="m-0 mt-4 grid list-none gap-1.5 p-0" aria-label="Reviews by star rating">
          {stars.map((n, i) => (
            <li key={i} className="grid grid-cols-[2.5rem_1fr_2rem] items-center gap-2 text-sm">
              <span className="flex items-center gap-0.5 text-muted-foreground">
                {5 - i}
                <StarGlyph size={13} />
              </span>
              <span className="h-2 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                <span className="block h-full rounded-full bg-orange" style={{ width: `${(n / max) * 100}%` }} />
              </span>
              <span className="text-right text-muted-foreground tabular-nums">
                {n}
                <span className="sr-only"> with {5 - i} stars</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/** "Leave a review" box: depends on whether you're signed out, the seller, or a student. */
function Composer({
  data,
  slug,
  businessName,
  onDone,
}: {
  data: ReviewsResponse
  slug: string
  businessName: string
  onDone: (message: string) => void
}) {
  const v = data.viewer
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [busy, setBusy] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  if (v.kind === 'signed_out') {
    return (
      <div className="card grid gap-3 p-5">
        <p className="m-0 font-semibold text-heading">Bought from {businessName}?</p>
        <p className="m-0 text-muted-foreground">Sign in with your Lincoln email to leave a rating.</p>
        <Link to={`/signin?next=${encodeURIComponent(`/b/${slug}`)}`} className={buttonVariants({ block: true })}>
          Sign in to review
        </Link>
      </div>
    )
  }
  if (v.kind === 'owner') {
    return (
      <Notice className="m-0">
        This is your storefront. You can reply to each review below; replies are public.
      </Notice>
    )
  }

  const mine = v.myReview
  if (mine && !editing) {
    const hidden = !data.items.some((r) => r.id === mine.id)
    return (
      <div className="card grid gap-2 p-5">
        <p className="m-0 font-semibold text-heading">Your review</p>
        <Stars value={mine.rating} size={20} />
        {mine.body && <p className="m-0 whitespace-pre-wrap">{mine.body}</p>}
        {hidden && (
          <p className="m-0 rounded-lg bg-caution-tint px-3 py-2 text-sm">
            An administrator hid this review after a report. Only you can see it.
          </p>
        )}
        <div className="mt-1 grid grid-cols-2 gap-2">
          <Button variant="secondary" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <Button variant="secondary" onClick={() => setConfirmDelete(true)}>
            Delete
          </Button>
        </div>
        <ConfirmDialog
          open={confirmDelete}
          title="Delete your review?"
          confirmLabel="Delete review"
          danger
          busy={busy}
          onCancel={() => setConfirmDelete(false)}
          onConfirm={async () => {
            setBusy(true)
            setDeleteError(null)
            try {
              await reviewApi.remove(slug)
              setConfirmDelete(false)
              onDone('Your review was deleted.')
            } catch (err) {
              setDeleteError(err instanceof Error ? err.message : 'Could not delete your review.')
            } finally {
              setBusy(false)
            }
          }}
        >
          <p className="text-muted-foreground">Your stars and comment will be removed from {businessName}.</p>
          {deleteError && <FormError role="alert">{deleteError}</FormError>}
        </ConfirmDialog>
      </div>
    )
  }

  return (
    <ReviewForm
      slug={slug}
      businessName={businessName}
      initial={mine}
      onCancel={mine ? () => setEditing(false) : undefined}
      onSaved={() => {
        setEditing(false)
        onDone(mine ? 'Your review was updated.' : 'Thanks! Your review is posted.')
      }}
    />
  )
}

function ReviewForm({
  slug,
  businessName,
  initial,
  onCancel,
  onSaved,
}: {
  slug: string
  businessName: string
  initial: PublicReview | null
  onCancel?: () => void
  onSaved: () => void
}) {
  const [rating, setRating] = useState(initial?.rating ?? 0)
  const [body, setBody] = useState(initial?.body ?? '')
  const [error, setError] = useState<{ field?: string; message: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const errorId = useId()

  const submit = async (e: SubmitEvent) => {
    e.preventDefault()
    if (!rating) {
      setError({ field: 'rating', message: 'Tap a star to choose your rating.' })
      return
    }
    setBusy(true)
    setError(null)
    try {
      await reviewApi.save(slug, { rating, body })
      onSaved()
    } catch (err) {
      setError({
        field: err instanceof ApiRequestError ? err.field : undefined,
        message: err instanceof Error ? err.message : 'Could not save your review.',
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="card p-5" aria-label={`Review ${businessName}`}>
      <p className="mt-0 mb-3 font-semibold text-heading">{initial ? 'Edit your review' : `Rate ${businessName}`}</p>
      <StarInput
        value={rating}
        onChange={(n) => {
          setRating(n)
          setError(null)
        }}
        invalid={error?.field === 'rating'}
        describedBy={error?.field === 'rating' ? errorId : undefined}
      />
      <TextAreaField
        label="Comment (optional)"
        hint="What did you get, and how was it?"
        rows={4}
        maxLength={REVIEW_BODY_MAX}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        error={error?.field === 'body' ? error.message : undefined}
      />
      {error && error.field !== 'body' && (
        <FormError id={errorId} role="alert">
          {error.message}
        </FormError>
      )}
      <p className="mt-2 mb-0 text-xs text-muted-foreground">Shown with your first name and last initial.</p>
      <div className={cn('mt-4 grid gap-2', onCancel && 'grid-cols-2')}>
        {onCancel && (
          <Button variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : initial ? 'Save' : 'Post review'}
        </Button>
      </div>
    </form>
  )
}

function ReviewItem({
  review: r,
  businessName,
  isOwner,
  onReplied,
}: {
  review: PublicReview
  businessName: string
  isOwner: boolean
  onReplied: () => void
}) {
  const [replying, setReplying] = useState(false)
  return (
    <li className="card p-5">
      <div className="flex items-start gap-3">
        <Avatar name={r.authorName} src={r.authorAvatarUrl} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="m-0 flex flex-wrap items-center gap-x-2 font-semibold text-heading">
            {r.authorName}
            {r.mine && <span className="rounded-full bg-secondary px-2 py-px text-xs">You</span>}
          </p>
          <p className="m-0 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <Stars value={r.rating} size={16} />
            <span>
              {formatDate(r.createdAt)}
              {r.edited && ' · edited'}
            </span>
          </p>
        </div>
      </div>
      {r.body && <p className="mt-3 mb-0 whitespace-pre-wrap">{r.body}</p>}

      {r.reply && !replying && (
        <div className="mt-3 rounded-xl border-l-4 border-primary bg-secondary px-4 py-3">
          <p className="m-0 text-sm font-semibold text-heading">Reply from {businessName}</p>
          <p className="m-0 mt-1 whitespace-pre-wrap">{r.reply.body}</p>
        </div>
      )}

      {replying ? (
        <ReplyForm review={r} onCancel={() => setReplying(false)} onSaved={() => { setReplying(false); onReplied() }} />
      ) : (
        <div className="mt-3 flex flex-wrap gap-4">
          {isOwner && (
            <button type="button" className={linkButton} onClick={() => setReplying(true)}>
              {r.reply ? 'Edit reply' : 'Reply'}
            </button>
          )}
          {!r.mine && !isOwner && <ReportReviewButton reviewId={r.id} author={r.authorName} />}
        </div>
      )}
    </li>
  )
}

function ReplyForm({ review, onCancel, onSaved }: { review: PublicReview; onCancel: () => void; onSaved: () => void }) {
  const [text, setText] = useState(review.reply?.body ?? '')
  const [error, setError] = useState<string | undefined>()
  const [busy, setBusy] = useState(false)
  const save = async (e: SubmitEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      await reviewApi.reply(review.id, text)
      onSaved()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save your reply.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={save} noValidate className="mt-2">
      <TextAreaField
        label="Your public reply"
        hint={review.reply ? 'Clear the box and save to remove your reply.' : undefined}
        rows={3}
        maxLength={REVIEW_REPLY_MAX}
        value={text}
        onChange={(e) => {
          setText(e.target.value)
          setError(undefined)
        }}
        error={error}
        autoFocus
      />
      <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:justify-end">
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : 'Save reply'}
        </Button>
      </div>
    </form>
  )
}

function ReportReviewButton({ reviewId, author }: { reviewId: string; author: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const [reason, setReason] = useState<ReviewReportReason | ''>('')
  const [details, setDetails] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const [phase, setPhase] = useState<'idle' | 'sending' | 'sent'>('idle')
  const [error, setError] = useState<string | null>(null)
  const ids = { title: useId(), reason: useId(), error: useId() }

  const submit = async (e: SubmitEvent) => {
    e.preventDefault()
    if (!reason) {
      setError('Choose a reason for the report.')
      return
    }
    setPhase('sending')
    setError(null)
    try {
      await reviewApi.report(reviewId, { reason, details, website: honeypot })
      setPhase('sent')
    } catch (err) {
      setPhase('idle')
      setError(err instanceof Error ? err.message : 'Could not send report.')
    }
  }

  return (
    <>
      <button
        type="button"
        className={cn(linkButton, 'text-muted-foreground')}
        onClick={() => {
          setPhase('idle')
          setError(null)
          ref.current?.showModal()
        }}
      >
        Report<span className="sr-only"> review by {author}</span>
      </button>
      <Dialog ref={ref} aria-labelledby={ids.title}>
        <DialogBody>
          {phase === 'sent' ? (
            <>
              <h2 id={ids.title}>Thanks, report received</h2>
              <p>An administrator will look at this review. Reports are confidential.</p>
              <DialogActions>
                <Button onClick={() => ref.current?.close()} autoFocus>
                  Close
                </Button>
              </DialogActions>
            </>
          ) : (
            <form onSubmit={submit} noValidate>
              <h2 id={ids.title}>Report this review</h2>
              <p className="text-muted-foreground">Tell us what's wrong. The reviewer won't see who reported it.</p>
              <label htmlFor={ids.reason}>Reason</label>
              <select
                id={ids.reason}
                value={reason}
                onChange={(e) => setReason(e.target.value as ReviewReportReason)}
                aria-invalid={error && !reason ? true : undefined}
                aria-describedby={error ? ids.error : undefined}
              >
                <option value="">Choose a reason…</option>
                {REVIEW_REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {REVIEW_REPORT_REASON_LABELS[r]}
                  </option>
                ))}
              </select>
              <TextAreaField
                label="Details (optional)"
                rows={3}
                maxLength={REVIEW_REPORT_DETAILS_MAX}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
              />
              {/* Honeypot for bots: hidden from people and assistive tech. */}
              <div className="absolute -left-[10000px] size-px overflow-hidden" aria-hidden="true">
                <label>
                  Website
                  <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
                </label>
              </div>
              {error && (
                <FormError id={ids.error} role="alert">
                  {error}
                </FormError>
              )}
              <DialogActions>
                <Button variant="secondary" onClick={() => ref.current?.close()}>
                  Cancel
                </Button>
                <Button type="submit" disabled={phase === 'sending'}>
                  {phase === 'sending' ? 'Sending…' : 'Send report'}
                </Button>
              </DialogActions>
            </form>
          )}
        </DialogBody>
      </Dialog>
    </>
  )
}
