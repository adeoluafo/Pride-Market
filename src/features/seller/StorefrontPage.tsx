import { useState, type SubmitEvent } from 'react'
import { BUSINESS_BIO_MAX, BUSINESS_BIO_MAX_WORDS, BUSINESS_NAME_MAX, parseBusinessInput, type SellerBusiness } from '../../../shared/seller'
import type { ContactType } from '../../../shared/types'
import { Field, SelectField, TextAreaField } from '../../components/Field'
import { ErrorState, Loading } from '../../components/Status'
import { Button } from '../../components/ui/button'
import { FormError, Notice } from '../../components/ui/notice'
import { buttonVariants } from '../../components/ui/variants'
import { FormActions } from './FormActions'
import { LinksEditor } from './LinksEditor'
import { newLinkRow, type LinkRow } from './linkRows'
import { ApiRequestError, sellerApi } from '../../lib/api'
import { Link, useRouter } from '../../lib/router'
import { useAsync } from '../../lib/useAsync'
import { DashboardLayout } from './DashboardLayout'

const CONTACT_OPTIONS: { value: ContactType; label: string }[] = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'email', label: 'Email' },
  { value: 'website', label: 'Website' },
  { value: 'other_link', label: 'Other link (e.g. booking page, Linktree)' },
]

const CONTACT_HELP: Record<ContactType, { label: string; placeholder: string; hint: string }> = {
  instagram: {
    label: 'Instagram profile link',
    placeholder: 'https://instagram.com/yourbusiness',
    hint: 'Customers will be sent here to message you.',
  },
  email: {
    label: 'Business email',
    placeholder: 'you@example.com',
    hint: "Shown publicly. Consider a separate business email instead of your university one.",
  },
  website: { label: 'Website', placeholder: 'https://…', hint: 'Must start with https://' },
  other_link: { label: 'Link', placeholder: 'https://…', hint: 'Must start with https://' },
}

export function SellerStorefrontPage() {
  return (
    <DashboardLayout>
      <StorefrontLoader />
    </DashboardLayout>
  )
}

function StorefrontLoader() {
  const state = useAsync(sellerApi.business, 'my-business')
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.retry} />
  return <StorefrontForm existing={state.data} />
}

// Keys: name, bio, contactType, contactValue, form, links, links.<index>
type Errors = Record<string, string | undefined>

function StorefrontForm({ existing }: { existing: SellerBusiness | null }) {
  const { navigate } = useRouter()
  const [name, setName] = useState(existing?.name ?? '')
  const [bio, setBio] = useState(existing?.bio ?? '')
  const [contactType, setContactType] = useState<ContactType>(existing?.contactType ?? 'instagram')
  const [contactValue, setContactValue] = useState(existing?.contactValue ?? '')
  const [links, setLinks] = useState<LinkRow[]>(() => (existing?.links ?? []).map((l) => newLinkRow(l.label, l.url)))
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const help = CONTACT_HELP[contactType]

  const submit = async (ev: SubmitEvent) => {
    ev.preventDefault()
    setSaved(false)
    const input = { name, bio, contactType, contactValue, links: links.map(({ label, url }) => ({ label, url })) }
    const check = parseBusinessInput(input)
    if (!check.ok) {
      setErrors({ [check.field]: check.message })
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setErrors({})
    setBusy(true)
    try {
      if (existing) {
        const fresh = await sellerApi.updateBusiness(existing.id, check.value)
        // Show the saved version (blank rows dropped, names filled in for well-known sites).
        setLinks(fresh.links.map((l) => newLinkRow(l.label, l.url)))
        setSaved(true)
      } else {
        await sellerApi.createBusiness(check.value)
        navigate('/dashboard?saved=storefront')
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.field) setErrors({ [err.field]: err.message })
      else setErrors({ form: err instanceof Error ? err.message : 'Something went wrong' })
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card p-6">
      <h1 className="text-2xl">{existing ? 'Edit storefront' : 'Create your storefront'}</h1>
      <p className="text-muted-foreground">
        This is your public business page. Everything here is visible to anyone browsing Pride Market.
      </p>
      {existing && (
        <p className="mt-1 mb-0 text-sm wrap-anywhere">
          Permanent link: <Link to={`/b/${existing.slug}`}>/b/{existing.slug}</Link>{' '}
          <span className="text-muted-foreground">(stays the same even if you rename your business)</span>
        </p>
      )}

      <form onSubmit={submit} noValidate>
        <Field
          label="Business name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={BUSINESS_NAME_MAX}
          error={errors.name}
          placeholder="e.g. Crown & Coil Studio"
          required
        />
        <TextAreaField
          label="Short bio"
          hint={`What you offer, in ${BUSINESS_BIO_MAX_WORDS} words or fewer.`}
          rows={3}
          maxLength={BUSINESS_BIO_MAX}
          maxWords={BUSINESS_BIO_MAX_WORDS}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          error={errors.bio}
        />
        <SelectField
          label="How should customers contact you?"
          options={CONTACT_OPTIONS}
          value={contactType}
          onChange={(e) => {
            setContactType(e.target.value as ContactType)
            setErrors((x) => ({ ...x, contactValue: undefined }))
          }}
          error={errors.contactType}
        />
        <Field
          label={help.label}
          hint={help.hint}
          type={contactType === 'email' ? 'email' : 'url'}
          inputMode={contactType === 'email' ? 'email' : 'url'}
          placeholder={help.placeholder}
          value={contactValue}
          onChange={(e) => setContactValue(e.target.value)}
          error={errors.contactValue}
          required
        />
        <p className="mt-3 text-sm text-muted-foreground">
          We don't support phone numbers as a public contact, to protect your privacy.
        </p>

        <LinksEditor
          rows={links}
          onChange={(rows) => {
            setLinks(rows)
            setErrors((e) => ({ ...e, links: undefined, ...Object.fromEntries(rows.map((_, i) => [`links.${i}`, undefined])) }))
          }}
          errors={errors}
        />

        {errors.form && <FormError role="alert">{errors.form}</FormError>}
        {saved && (
          <Notice tone="success" role="status">
            Storefront saved.
          </Notice>
        )}

        <FormActions>
          <Link to="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            {existing ? 'Back' : 'Cancel'}
          </Link>
          <Button type="submit" disabled={busy}>
            {busy ? 'Saving…' : existing ? 'Save changes' : 'Create storefront'}
          </Button>
        </FormActions>
      </form>
    </section>
  )
}
