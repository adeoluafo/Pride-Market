// End-to-end after the Tailwind migration. Selectors use text/roles, not CSS class names.
import { execSync } from 'node:child_process'
import puppeteer from 'puppeteer-core'
// Tests skip the once-per-visit splash screen (it has its own test in splash.mjs).
import { CHROME, ROOT, fixture } from './config.mjs'
const skipSplash = async (p) => { await p.evaluateOnNewDocument(() => { sessionStorage.setItem("lub-splash", "1"); localStorage.setItem("pm-tour-auto", "off") }); return p }

const BASE = 'http://localhost:5199'
const SHOTS = (process.argv[2] || '.')
const PROJECT = ROOT
const ts = Date.now()
const ADMIN = `e2e.admin.${ts}@example.edu`
const SELLER = `e2e.seller.${ts}@example.edu`
const OTHER = `e2e.other.${ts}@example.edu`
const PW = 'purple lions run'
const problems = []
const check = (ok, msg) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) problems.push(msg) }

const api = async (path, body) => {
  const r = await fetch(`${BASE}/api/v1${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json', origin: BASE }, body: JSON.stringify(body),
  })
  return r.json()
}
async function createVerified(email, name) {
  const s = await api('/auth/signup', { fullName: name, email, password: PW, acceptGuidelines: true })
  await api('/auth/verify', { email, code: s.devCode })
}
const sql = (q) => execSync(`npx wrangler d1 execute lubusiness-db --local --command "${q}"`, { cwd: PROJECT, stdio: 'pipe' })

await createVerified(ADMIN, 'E2E Admin')
await createVerified(SELLER, 'E2E Seller')
await createVerified(OTHER, 'E2E Other')
sql(`UPDATE users SET role='admin' WHERE email='${ADMIN}'`)

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
async function newSession(label) {
  const ctx = await browser.createBrowserContext()
  const page = await ctx.newPage().then(skipSplash)
  await page.setViewport({ width: 1280, height: 900 })
  page.on('pageerror', (e) => { console.log(`  [${label} pageerror]`, e.message); problems.push(`${label} pageerror`) })
  page.on('console', (m) => m.type() === 'error' && console.log(`  [${label} console.error]`, m.text()))
  return page
}
const shot = async (page, name) => {
  await wait(700)
  if (SHOTS) await page.screenshot({ path: `${SHOTS}\\${name}.png`, fullPage: true })
  const w = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth])
  check(w[0] <= w[1], `${name}: no horizontal overflow (${w[0]} <= ${w[1]})`)
}
async function typeLabel(page, label, value, { clear = true } = {}) {
  const id = await page.$$eval('label', (ls, l) => ls.find((x) => x.textContent.trim().startsWith(l) && x.htmlFor)?.htmlFor, label)
  if (!id) throw new Error(`No field labelled ${label}`)
  if (clear) { await page.$eval(`[id="${id}"]`, (el) => { el.focus(); el.select?.() }); await page.keyboard.press('Backspace') }
  await page.type(`[id="${id}"]`, value)
}
async function selectLabel(page, label, value) {
  const id = await page.$$eval('label', (ls, l) => ls.find((x) => x.textContent.trim().startsWith(l))?.htmlFor, label)
  await page.select(`[id="${id}"]`, value)
}
async function clickText(page, selector, txt) {
  for (const h of await page.$$(selector)) {
    if ((await h.evaluate((el) => el.textContent.trim())).startsWith(txt)) { await h.click(); return }
  }
  throw new Error(`No ${selector} with text ${txt}`)
}
const errorText = (page) => page.$eval('main p.text-destructive, dialog[open] p.text-destructive', (e) => e.textContent).catch(() => 'NONE')
async function signIn(page, email) {
  await page.goto(`${BASE}/signin`, { waitUntil: 'networkidle0' })
  await typeLabel(page, 'University email', email)
  await typeLabel(page, 'Password', PW)
  await page.click('button[type=submit]')
  await wait(1200)
}

// Styles actually applied?
const visitor = await newSession('visitor')
await visitor.goto(BASE, { waitUntil: 'networkidle0' })
const styles = await visitor.evaluate(() => {
  const g = (el, p) => el && getComputedStyle(el)[p]
  const search = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Search')
  return {
    header: g(document.querySelector('header'), 'backgroundColor'),
    button: g(search, 'backgroundColor'),
    buttonH: g(search, 'height'),
    h1: g(document.querySelector('h1'), 'color'),
    body: g(document.documentElement, 'backgroundColor'),
  }
})
console.log('   styles', styles)
check(styles.header === 'rgb(14, 33, 71)', 'header is Lincoln navy')
check(styles.button === 'rgb(26, 75, 150)', 'primary button is Lincoln blue')
const cta = await visitor.$eval('header nav a[href="/signup"]', (a) => getComputedStyle(a).backgroundColor)
check(cta === 'rgb(244, 123, 32)', `Start selling is Lincoln orange (${cta})`)
check(parseFloat(styles.buttonH) >= 44, 'button is at least 44px tall')
await shot(visitor, 't01-home')
await visitor.goto(`${BASE}/explore`, { waitUntil: 'networkidle0' }); await shot(visitor, 't02-explore')
await visitor.goto(`${BASE}/sellers`, { waitUntil: 'networkidle0' }); await shot(visitor, 't03-sellers')
await visitor.goto(`${BASE}/sell`, { waitUntil: 'networkidle0' }); await shot(visitor, 't04-sell')
await visitor.goto(`${BASE}/signup`, { waitUntil: 'networkidle0' })
await visitor.click('button[type=submit]'); await wait(300)
check((await errorText(visitor)) !== 'NONE', 'sign-up shows field errors')
await shot(visitor, 't05-signup-errors')

// Admin approve + reject
const admin = await newSession('admin')
await signIn(admin, ADMIN)
await admin.goto(`${BASE}/admin`, { waitUntil: 'networkidle0' })
await shot(admin, 't06-admin')
const clickRowButton = async (email, txt) => {
  for (const li of await admin.$$('main li')) {
    if ((await li.evaluate((e) => e.innerText)).includes(email)) {
      for (const b of await li.$$('button')) if ((await b.evaluate((e) => e.textContent)).startsWith(txt)) return b.click()
    }
  }
  throw new Error(`row button ${txt} for ${email}`)
}
await clickRowButton(SELLER, 'Approve'); await wait(900)
check((await admin.$eval('main', (m) => m.innerText)).includes('approved. They'), 'approve shows confirmation')
await clickRowButton(OTHER, 'Reject'); await wait(400)
await clickText(admin, 'dialog[open] button', 'Reject'); await wait(300)
check((await errorText(admin)).includes('reason'), 'reject without reason shows error')
await typeLabel(admin, 'Reason', 'Test account')
await shot(admin, 't07-reject-dialog')
await clickText(admin, 'dialog[open] button', 'Reject'); await wait(900)
check(!(await admin.$('dialog[open]')), 'dialog closes after reject')

// Seller storefront + listings
const seller = await newSession('seller')
await signIn(seller, SELLER)
await seller.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle0' })
await shot(seller, 't08-dashboard-empty')
await clickText(seller, 'a', 'Create your storefront'); await wait(800)
await clickText(seller, 'button[type=submit]', 'Create storefront'); await wait(300)
check((await errorText(seller)) !== 'NONE', 'storefront validation error shown')
await typeLabel(seller, 'Business name', 'E2E Braids & Beauty')
await typeLabel(seller, 'Short bio', 'Knotless braids and twists near campus.')
await typeLabel(seller, 'Instagram profile link', 'https://instagram.com/e2e_braids')
await clickText(seller, 'button[type=submit]', 'Create storefront')
await shot(seller, 't09-dashboard-storefront')

await clickText(seller, 'a', '+ Add listing'); await wait(800)
await typeLabel(seller, 'Title', 'Knotless braids (medium)')
await clickText(seller, 'main fieldset label', 'Service')
const selected = await seller.$eval('input[type=radio][value=service]', (i) => i.checked)
check(selected, 'type card selects radio')
await selectLabel(seller, 'Category', 'beauty')
await typeLabel(seller, 'Description', 'short')
await selectLabel(seller, 'Pricing', 'starting_at')
await typeLabel(seller, 'Starting price', '45')
await clickText(seller, 'button[type=submit]', 'Publish listing'); await wait(300)
check((await errorText(seller)).includes('20'), 'short description blocks publishing')
await shot(seller, 't10-editor-validation')
await clickText(seller, 'button', 'Save draft')
await shot(seller, 't11-after-draft')
await clickText(seller, 'td a', 'Edit'); await wait(900)
await typeLabel(seller, 'Description', 'Medium knotless braids, mid-back length. Hair included.')
await clickText(seller, 'button[type=submit]', 'Publish listing')
await shot(seller, 't12-after-publish')
const listingId = await seller.$eval('td a[href^="/listings/"]', (a) => a.getAttribute('href').split('/')[2])

await clickText(seller, 'a', '+ Add listing'); await wait(800)
await clickText(seller, 'main fieldset label', 'Event')
await shot(seller, 't13-editor-event')

await visitor.goto(`${BASE}/listings/${listingId}`, { waitUntil: 'networkidle0' })
await shot(visitor, 't14-listing')
await clickText(visitor, 'button', 'Report listing'); await wait(400)
check(!!(await visitor.$('dialog[open]')), 'report dialog opens')
await shot(visitor, 't15-report-dialog')
await visitor.keyboard.press('Escape')

await seller.goto(`${BASE}/dashboard`, { waitUntil: 'networkidle0' })
await clickText(seller, 'td button', 'Archive'); await wait(400)
await shot(seller, 't16-archive-confirm')
await clickText(seller, 'dialog[open] button', 'Archive listing'); await wait(900)
check((await seller.$eval('main', (m) => m.innerText)).includes('archived.'), 'archive confirmed')

// Mobile
for (const [p, path, name] of [[visitor, '/', 'm1-home'], [visitor, '/explore', 'm2-explore'], [visitor, `/listings/${listingId}`, 'm3-listing'], [seller, '/dashboard', 'm4-dashboard'], [seller, '/dashboard/listings/new', 'm5-editor'], [admin, '/admin', 'm6-admin']]) {
  await p.setViewport({ width: 390, height: 844 })
  await p.goto(BASE + path, { waitUntil: 'networkidle0' })
  await shot(p, name)
}
await visitor.goto(BASE, { waitUntil: 'networkidle0' })
const tabBar = await visitor.$eval('nav.fixed', (n) => getComputedStyle(n).display)
check(tabBar === 'flex', `phone tab bar shows (${tabBar})`)
await shot(visitor, 'm7-tab-bar')
await visitor.goto(`${BASE}/explore`, { waitUntil: 'networkidle0' })
await clickText(visitor, 'button', 'Filters'); await wait(200)
check(await visitor.$eval('#filters', (n) => getComputedStyle(n).display !== 'none'), 'mobile filters open')

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
