import { useEffect, useId, useRef, type ReactNode } from 'react'
import { Button } from './ui/button'
import { Dialog, DialogActions, DialogBody } from './ui/dialog'

/**
 * Accessible confirmation built on <dialog> (focus is trapped and Esc cancels).
 * Plan rule: "confirmation before destructive actions".
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  children?: ReactNode
  confirmLabel: string
  danger?: boolean
  busy?: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <Dialog ref={ref} aria-labelledby={titleId} onCancel={onCancel} onClose={onCancel}>
      <DialogBody>
        <h2 id={titleId}>{title}</h2>
        {children}
        <DialogActions>
          <Button variant="secondary" onClick={onCancel} autoFocus>
            Cancel
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} disabled={busy}>
            {busy ? 'Working…' : confirmLabel}
          </Button>
        </DialogActions>
      </DialogBody>
    </Dialog>
  )
}
