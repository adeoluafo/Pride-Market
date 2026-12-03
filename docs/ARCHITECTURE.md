# How Pride Market works

A guided tour of the code. Read it top to bottom once, then use it as a map. It's written for someone who knows some programming but didn't write this app. If that's you, start here.

For setup, deploying and the full list of server addresses, see [README.md](../README.md).

---

## 1. The big picture

Pride Market has three parts that live in one project:

```
┌──────────────────────────┐        ┌───────────────────────────────┐
│  The app (frontend)      │  HTTP  │  The server (backend)         │
│  src/                    │ ─────▶ │  worker/                      │
│  React pages + buttons   │ ◀───── │  Cloudflare Worker            │
│  runs in the browser     │  JSON  │  checks who you are + rules   │
└──────────────────────────┘        └───────┬───────────┬───────────┘
            │                               │           │
            │   both use                    ▼           ▼
            └──────▶  shared/          D1 database   R2 storage
                      input rules,     (SQLite:      (listing photos,
                      types, wording   users,        profile photos)
                                       listings…)
                                              │
                                Resend (email) · Web Push (phone alerts)
```

**The one rule to remember:** the app never touches the database. It asks the server ("save this review"), and the server decides whether you're allowed. Hiding a button in the app is only cosmetic. The real lock is always on the server.

### The folders

| Folder | What's in it |
|---|---|
| [src/](../src/) | The app people see: pages, buttons, styles |
| [worker/](../worker/) | The server: every request goes through here |
| [shared/](../shared/) | Code both sides use: input rules (the 25-word bio), types, notification wording |
| [migrations/](../migrations/) | The history of the database's structure, one numbered file per change |
| [public/](../public/) | Files served as they are: app icons, `manifest.webmanifest`, the push-notification script `sw.js` |
| [tests/unit/](../tests/unit/) | Fast checks of the rules (`npm test`) |
| [tests/e2e/](../tests/e2e/) | Browser tests that click through the real app (`npm run test:e2e`) |
| [db/seed.sql](../db/seed.sql) | Demo data for your local database |
| [wrangler.jsonc](../wrangler.jsonc) | Tells Cloudflare which database, storage and domain the server uses |

---

## 2. The server (`worker/`)

The server runs on Cloudflare's computers, so there's no machine of yours to keep switched on. Every request takes the same path:

```
request ─▶ worker/index.ts ─▶ router ─▶ auth check ─▶ routes/<area>.ts ─▶ D1 / R2 ─▶ JSON back
```

### 2.1 The front door: [worker/index.ts](../worker/index.ts)
The `fetch` function at the bottom runs for every request. It:
1. Redirects `http://` to `https://`.
2. Blocks **cross-site writes**. If another website tries to make a signed-in user's browser post to us, it's refused (`isCrossOriginWrite`).
3. Sends anything under `/api/` to the router. Everything else (pages, icons) is served by Cloudflare as static files.

### 2.2 The router: the menu of everything the server can do
The long `.on(...)` list in `index.ts`:
```ts
.on('GET',  '/api/v1/listings',                 studentsOnly(getListings))
.on('POST', '/api/v1/businesses/:slug/reviews', saveReview)
```
Each line has three parts:
- a **method**: `GET` reads, `POST` creates, `PATCH` changes, `DELETE` removes;
- an **address**: `:slug` is a blank that gets filled in;
- the **function that handles it**.

The router itself is a small file, [worker/lib/router.ts](../worker/lib/router.ts).

### 2.3 Who's asking? [worker/services/auth.ts](../worker/services/auth.ts)
Signing in gives the browser a **cookie** holding a random token. The `sessions` table stores only a hash of it (a one-way fingerprint), so a leaked database doesn't leak sign-ins. Passwords are hashed the same way, which is why nobody can look up a password, only reset it.

| Check | Means |
|---|---|
| `requireUser(c)` | Must be signed in (otherwise 401) |
| `requireUser(c, { admin: true })` | Admins only (otherwise 403) |
| `requireUser(c, { approvedSeller: true })` | Approved sellers only |
| `requireStudent(c)` | Signed in **and** university email confirmed |
| `studentsOnly(handler)` | Wraps a route so it runs `requireStudent` first. This enforces "you need an account to browse" |

### 2.4 The handlers: [worker/routes/](../worker/routes/)

| File | Handles |
|---|---|
| `auth.ts` | Sign-up, email codes, sign-in and out, password reset, "I want to sell" |
| `public.ts` | Browsing listings and storefronts, the Contact button (counts the tap, then redirects), reports |
| `seller.ts` | Creating and editing a storefront and listings |
| `images.ts`, `avatars.ts` | Uploading, ordering and serving photos |
| `reviews.ts` | Writing, replying to, reporting and moderating reviews |
| `notifications.ts` | The bell list, marking items read, push sign-ups |
| `admin.ts` | Approving sellers, handling reported reviews |

