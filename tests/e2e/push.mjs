// Push notifications end to end. Headless Chrome can't subscribe to a real push service, so:
//  - the browser's subscribe() is replaced with a stand-in that returns a Google-style endpoint,
//  - pushes are delivered to the service worker with Chrome's DevTools "deliver push message" command.
import { execSync } from 'node:child_process'
import puppeteer from 'puppeteer-core'
import { CHROME, ROOT, fixture } from './config.mjs'
const BASE = 'http://localhost:5199', PROJECT = ROOT, PW = 'purple lions run', ts = Date.now()
const SELLER = `e2e.ps.${ts}@example.edu`, BUYER = `e2e.pb.${ts}@example.edu`
const problems = []; const check = (ok, m) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${m}`); if (!ok) problems.push(m) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sql = (q) => execSync(`npx wrangler d1 execute lubusiness-db --local --json --command "${q}"`, { cwd: PROJECT, stdio: 'pipe' }).toString()
const raw = (m, p, b, c) => fetch(`${BASE}/api/v1${p}`, { method: m, headers: { origin: BASE, 'content-type': 'application/json', ...(c ? { cookie: c } : {}) }, body: b ? JSON.stringify(b) : undefined })
const call = (m, p, b, c) => raw(m, p, b, c).catch(() => raw(m, p, b, c))
const post = (p, b, c) => call('POST', p, b, c)
const account = async (email, name, extra = {}) => { const s = await (await post('/auth/signup', { fullName: name, email, password: PW, acceptGuidelines: true, ...extra })).json(); await post('/auth/verify', { email, code: s.devCode }) }
const login = async (e) => (await post('/auth/login', { email: e, password: PW })).headers.get('set-cookie').split(';')[0]
const subs = () => JSON.parse(sql(`SELECT COUNT(*) AS n FROM push_subscriptions p JOIN users u ON u.id = p.user_id WHERE u.email = '${SELLER}'`))[0].results[0].n

await account(SELLER, 'Rae Seller', { wantsToSell: true }); await account(BUYER, 'Jordan Buyer')
sql(`UPDATE users SET student_status='approved' WHERE email='${SELLER}'`)
const s = await login(SELLER), b = await login(BUYER)
const slug = (await (await post('/businesses', { name: `Rae Lashes ${ts}`, bio: 'Lash sets.', contactType: 'instagram', contactValue: 'https://instagram.com/raelashes' }, s)).json()).business.slug

const keyRes = await call('GET', '/push/key')
check(keyRes.ok && (await keyRes.json()).key.length > 80, 'server hands out its public push key')
check((await post('/me/push', { endpoint: 'https://evil.example.com/x', keys: {} }, s)).status === 422, 'refuses a subscription that is not a real push service')

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
const ctx = await browser.createBrowserContext()
await ctx.overridePermissions(BASE, ['notifications'])
const prep = async (p) => { await p.evaluateOnNewDocument(() => {
  try { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-tour-auto', 'off'); sessionStorage.setItem('pm-notif-open-banner', '1') } catch {}
  // Stand-in for the real push service (headless Chrome refuses real subscriptions).
  let fake = null
  const make = () => ({ endpoint: 'https://fcm.googleapis.com/fcm/send/e2e-fake-device', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'BFakeKey', auth: 'FakeAuth' } } }, async unsubscribe() { fake = null; localStorage.removeItem('fake-sub'); return true } })
  if (localStorage.getItem('fake-sub')) fake = make()
  PushManager.prototype.subscribe = async function () { fake = make(); localStorage.setItem('fake-sub', '1'); return fake }
  PushManager.prototype.getSubscription = async function () { return fake }
}); return p }
let page = await prep(await ctx.newPage())
page.on('pageerror', (e) => { console.log('  pageerror', e.message); problems.push('pageerror') })
await page.setCookie({ name: s.split('=')[0], value: s.split('=').slice(1).join('='), url: BASE })

// ---- Turning it on ----
await page.goto(`${BASE}/notifications`, { waitUntil: 'networkidle0' })
await page.evaluate(() => navigator.serviceWorker.ready)
let t = await page.$eval('main', (e) => e.innerText)
check(t.includes('Get notifications on this phone') && t.includes('Turn on notifications'), 'card offers "Turn on notifications"')
await page.screenshot({ path: 'p1-card-off.png' })
for (const h of await page.$$('main button')) if ((await h.evaluate((e) => e.textContent)).includes('Turn on')) { await h.click(); break }
await wait(2500)
t = await page.$eval('main', (e) => e.innerText)
check(t.includes('Notifications are on') && t.includes('Turn off'), 'card now says "Notifications are on"')
check(subs() === 1, 'this device is saved for the seller')

// ---- A review arrives: the server tries to push (the fake device is then forgotten, as a real expired one would be) ----
await post(`/businesses/${slug}/reviews`, { rating: 5, body: 'Lovely lashes, very neat and on time!' }, b)
await wait(4000)
check(subs() === 0, 'server pushed to the device; the push service rejected the fake device and it was removed')

// ---- Service worker: a push arrives while the app is closed -> system notification with the real text ----
let cdp = await page.createCDPSession()
let regId = null
cdp.on('ServiceWorker.workerRegistrationUpdated', (e) => { for (const r of e.registrations) if (r.scopeURL.startsWith(BASE)) regId = r.registrationId })
await cdp.send('ServiceWorker.enable'); await wait(800)
check(Boolean(regId), 'service worker is registered')
// Close the app completely; deliver the push from a separate DevTools tab.
const tool = await ctx.newPage()
const cdp2 = await tool.createCDPSession(); await cdp2.send('ServiceWorker.enable')
// Headless Chrome doesn't keep shown notifications, so record what the service worker displays.
const swTarget = await browser.waitForTarget((t) => t.type() === 'service_worker' && t.url().startsWith(BASE))
const sw = await swTarget.worker()
await sw.evaluate(() => {
  self.__shown = []
  const orig = self.registration.showNotification.bind(self.registration)
  self.registration.showNotification = (title, opts) => { self.__shown.push(`${title} | ${opts.body} | ${opts.data?.link}`); return orig(title, opts) }
})
await page.close()
await wait(500)
await cdp2.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: regId, data: '' })
await wait(3000)
const shown = await sw.evaluate(() => self.__shown)
await tool.close()
page = await prep(await ctx.newPage())
await page.goto(`${BASE}/about`, { waitUntil: 'networkidle0' })
cdp = await page.createCDPSession(); await cdp.send('ServiceWorker.enable')
console.log('   system notifications:', JSON.stringify(shown))
check(shown.some((x) => x.startsWith('New 5-star review') && x.includes('Lovely lashes') && x.includes(`/b/${slug}#reviews`)), 'app closed: phone shows "New 5-star review" with the comment, linking to the reviews')

