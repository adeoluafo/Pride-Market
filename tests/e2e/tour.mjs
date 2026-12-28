// Guided tour: starts once after sign-in, spotlights the real buttons, fits small phones, replays from More/footer.
import { execSync } from 'node:child_process'
import puppeteer, { KnownDevices } from 'puppeteer-core'
import { CHROME, ROOT } from './config.mjs'
const BASE = 'http://localhost:5199', PW = 'purple lions run', ts = Date.now()
const BUYER = `e2e.tb.${ts}@example.edu`, SELLER = `e2e.ts.${ts}@example.edu`
const problems = []; const check = (ok, m) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${m}`); if (!ok) problems.push(m) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sql = (q) => execSync(`npx wrangler d1 execute lubusiness-db --local --command "${q}"`, { cwd: ROOT, stdio: 'pipe' })
// The dev server sometimes drops one connection after a database command; try once more.
const raw = (p, b, c) => fetch(`${BASE}/api/v1${p}`, { method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', ...(c ? { cookie: c } : {}) }, body: JSON.stringify(b) })
const post = (p, b, c) => raw(p, b, c).catch(() => raw(p, b, c))
const account = async (email, name, extra = {}) => { const s = await (await post('/auth/signup', { fullName: name, email, password: PW, acceptGuidelines: true, ...extra })).json(); await post('/auth/verify', { email, code: s.devCode }) }
const login = async (e) => (await post('/auth/login', { email: e, password: PW })).headers.get('set-cookie').split(';')[0]

await account(BUYER, 'Tia Buyer'); await account(SELLER, 'Sam Seller', { wantsToSell: true })
sql(`UPDATE users SET student_status='approved' WHERE email='${SELLER}'`)
const buyer = await login(BUYER), seller = await login(SELLER)

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
async function open(cookie, device) {
  const page = await (await browser.createBrowserContext()).newPage()
  // Skip the launch screen, but leave the tour switched on (this is the one suite that wants it).
  await page.evaluateOnNewDocument(() => { try { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-install-dismissed', String(Date.now())) } catch {} })
  if (typeof device === 'string') await page.emulate(KnownDevices[device])
  else await page.setViewport(device)
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
  page.on('pageerror', (e) => { console.log('  pageerror', e.message); problems.push('pageerror') })
  await page.setCookie({ name: cookie.split('=')[0], value: cookie.split('=').slice(1).join('='), url: BASE })
  return page
}
const tourOpen = (p) => p.$('dialog[aria-label="Guided tour"][open]').then(Boolean)
const title = (p) => p.$eval('#tour-title', (e) => e.textContent).catch(() => null)
const press = async (p, label) => {
  for (const b of await p.$$('dialog[open] button')) if ((await b.evaluate((e) => e.textContent.trim())) === label) return b.click()
  throw new Error(`no "${label}" button`)
}
/** Walk the whole tour, checking every tip is on screen and the spotlight sits on its button. */
async function walk(p, name, shots) {
  const seen = []
  for (let i = 0; i < 12; i++) {
    const t = await title(p)
    seen.push(t)
    const geo = await p.evaluate(() => {
      const card = document.querySelector('[aria-labelledby="tour-title"]').getBoundingClientRect()
      const ring = document.querySelector('[data-tour-spotlight]')?.getBoundingClientRect() ?? null
      return { card: [card.left, card.top, card.right, card.bottom], ring: ring && [ring.left, ring.top, ring.right, ring.bottom], vw: innerWidth, vh: innerHeight, focused: document.activeElement?.getAttribute('aria-labelledby') }
    })
    const [l, tp, r, b] = geo.card
    if (l < 0 || tp < 0 || r > geo.vw || b > geo.vh) check(false, `${name}: "${t}" tip goes off screen (${geo.card.map(Math.round)})`)
    if (geo.ring && !(b <= geo.ring[1] + 1 || tp >= geo.ring[3] - 1)) check(false, `${name}: "${t}" tip covers its button`)
    if (geo.focused !== 'tour-title') check(false, `${name}: "${t}" tip doesn't have keyboard focus`)
    if (shots && i < 3) await p.screenshot({ path: `${name}-${i}.png` })
    const btns = await p.$$eval('dialog[open] button', (bs) => bs.map((b) => b.textContent.trim()))
    const nextLabel = btns.find((x) => ['Show me', 'Next', 'Start exploring', 'Done'].includes(x))
    if (nextLabel === 'Start exploring' || nextLabel === 'Done') { seen.push(nextLabel); break }
    await press(p, nextLabel); await wait(120)
  }
  return seen
}