Almost every handler follows the same four steps:
1. **Who are you?** Run `requireUser` or `requireStudent`.
2. **Is the input OK?** Use a `parse…Input` function from `shared/`.
3. **Do it.** Run SQL against `c.env.DB`.
4. **Answer.** Return `Response.json(...)`, or `throw new ApiError(...)`.

Errors are standardised in [worker/lib/http.ts](../worker/lib/http.ts):

| Status | Meaning |
|---|---|
| 401 | Not signed in |
| 403 | Not allowed |
| 404 | Not found |
| 422 | Bad input; the message says which field |
| 429 | Too many tries |

### 2.5 Shared helpers: [worker/services/](../worker/services/)
- **`crypto.ts`:** hashing and random IDs.
- **`email.ts`:** sends email. `EMAIL_MODE=console` on your laptop prints emails to the terminal; `resend` on the live site really sends them.
- **`notifications.ts`:** `notify()` records a bell notification and merges repeats ("2 students want to reach you"). It then calls `push.ts` to wake the person's phone, unless one was sent in the last 5 minutes.
- **`push.ts`:** Web Push. It sends an empty "wake up" message. The phone's `public/sw.js` then asks the server what's new and shows it.

### 2.6 Data: D1 and R2
- **D1** is a SQLite database. Its structure is built only by the files in [migrations/](../migrations/), applied in order. Never change the live structure by hand: add a new numbered file, test it locally, then apply it to the live database.
  ```
  npm run db:migrate:local
  npm run db:migrate:remote
  ```
- **R2** stores photo files. Nobody gets a direct R2 link. Photos are served through `/api/v1/images/:id`, so the server can check first that you're a signed-in student and the listing is still visible.

### 2.7 Secrets
`RESEND_API_KEY` and `VAPID_PRIVATE_JWK` (the push-signing key) are **never** written in code.
- **Live:** stored with Cloudflare (`npx wrangler secret put NAME`).
- **Laptop:** in `.dev.vars`, which git ignores.

In code they appear as `env.NAME`.

---

## 3. The app (`src/`)

React draws the screens. Tailwind styles them; every `className="…"` is Tailwind.

| Where | What |
|---|---|
| [src/main.tsx](../src/main.tsx) | Starting point: mounts the app and registers the service worker |
| [src/App.tsx](../src/App.tsx) | The list of pages (address → page). `OPEN_PATHS` lists the pages you can see while signed out |
| [src/lib/router.tsx](../src/lib/router.tsx) | Our small router: `<Link>`, `navigate()`, `matchPath()` |
| [src/lib/api.ts](../src/lib/api.ts) | **Every call to the server lives here** (`reviewApi.save`, `authApi.login`, …) |
| [src/lib/auth.tsx](../src/lib/auth.tsx) | Who's signed in (`useAuth()`), sign-in and sign-out |
| [src/lib/notifications.tsx](../src/lib/notifications.tsx) | Checks for new notifications every 30s, plus the banner and app badge |
| [src/lib/useAsync.ts](../src/lib/useAsync.ts) | "Load this, show a spinner, then show it or an error" |
| [src/features/](../src/features/) | The pages, grouped by area: `auth/`, `discovery/`, `seller/`, `storefronts/`, `admin/` |
| [src/components/](../src/components/) | Reusable pieces: `Layout`, `ListingCard`, `Avatar`, `PhotoGallery`; `ui/` holds buttons and dialogs |
| [src/index.css](../src/index.css) | Colours (light and dark), fonts, the few custom styles |

**How a page gets its data:** a page calls something in `api.ts`, usually through `useAsync`. `api.ts` sends the request with the sign-in cookie, and either returns the JSON or throws an error whose message the page can show.

---

## 4. Follow one feature from start to finish: "leave a review"

This is the most useful thing to understand. Every feature in the app works this way.

1. **The form:** [src/features/storefronts/Reviews.tsx](../src/features/storefronts/Reviews.tsx). The student picks stars, writes a review and taps Save, which calls `reviewApi.save(slug, { rating, body })`.
2. **The request:** [src/lib/api.ts](../src/lib/api.ts) `reviewApi.save` sends `POST /api/v1/businesses/<slug>/reviews` with the JSON body.
3. **The front door:** [worker/index.ts](../worker/index.ts) checks it isn't a cross-site write, and the router matches `.on('POST', '/api/v1/businesses/:slug/reviews', saveReview)`.
4. **The handler:** `saveReview` in [worker/routes/reviews.ts](../worker/routes/reviews.ts):
   - `requireReviewer(c)` checks you're a signed-in, confirmed student;
   - it finds the storefront, and you can't review your own;
   - `parseReviewInput(...)` from [shared/reviews.ts](../shared/reviews.ts) checks 1–5 stars and the length;
   - `INSERT … ON CONFLICT … DO UPDATE` saves it. One review per student per seller, so a second save edits the first.
