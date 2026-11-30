import type { PublicLink } from '../../shared/links'

/**
 * The seller's extra links (TikTok, booking page, Linktree…). Each shows its destination domain so
 * visitors know where they're going (plan: "plainly labeled; display the destination").
 */
export function SellerLinks({ links, heading }: { links: PublicLink[]; heading: string }) {
  if (!links.length) return null
  return (
    <section aria-label={heading} className="mt-5 mb-5">
      <h2 className="mt-0 mb-2 text-[1.05rem]">{heading}</h2>
      <ul role="list" className="m-0 grid list-none gap-2 p-0">
        {links.map((l) => (
          <li key={l.id}>
            <a
              href={l.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-11 items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-2 font-semibold text-heading no-underline hover:border-primary hover:text-primary"
            >
              <span className="min-w-0">
                {l.label}
                <span className="block truncate text-xs font-normal text-muted-foreground">{l.site}</span>
              </span>
              <span aria-hidden="true" className="text-muted-foreground">
                ↗
              </span>
              <span className="sr-only"> (opens {l.site} in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  )
}
