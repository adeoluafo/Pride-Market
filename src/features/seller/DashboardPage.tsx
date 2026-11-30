import { useState } from 'react'
import { formatPrice } from '../../../shared/price'
import type { ListingStatus, SellerListing } from '../../../shared/seller'
import { LISTING_TYPE_LABELS } from '../../../shared/types'
import { ConfirmDialog } from '../../components/ConfirmDialog'
import { ErrorState, Loading } from '../../components/Status'
import { Button } from '../../components/ui/button'
import { FormError, Notice } from '../../components/ui/notice'
import { SectionHead } from '../../components/ui/page'
import { Tab, TabList } from '../../components/ui/tabs'
import { Tag } from '../../components/ui/tag'
import { buttonVariants, linkButton } from '../../components/ui/variants'
import { sellerApi } from '../../lib/api'
import { Link, useSearchParams } from '../../lib/router'
import { useAsync } from '../../lib/useAsync'
import { cn } from '../../lib/utils'
import { DashboardLayout, panel } from './DashboardLayout'
import { StatusTag } from './StatusTag'

/** Right-aligned number column. */
const num = 'text-right tabular-nums'

export function DashboardPage() {
  return (
    <DashboardLayout>
      <Overview />
    </DashboardLayout>
  )
}

const SAVED_MESSAGES: Record<string, string> = {
  storefront: 'Storefront created! Next, add your first listing.',
  draft: 'Draft saved. It is not visible to customers until you publish it.',
  published: 'Listing published. It is now live on the marketplace.',
  updated: 'Changes saved.',
}

