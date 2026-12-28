// Notifications: bell badge, iMessage-style banner, list page. iPhone-sized, dark mode.
import { execSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import puppeteer, { KnownDevices } from 'puppeteer-core'
import { CHROME, ROOT, fixture } from './config.mjs'
const BASE = 'http://localhost:5199', PROJECT = ROOT, PW = 'purple lions run', ts = Date.now()
const SELLER = `e2e.ns.${ts}@example.edu`, BUYER = `e2e.nb.${ts}@example.edu`
mkdirSync('shots4', { recursive: true })
const problems = []; const check = (ok, m) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${m}`); if (!ok) problems.push(m) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sql = (q) => execSync(`npx wrangler d1 execute lubusiness-db --local --command "${q}"`, { cwd: PROJECT, stdio: 'pipe' })
const raw = (m, p, b, c) => fetch(`${BASE}/api/v1${p}`, { method: m, redirect: 'manual', headers: { origin: BASE, 'content-type': 'application/json', ...(c ? { cookie: c } : {}) }, body: b ? JSON.stringify(b) : undefined })
const call = (m, p, b, c) => raw(m, p, b, c).catch(() => raw(m, p, b, c))
const post = (p, b, c) => call('POST', p, b, c), get = (p, c) => call('GET', p, undefined, c)
const account = async (email, name, extra = {}) => { const s = await (await post('/auth/signup', { fullName: name, email, password: PW, acceptGuidelines: true, ...extra })).json(); await post('/auth/verify', { email, code: s.devCode }) }
const login = async (e) => (await post('/auth/login', { email: e, password: PW })).headers.get('set-cookie').split(';')[0]

await account(SELLER, 'Rae Seller', { wantsToSell: true }); await account(BUYER, 'Jordan Buyer')
sql(`UPDATE users SET student_status='approved' WHERE email='${SELLER}'`)
const s = await login(SELLER), b = await login(BUYER)
const slug = (await (await post('/businesses', { name: `Rae Lashes ${ts}`, bio: 'Lash sets near campus.', contactType: 'instagram', contactValue: 'https://instagram.com/raelashes' }, s)).json()).business.slug
const lst = (await (await post('/listings', { title: 'Classic lash set', type: 'service', categorySlug: 'beauty', description: 'Classic lash set, about 90 minutes, lasts weeks.', priceMode: 'fixed', price: '40', priceMax: '', availability: 'available', fulfillmentNotes: '', eventStartsAt: '', eventVenue: '', eventRsvpUrl: '', publish: true }, s)).json()).listing

check((await get('/me/notifications')).status === 401, 'signed out: notifications are refused')

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
async function phone(cookie) {
  const page = await (await browser.createBrowserContext()).newPage()
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-tour-auto', 'off'); localStorage.setItem('pm-install-dismissed', String(Date.now())) } catch {} })
  await page.emulate(KnownDevices['iPhone 13 Pro']); await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
  page.on('pageerror', (e) => { console.log('  pageerror', e.message); problems.push('pageerror') })
  await page.setCookie({ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE })
  return page
}
const bannerText = (p) => p.$eval('.notif-banner', (e) => e.innerText).catch(() => null)
const bell = (p) => p.$eval('a[href="/notifications"]', (e) => e.getAttribute('aria-label')).catch(() => null)
const poke = async (p) => { await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await wait(1200) }

// ---- Seller opens the app: welcome banner + badge ----
const sp = await phone(s)
await sp.goto(BASE + '/', { waitUntil: 'networkidle0' }); await wait(600)
check((await bell(sp)) === 'Notifications, 1 unread', `bell shows 1 unread (${await bell(sp)})`)
check((await bannerText(sp))?.includes('Welcome to Pride Market'), 'banner on opening: welcome')
await sp.screenshot({ path: 'shots4/n1-welcome-banner.png' })
await sp.click('.notif-banner [aria-label="Dismiss notification"]'); await wait(300)
check(!(await sp.$('.notif-banner')), 'X dismisses the banner')

// ---- Buyer reviews -> seller gets a banner ----
await post(`/businesses/${slug}/reviews`, { rating: 5, body: 'Lovely lashes, very neat and on time!' }, b)
await poke(sp)
let t = await bannerText(sp)
check(t?.includes('New 5-star review') && t.includes('Jordan B.'), `review banner (${t?.replace(/\n/g, ' / ')})`)
check((await bell(sp)) === 'Notifications, 2 unread', `bell shows 2 unread (${await bell(sp)})`)
await sp.screenshot({ path: 'shots4/n2-review-banner.png' })

// ---- Contact taps collapse into one ----
await get(`/listings/${lst.id}/contact`, b); await get(`/listings/${lst.id}/contact`, b); await get(`/listings/${lst.id}/contact`, s)
await wait(500); await poke(sp)
t = await bannerText(sp)
check(t?.includes('2 students want to reach you') && t.includes('Classic lash set'), `contact banner, grouped, seller's own tap not counted (${t?.replace(/\n/g, ' / ')})`)

// ---- Open the list: everything shows, badge clears ----
await sp.click('.notif-banner [aria-label="Dismiss notification"]'); await wait(300)
await sp.click('a[href="/notifications"]'); await wait(1500)
const list = await sp.$eval('main', (e) => e.innerText)
check(list.includes('Welcome to Pride Market') && list.includes('New 5-star review') && list.includes('2 students want to reach you'), 'list shows all three')
check((await bell(sp)) === 'Notifications', 'badge clears after opening the list')
check(!(await sp.$('.notif-banner')), 'no banner on the list page')
check((await sp.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'list: no sideways scroll')
await sp.screenshot({ path: 'shots4/n3-list.png' })

// ---- Seller replies -> buyer is told; tapping the banner opens the reviews ----
const bp = await phone(b)
await bp.goto(BASE + '/', { waitUntil: 'networkidle0' }); await wait(600)
await bp.click('.notif-banner [aria-label="Dismiss notification"]').catch(() => {})
const rid = (await (await get(`/businesses/${slug}/reviews`, s)).json()).items[0].id
await post(`/reviews/${rid}/reply`, { reply: 'Thank you so much, see you next time!' }, s)
await poke(bp)
t = await bannerText(bp)
check(t?.includes('replied to your review') && t.includes('Thank you so much'), `reply banner (${t?.replace(/\n/g, ' / ')})`)
await bp.screenshot({ path: 'shots4/n4-reply-banner.png' })
await bp.click('.notif-banner button'); await wait(1500)
check(new URL(bp.url()).pathname === `/b/${slug}`, `tapping the banner opens the storefront (${bp.url()})`)

// ---- Desktop header ----
const dp = await (await browser.createBrowserContext()).newPage()
await dp.evaluateOnNewDocument(() => { try { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-tour-auto', 'off') } catch {} })
await dp.setViewport({ width: 1440, height: 900 }); await dp.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'light' }])
await post(`/businesses/${slug}/reviews`, { rating: 4, body: 'Changed my mind a little, still great.' }, b)
await dp.setCookie({ name: s.split('=')[0], value: s.split('=').slice(1).join('='), url: BASE })
await dp.goto(BASE + '/', { waitUntil: 'networkidle0' }); await wait(800)
t = await bannerText(dp)
check(t?.includes('Jordan B. updated their review'), `edited review shows as an update (${t?.replace(/\n/g, ' / ')})`)
await dp.screenshot({ path: 'shots4/n5-desktop.png' })

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
