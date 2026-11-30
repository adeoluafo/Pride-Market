import { useId, useRef, useState, type SubmitEvent } from 'react'
import { REPORT_REASON_LABELS, REPORT_REASONS, type ReportReason } from '../../shared/types'
import { MAX_REPORT_DETAILS } from '../../shared/report'
import { api, ApiRequestError } from '../lib/api'
import { Button } from './ui/button'
import { Dialog, DialogActions, DialogBody } from './ui/dialog'
import { FormError } from './ui/notice'
import { linkButton } from './ui/variants'

type Phase = { kind: 'idle' } | { kind: 'sending' } | { kind: 'sent' } | { kind: 'error'; message: string; field?: string }

export function ReportDialog({ listingId, listingTitle }: { listingId: string; listingTitle: string }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [reason, setReason] = useState<ReportReason | ''>('')
  const [details, setDetails] = useState('')
  const [contact, setContact] = useState('')
  const [honeypot, setHoneypot] = useState('')
  const ids = { title: useId(), reason: useId(), details: useId(), contact: useId(), error: useId() }

  const open = () => {
    setPhase({ kind: 'idle' })
    dialogRef.current?.showModal()
  }
  const close = () => dialogRef.current?.close()

  const submit = async (e: SubmitEvent) => {
    e.preventDefault()
    if (!reason) {
      setPhase({ kind: 'error', message: 'Choose a reason for the report.', field: 'reason' })
      return
    }
    setPhase({ kind: 'sending' })
    try {
      await api.report({ listingId, reason, details, reporterContact: contact, website: honeypot })
      setPhase({ kind: 'sent' })
      setReason('')
      setDetails('')
      setContact('')
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not send report.'
      setPhase({ kind: 'error', message, field: err instanceof ApiRequestError ? err.field : undefined })
    }
  }

  const fieldError = (f: string) => (phase.kind === 'error' && phase.field === f ? ids.error : undefined)

  return (
    <>
      <button type="button" className={linkButton} onClick={open}>
        Report listing
      </button>
      <Dialog ref={dialogRef} aria-labelledby={ids.title}>
        {phase.kind === 'sent' ? (
          <DialogBody>
            <h2 id={ids.title}>Thanks, report received</h2>
            <p>An administrator will review “{listingTitle}”. Reports are confidential.</p>
            <DialogActions>
              <Button onClick={close} autoFocus>
                Close
              </Button>
            </DialogActions>
          </DialogBody>
        ) : (
          <DialogBody>
            <form onSubmit={submit} noValidate>
              <h2 id={ids.title}>Report “{listingTitle}”</h2>
              <p className="text-muted-foreground">Tell us what's wrong. The seller won't see who reported it.</p>

              <label htmlFor={ids.reason}>Reason</label>
              <select
                id={ids.reason}
                value={reason}
                onChange={(e) => setReason(e.target.value as ReportReason)}
                aria-invalid={fieldError('reason') ? true : undefined}
                aria-describedby={fieldError('reason')}
                required
              >
                <option value="">Choose a reason…</option>
                {REPORT_REASONS.map((r) => (
                  <option key={r} value={r}>
                    {REPORT_REASON_LABELS[r]}
                  </option>
                ))}
              </select>

              <label htmlFor={ids.details}>
                Details{' '}
                <span className="font-normal text-muted-foreground">
                  {reason === 'other' ? '(required)' : '(optional)'}
                </span>
              </label>
              <textarea
                id={ids.details}
                rows={4}
                maxLength={MAX_REPORT_DETAILS}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                aria-invalid={fieldError('details') ? true : undefined}
                aria-describedby={fieldError('details')}
              />

              <label htmlFor={ids.contact}>
                Your email{' '}
                <span className="font-normal text-muted-foreground">(optional, only if you'd like a follow-up)</span>
              </label>
              <input
                id={ids.contact}
                type="email"
                autoComplete="email"
                value={contact}
                onChange={(e) => setContact(e.target.value)}
              />

              {/* Honeypot for bots: hidden from people and assistive tech. */}
              <div className="absolute -left-[10000px] size-px overflow-hidden" aria-hidden="true">
                <label>
                  Website
                  <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
                </label>
              </div>

              {phase.kind === 'error' && (
                <FormError id={ids.error} role="alert">
                  {phase.message}
                </FormError>
              )}

              <DialogActions>
                <Button variant="secondary" onClick={close}>
                  Cancel
                </Button>
                <Button type="submit" disabled={phase.kind === 'sending'}>
                  {phase.kind === 'sending' ? 'Sending…' : 'Send report'}
                </Button>
              </DialogActions>
            </form>
          </DialogBody>
        )}
      </Dialog>
    </>
  )
}
