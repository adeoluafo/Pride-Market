import { useState, type SubmitEvent } from 'react'
import {
  centsToInput,
  DESCRIPTION_MAX,
  DESCRIPTION_MIN_TO_PUBLISH,
  NOTES_MAX,
  parseListingInput,
  TITLE_MAX,
  VENUE_MAX,
  type ListingStatus,
  type SellerListing,
} from '../../../shared/seller'
import {
  AVAILABILITY_LABELS,
  AVAILABILITY_STATUSES,
  LISTING_TYPE_LABELS,
  LISTING_TYPES,
  type Category,
  type ListingSummary,
  type ListingType,
  type PriceMode,
} from '../../../shared/types'
import { Field, SelectField, TextAreaField } from '../../components/Field'
import { ListingCard } from '../../components/ListingCard'
import { EmptyState, ErrorState, Loading } from '../../components/Status'
import { Button } from '../../components/ui/button'
import { FieldError, FormError } from '../../components/ui/notice'
import { buttonVariants } from '../../components/ui/variants'
import { cn } from '../../lib/utils'
import { FormActions } from './FormActions'
import { DigitalGlyph, EventsGlyph, ProductGlyph, ServicesGlyph } from '../../components/glyphs'
import { api, ApiRequestError, sellerApi, type ListingForm } from '../../lib/api'
import { isoToLocalInput, localInputToIso } from '../../lib/format'
import { Link, useRouter, useSearchParams } from '../../lib/router'
import { uploadPending, type PendingPhoto } from '../../lib/photos'
import type { SellerImage } from '../../../shared/images'
import { PhotoManager } from './PhotoManager'
import { useAsync } from '../../lib/useAsync'
import { DashboardLayout } from './DashboardLayout'
import { StatusTag } from './StatusTag'

const TYPE_HINTS: Record<ListingType, string> = {
  product: 'Physical items: clothes, food, art…',
  service: 'Hair, photos, tutoring, repairs…',
  digital: 'Templates, presets, guides, files…',
  event: 'Pop-ups, workshops, parties…',
}

const TYPE_ICONS: Record<ListingType, typeof ProductGlyph> = {
  product: ProductGlyph,
  service: ServicesGlyph,
  digital: DigitalGlyph,
  event: EventsGlyph,
}

const PRICE_MODES: { value: PriceMode; label: string }[] = [
  { value: 'fixed', label: 'Fixed price ($25)' },
  { value: 'starting_at', label: 'Starting at (From $25)' },
  { value: 'range', label: 'Price range ($25 – $40)' },
  { value: 'quote', label: 'Request a quote' },
  { value: 'free', label: 'Free' },
]

const EMPTY: ListingForm = {
  title: '',
  type: 'product',
  categorySlug: '',
  description: '',
  priceMode: 'fixed',
  price: '',
  priceMax: '',
  availability: 'available',
  fulfillmentNotes: '',
  eventStartsAt: '',
  eventVenue: '',
  eventRsvpUrl: '',
}

function toForm(l: SellerListing): ListingForm {
  return {
    title: l.title,
    type: l.type,
    categorySlug: l.categorySlug,
    description: l.description,
    priceMode: l.priceMode,
    price: centsToInput(l.priceMinor),
    priceMax: centsToInput(l.priceMaxMinor),
    availability: l.availability,
    fulfillmentNotes: l.fulfillmentNotes,
    eventStartsAt: isoToLocalInput(l.eventStartsAt), // shown in the seller's local time
    eventVenue: l.eventVenue ?? '',
    eventRsvpUrl: l.eventRsvpUrl ?? '',
  }
}

export function ListingEditorPage({ id }: { id?: string }) {
  return (
    <DashboardLayout>
      <EditorLoader id={id} />
    </DashboardLayout>
  )
}

function EditorLoader({ id }: { id?: string }) {
  const state = useAsync(
    () =>
      Promise.all([
        sellerApi.business(),
        api.categories(),
        id ? sellerApi.listing(id) : Promise.resolve(null),
      ]),
    `editor:${id ?? 'new'}`,
  )
  if (state.status === 'loading') return <Loading />
  if (state.status === 'error') return <ErrorState error={state.error} onRetry={state.retry} />
  const [business, categories, loaded] = state.data
  const listing = loaded?.listing ?? null

  if (!business) {
    return (
      <EmptyState title="Create your storefront first">
        Listings belong to your storefront. <Link to="/dashboard/storefront">Set it up now</Link>. It takes a
        minute.
      </EmptyState>
    )
  }
  if (listing?.status === 'suspended') {
    return (
      <EmptyState title="This listing is suspended">
        A moderator suspended it, so it can't be edited. Contact the Pride Market team if you think this is a mistake.
      </EmptyState>
    )
  }
  return (
    <Editor
      key={id ?? 'new'}
      existing={listing}
      initialImages={loaded?.images ?? []}
      categories={categories}
      businessName={business.name}
    />
  )
}

type Errors = Partial<Record<keyof ListingForm | 'form', string>>