function Overview() {
  const params = useSearchParams()
  const [version, setVersion] = useState(0)
  const data = useAsync(
    () => Promise.all([sellerApi.business(), sellerApi.listings()]),
    `dashboard:${version}`,
  )
  const [show, setShow] = useState<'active' | 'archived'>('active')
  const [busy, setBusy] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(SAVED_MESSAGES[params.get('saved') ?? ''] ?? null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [archiving, setArchiving] = useState<SellerListing | null>(null)

  if (data.status === 'loading') return <Loading />
  if (data.status === 'error') return <ErrorState error={data.error} onRetry={data.retry} />

  const [business, { items, stats }] = data.data

  if (!business) {
    return (
      <section className="card p-8">
        <h1>Welcome, seller!</h1>
        <p>
          You're approved. Start by creating your storefront: your business name, a short bio and how customers
          should contact you. It gets a permanent link you can share anywhere.
        </p>
        <Link to="/dashboard/storefront" className={buttonVariants()}>
          Create your storefront
        </Link>
      </section>
    )
  }

  const setStatus = async (l: SellerListing, status: ListingStatus, msg: string) => {
    setBusy(l.id)
    setActionError(null)
    try {
      await sellerApi.updateListing(l.id, { status })
      setFlash(msg)
      setArchiving(null)
      setVersion((v) => v + 1)
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Something went wrong')
      setArchiving(null)
    } finally {
      setBusy(null)
    }
  }

  const visible = items.filter((l) => (show === 'archived' ? l.status === 'archived' : l.status !== 'archived'))
  const archivedCount = items.filter((l) => l.status === 'archived').length
  const publicUrl = `${window.location.origin}/b/${business.slug}`

  return (
    <>
      <section className={cn(panel, 'flex flex-wrap items-center justify-between gap-4')}>
        <div>
          <h1 className="mb-1 text-2xl">{business.name}</h1>
          <p className="m-0 text-sm text-muted-foreground">
            Storefront:{' '}
            {business.status === 'published' ? (
              <Tag tone="success">Live</Tag>
            ) : (
              <Tag tone="danger">{business.status === 'suspended' ? 'Suspended' : 'In review'}</Tag>
            )}
          </p>
          <p className="mt-1 mb-0 text-sm wrap-anywhere">
            Your link: <a href={publicUrl}>{publicUrl.replace(/^https?:\/\//, '')}</a>
          </p>
        </div>
        {/* Phones: two equal-width buttons side by side. */}
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <CopyLinkButton url={publicUrl} />
          <Link to="/dashboard/storefront" className={cn(buttonVariants({ variant: 'secondary' }), 'px-3 whitespace-nowrap')}>
            Edit storefront
          </Link>
        </div>
      </section>

      {flash && (
        <Notice tone="success" role="status">
          {flash}
        </Notice>
      )}
      {actionError && <FormError role="alert">{actionError}</FormError>}

      <ul className="m-0 grid list-none grid-cols-1 gap-4 p-0 sm:grid-cols-3" role="list">
        <StatTile value={stats.activeListings} label="Live listings" />
        <StatTile value={stats.views} label="Listing views" />
        <StatTile value={stats.contactClicks30d} label="Contact clicks (30 days)" sub={`${stats.contactClicks} all time`} />
      </ul>
      <p className="text-sm text-muted-foreground">
        Contact clicks count people who tapped your contact button. They show interest, not completed sales.
      </p>

      <section className={panel} aria-labelledby="my-listings">
        <SectionHead className="items-center">
          <h2 id="my-listings" className="m-0">
            My listings
          </h2>
          <Link to="/dashboard/listings/new" className={buttonVariants()}>
            + Add listing
          </Link>
        </SectionHead>

        <TabList aria-label="Listing filter">
          <Tab small selected={show === 'active'} count={items.length - archivedCount} onClick={() => setShow('active')}>
            Active
          </Tab>
          <Tab small selected={show === 'archived'} count={archivedCount} onClick={() => setShow('archived')}>
            Archived
          </Tab>
        </TabList>

        {visible.length === 0 ? (
          <p className="py-4 text-muted-foreground">
            {show === 'archived' ? 'No archived listings.' : 'No listings yet. Add your first one!'}
          </p>
        ) : (
          // relative: contains the absolutely-positioned sr-only text so it can't widen the page.
          <div className="relative overflow-x-auto" role="tabpanel">
            <table
              className={cn(
                'w-full border-collapse text-[0.95rem]',
                '[&_th]:border-b [&_th]:border-border [&_th]:px-2.5 [&_th]:py-2 [&_th]:text-xs',
                '[&_th]:font-semibold [&_th]:tracking-wider [&_th]:text-muted-foreground [&_th]:uppercase',
                '[&_td]:border-b [&_td]:border-border [&_td]:px-2.5 [&_td]:py-3 [&_td]:align-top',
                '[&_tr:last-child_td]:border-b-0',
              )}
            >
              <thead>
                <tr>
                  <th scope="col" className="text-left">
                    Listing
                  </th>
                  <th scope="col" className="text-left">
                    Status
                  </th>
                  <th scope="col" className={num}>
                    Views
                  </th>
                  <th scope="col" className={num}>
                    Contacts
                  </th>
                  <th scope="col">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {visible.map((l) => (
                  <tr key={l.id}>
                    <td>
                      <div className="flex items-start gap-3">
                        {l.coverUrl ? (
                          <img src={l.coverUrl} alt="" className="aspect-4/3 w-14 shrink-0 rounded-md object-cover" />
                        ) : (
                          <span
                            aria-hidden="true"
                            title="No photo yet"
                            className="grid aspect-4/3 w-14 shrink-0 place-items-center rounded-md bg-secondary text-xs text-muted-foreground"
                          >
                            No photo
                          </span>
                        )}
                        <div className="min-w-0">
                          <span className="block font-semibold text-heading">{l.title}</span>
                          <span className="block text-sm text-muted-foreground">
                            {LISTING_TYPE_LABELS[l.type]} · {l.categoryName} ·{' '}
                            {formatPrice({ mode: l.priceMode, minor: l.priceMinor, maxMinor: l.priceMaxMinor, currency: l.currency })}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <StatusTag status={l.status} />
                    </td>
                    <td className={num}>{l.views}</td>
                    <td className={num}>{l.contactClicks}</td>
                    <td>
                      <div className="flex flex-wrap justify-start gap-x-3.5 gap-y-1.5 text-sm sm:justify-end">
                        {l.status !== 'suspended' && (
                          <Link to={`/dashboard/listings/${l.id}/edit`}>
                            Edit<span className="sr-only"> {l.title}</span>
                          </Link>
                        )}
                        {l.status === 'published' && (
                          <>
                            <Link to={`/listings/${l.id}`}>
                              View<span className="sr-only"> {l.title}</span>
                            </Link>
                            <button
                              type="button"
                              className={linkButton}
                              disabled={busy === l.id}
                              onClick={() => setStatus(l, 'draft', `"${l.title}" unpublished. It's now a draft.`)}
                            >
                              Unpublish<span className="sr-only"> {l.title}</span>
                            </button>
                          </>
                        )}
                        {l.status === 'draft' && (
                          <button
                            type="button"
                            className={linkButton}
                            disabled={busy === l.id}
                            onClick={() => setStatus(l, 'published', `"${l.title}" is now live.`)}
                          >
                            Publish<span className="sr-only"> {l.title}</span>
                          </button>
                        )}
                        {l.status === 'archived' ? (
                          <button
                            type="button"
                            className={linkButton}
                            disabled={busy === l.id}
                            onClick={() => setStatus(l, 'draft', `"${l.title}" restored as a draft.`)}
                          >
                            Restore<span className="sr-only"> {l.title}</span>
                          </button>
                        ) : (
                          l.status !== 'suspended' && (
                            <button
                              type="button"
                              className={cn(linkButton, 'text-destructive hover:text-destructive-dark')}
                              disabled={busy === l.id}
                              onClick={() => setArchiving(l)}
                            >
                              Archive<span className="sr-only"> {l.title}</span>
                            </button>
                          )
                        )}
                        {l.status === 'suspended' && <span className="text-sm text-muted-foreground">Contact the team</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={archiving !== null}
        title={`Archive "${archiving?.title}"?`}
        confirmLabel="Archive listing"
        danger
        busy={busy !== null}
        onCancel={() => setArchiving(null)}
        onConfirm={() => archiving && setStatus(archiving, 'archived', `"${archiving.title}" archived.`)}
      >
        <p>It will be removed from the marketplace. You can restore it later from the Archived tab.</p>
      </ConfirmDialog>
    </>
  )
}

/** Big number + label. On phones the tiles stack and the number sits beside its label. */
function StatTile({ value, label, sub }: { value: number; label: string; sub?: string }) {
  return (
    <li className="card flex items-baseline gap-3 px-5 py-4 sm:flex-col sm:items-stretch sm:gap-0">
      <span className="text-[2rem] leading-[1.1] font-extrabold text-primary tabular-nums">{value}</span>
      <span className="flex flex-col text-sm text-muted-foreground">
        {label}
        {sub && <span className="text-xs">{sub}</span>}
      </span>
    </li>
  )
}

function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <Button
      variant="secondary"
      className="px-3 whitespace-nowrap"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url)
          setCopied(true)
          setTimeout(() => setCopied(false), 2500)
        } catch {
          window.prompt('Copy your storefront link:', url)
        }
      }}
    >
      {copied ? 'Copied!' : 'Copy link'}
      <span className="sr-only" role="status">
        {copied ? 'Link copied' : ''}
      </span>
    </Button>
  )
}
