import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import { cn } from '../lib/utils'
import { FieldError } from './ui/notice'

interface Labelled {
  label: string
  hint?: ReactNode
  error?: string
}

/** Shared label / hint / error wiring so every control is announced correctly by screen readers. */
function FieldFrame({
  label,
  hint,
  error,
  counter,
  children,
  counterOver = false,
}: Labelled & { counter?: string; counterOver?: boolean; children: (a11y: { id: string; describedBy?: string; invalid?: true }) => ReactNode }) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ') || undefined
  return (
    <div className="mt-[0.9rem]">
      <div className="mb-1 flex items-baseline justify-between gap-4">
        <label htmlFor={id} className="m-0">
          {label}
        </label>
        {counter && (
          <span
            className={cn('text-xs tabular-nums', counterOver ? 'font-semibold text-destructive' : 'text-muted-foreground')}
            aria-hidden="true"
          >
            {counter}
          </span>
        )}
      </div>
      {hint && (
        <p id={hintId} className="-mt-0.5 mb-1.5 text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {children({ id, describedBy, invalid: error ? true : undefined })}
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </div>
  )
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'id'> & Labelled & { prefix?: string }

/** Labelled input with hint, inline error, optional "$" prefix and password reveal. */
export function Field({ label, hint, error, type = 'text', prefix, className, ...input }: FieldProps) {
  const [reveal, setReveal] = useState(false)
  const isPassword = type === 'password'
  return (
    <FieldFrame label={label} hint={hint} error={error}>
      {({ id, describedBy, invalid }) => (
        <div className="relative">
          {prefix && (
            <span
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            >
              {prefix}
            </span>
          )}
          <input
            id={id}
            type={isPassword && reveal ? 'text' : type}
            aria-invalid={invalid}
            aria-describedby={describedBy}
            className={cn(prefix && 'pl-6', isPassword && 'pr-18', className)}
            {...input}
          />
          {isPassword && (
            <button
              type="button"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 bg-transparent px-2.5 py-1.5 text-sm font-semibold text-primary"
              onClick={() => setReveal((r) => !r)}
              aria-pressed={reveal}
            >
              {reveal ? 'Hide' : 'Show'}
              <span className="sr-only"> password</span>
            </button>
          )}
        </div>
      )}
    </FieldFrame>
  )
}

type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'id'> &
  Labelled & { options: ReadonlyArray<{ value: string; label: string }>; placeholder?: string }

export function SelectField({ label, hint, error, options, placeholder, ...select }: SelectProps) {
  return (
    <FieldFrame label={label} hint={hint} error={error}>
      {({ id, describedBy, invalid }) => (
        <select id={id} aria-invalid={invalid} aria-describedby={describedBy} {...select}>
          {placeholder !== undefined && <option value="">{placeholder}</option>}
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      )}
    </FieldFrame>
  )
}

type TextAreaProps = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id'> & Labelled & { maxWords?: number }

export function TextAreaField({ label, hint, error, maxLength, maxWords, value, ...textarea }: TextAreaProps) {
  const text = typeof value === 'string' ? value : ''
  const words = text.trim() ? text.trim().split(/\s+/).length : 0
  // A word limit, when given, is what people see counting down; otherwise the character limit.
  const counter = maxWords ? `${words}/${maxWords} words` : maxLength ? `${text.length}/${maxLength}` : undefined
  return (
    <FieldFrame
      label={label}
      hint={hint}
      error={error}
      counter={counter}
      counterOver={Boolean(maxWords && words > maxWords)}
    >
      {({ id, describedBy, invalid }) => (
        <textarea
          id={id}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          maxLength={maxLength}
          value={value}
          {...textarea}
        />
      )}
    </FieldFrame>
  )
}
