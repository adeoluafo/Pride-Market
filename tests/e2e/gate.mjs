// Accounts required to browse; selling is opt-in. iPhone-sized, dark mode.
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import puppeteer, { KnownDevices } from 'puppeteer-core'
import { CHROME, ROOT, fixture } from './config.mjs'
const BASE = 'http://localhost:5199', PROJECT = ROOT, PW = 'purple lions run', ts = Date.now()
const SELLER = `e2e.gs.${ts}@example.edu`, SHOPPER = `e2e.gb.${ts}@example.edu`, WANTS = `e2e.gw.${ts}@example.edu`, ADMIN = `e2e.ga.${ts}@example.edu`
mkdirSync('shots3', { recursive: true })
const problems = []; const check = (ok, m) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${m}`); if (!ok) problems.push(m) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sql = (q) => execSync(`npx wrangler d1 execute lubusiness-db --local --command "${q}"`, { cwd: PROJECT, stdio: 'pipe' })
const raw = (m, p, b, c) => fetch(`${BASE}/api/v1${p}`, { method: m, redirect: 'manual', headers: { origin: BASE, 'content-type': 'application/json', ...(c ? { cookie: c } : {}) }, body: b ? JSON.stringify(b) : undefined })
const call = (m, p, b, c) => raw(m, p, b, c).catch(() => raw(m, p, b, c))
const post = (p, b, c) => call('POST', p, b, c), get = (p, c) => call('GET', p, undefined, c)
const account = async (email, name, extra = {}) => { const s = await (await post('/auth/signup', { fullName: name, email, password: PW, acceptGuidelines: true, ...extra })).json(); await post('/auth/verify', { email, code: s.devCode }) }
const login = async (e) => (await post('/auth/login', { email: e, password: PW })).headers.get('set-cookie').split(';')[0]

await account(SELLER, 'Rae Seller', { wantsToSell: true }); await account(ADMIN, 'Ada Admin')
sql(`UPDATE users SET student_status='approved' WHERE email='${SELLER}'`); sql(`UPDATE users SET role='admin' WHERE email='${ADMIN}'`)
const s = await login(SELLER), a = await login(ADMIN)
const slug = (await (await post('/businesses', { name: `Rae Lashes ${ts}`, bio: 'Lash sets.', contactType: 'instagram', contactValue: 'https://instagram.com/raelashes' }, s)).json()).business.slug
const lst = (await (await post('/listings', { title: 'Classic lash set', type: 'service', categorySlug: 'beauty', description: 'Classic lash set, about 90 minutes, lasts weeks.', priceMode: 'fixed', price: '40', priceMax: '', availability: 'available', fulfillmentNotes: '', eventStartsAt: '', eventVenue: '', eventRsvpUrl: '', publish: true }, s)).json()).listing

// ---- Server enforces it ----
for (const p of ['/listings', `/listings/${lst.id}`, '/businesses', `/businesses/${slug}`, `/businesses/${slug}/reviews`, `/listings/${lst.id}/contact`]) {
  check((await get(p)).status === 401, `signed out: GET ${p} is refused (401)`)
}
check((await post('/reports', { listingId: lst.id, reason: 'spam' })).status === 401, 'signed out: reporting is refused')
check((await get('/categories')).status === 200, 'categories stay open (used on sign-up-free pages)')
const ok = await get('/listings', a)
check(ok.status === 200 && /private/.test(ok.headers.get('cache-control') ?? ''), 'signed in: listings load, cached privately only')

// ---- Shared link → sign up → back to the storefront ----
const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
async function phone(cookie) {
  const page = await (await browser.createBrowserContext()).newPage()
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-tour-auto', 'off'); localStorage.setItem('pm-install-dismissed', String(Date.now())) } catch {} })
  await page.emulate(KnownDevices['iPhone 13 Pro']); await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
  page.on('pageerror', (e) => { if (!/SecurityError/.test(e.message)) { console.log('  pageerror', e.message); problems.push('pageerror') } })
  if (cookie) await page.setCookie({ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE })
  return page
}
const text = (p) => p.$eval('main', (e) => e.innerText)
const tap = async (h) => { await h.evaluate((e) => e.scrollIntoView({ block: 'center' })); await h.click() }

const v = await phone()
for (const path of ['/', '/explore', '/sellers']) {
  await v.goto(BASE + path, { waitUntil: 'networkidle0' })
  check(new URL(v.url()).pathname === '/signup', `signed out: ${path} goes to sign-up`)
}
await v.goto(`${BASE}/guidelines`, { waitUntil: 'networkidle0' })
check(new URL(v.url()).pathname === '/guidelines', 'guidelines stay open')
await v.goto(`${BASE}/b/${slug}#reviews`, { waitUntil: 'networkidle0' })
check(v.url().includes('/signup?next=') && decodeURIComponent(v.url()).includes(`/b/${slug}#reviews`), 'shared storefront link → sign-up that remembers the link')
let t = await text(v)
check(t.includes('Join Pride Market') && t.includes('I also want to sell') && !t.includes('Skip'), 'sign-up: student copy, optional "I also want to sell", no skip')
await v.screenshot({ path: 'shots3/gate-signup.png', fullPage: true })
check((await v.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'sign-up: no sideways scroll')
await v.type('input[autocomplete=name]', 'Jordan Shopper')
await v.type('input[type=email]', SHOPPER)
await v.type('input[type=password]', PW)
await tap(await v.$('#accept-guidelines'))
await tap(await v.$('button[type=submit]')); await v.waitForNavigation({ waitUntil: 'networkidle0' }).catch(() => {})
await wait(500)
const code = await v.$eval('code', (e) => e.textContent.trim())
await v.type('input[autocomplete=one-time-code]', code)
await tap(await v.$('button[type=submit]')); await wait(2500)
check(new URL(v.url()).pathname === `/b/${slug}`, `after confirming, back on the storefront (${v.url()})`)
check((await text(v)).includes('Rae Lashes'), 'storefront content loads for the new student')

// ---- Shopper is not in the seller queue; can apply later ----
const pendingEmails = async () => (await (await get('/admin/users?status=pending_review', a)).json()).items?.map((u) => u.email) ?? []
check(!(await pendingEmails()).includes(SHOPPER), 'shopper is NOT in the admin approval queue')
await v.goto(`${BASE}/account`, { waitUntil: 'networkidle0' })
t = await text(v)
check(t.includes('Lincoln student') && t.includes('Apply to sell'), 'account: "Lincoln student" with Apply to sell')
await v.screenshot({ path: 'shots3/gate-account.png' })
await v.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle0' })
check((await text(v)).includes('Want to sell on Pride Market?'), 'dashboard offers Apply to sell')
for (const h of await v.$$('main button')) if ((await h.evaluate((e) => e.textContent)).includes('Apply to sell')) { await tap(h); break }
await wait(1200)
check((await text(v)).includes("You're almost there"), 'after applying: "almost there"')
check((await pendingEmails()).includes(SHOPPER), 'after applying: in the admin approval queue')

// ---- Ticking "I also want to sell" at sign-up ----
await account(WANTS, 'Sam Seller', { wantsToSell: true })
check((await pendingEmails()).includes(WANTS), '"I also want to sell" at sign-up → in the queue')

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
