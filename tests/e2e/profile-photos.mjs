// Profile photos, icon dashboard menu, icon About page. iPhone-sized, dark mode.
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import puppeteer, { KnownDevices } from 'puppeteer-core'
import { CHROME, ROOT, fixture } from './config.mjs'
const BASE = 'http://localhost:5199', PROJECT = ROOT, PW = 'purple lions run', ts = Date.now()
const PHOTO = fixture('tall.jpg')
const SELLER = `e2e.as.${ts}@example.edu`, BUYER = `e2e.ab.${ts}@example.edu`
mkdirSync('shots5', { recursive: true })
const problems = []; const check = (ok, m) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${m}`); if (!ok) problems.push(m) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sql = (q) => execSync(`npx wrangler d1 execute lubusiness-db --local --command "${q}"`, { cwd: PROJECT, stdio: 'pipe' })
const raw = (m, p, b, c) => fetch(`${BASE}/api/v1${p}`, { method: m, headers: { origin: BASE, 'content-type': 'application/json', ...(c ? { cookie: c } : {}) }, body: b ? JSON.stringify(b) : undefined })
const call = (m, p, b, c) => raw(m, p, b, c).catch(() => raw(m, p, b, c))
const post = (p, b, c) => call('POST', p, b, c), get = (p, c) => call('GET', p, undefined, c)
const account = async (email, name, extra = {}) => { const s = await (await post('/auth/signup', { fullName: name, email, password: PW, acceptGuidelines: true, ...extra })).json(); await post('/auth/verify', { email, code: s.devCode }) }
const login = async (e) => (await post('/auth/login', { email: e, password: PW })).headers.get('set-cookie').split(';')[0]

await account(SELLER, 'Rae Seller', { wantsToSell: true }); await account(BUYER, 'Jordan Buyer')
sql(`UPDATE users SET student_status='approved' WHERE email='${SELLER}'`)
const s = await login(SELLER), b = await login(BUYER)
const slug = (await (await post('/businesses', { name: `Rae Lashes ${ts}`, bio: 'Lash sets near campus.', contactType: 'instagram', contactValue: 'https://instagram.com/raelashes' }, s)).json()).business.slug
await post('/listings', { title: 'Classic lash set', type: 'service', categorySlug: 'beauty', description: 'Classic lash set, about 90 minutes, lasts weeks.', priceMode: 'fixed', price: '40', priceMax: '', availability: 'available', fulfillmentNotes: '', eventStartsAt: '', eventVenue: '', eventRsvpUrl: '', publish: true }, s)

// Server checks
const fake = await fetch(`${BASE}/api/v1/me/avatar`, { method: 'POST', headers: { origin: BASE, 'content-type': 'image/jpeg', cookie: b }, body: 'not really a jpeg' })
check(fake.status === 422, 'server refuses a file that is not really a photo')
check((await fetch(`${BASE}/api/v1/me/avatar`, { method: 'POST', headers: { origin: BASE, 'content-type': 'image/jpeg' }, body: 'x' })).status === 401, 'signed out: cannot upload')

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
async function phone(cookie, device = 'iPhone 13 Pro') {
  const page = await (await browser.createBrowserContext()).newPage()
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-tour-auto', 'off'); sessionStorage.setItem('pm-notif-open-banner', '1'); localStorage.setItem('pm-install-dismissed', String(Date.now())) } catch {} })
  await page.emulate(KnownDevices[device]); await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
  page.on('pageerror', (e) => { console.log('  pageerror', e.message); problems.push('pageerror') })
  await page.setCookie({ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE })
  return page
}

// ---- Buyer adds a profile photo, then reviews ----
const bp = await phone(b)
await bp.goto(`${BASE}/account`, { waitUntil: 'networkidle0' })
check((await bp.$eval('main', (e) => e.innerText)).includes('Add photo'), 'account: "Add photo"')
await bp.screenshot({ path: 'shots5/a1-account-no-photo.png' })
await (await bp.$('input[type=file]')).uploadFile(PHOTO)
await wait(2500)
const src = await bp.$eval('main button[aria-label*="profile photo"] img', (e) => e.getAttribute('src')).catch(() => null)
check(src?.startsWith('/api/v1/avatars/'), `photo shows on the account page (${src})`)
check((await bp.$eval('main', (e) => e.innerText)).includes('Change photo'), 'button now says "Change photo"')
const dims = await bp.$eval('main button[aria-label*="profile photo"] img', (e) => [e.naturalWidth, e.naturalHeight])
check(dims[0] === dims[1] && dims[0] <= 512, `stored as a square, max 512px (${dims})`)
await bp.screenshot({ path: 'shots5/a2-account-photo.png' })
await post(`/businesses/${slug}/reviews`, { rating: 5, body: 'Lovely lashes!' }, b)

// ---- Seller adds a photo too; storefront + reviews show them ----
const sp = await phone(s)
await sp.goto(`${BASE}/account`, { waitUntil: 'networkidle0' })
await (await sp.$('input[type=file]')).uploadFile(PHOTO.replace('tall', 'square'))
await wait(2500)
await sp.goto(`${BASE}/b/${slug}`, { waitUntil: 'networkidle0' }); await wait(500)
const imgs = await sp.$$eval('main img[src^="/api/v1/avatars/"]', (els) => els.map((e) => e.naturalWidth > 0))
check(imgs.length >= 2 && imgs.every(Boolean), `storefront shows the seller's photo and the reviewer's photo (${imgs.length})`)
await sp.screenshot({ path: 'shots5/a3-storefront.png', fullPage: true })
check((await get('/avatars/' + src.split('/').pop())).status === 401, 'photos are only served to signed-in students')

// ---- Dashboard menu: four icon buttons in one row ----
await sp.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle0' }); await wait(400)
const tabs = await sp.$$eval('nav[aria-label="Seller dashboard"] a', (els) => els.map((e) => { const r = e.getBoundingClientRect(); return { t: e.innerText.trim(), top: Math.round(r.top), svg: !!e.querySelector('svg') } }))
check(tabs.length === 4 && tabs.every((t) => t.svg) && new Set(tabs.map((t) => t.top)).size === 1, `dashboard: 4 icon buttons on one row (${tabs.map((t) => t.t).join(', ')})`)
await sp.screenshot({ path: 'shots5/a4-dashboard.png' })

// ---- About page ----
for (const [dev, name] of [['iPhone 13 Pro', 'a5-about'], ['iPhone SE', 'a6-about-se']]) {
  const ap = await phone(b, dev)
  await ap.goto(`${BASE}/about`, { waitUntil: 'networkidle0' }); await wait(300)
  const words = (await ap.$eval('main', (e) => e.innerText)).split(/\s+/).length
  const w = await ap.evaluate(() => document.documentElement.scrollWidth), vw = await ap.evaluate(() => innerWidth)
  check(w <= vw, `${dev} about: no sideways scroll`)
  console.log(`   about page word count: ${words}`)
  await ap.screenshot({ path: `shots5/${name}.png`, fullPage: true })
}

// ---- Remove photo ----
await bp.goto(`${BASE}/account`, { waitUntil: 'networkidle0' })
for (const h of await bp.$$('main button')) if ((await h.evaluate((e) => e.textContent)).trim() === 'Remove') { await h.click(); break }
await wait(1500)
check(!(await bp.$('main button[aria-label*="profile photo"] img')) && (await bp.$eval('main', (e) => e.innerText)).includes('Add photo'), 'remove: back to the initial and "Add photo"')

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
