import { useState } from 'react'
import type { StudentStatus } from '../../../shared/auth'
import { REVIEW_NOTE_MAX, type ReviewUser } from '../../../shared/seller'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { TextAreaField } from '../../components/Field'
import { EmptyState, ErrorState, Loading } from '../../components/Status'
import { Button } from '../../components/ui/button'
import { FormError, Notice } from '../../components/ui/notice'
import { Lead, Page, PageHead } from '../../components/ui/page'
import { Tab, TabList } from '../../components/ui/tabs'
import { adminApi } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { useRouter, useSearchParams } from '../../lib/router'
import { useAsync } from '../../lib/useAsync'
import { RequireAuth } from '../auth/RequireAuth'
import { ReviewReports } from './ReviewReports'
import { cn } from '../../lib/utils'

const TABS: { status: StudentStatus; label: string }[] = [
  { status: 'pending_review', label: 'Pending' },
  { status: 'approved', label: 'Approved' },
  { status: 'rejected', label: 'Rejected' },
]

export function AdminPage() {
  const params = useSearchParams()
  return <RequireAuth need="admin">{params.get('view') === 'reviews' ? <ReviewModeration /> : <SellerApprovals />}</RequireAuth>
}

/** Switch between the two admin queues. */
function AdminSwitch({ current }: { current: 'sellers' | 'reviews' }) {
  const { navigate } = useRouter()
  const item = 'min-h-11 rounded-xl bg-transparent px-3 font-semibold text-muted-foreground aria-pressed:bg-primary aria-pressed:text-primary-foreground'
  return (
    <div role="group" aria-label="Admin queue" className="mb-5 grid grid-cols-2 gap-1 rounded-2xl border border-border bg-card p-1 sm:inline-grid">
      <button type="button" aria-pressed={current === 'sellers'} className={cn(item)} onClick={() => navigate('/admin', { replace: true })}>
        Seller approvals
      </button>
      <button type="button" aria-pressed={current === 'reviews'} className={cn(item)} onClick={() => navigate('/admin?view=reviews', { replace: true })}>
        Reported reviews
      </button>
    </div>
  )
}

function ReviewModeration() {
  return (
    <Page>
      <AdminSwitch current="reviews" />
      <PageHead>
        <h1>Reported reviews</h1>
        <Lead>Hide reviews that are fake, abusive or share personal information. Keep fair reviews, even negative ones.</Lead>
      </PageHead>
      <ReviewReports />
    </Page>
  )
}

function SellerApprovals() {
  const params = useSearchParams()
  const { navigate } = useRouter()
  const tab = (TABS.find((t) => t.status === params.get('tab'))?.status ?? 'pending_review') as StudentStatus
  const [version, setVersion] = useState(0)
  const state = useAsync(() => adminApi.users(tab), `${tab}:${version}`)

  const [busyId, setBusyId] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [rejecting, setRejecting] = useState<ReviewUser | null>(null)
  const [note, setNote] = useState('')
  const [noteError, setNoteError] = useState<string | undefined>()

  const decide = async (u: ReviewUser, decision: 'approve' | 'reject', reason = '') => {
    setBusyId(u.id)
    setActionError(null)
    try {
      await adminApi.review(u.id, decision, reason)
      setMessage(`${u.fullName} ${decision === 'approve' ? 'approved' : 'rejected'}. They've been emailed.`)
      setRejecting(null)
      setVersion((v) => v + 1)
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong'
      if (rejecting) setNoteError(msg)
      else setActionError(msg)
    } finally {
      setBusyId(null)
    }
  }

  const openReject = (u: ReviewUser) => {
    setNote('')
    setNoteError(undefined)
    setRejecting(u)
  }

  const counts = state.status === 'success' ? state.data.counts : null

  return (
    <Page>
      <AdminSwitch current="sellers" />
      <PageHead>
        <h1>Seller approvals</h1>
        <Lead>
          Confirm each person is a current student before they can sell. Check the name and email against the
          student directory or other proof you've agreed on.
        </Lead>
      </PageHead>

      <TabList aria-label="Review status">
        {TABS.map((t) => (
          <Tab
            key={t.status}
            selected={tab === t.status}
            count={counts ? (counts[t.status] ?? 0) : undefined}
            onClick={() => {
              setMessage(null)
              navigate(`/admin?tab=${t.status}`, { replace: true })
            }}
          >
            {t.label}
          </Tab>
        ))}
      </TabList>

      {message && (
        <Notice tone="success" role="status">
          {message}
        </Notice>
      )}
      {actionError && <FormError role="alert">{actionError}</FormError>}

      <div role="tabpanel">
        {state.status === 'loading' && <Loading />}
        {state.status === 'error' && <ErrorState error={state.error} onRetry={state.retry} />}
        {state.status === 'success' &&
          (state.data.items.length === 0 ? (
            <EmptyState title={tab === 'pending_review' ? 'All caught up' : 'Nobody here yet'}>
              {tab === 'pending_review' ? 'No students are waiting for review.' : undefined}
            </EmptyState>
          ) : (
            <ul className="m-0 grid list-none gap-3 p-0" role="list">
              {state.data.items.map((u) => (
                <li key={u.id} className="card flex flex-wrap items-center justify-between gap-4 px-5 py-4">
                  <div>
                    <h2 className="m-0 text-[1.05rem]">{u.fullName || '(no name)'}</h2>
                    <p className="my-0.5 wrap-anywhere">{u.email}</p>
                    <p className="m-0 text-sm text-muted-foreground">
                      Verified email {u.emailVerifiedAt ? formatDate(u.emailVerifiedAt) : '-'}
                      {u.reviewedAt && <> · Reviewed {formatDate(u.reviewedAt)}</>}
                    </p>
                    {u.reviewNote && (
                      <p className="mt-1.5 mb-0 rounded-lg bg-background px-2.5 py-1.5 text-sm">Note: {u.reviewNote}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {u.studentStatus !== 'approved' && (
                      <Button disabled={busyId === u.id} onClick={() => decide(u, 'approve')}>
                        Approve<span className="sr-only"> {u.fullName}</span>
                      </Button>
                    )}
                    {u.studentStatus !== 'rejected' && (
                      <Button variant="secondary" disabled={busyId === u.id} onClick={() => openReject(u)}>
                        {u.studentStatus === 'approved' ? 'Revoke' : 'Reject'}
                        <span className="sr-only"> {u.fullName}</span>
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          ))}
      </div>

      <ConfirmDialog
        open={rejecting !== null}
        title={rejecting?.studentStatus === 'approved' ? `Revoke ${rejecting?.fullName}?` : `Reject ${rejecting?.fullName}?`}
        confirmLabel={rejecting?.studentStatus === 'approved' ? 'Revoke seller access' : 'Reject'}
        danger
        busy={busyId !== null}
        onCancel={() => setRejecting(null)}
        onConfirm={() => {
          if (!note.trim()) {
            setNoteError('Give the student a short reason')
            return
          }
          if (rejecting) void decide(rejecting, 'reject', note)
        }}
      >
        <p className="text-muted-foreground">
          {rejecting?.studentStatus === 'approved'
            ? 'Their storefront will be hidden from the marketplace. They will be emailed this reason.'
            : 'They will be emailed this reason and can appeal.'}
        </p>
        <TextAreaField
          label="Reason"
          rows={3}
          maxLength={REVIEW_NOTE_MAX}
          value={note}
          onChange={(e) => {
            setNote(e.target.value)
            setNoteError(undefined)
          }}
          error={noteError}
        />
      </ConfirmDialog>
    </Page>
  )
}
