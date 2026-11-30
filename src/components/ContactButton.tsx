import type { PublicContact } from '../../shared/types'
import { contactHref } from '../lib/api'
import { buttonVariants } from './ui/variants'

const VERB: Record<PublicContact['type'], string> = {
  email: 'Email seller',
  instagram: 'Message on Instagram',
  website: "Visit seller's site",
  other_link: 'Contact seller',
}

/**
 * Plan principle: "External links should be plainly labeled; display the destination
 * and avoid misleading buttons." The click goes through the Worker, which logs an
 * anonymous inquiry and redirects to the seller-approved destination.
 */
export function ContactButton({ listingId, contact }: { listingId: string; contact: PublicContact }) {
  if (contact.label === 'Unavailable') {
    return <p className="text-muted-foreground">This seller hasn't set up a contact method yet.</p>
  }
  const isEmail = contact.type === 'email'
  return (
    <div className="mt-5">
      <a
        className={buttonVariants({ block: true })}
        href={contactHref(listingId)}
        target={isEmail ? undefined : '_blank'}
        rel="noopener noreferrer"
      >
        {VERB[contact.type]}
        {!isEmail && <span className="sr-only"> (opens in a new tab)</span>}
      </a>
      <p className="mt-2 text-sm text-muted-foreground">
        Opens <strong>{contact.label}</strong>. You'll arrange details and payment with the seller directly.
      </p>
    </div>
  )
}