function Editor({
  existing,
  initialImages,
  categories,
  businessName,
}: {
  existing: SellerListing | null
  initialImages: SellerImage[]
  categories: Category[]
  businessName: string
}) {
  const { navigate } = useRouter()
  const failedPhotos = Number(useSearchParams().get('photosFailed') ?? 0)
  const [form, setForm] = useState<ListingForm>(() => (existing ? toForm(existing) : EMPTY))
  const [errors, setErrors] = useState<Errors>({})
  const [busy, setBusy] = useState<null | 'draft' | 'publish'>(null)
  const [images, setImages] = useState<SellerImage[]>(initialImages)
  const [pending, setPending] = useState<PendingPhoto[]>([])

  const set = <K extends keyof ListingForm>(key: K, value: ListingForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const status: ListingStatus | null = existing?.status ?? null
  const isLive = status === 'published'

  /** What the API receives: same as the form, with the event time converted to UTC. */
  const payload = (): ListingForm => ({ ...form, eventStartsAt: localInputToIso(form.eventStartsAt) })

  const save = async (mode: 'draft' | 'publish') => {
    const forPublish = mode === 'publish'
    const check = parseListingInput(payload(), { forPublish })
    if (!check.ok) {
      setErrors({ [check.field]: check.message })
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    setErrors({})
    setBusy(mode)
    try {
      if (!existing) {
        const created = await sellerApi.createListing({ ...payload(), publish: forPublish })
        // Photos picked before the listing existed are uploaded now that it has an id.
        const failed = pending.length ? await uploadPending(created.id, pending) : 0
        if (failed) {
          navigate(`/dashboard/listings/${created.id}/edit?photosFailed=${failed}`)
          return
        }
        navigate(`/dashboard?saved=${forPublish ? 'published' : 'draft'}`)
      } else {
        // Live listings stay live when edited; drafts become live only via "Publish".
        const nextStatus: ListingStatus | undefined = forPublish && !isLive ? 'published' : undefined
        await sellerApi.updateListing(existing.id, { ...payload(), ...(nextStatus ? { status: nextStatus } : {}) })
        navigate(`/dashboard?saved=${nextStatus ? 'published' : 'updated'}`)
      }
    } catch (err) {
      if (err instanceof ApiRequestError && err.field) setErrors({ [err.field]: err.message })
      else setErrors({ form: err instanceof Error ? err.message : 'Something went wrong' })
    } finally {
      setBusy(null)
    }
  }

  const onSubmit = (ev: SubmitEvent) => {
    ev.preventDefault()
    // Enter key does the same as the primary button (archived listings only have "Save").
    void save(status === 'archived' ? 'draft' : 'publish')
  }

  const category = categories.find((c) => c.slug === form.categorySlug)
  const priced = form.priceMode === 'fixed' || form.priceMode === 'starting_at' || form.priceMode === 'range'
  const previewMinor = (v: string) => {
    const n = Number(v.replace(/[$,\s]/g, ''))
    return v.trim() && Number.isFinite(n) ? Math.round(n * 100) : null
  }
  const preview: ListingSummary = {
    id: existing?.id ?? 'preview',
    title: form.title || 'Your listing title',
    type: form.type,
    category: category ?? { slug: 'none', name: 'Category' },
    price: {
      mode: form.priceMode,
      minor: priced ? previewMinor(form.price) : null,
      maxMinor: form.priceMode === 'range' ? previewMinor(form.priceMax) : null,
      currency: 'USD',
    },
    availability: form.availability,
    imageUrl: images[0]?.url ?? pending[0]?.previewUrl ?? null,
    eventStartsAt: form.type === 'event' ? localInputToIso(form.eventStartsAt) || null : null,
    business: { slug: '', name: businessName },
    publishedAt: '',
  }

  return (
    // Form + sticky live preview side by side on desktop; preview drops below the form on smaller screens.
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,1fr)_260px]">
      <form className="card p-6" onSubmit={onSubmit} noValidate>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="m-0 text-2xl">{existing ? 'Edit listing' : 'Create a new listing'}</h1>
          {status && <StatusTag status={status} />}
        </div>
        {failedPhotos > 0 && (
          <FormError role="alert">
            Your listing was saved, but {failedPhotos === 1 ? '1 photo' : `${failedPhotos} photos`} didn't upload. Add{' '}
            {failedPhotos === 1 ? 'it' : 'them'} again below.
          </FormError>
        )}
        {isLive && (
          <p className="mt-3 text-sm text-muted-foreground">
            This listing is live. Saved changes appear on the marketplace immediately.
          </p>
        )}

        <Field
          label="Title"
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          maxLength={TITLE_MAX}
          placeholder="e.g. Knotless braids, Custom hoodie"
          error={errors.title}
          required
        />

        <fieldset className="mt-4">
          <legend>Type</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {LISTING_TYPES.map((t) => {
              const Icon = TYPE_ICONS[t]
              return (
              <label
                key={t}
                className={cn(
                  'relative m-0 flex cursor-pointer flex-col gap-0.5 rounded-2xl border border-border bg-card px-3 py-3 font-normal',
                  'has-focus-visible:shadow-focus',
                  form.type === t && 'border-primary bg-accent shadow-[inset_0_0_0_1px_var(--color-primary)]',
                )}
              >
                {/* Visually hidden but still focusable and announced as a radio button. */}
                <input
                  type="radio"
                  name="type"
                  value={t}
                  className="sr-only"
                  checked={form.type === t}
                  onChange={() => set('type', t)}
                />
                <Icon size={26} className="mb-1.5 text-orange-dark" />
                <span className="font-bold text-heading">{LISTING_TYPE_LABELS[t]}</span>
                <span className="text-xs text-muted-foreground">{TYPE_HINTS[t]}</span>
              </label>
              )
            })}
          </div>
          {errors.type && <FieldError>{errors.type}</FieldError>}
        </fieldset>

        <SelectField
          label="Category"
          placeholder="Choose a category…"
          options={categories.map((c) => ({ value: c.slug, label: c.name }))}
          value={form.categorySlug}
          onChange={(e) => set('categorySlug', e.target.value)}
          error={errors.categorySlug}
          required
        />

        <TextAreaField
          label="Description"
          hint={`What's included, sizes or options, and anything a buyer should know. At least ${DESCRIPTION_MIN_TO_PUBLISH} characters to publish.`}
          rows={5}
          maxLength={DESCRIPTION_MAX}
          value={form.description}
          onChange={(e) => set('description', e.target.value)}
          error={errors.description}
        />

        {existing ? (
          <PhotoManager mode="saved" listingId={existing.id} images={images} onImagesChange={setImages} />
        ) : (
          <PhotoManager mode="pending" pending={pending} onPendingChange={setPending} />
        )}

        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-4">
          <SelectField
            label="Pricing"
            options={PRICE_MODES}
            value={form.priceMode}
            onChange={(e) => set('priceMode', e.target.value as PriceMode)}
            error={errors.priceMode}
          />
          {priced && (
            <Field
              label={form.priceMode === 'range' ? 'Lowest price' : form.priceMode === 'starting_at' ? 'Starting price' : 'Price'}
              prefix="$"
              inputMode="decimal"
              placeholder="0.00"
              value={form.price}
              onChange={(e) => set('price', e.target.value)}
              error={errors.price}
            />
          )}
          {form.priceMode === 'range' && (
            <Field
              label="Highest price"
              prefix="$"
              inputMode="decimal"
              placeholder="0.00"
              value={form.priceMax}
              onChange={(e) => set('priceMax', e.target.value)}
              error={errors.priceMax}
            />
          )}
        </div>

        <SelectField
          label="Availability"
          options={AVAILABILITY_STATUSES.map((a) => ({ value: a, label: AVAILABILITY_LABELS[a] }))}
          value={form.availability}
          onChange={(e) => set('availability', e.target.value as ListingForm['availability'])}
          error={errors.availability}
        />

        <TextAreaField
          label="Pickup, delivery & ordering"
          hint="How buyers get it and how to order: pickup spot, delivery area, lead time, deposits, refunds."
          rows={3}
          maxLength={NOTES_MAX}
          value={form.fulfillmentNotes}
          onChange={(e) => set('fulfillmentNotes', e.target.value)}
          error={errors.fulfillmentNotes}
        />

        {form.type === 'event' && (
          <fieldset className="mt-5 rounded-lg bg-accent px-4 pt-3 pb-4">
            <legend>Event details</legend>
            <Field
              label="Date and time"
              type="datetime-local"
              value={form.eventStartsAt}
              onChange={(e) => set('eventStartsAt', e.target.value)}
              error={errors.eventStartsAt}
              required
            />
            <Field
              label="Where"
              placeholder="e.g. Student center, room 101"
              maxLength={VENUE_MAX}
              value={form.eventVenue}
              onChange={(e) => set('eventVenue', e.target.value)}
              error={errors.eventVenue}
            />
            <Field
              label="RSVP link (optional)"
              type="url"
              placeholder="https://…"
              value={form.eventRsvpUrl}
              onChange={(e) => set('eventRsvpUrl', e.target.value)}
              error={errors.eventRsvpUrl}
            />
          </fieldset>
        )}

        {errors.form && <FormError role="alert">{errors.form}</FormError>}

        <FormActions>
          <Link to="/dashboard" className={buttonVariants({ variant: 'secondary' })}>
            Cancel
          </Link>
          {!isLive && (
            <Button variant="secondary" disabled={busy !== null} onClick={() => save('draft')}>
              {busy === 'draft' ? 'Saving…' : status === 'archived' ? 'Save' : 'Save draft'}
            </Button>
          )}
          {status !== 'archived' && (
            <Button type="submit" disabled={busy !== null}>
              {busy === 'publish' ? 'Saving…' : isLive ? 'Save changes' : 'Publish listing'}
            </Button>
          )}
        </FormActions>
      </form>

      <aside className="sm:max-w-80 lg:sticky lg:top-20 lg:max-w-none" aria-label="Preview">
        <p className="mb-2 text-xs font-bold tracking-[0.08em] text-muted-foreground uppercase">Preview</p>
        <ListingCard listing={preview} preview />
      </aside>
    </div>
  )
}
