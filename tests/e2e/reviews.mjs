// Ratings & reviews, icons, and the new guidelines page, tested on an iPhone-sized screen.
import { execSync } from 'node:child_process'
import puppeteer, { KnownDevices } from 'puppeteer-core'
import { CHROME, ROOT, fixture } from './config.mjs'
const BASE = 'http://localhost:5199'
const SHOTS = (process.argv[2] || '.')
const PROJECT = ROOT
const PW = 'purple lions run'
const ts = Date.now()
const SELLER = `e2e.rvseller.${ts}@example.edu`
const BUYER = `e2e.rvbuyer.${ts}@example.edu`
const ADMIN = `e2e.rvadmin.${ts}@example.edu`
const VISITOR = `e2e.rvvisit.${ts}@example.edu`
const problems = []
const check = (ok, msg) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) problems.push(msg) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sql = (q) => execSync(`npx wrangler d1 execute lubusiness-db --local --command "${q}"`, { cwd: PROJECT, stdio: 'pipe' })
// Retry once: the blocking wrangler calls outlast the server's keep-alive, leaving a dead pooled socket.
const call = (method, path, body, cookie) => raw(method, path, body, cookie).catch(() => raw(method, path, body, cookie))
const raw = (method, path, body, cookie) =>
  fetch(`${BASE}/api/v1${path}`, { method, headers: { origin: BASE, 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })
const post = (p, b, c) => call('POST', p, b, c)

async function account(email, name) {
  const s = await (await post('/auth/signup', { fullName: name, email, password: PW, acceptGuidelines: true })).json()
  await post('/auth/verify', { email, code: s.devCode })
}
const login = async (email) => (await post('/auth/login', { email, password: PW })).headers.get('set-cookie').split(';')[0]

await account(SELLER, 'Rae Seller')
await account(BUYER, 'Jordan Taylor Buyer')
await account(ADMIN, 'Ada Admin')
await account(VISITOR, 'Val Visitor')
sql(`UPDATE users SET student_status='approved' WHERE email='${SELLER}'`)
sql(`UPDATE users SET role='admin' WHERE email='${ADMIN}'`)
const vCookie = await login(VISITOR), sCookie = await login(SELLER), bCookie = await login(BUYER), aCookie = await login(ADMIN)
const biz = await (await post('/businesses', { name: `Rae Lashes ${ts}`, bio: 'Lash sets near campus.', contactType: 'instagram', contactValue: 'https://instagram.com/raelashes' }, sCookie)).json()
const slug = biz.business.slug
const lst = await (await post('/listings', { title: 'Classic lash set', type: 'service', categorySlug: 'beauty', description: 'Classic lash set, about 90 minutes, lasts two to three weeks.', priceMode: 'fixed', price: '40', priceMax: '', availability: 'available', fulfillmentNotes: '', eventStartsAt: '', eventVenue: '', eventRsvpUrl: '', publish: true }, sCookie)).json()

// ---- API rules ----
check((await post(`/businesses/${slug}/reviews`, { rating: 5 })).status === 401, 'signed-out people cannot post a review')
check((await post(`/businesses/${slug}/reviews`, { rating: 5 }, sCookie)).status === 403, "sellers can't review their own storefront")
check((await post(`/businesses/${slug}/reviews`, { rating: 6 }, bCookie)).status === 422, 'rating must be 1-5')

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
async function phone(cookie) {
  const page = await (await browser.createBrowserContext()).newPage()
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-tour-auto', 'off'); localStorage.setItem('pm-install-dismissed', String(Date.now())) } catch {} })
  await page.emulate(KnownDevices['iPhone 13 Pro'])
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
  page.on('pageerror', (e) => { if (!/SecurityError/.test(e.message)) { console.log('  pageerror', e.message); problems.push('pageerror') } })
  if (cookie) await page.setCookie({ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE })
  return page
}
const text = (p, sel = 'main') => p.$eval(sel, (e) => e.innerText)
// Tap the way a person does: bring the element to mid-screen first, clear of the fixed header and tab bar.
const tap = async (h) => { await h.evaluate((e) => e.scrollIntoView({ block: 'center' })); await h.click() }
const clickText = async (p, sel, t) => { for (const h of await p.$$(sel)) if ((await h.evaluate((e) => e.textContent.trim())).startsWith(t)) return tap(h); throw new Error(`no ${sel} "${t}"`) }
const noOverflow = async (p, name) => check((await p.evaluate(() => document.documentElement.scrollWidth)) <= 390, `${name}: no sideways scroll`)

// ---- Visitor: empty state ----
const visitor = await phone(vCookie)
await visitor.goto(`${BASE}/b/${slug}`, { waitUntil: 'networkidle0' })
let t = await text(visitor)
check(t.includes('No reviews yet'), 'visitor sees "No reviews yet"')

// ---- Buyer posts a review ----
const buyer = await phone(bCookie)
await buyer.goto(`${BASE}/b/${slug}#reviews`, { waitUntil: 'networkidle0' })
await wait(400)
await clickText(buyer, 'button[type=submit]', 'Post review'); await wait(300)
check((await text(buyer)).includes('Tap a star'), 'posting without stars asks for a rating')
await tap(await buyer.$('#reviews fieldset label:nth-of-type(4)'))
await buyer.type('#reviews textarea', 'Lovely lashes, very neat and on time!')
await buyer.screenshot({ path: `${SHOTS}/r1-write-review.png` })
await clickText(buyer, 'button[type=submit]', 'Post review'); await wait(1200)
t = await text(buyer)
check(t.includes('Thanks! Your review is posted.') && t.includes('Jordan B.') && t.includes('Lovely lashes'), 'review posted, shown as "Jordan B."')
check(t.includes('4.0') && t.includes('1 review'), 'summary shows 4.0 from 1 review')
check(!t.includes(BUYER), "reviewer's email is never shown")
await buyer.screenshot({ path: `${SHOTS}/r2-posted.png` })

// Edit to 5 stars
await clickText(buyer, '#reviews button', 'Edit'); await wait(300)
await tap(await buyer.$('#reviews fieldset label:nth-of-type(5)'))
await clickText(buyer, 'button[type=submit]', 'Save'); await wait(1200)
t = await text(buyer)
check(t.includes('5.0') && t.includes('edited'), 'editing updates the stars (5.0) and marks it edited')

// ---- Seller replies ----
const seller = await phone(sCookie)
await seller.goto(`${BASE}/b/${slug}`, { waitUntil: 'networkidle0' })
check((await text(seller)).includes('This is your storefront'), 'seller sees an owner note instead of a review form')
await clickText(seller, '#reviews button', 'Reply'); await wait(300)
await seller.type('#reviews li textarea', 'Thank you Jordan, see you next time!')
await clickText(seller, '#reviews button[type=submit]', 'Save reply'); await wait(1200)
t = await text(seller)
check(t.includes('Reply from Rae Lashes') && t.includes('see you next time'), 'seller reply shows under the review')
await (await seller.$('#reviews')).scrollIntoView()
await seller.screenshot({ path: `${SHOTS}/r3-seller-reply.png` })
await noOverflow(seller, 'storefront with reviews')

// ---- Ratings elsewhere ----
await visitor.goto(`${BASE}/sellers`, { waitUntil: 'networkidle0' })
check((await text(visitor)).includes('5.0'), 'sellers list shows the rating')
await visitor.goto(`${BASE}/listings/${lst.listing.id}`, { waitUntil: 'networkidle0' })
check((await text(visitor)).includes('5.0'), 'listing page shows the seller rating')

// ---- Report + admin hides ----
await visitor.goto(`${BASE}/b/${slug}`, { waitUntil: 'networkidle0' })
await clickText(visitor, '#reviews button', 'Report'); await wait(300)
await visitor.select('dialog[open] select', 'fake')
await clickText(visitor, 'dialog[open] button[type=submit]', 'Send report'); await wait(900)
check((await text(visitor, 'dialog[open]')).includes('report received'), 'anyone can report a review')

const admin = await phone(aCookie)
await admin.goto(`${BASE}/admin?view=reviews`, { waitUntil: 'networkidle0' })
t = await text(admin)
check(t.includes('Reported reviews') && t.includes('Fake or not a real customer'), 'admin sees the reported review')
await admin.screenshot({ path: `${SHOTS}/r4-admin.png`, fullPage: true })
await clickText(admin, 'button', 'Hide review'); await wait(1000)
check((await text(admin)).includes('hidden'), 'admin can hide it')

await visitor.goto(`${BASE}/b/${slug}`, { waitUntil: 'networkidle0' })
check(!(await text(visitor)).includes('Lovely lashes'), 'hidden review disappears for everyone else')
await buyer.goto(`${BASE}/b/${slug}`, { waitUntil: 'networkidle0' })
check((await text(buyer)).includes('An administrator hid this review'), 'author is told their review was hidden')

// ---- Icons and guidelines ----
await visitor.goto(BASE, { waitUntil: 'networkidle0' })
check((await visitor.$$('nav[aria-label=Categories] a svg')).length === 6, 'every category has an icon')
await visitor.screenshot({ path: `${SHOTS}/r5-home-categories.png` })
await (await visitor.$('#how-heading')).scrollIntoView()
check((await visitor.$$('section[aria-labelledby=how-heading] li svg')).length === 4, '"How it works" steps have icons')
await visitor.screenshot({ path: `${SHOTS}/r6-how-it-works.png` })

await visitor.goto(`${BASE}/guidelines`, { waitUntil: 'networkidle0' })
check((await visitor.$eval('button[aria-pressed=true]', (b) => b.textContent)).includes('buying'), 'guidelines open on the buyer tips')
for (const cb of await visitor.$$('main input[type=checkbox]')) await tap(cb)
check((await text(visitor)).includes('You’re good to go'), 'ticking the whole checklist says "good to go"')
await visitor.screenshot({ path: `${SHOTS}/r7-guidelines-buyers.png`, fullPage: true })
await clickText(visitor, 'button', 'I’m selling'); await wait(300)
t = await text(visitor)
check(visitor.url().endsWith('?for=sellers') && t.includes('Not allowed') && t.includes('Students only'), 'switching to sellers shows seller tips and the not-allowed list')
await clickText(visitor, 'summary', 'Who can leave a review?'); await wait(200)
check(await visitor.$eval('details[open] p', (p) => p.offsetHeight > 0), 'quick answers open on tap')
await visitor.screenshot({ path: `${SHOTS}/r8-guidelines-sellers.png`, fullPage: true })
await noOverflow(visitor, 'guidelines')

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
