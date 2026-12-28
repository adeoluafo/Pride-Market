// Storefront extra links: seller adds them, visitors see and use them, taps are counted.
import { execSync } from 'node:child_process'
import puppeteer from 'puppeteer-core'
// Tests skip the once-per-visit splash screen (it has its own test in splash.mjs).
import { CHROME, ROOT, fixture } from './config.mjs'
const skipSplash = async (p) => { await p.evaluateOnNewDocument(() => { sessionStorage.setItem("lub-splash", "1"); localStorage.setItem("pm-tour-auto", "off") }); return p }

const BASE = 'http://localhost:5199'
const SHOTS = (process.argv[2] || '.')
const PROJECT = ROOT
const PW = 'purple lions run'
const SELLER = `e2e.links.${Date.now()}@example.edu`
const problems = []
const check = (ok, msg) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) problems.push(msg) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const api = (path, { method = 'GET', body, cookie } = {}) =>
  fetch(`${BASE}/api/v1${path}`, {
    method,
    redirect: 'manual',
    headers: { origin: BASE, ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  })

const s = await (await api('/auth/signup', { method: 'POST', body: { fullName: 'Links Tester', email: SELLER, password: PW, acceptGuidelines: true } })).json()
await api('/auth/verify', { method: 'POST', body: { email: SELLER, code: s.devCode } })
execSync(`npx wrangler d1 execute lubusiness-db --local --command "UPDATE users SET student_status='approved' WHERE email='${SELLER}'"`, { cwd: PROJECT, stdio: 'pipe' })
const cookie = (await api('/auth/login', { method: 'POST', body: { email: SELLER, password: PW } })).headers.get('set-cookie').split(';')[0]
await api('/businesses', { method: 'POST', cookie, body: { name: 'Coil & Crown Links', bio: 'Braids and twists.', contactType: 'instagram', contactValue: 'https://instagram.com/coilcrown' } })
const created = await (await api('/listings', { method: 'POST', cookie, body: { title: 'Knotless braids (links test)', type: 'service', categorySlug: 'beauty', description: 'Medium knotless braids, about five hours, hair included.', priceMode: 'starting_at', price: '45', priceMax: '', availability: 'available', fulfillmentNotes: '', eventStartsAt: '', eventVenue: '', eventRsvpUrl: '', publish: true } })).json()
const listingId = created.listing.id

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
const page = await (await browser.createBrowserContext()).newPage().then(skipSplash)
page.on('pageerror', (e) => { console.log('  pageerror', e.message); problems.push('pageerror') })
await page.setViewport({ width: 1280, height: 900 })
await page.setCookie({ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE })

// ---- Seller adds links in the storefront form ----
await page.goto(`${BASE}/dashboard/storefront`, { waitUntil: 'networkidle0' })
const clickText = async (sel, txt) => { for (const b of await page.$$(sel)) if ((await b.evaluate((e) => e.textContent.trim())).startsWith(txt)) return b.click(); throw new Error(`no ${sel} ${txt}`) }
const byLabel = (label) => page.$$eval('label', (ls, l) => ls.find((x) => x.textContent.trim() === l)?.htmlFor, label)
for (let i = 0; i < 3; i++) await clickText('button', '+ Add a link')
await page.type(`[id="${await byLabel('Link 1 address')}"]`, 'https://www.tiktok.com/@coilcrown')
await page.type(`[id="${await byLabel('Link 2 name')}"]`, 'Book an appointment')
await page.type(`[id="${await byLabel('Link 2 address')}"]`, 'http://calendly.com/coilcrown') // http: should be rejected
await page.type(`[id="${await byLabel('Link 3 address')}"]`, 'https://linktr.ee/coilcrown')
await clickText('button[type=submit]', 'Save changes')
await wait(500)
const rowErr = await page.$eval('[aria-invalid="true"]', (i) => ({ id: i.id, msg: document.getElementById(i.getAttribute('aria-describedby'))?.textContent }))
check(rowErr.msg?.includes('https://'), `http:// link rejected on its row: "${rowErr.msg}"`)
check(rowErr.id === (await byLabel('Link 2 address')), 'focus moved to the bad link')
if (SHOTS) await page.screenshot({ path: `${SHOTS}\\l1-form-error.png`, fullPage: true })

const bad = await byLabel('Link 2 address')
await page.$eval(`[id="${bad}"]`, (el) => { el.focus(); el.select() })
await page.keyboard.press('Backspace')
await page.type(`[id="${bad}"]`, 'https://calendly.com/coilcrown')
await clickText('button[type=submit]', 'Save changes')
await wait(1200)
check((await page.$eval('main', (m) => m.innerText)).includes('Storefront saved.'), 'storefront saved')
const names = await page.$$eval('main fieldset ol input:not([type=url])', (is) => is.map((i) => i.value))
check(JSON.stringify(names) === JSON.stringify(['TikTok', 'Book an appointment', 'Linktree']), `blank names filled in: ${JSON.stringify(names)}`)
if (SHOTS) await page.screenshot({ path: `${SHOTS}\\l2-form-saved.png`, fullPage: true })

// ---- Visitor sees them ----
const visitor = await (await browser.createBrowserContext()).newPage().then(skipSplash)
await visitor.setViewport({ width: 1280, height: 900 })
await visitor.goto(`${BASE}/listings/${listingId}`, { waitUntil: 'networkidle0' })
const listed = await visitor.$$eval('section[aria-label^="More from"] a', (as) => as.map((a) => ({ text: a.innerText.replace(/\s+/g, ' '), href: a.getAttribute('href'), target: a.target, rel: a.rel })))
check(listed.length === 3 && listed[0].text.includes('TikTok') && listed[0].text.includes('tiktok.com'), `listing shows 3 links with destinations: ${JSON.stringify(listed.map((l) => l.text))}`)
check(listed.every((l) => l.href.startsWith(`/api/v1/listings/${listingId}/links/`) && l.target === '_blank' && l.rel.includes('noopener')), 'listing links go through the counted redirect, open safely in a new tab')
if (SHOTS) await visitor.screenshot({ path: `${SHOTS}\\l3-listing.png`, fullPage: true })

const before = (await (await api('/me/listings', { cookie })).json()).stats.contactClicks
const r = await api(listed[1].href.replace('/api/v1', ''))
check(r.status === 302 && r.headers.get('location') === 'https://calendly.com/coilcrown', `redirect goes to the seller's link (${r.status} ${r.headers.get('location')})`)
await wait(800)
const after = (await (await api('/me/listings', { cookie })).json()).stats.contactClicks
check(after === before + 1, `tap counted as a contact click (${before} -> ${after})`)

const fake = await api(`/listings/${listingId}/links/lnk_nope`)
check(fake.status === 404, 'unknown link id is 404')

const slug = (await (await api('/me/business', { cookie })).json()).business.slug
await visitor.goto(`${BASE}/b/${slug}`, { waitUntil: 'networkidle0' })
const sf = await visitor.$$eval('section[aria-label="Find us online"] a', (as) => as.map((a) => a.getAttribute('href')))
check(sf.length === 3 && sf[0] === 'https://www.tiktok.com/@coilcrown', `storefront shows links: ${JSON.stringify(sf)}`)
if (SHOTS) await visitor.screenshot({ path: `${SHOTS}\\l4-storefront.png`, fullPage: true })

// Hidden listing: link redirect stops working
await api(`/listings/${listingId}`, { method: 'PATCH', cookie, body: { status: 'draft' } })
const hidden = await api(listed[0].href.replace('/api/v1', ''))
check(hidden.status === 404, `link of an unpublished listing is 404 (${hidden.status})`)

// Server-side validation can't be bypassed
const evil = await api(`/businesses/${(await (await api('/me/business', { cookie })).json()).business.id}`, { method: 'PATCH', cookie, body: { name: 'Coil & Crown Links', bio: '', contactType: 'instagram', contactValue: 'https://instagram.com/coilcrown', links: [{ label: 'x', url: 'javascript:alert(1)' }] } })
check(evil.status === 422 && (await evil.json()).error.field === 'links.0', 'server rejects javascript: link')

// Phone + dark mode look
await page.setViewport({ width: 390, height: 844 })
await page.evaluate(() => localStorage.setItem('lub-theme', 'dark'))
await page.goto(`${BASE}/dashboard/storefront`, { waitUntil: 'networkidle0' })
check((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'phone form fits')
if (SHOTS) await page.screenshot({ path: `${SHOTS}\\l5-mobile-dark-form.png`, fullPage: true })

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
