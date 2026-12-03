# Pride Market

A campus marketplace for businesses run by verified Lincoln University students. Students sign up with
their university email to browse products, services, digital offerings and events, then contact sellers
through the contact method each seller chose. Selling is opt-in: only students who ask to sell (at sign-up
or later) go to the admin approval queue. Payments and fulfillment happen off-platform.

**New to the code?** Start with [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how the pieces fit, one feature
traced end to end, and practice exercises.

> Independent student project. Not an official Lincoln University service. No affiliation or
> endorsement is implied.

**Mission:** Empower student entrepreneurs through accessible storefronts, clear listings and easy
customer discovery.

**North-star metric:** qualified customer inquiries (contact clicks on published listings), plus the
share of active sellers receiving at least one. A contact click is an inquiry, not a sale.

## MVP scope

| ID | Requirement | Status |
| --- | --- | --- |
| FR-01 | Homepage with categories, search, featured listings | ✅ |
| FR-02 | Search/filter by query, category, type, pricing, max price, availability | ✅ |
| FR-03 | Storefront + listing detail with status and approved contact method | ✅ |
| FR-04 | Login, university email verification, student approval | ✅ |
| FR-05 | Seller dashboard (create/edit/unpublish/archive) | ✅ storefront, listing editor, stats |
| FR-06 | Image upload to R2 with validation | ✅ up to 5 photos per listing |
| FR-07 | Public report flow → admin review/suspension | ✅ report intake · ⏳ admin review |
| FR-08 | Contact-click analytics (no sales claims) | ✅ logged via redirect |
| FR-09 | Events with date, venue, RSVP link | ✅ |
| FR-10 | Accessible admin interface | ✅ seller approvals · ⏳ report moderation |

Out of scope for MVP: checkout and payments, in-app messaging, ratings, AI recommendations, native
apps, multi-campus.

## Stack

React 19 + TypeScript + Vite · Tailwind CSS 4 · Cloudflare Workers (API) · D1 (SQL) · R2 (listing photos)

```
src/                 React app
  index.css          design tokens (brand colours) + element defaults; the only CSS file
  components/        shared UI (Layout, ListingCard, ContactButton, ReportDialog…)
    ui/              building blocks: Button, Tag, Notice, Tabs, Dialog, Page + class recipes
  features/          discovery/, listings/, storefronts/, seller/
  lib/               API client, router, hooks
shared/              types + pure logic used by BOTH app and worker (price labels, URL/contact
                     validation, query parsing, report validation)
worker/
  index.ts           route table
  routes/            HTTP handlers
  db/                D1 queries (all public reads filter to published content)
  lib/               router, errors, helpers
migrations/          D1 schema (wrangler migrations)
db/seed.sql          fictional demo data for local dev
tests/unit/          Vitest tests
```

## Styling (Tailwind)

Style components with Tailwind classes in `className`. A few conventions keep things consistent:

- **Brand colours only.** Tailwind's default palette is switched off in `src/index.css`. Use the tokens:
  `bg-primary` (Lincoln blue), `bg-navy`, `bg-orange` (Lincoln orange, use navy text on it), `text-muted-foreground`, `border-border`, `bg-card`,
  `bg-accent`, `text-destructive`, `text-success`… Add a new token there if you truly need one.
- **Reuse the building blocks** in `src/components/ui/`: `<Button variant="secondary">`, `<Tag tone="success">`,
  `<Notice>`, `<FormError>`, `<TabList>`/`<Tab>`, `<Dialog>`, `<Page>`. For a link that looks like a button:
  `<Link className={buttonVariants({ variant: 'orange' })}>`.
- **Light/dark mode** comes from the tokens: the `.dark` block in `src/index.css` redefines them, so most components
  need no `dark:` classes. Use `text-heading` for headings and labels (it flips to light), and keep `text-navy` only for
  text on orange. Visitors choose System/Light/Dark in the footer or flip it from the header (`src/lib/theme.tsx`).
- **Combine classes with `cn()`** (`src/lib/utils.ts`). When two classes conflict, the later one wins.
- **Custom utilities:** `card` (white panel), `wrapper` (1120px page column), `stretched-link` (makes a whole card clickable).
- **Breakpoints:** `sm` 640px, `md` 768px, `lg` 1024px. Design for phones first, then add `md:`/`lg:` classes.
- **shadcn/ui ready:** `components.json` is set up and the colour tokens use shadcn's names, so
  `npx shadcn@latest add <component>` should produce components in the brand colours (into `src/components/ui/`).
  Not yet tried on this project. Check the result looks right the first time you add one.
- VS Code: install the recommended **Tailwind CSS IntelliSense** extension for autocomplete and hover previews.

## Splash screen

`index.html` shows a ~3 second "Pride Market" intro on the **first page of each visit** (per browser tab, via
`sessionStorage`), then fades into the app, which loads behind it. It's plain HTML/CSS so it appears instantly.
Visitors can skip it with a tap, click or any key; it's hidden from screen readers and doesn't animate for people who
turn on reduced motion. To change the length, edit `setTimeout(hide, 3000)` in `index.html`.

## Getting started

Requires Node 20+.

```bash
npm install
cp .dev.vars.example .dev.vars   # local settings: show email codes on screen, allow @example.edu
npm run db:reset:local   # create local D1 tables + load demo data
npm run dev              # http://localhost:5173 (app + API together)
```

Other scripts:

| Command | What it does |
| --- | --- |
| `npm test` | Unit tests (Vitest) |
| `npm run typecheck` | TypeScript across app, worker and config |
| `npm run lint` | ESLint |
| `npm run build` | Typecheck + production build |
| `npm run cf-typegen` | Regenerate `worker-configuration.d.ts` after editing `wrangler.jsonc` |
| `npm run deploy` | Build and deploy to Cloudflare (see below) |

### Deploying

**Live site:** https://pridemarket.deoluwa.com (also still at https://lubusiness.adeoluafolabi7.workers.dev) (Cloudflare account adeoluafolabi7@gmail.com).
Already done: database `lubusiness-db` created and its id is in `wrangler.jsonc`, private photo bucket
`lubusiness-images` created, all migrations applied, Worker deployed.

To ship changes later:

1. `npm run db:migrate:remote` if you added a file to `migrations/` (never load `db/seed.sql` into production).
2. `npm run deploy`

Setting it up from scratch (e.g. a new Cloudflare account):

1. `npx wrangler login`
2. `npx wrangler d1 create lubusiness-db`, then paste the returned `database_id` into `wrangler.jsonc`.
3. `npm run db:migrate:remote`. This also adds the six starting categories (`migrations/0006_default_categories.sql`).
4. Enable R2 in the Cloudflare dashboard once, then `npx wrangler r2 bucket create lubusiness-images` (keep it private;
   the Worker serves photos).
5. In `wrangler.jsonc` → `vars`, set `ALLOWED_EMAIL_DOMAINS` and `EMAIL_FROM`.
6. `npx wrangler secret put RESEND_API_KEY`
7. Push notifications: create a VAPID key and store it as a secret without printing it:
   `node -e "crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign']).then(k=>crypto.subtle.exportKey('jwk',k.privateKey)).then(j=>process.stdout.write(JSON.stringify(j)))" | npx wrangler secret put VAPID_PRIVATE_JWK`.
   Local dev reads its own key from `.dev.vars` (`VAPID_PRIVATE_JWK='…'`). Replacing the key turns off notifications on
   every device until each person turns them on again.
8. `npm run deploy`

**Email:** sent through Resend from `Pride Market <no-reply@pridemarket.deoluwa.com>`. The subdomain
`pridemarket.deoluwa.com` is verified in Resend (its DNS records live in Cloudflare under deoluwa.com), so codes reach every student.

**Local vs live data:** local development (`npm run dev`) uses its own copy of the database under `.wrangler/`; it never
touches the live database. Add `--remote` to `wrangler d1 execute` commands only when you mean the live one.

**Security on the live site:** http:// is redirected to https://, the API sends HSTS and `nosniff` headers, cross-site
writes are blocked, and secrets (the Resend key and the push key) live only in Cloudflare.

## Seller accounts

Customers never need an account. Sellers go through:

1. **Sign up** (`/signup`): name, university email (only `ALLOWED_EMAIL_DOMAINS`), password (10+ chars).
2. **Verify** (`/verify`): a 6-digit code is emailed. It expires in 15 minutes, allows 5 tries and can be resent once a minute.
   With `EMAIL_MODE=console` (local only) the code is shown on screen instead of emailed.
3. Status becomes **pending review**. An admin approves or rejects them at **`/admin`**. A reason is required to
   reject, and the student is emailed either way. Revoking an approved seller hides their storefront.
4. **Sign in** (`/signin`) any time. 5 failed attempts per email (or 25 per IP) lock sign-in for 15 minutes.
   **Forgot your password?** (`/forgot` then `/reset`): a 6-digit code is emailed (same 15-minute / 5-try / once-a-minute
   rules). The answer is identical whether or not the email has an account. Resetting signs the account out on every
   other device and emails a "your password was changed" notice. One device can request at most 10 resets per 15 minutes.
5. Approved sellers use **`/dashboard`** to create their storefront (name, bio, main contact method, plus up to
   5 extra links such as TikTok, a booking page or Linktree; its `/b/<slug>` link never changes) and add listings. Listings can be saved as drafts, published, unpublished, archived
   and restored. The dashboard shows views and contact clicks.

### Making someone an administrator

There's deliberately no button for this. Run it against the database (drop `--local` and use `--remote` for production):

```bash
npx wrangler d1 execute lubusiness-db --local --command "UPDATE users SET role='admin' WHERE email='someone@lincoln.edu'"
```

Keep at least two admins so access doesn't depend on one person (plan §05, ownership and governance).

Security notes: passwords are hashed with PBKDF2-SHA256 (100k iterations, per-user salt). Sessions last
30 days in an `HttpOnly`, `SameSite=Lax` cookie (`Secure` on https), and only a SHA-256 of the token is stored.
Cross-origin writes are rejected. `requireUser(c, { approvedSeller: true })` in `worker/services/auth.ts`
guards future seller routes.

Not built yet: report moderation queue.

### Notifications

- **In the app:** a bell in the header with an unread badge, an iMessage-style banner when something new arrives
  (checked every 30 seconds and whenever the app comes back on screen), and a list at `/notifications`.
  Wording lives in `shared/notifications.ts`; events are recorded with `notify()` (`worker/services/notifications.ts`):
  new or edited reviews and contact taps (sellers), seller replies (reviewers), seller approval decisions, a welcome
  message, and new seller applications and reported reviews (admins). Repeats collapse into one notice with a count.
- **On the phone (push):** people turn it on from the Notifications page. On iPhone this needs iOS 16.4+ and Pride
  Market added to the Home Screen; the page explains how. Pushes are empty signals (`worker/services/push.ts`, VAPID
  signing in `shared/webpush.ts`); the service worker (`public/sw.js`) then fetches the newest notification over HTTPS,
  so no private text goes through Apple's or Google's push servers. Signing out turns notifications off on that device.
  A notice that keeps growing (contact taps) buzzes the phone at most once every 5 minutes.

### Profile pictures

- Added on the Account page (tap the photo). The browser crops the middle square, shrinks it to 512px and re-encodes
  it as JPEG (no location data). Shown in the desktop header, next to reviews, and on the owner's storefront and
  Sellers card. Stored at `avatars/<avatar_id>` in R2, served only to signed-in students.

### Listing photos

- Up to **5 photos per listing**; the first is the cover shown on cards and in the dashboard. Sellers can add, describe
  (alt text for screen readers), reorder and remove photos in the listing editor. Photos picked for a brand-new listing
  upload when it's first saved.
- **In the browser**, photos are resized to 1600px max, rotated upright and re-encoded as JPEG (`src/lib/photos.ts`).
  That keeps uploads around 100–600 KB and strips hidden metadata such as GPS location.
- **On the server** (`worker/routes/images.ts`), uploads are checked again: owner only, JPG/PNG/WebP only, verified by
  the file's actual bytes (not its name), 3 MB max, 5 per listing.
- **On the listing page**, buyers see a large photo with a strip of all photos; tapping one shows it large, and tapping
  the large photo opens a full-screen, uncropped viewer (swipe or arrows between photos, Esc or ✕ to close).
- Files live in the private R2 bucket and are served only via `GET /api/v1/images/:id`. Photos of hidden listings
  (draft, archived, suspended) are visible only to their owner and admins.

## API (v1)

All responses are JSON. Errors have the shape `{ "error": { "code", "message", "requestId", "field?" } }`
with status 401/403/404/422/429 as appropriate. Hidden, draft and suspended content always returns 404.
**Student** routes need a signed-in session with a confirmed university email (`studentsOnly()` in
`worker/index.ts`); their responses are cached `private` only.

| Method & path | Access | Notes |
| --- | --- | --- |
| `GET /api/v1/categories` | Public | Enabled categories |
| `GET /api/v1/listings` | Student | `query, category, type, priceMode, maxPrice, availability, business, limit (≤48), cursor` |
| `GET /api/v1/listings/:id` | Student | Detail; contact shown as a destination label only |
| `GET /api/v1/listings/:id/contact` | Student | Logs an anonymous contact event, then 302s to the seller's validated https/mailto destination |
| `GET /api/v1/listings/:id/links/:linkId` | Student | Logs a contact event, then 302s to one of the seller's extra links |
| `GET /api/v1/businesses` | Student | Published storefronts with ≥1 listing |
| `GET /api/v1/businesses/:slug` | Student | Storefront + its published listings |
| `POST /api/v1/reports` | Student | `{ listingId, reason, details?, reporterContact? }` |
| `POST /api/v1/auth/signup` | Public | `{ fullName, email, password, acceptGuidelines, wantsToSell? }` → `{ next: "verify" }` |
| `POST /api/v1/auth/verify` | Public | `{ email, code }` → signs in, sets session cookie |
| `POST /api/v1/auth/resend` | Public | `{ email }` |
| `POST /api/v1/auth/login` | Public | `{ email, password }` → `{ user }` or `{ next: "verify" }` |
| `POST /api/v1/auth/logout` | Session | Clears session |
| `POST /api/v1/auth/forgot` | Public | `{ email }` → always `202 { ok: true }`; emails a reset code if the account exists |
| `POST /api/v1/auth/reset` | Public | `{ email, code, password }` → sets the password, signs out other devices, signs in |
| `GET /api/v1/auth/me` | Public | `{ user }` or `{ user: null }` |
| `POST /api/v1/me/seller-request` | Student | Ask to sell; joins the admin approval queue → `{ user }` |
| `GET /api/v1/me/notifications` | Signed in | Latest 40 notifications (newest first) and the unread count → `{ items, unread }` |
| `POST /api/v1/me/notifications/read` | Signed in | `{ ids? }`: mark those (or, with no ids, all) as read |
| `GET /api/v1/avatars/:id` | Student | A profile picture (private R2; new id per upload) |
| `POST /api/v1/me/avatar` | Student | Body: JPG/PNG/WebP bytes (≤ 1 MB; the app crops to a 512px square) → `{ user }` |
| `DELETE /api/v1/me/avatar` | Student | Remove your profile picture → `{ user }` |
| `GET /api/v1/push/key` | Public | The server's public push key → `{ key }` |
| `POST /api/v1/me/push` | Signed in | `{ endpoint, keys }`: turn on notifications for this device |
| `POST /api/v1/me/push/remove` | Signed in | `{ endpoint }`: turn them off for this device |
| `GET /api/v1/me/business` | Approved seller | Own storefront (or `null`) |
| `POST /api/v1/businesses` | Approved seller | Create storefront (one per seller) |
| `PATCH /api/v1/businesses/:id` | Owner | Edit name, bio, contact (slug is permanent) |
| `GET /api/v1/me/listings` | Approved seller | Own listings, all statuses, with views/contacts + stats |
| `GET /api/v1/me/listings/:id` | Owner | One listing for editing |
| `POST /api/v1/listings` | Approved seller | Create; `publish: true` publishes immediately, otherwise draft |
| `PATCH /api/v1/listings/:id` | Owner | Edit content and/or `status` (draft ⇄ published, → archived, archived → draft) |
| `POST /api/v1/listings/:id/images?alt=` | Owner | Body is the image bytes (`Content-Type: image/jpeg\|png\|webp`) |
| `PATCH /api/v1/listings/:id/images/:imageId` | Owner | `{ alt }` |
| `DELETE /api/v1/listings/:id/images/:imageId` | Owner | Removes the photo from D1 and R2 |
| `POST /api/v1/listings/:id/images/reorder` | Owner | `{ order: [imageId, …] }`, first = cover |
| `GET /api/v1/images/:id` | Public / owner | The photo; 404 unless its listing is public or you own it |
| `GET /api/v1/admin/users?status=` | Admin | Review queue: `pending_review`, `approved`, `rejected` |
| `POST /api/v1/admin/users/:id/review` | Admin | `{ decision: "approve" \| "reject", note }` |
| `GET /api/v1/businesses/:slug/reviews` | Student | `{ summary, items, viewer }`; reviewers shown as first name + last initial; not cached |
| `POST /api/v1/businesses/:slug/reviews` | Signed in (not the owner) | `{ rating: 1–5, body? }`; creates or updates your one review |
| `DELETE /api/v1/businesses/:slug/reviews` | Signed in | Deletes your review |
| `POST /api/v1/reviews/:id/reply` | Storefront owner | `{ reply }`; empty string removes the reply |
| `POST /api/v1/reviews/:id/report` | Student | `{ reason, details? }` (rate-limited, honeypot) |
| `GET /api/v1/admin/review-reports` | Admin | Reviews with open reports |
| `POST /api/v1/admin/reviews/:id/moderate` | Admin | `{ action: "hide" \| "keep" }`; closes the reports, logged |

## Key rules baked into the code

- **Only published listings from published (approved) businesses appear publicly** (`worker/db/listings.ts`, `PUBLIC_WHERE`).
- **Money is stored as integer cents.** Price modes are `fixed`, `starting_at`, `range`, `quote` and `free`, and every UI label makes the mode clear.
- **Contact links:** only `https://` URLs and email addresses are accepted. `javascript:`, `http:`, `data:` and similar schemes are rejected. The page displays the destination before the visitor clicks.
- **Privacy:** institutional emails, moderation notes and raw contact values are never in public responses. Contact analytics store no visitor identifiers.

## Before public launch (from the plan)

- [ ] Discovery interviews (10–15 sellers, 15–20 customers)
- [ ] Confirm institutional email domain(s) and the student-verification process
- [ ] University policy check: trademark/logo, food sales, campus solicitation
- [x] Auth: built-in email + password with emailed verification codes (revisit if SSO becomes available)
- [ ] Set up Resend (or another email provider) and verify a sending domain
- [ ] Add rate limiting on `POST /reports`
- [ ] Publish privacy policy and seller guidelines (draft at `/guidelines`)
- [ ] Shared ownership and admin access so the project survives graduation
