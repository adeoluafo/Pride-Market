import { useState } from 'react'
import { REVIEW_REPORT_REASON_LABELS, type ReviewReportReason } from '../../../shared/reviews'
import { EmptyState, ErrorState, Loading } from '../../components/Status'
import { Stars } from '../../components/Stars'
import { Button } from '../../components/ui/button'
import { FormError, Notice } from '../../components/ui/notice'
import { adminApi, type ReportedReview } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { Link } from '../../lib/router'
import { useAsync } from '../../lib/useAsync'

/** Admin queue: reviews with open reports. Hide removes the review from public view; Keep dismisses the reports. */
export function ReviewReports() {
  const [version, setVersion] = useState(0)
  const state = useAsync(adminApi.reportedReviews, `reported-reviews:${version}`)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const decide = async (r: ReportedReview, action: 'hide' | 'keep') => {
    setBusyId(r.id)
    setError(null)
    try {
      await adminApi.moderateReview(r.id, action)
      setMessage(action === 'hide' ? `Review by ${r.authorName} hidden.` : `Review by ${r.authorName} kept; reports closed.`)
      setVersion((v) => v + 1)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div>
      {message && (
        <Notice tone="success" role="status">
          {message}
        </Notice>
      )}
      {error && <FormError role="alert">{error}</FormError>}
      {state.status === 'loading' && <Loading />}
      {state.status === 'error' && <ErrorState error={state.error} onRetry={state.retry} />}
      {state.status === 'success' &&
        (state.data.length === 0 ? (
          <EmptyState title="All caught up">No reported reviews.</EmptyState>
        ) : (
          <ul className="m-0 grid list-none gap-3 p-0" role="list">
            {state.data.map((r) => (
              <li key={r.id} className="card grid gap-3 px-5 py-4">
                <div>
                  <p className="m-0 text-sm text-muted-foreground">
                    On <Link to={`/b/${r.business.slug}#reviews`}>{r.business.name}</Link> · by {r.authorName}{' '}
                    <span className="wrap-anywhere">({r.authorEmail})</span>
                    {r.status === 'hidden' && ' · currently hidden'}
                  </p>
                  <Stars value={r.rating} size={16} className="mt-1" />
                  <p className="mt-1 mb-0 whitespace-pre-wrap">{r.body || <em className="text-muted-foreground">No comment, stars only.</em>}</p>
                </div>
                <div className="rounded-lg bg-background px-3 py-2 text-sm">
                  <p className="m-0 font-semibold text-heading">
                    {r.reports.length} report{r.reports.length === 1 ? '' : 's'}
                  </p>
                  <ul className="m-0 mt-1 pl-5">
                    {r.reports.map((rep, i) => (
                      <li key={i}>
                        {REVIEW_REPORT_REASON_LABELS[rep.reason as ReviewReportReason] ?? rep.reason} ·{' '}
                        {formatDate(rep.createdAt)}
                        {rep.details && <>: “{rep.details}”</>}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <Button variant="danger" disabled={busyId === r.id} onClick={() => decide(r, 'hide')}>
                    Hide review
                  </Button>
                  <Button variant="secondary" disabled={busyId === r.id} onClick={() => decide(r, 'keep')}>
                    Keep it
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        ))}
    </div>
  )
}