5. **The notification:** `c.ctx.waitUntil(notify(...))` runs in the background, so the reviewer doesn't wait. [worker/services/notifications.ts](../worker/services/notifications.ts) adds a row to `notifications`, and `push.ts` wakes the seller's phone.
6. **The seller sees it:** their app checks for notifications (or `sw.js` receives the push). The wording comes from `renderNotification` in [shared/notifications.ts](../shared/notifications.ts): "New 5-star review".

**Try it:** add `console.log('saving review', parsed)` in `saveReview`, run `npm run dev`, leave a review, and watch your terminal. Then trace **sign-up** (`SignUpPage.tsx` → `authApi.signup` → `signup` in `worker/routes/auth.ts`) the same way on your own.

---

## 5. Running it

| Command | What it does |
|---|---|
| `npm run dev` | Runs everything on your laptop with its **own** database. Emails are printed in the terminal, not sent |
| `npm test` | Unit tests (rules in `shared/` and server helpers) |
| `npm run test:e2e` | Browser tests. Run the dev server with `npx vite --port 5199` first |
| `npm run lint` / `npm run typecheck` | Catch mistakes before running anything |
| `npm run db:reset:local` | Rebuild your local database with demo data |
| `npm run deploy` | Build and publish the live site |
| `npx wrangler tail` | Watch the live server's logs as things happen |

**Your laptop and the live site are separate worlds:** separate databases, separate photos, separate accounts. Nothing you do locally touches real users.

### Shipping a change, safely
1. Commit first (`git add .`, then `git commit -m "…"`). Now you can always undo.
2. Make the change and try it with `npm run dev`.
3. Run `npm test && npm run lint && npm run typecheck`.
4. If you added a migration, run `npm run db:migrate:remote` **before** deploying.
5. Run `npm run deploy`, then check the live site on your phone.
6. Commit and push.

### When something breaks
- **Look:** `npx wrangler tail` shows errors as they happen. Server logs are also in the Cloudflare dashboard under **Workers → lubusiness → Logs**.
- **Roll back the code:** Cloudflare dashboard → **Workers → lubusiness → Deployments** → pick the last good version → **Rollback**.
- **Roll back the data:** D1 has Time Travel, which restores the database to any minute in the last 30 days.
  ```
  npx wrangler d1 time-travel restore lubusiness-db --timestamp=<time>
  ```
- **Emails not arriving:** check the Resend dashboard (Emails tab). Also check that `pridemarket.deoluwa.com` is still verified.

---

## 6. Practice: make it yours

Do these in order, **without help first**. Commit before each one, and run `npm test` after.

1. **Bio limit 25 → 30 words.** *Hint:* `BUSINESS_BIO_MAX_WORDS` in [shared/seller.ts](../shared/seller.ts). The test in [tests/unit/seller.test.ts](../tests/unit/seller.test.ts) will fail; update it too. Ask yourself why changing one number updated both the form's counter and the server's rule.
2. **Reword a notification.** *Hint:* `renderNotification` in [shared/notifications.ts](../shared/notifications.ts), then [tests/unit/notifications.test.ts](../tests/unit/notifications.test.ts).
3. **Add a "Tutoring" category.** *Hint:* look at [migrations/0006_default_categories.sql](../migrations/0006_default_categories.sql). Create `0012_tutoring_category.sql` with an `INSERT OR IGNORE`, then run `npm run db:migrate:local`. Why a new file instead of editing 0006? Because 0006 has already run on the live database, and migrations only ever run once.
4. **A new notification: "Your listing reached 10 views".** *Hint:*
   - search the code for `view_count` to find where views are counted;
   - add a kind to `NotificationKind`;
   - give it wording in `renderNotification`;
   - call `notify()` when the count hits 10.
5. **A "Pickup location" field on storefronts.** This touches every layer:
   - a migration adding a column;
   - the rule in `shared/seller.ts`;
   - the SQL in `worker/routes/seller.ts` and `worker/db/listings.ts`;
   - the type in `shared/types.ts`;
   - the form in `src/features/seller/StorefrontPage.tsx`;
   - the display in `src/features/storefronts/StorefrontPage.tsx`.

   Once you've done it, you understand the whole app.

**Stuck?** Trace it the way section 4 does: start at the button, follow the request, and `console.log` along the way. Searching the project (Ctrl+Shift+F in VS Code) for a word you see on screen gets you to the right file faster than anything else.

---

## 7. House rules (why the code looks the way it does)

- **Students only.** Browsing needs a signed-in, confirmed account. This is enforced on the server (`studentsOnly`); `App.tsx` just redirects politely.
- **Selling is opt-in.** An admin approves each seller (`student_status = 'approved'`).
- **No payments, no messaging.** Buyers contact sellers through the seller's own Instagram, phone or other links.
- **Not endorsed by Lincoln University.** The About page says so. Don't add the university's logo or imply it's official.
- **Accessible to everyone (WCAG 2.2 AA):**
  - real buttons and links, with labels;
  - enough colour contrast in both themes;
  - everything works with a keyboard;
  - animations respect Reduce Motion.
- **Check input on both sides.** Rules live in `shared/` so the form can warn early and the server can enforce.