// ---- Phone, new shopper: starts by itself ----
const p = await open(buyer, 'iPhone 13 Pro')
await p.goto(BASE + '/', { waitUntil: 'networkidle0' }); await wait(1500)
check(await tourOpen(p), 'phone: the tour starts by itself the first time')
check(!(await p.$('.notif-banner')), 'the welcome notification banner waits while the tour is open')
const phoneSteps = await walk(p, 'phone', true)
console.log('   steps:', phoneSteps.join(' → '))
check(phoneSteps.join('|') === "Welcome to Pride Market|Explore|Sellers|Sell|Notifications|Your account|More|You're all set|Start exploring", 'phone shopper: welcome, 6 buttons, done')
await p.screenshot({ path: 'phone-last.png' })
await press(p, 'Start exploring'); await wait(400)
check(!(await tourOpen(p)) && new URL(p.url()).pathname === '/explore', '"Start exploring" closes the tour and opens Explore')
await p.goto(BASE + '/', { waitUntil: 'networkidle0' }); await wait(1800)
check(!(await tourOpen(p)), 'it does not start again once seen')

// Replay from More, Back, then Esc
await p.click('nav.fixed button[data-tour="more"]'); await wait(300)
for (const b of await p.$$('dialog[open] button')) if ((await b.evaluate((e) => e.textContent.trim())) === 'Take the tour') { await b.click(); break }
await wait(300)
check(await tourOpen(p) && (await title(p)) === 'Welcome to Pride Market', 'More → "Take the tour" replays it')
await press(p, 'Show me'); await wait(100); await press(p, 'Next'); await wait(100)
await press(p, 'Back'); await wait(100)
check((await title(p)) === 'Explore', 'Back goes to the previous tip')
await p.keyboard.press('ArrowRight'); await wait(100)
check((await title(p)) === 'Sellers', 'the right arrow key goes to the next tip')
await p.keyboard.press('Escape'); await wait(200)
check(!(await tourOpen(p)) && new URL(p.url()).pathname === '/', 'Esc closes it and you stay on the same page')

// Small phone: every tip fits
const se = await open(buyer, 'iPhone SE')
await se.goto(BASE + '/sellers', { waitUntil: 'networkidle0' }); await wait(1500)
check(await tourOpen(se), 'tour state is per device: a new device shows it once too')
const seSteps = await walk(se, 'se', false)
check(seSteps.at(-1) === 'Done', 'away from Home, the last button just says "Done" (you stay put)')

// ---- Computer, approved seller ----
const d = await open(seller, { width: 1280, height: 800 })
await d.goto(BASE + '/', { waitUntil: 'networkidle0' }); await wait(1500)
check(await tourOpen(d), 'computer: starts by itself')
const deskSteps = await walk(d, 'desktop', true)
console.log('   steps:', deskSteps.join(' → '))
check(deskSteps.join('|') === "Welcome to Pride Market|Explore|Sellers|Your dashboard|Notifications|Your account|You're all set|Start exploring", 'computer seller: dashboard tip, no More tip')
await press(d, 'Start exploring'); await wait(300)
await d.goto(BASE + '/', { waitUntil: 'networkidle0' })
const footerBtn = await d.$$('footer button')
let replayed = false
for (const b of footerBtn) if ((await b.evaluate((e) => e.textContent.trim())) === 'Take the tour') { await b.click(); replayed = true; break }
await wait(300)
check(replayed && (await tourOpen(d)), 'footer "Take the tour" replays it on a computer')
await d.screenshot({ path: 'desktop-replay.png' })

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