// ---- Push while the app is open: in-app banner instead (no double notification in Chrome) ----
await page.evaluate(async () => { for (const n of await (await navigator.serviceWorker.ready).getNotifications()) n.close() })
await post(`/businesses/${slug}/reviews`, { rating: 4, body: 'Still great.' }, b)
await page.goto(`${BASE}/`, { waitUntil: 'networkidle0' }); await wait(800)
await page.evaluate(() => document.querySelector('.notif-banner [aria-label="Dismiss notification"]')?.click())
await post(`/businesses/${slug}/reviews`, { rating: 3, body: 'Edited again.' }, b)
await cdp.send('ServiceWorker.deliverPushMessage', { origin: BASE, registrationId: regId, data: '' })
await wait(2500)
const banner = await page.$eval('.notif-banner', (e) => e.innerText).catch(() => null)
const sys = await page.evaluate(async () => (await (await navigator.serviceWorker.ready).getNotifications()).length)
check(banner?.includes('updated their review') && sys === 0, `app open: in-app banner shows straight away, no system notification (${banner?.replace(/\n/g, ' / ')}; system=${sys})`)

// ---- Signing out stops notifications on this device ----
await page.goto(`${BASE}/notifications`, { waitUntil: 'networkidle0' })
for (const h of await page.$$('main button')) if ((await h.evaluate((e) => e.textContent)).includes('Turn on')) { await h.click(); break }
await wait(2000)
check(subs() === 1, 'turned on again')
await page.goto(`${BASE}/account`, { waitUntil: 'networkidle0' })
for (const h of await page.$$('main button')) if ((await h.evaluate((e) => e.textContent)).includes('Sign out')) { await h.click(); break }
await wait(2500)
check(subs() === 0, 'signing out removes this device')

// ---- iPhone in Safari (not on the Home Screen): shows how to add it ----
const ios = await ctx.newPage()
await ios.evaluateOnNewDocument(() => { try { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-tour-auto', 'off'); sessionStorage.setItem('pm-notif-open-banner', '1') } catch {}; delete window.PushManager })
await ios.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')
await ios.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })
await ios.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
await ios.setCookie({ name: b.split('=')[0], value: b.split('=').slice(1).join('='), url: BASE })
await ios.goto(`${BASE}/notifications`, { waitUntil: 'networkidle0' }); await wait(500)
t = await ios.$eval('main', (e) => e.innerText)
check(t.includes('Add to Home Screen'), 'iPhone Safari: explains adding Pride Market to the Home Screen first')
await ios.screenshot({ path: 'p2-iphone-install.png' })

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
