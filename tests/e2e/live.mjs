// Read-only smoke test of the live site (creates nothing).
import puppeteer from 'puppeteer-core'
import { CHROME, ROOT, fixture } from './config.mjs'
const BASE = 'https://lubusiness.adeoluafolabi7.workers.dev'
const SHOTS = (process.argv[2] || '.')
const problems = []
const check = (ok, msg) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) problems.push(msg) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
const page = await browser.newPage()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${new URL(r.url()).pathname}`))
await page.setViewport({ width: 1280, height: 900 })

await page.goto(BASE, { waitUntil: 'domcontentloaded' })
check(await page.$eval('#splash', (s) => getComputedStyle(s).display !== 'none').catch(() => false), 'splash screen shows on first visit')
await page.screenshot({ path: `${SHOTS}/live-1-splash.png` })
await page.waitForFunction(() => !document.getElementById('splash'), { timeout: 8000 })
await page.waitForSelector('header')
await wait(1000)
check((await page.$$eval('main nav a', (as) => as.map((a) => a.textContent))).includes('Beauty'), 'homepage loads categories from the live database')
await page.screenshot({ path: `${SHOTS}/live-2-home.png`, fullPage: true })

for (const path of ['/explore', '/sellers', '/about', '/guidelines', '/sell', '/signin', '/signup', '/forgot', '/dashboard', '/b/does-not-exist']) {
  await page.goto(BASE + path, { waitUntil: 'networkidle0' })
  await wait(300)
  const h1 = await page.$eval('main h1, main h2', (h) => h.textContent).catch(() => '(none)')
  check(h1 !== '(none)', `${path} renders ("${h1.trim().slice(0, 40)}")`)
}
await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle0' })
await page.screenshot({ path: `${SHOTS}/live-3-signup.png` })
check(!(await page.$('main code')), 'no "local development" code box on the live site')

// Security basics
const api = await fetch(`${BASE}/api/v1/categories`)
check(api.headers.get('x-content-type-options') === 'nosniff', 'API sends nosniff header')
const cross = await fetch(`${BASE}/api/v1/auth/login`, { method: 'POST', headers: { origin: 'https://evil.example', 'content-type': 'application/json' }, body: '{}' })
check(cross.status === 403, `cross-site requests blocked (${cross.status})`)
const img = await fetch(`${BASE}/api/v1/images/img_nope`)
check(img.status === 404, 'photo route works (unknown photo is 404)')
const dash = await fetch(`${BASE}/api/v1/me/listings`)
check(dash.status === 401, `seller API requires sign-in (${dash.status})`)
const httpApi = await fetch(`${BASE.replace('https:', 'http:')}/api/v1/categories`, { redirect: 'manual' })
check(httpApi.status === 308 && httpApi.headers.get('location')?.startsWith('https://'), `http:// API requests redirect to https (${httpApi.status})`)
check(api.headers.get('strict-transport-security')?.includes('max-age'), 'API tells browsers to stick to https (HSTS)')
const p2 = await browser.newPage()
await p2.goto(`${BASE.replace('https:', 'http:')}/about`, { waitUntil: 'domcontentloaded' })
await wait(1500)
check(p2.url().startsWith('https://') && p2.url().endsWith('/about'), `opening an http:// page lands on https:// (${p2.url()})`)
await p2.close()

check(errors.length === 0, `no browser errors${errors.length ? ': ' + errors.slice(0, 3).join(' | ') : ''}`)

await page.setViewport({ width: 390, height: 844 })
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
await page.goto(BASE, { waitUntil: 'networkidle0' })
await wait(500)
await page.screenshot({ path: `${SHOTS}/live-4-phone-dark.png` })

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
