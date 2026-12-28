// Password reset: UI flow + security checks.
import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
import { CHROME, ROOT, fixture } from './config.mjs'
const skipSplash = async (p) => { await p.evaluateOnNewDocument(() => { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-tour-auto', 'off') }); return p }

const BASE = 'http://localhost:5199'
const SHOTS = (process.argv[2] || '.')
const SERVER_LOG = process.env.SERVER_LOG
const PROJECT = ROOT
const OLD_PW = 'purple lions run'
const NEW_PW = 'orange lions roar'
const ts = Date.now()
const SELLER = `e2e.reset.${ts}@example.edu`
const UNVERIFIED = `e2e.reset2.${ts}@example.edu`
const problems = []
const check = (ok, msg) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) problems.push(msg) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sql = (q) => execSync(`npx wrangler d1 execute lubusiness-db --local --command "${q}"`, { cwd: PROJECT, stdio: 'pipe' })
const api = (path, body, cookie) =>
  fetch(`${BASE}/api/v1${path}`, { method: body ? 'POST' : 'GET', headers: { origin: BASE, ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) }, body: body ? JSON.stringify(body) : undefined })

sql(`DELETE FROM auth_failures WHERE key LIKE 'reset-ip:%'`)

// A verified seller, signed in on an "old device"
const s = await (await api('/auth/signup', { fullName: 'Reset Tester', email: SELLER, password: OLD_PW, acceptGuidelines: true })).json()
const verified = await api('/auth/verify', { email: SELLER, code: s.devCode })
const oldDevice = verified.headers.get('set-cookie').split(';')[0]
check(!!(await (await api('/auth/me', null, oldDevice)).json()).user, 'old device is signed in to start with')

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
const page = await (await browser.createBrowserContext()).newPage().then(skipSplash)
page.on('pageerror', (e) => { console.log('  pageerror', e.message); problems.push('pageerror') })
await page.setViewport({ width: 1280, height: 900 })
const byLabel = (l) => page.$$eval('label', (ls, l) => ls.find((x) => x.textContent.trim().startsWith(l) && x.htmlFor)?.htmlFor, l)
const fill = async (label, value) => { const id = await byLabel(label); await page.$eval(`[id="${id}"]`, (e) => { e.focus(); e.select() }); await page.keyboard.press('Backspace'); await page.type(`[id="${id}"]`, value) }
const errText = () => page.$$eval('main p.text-destructive', (ps) => ps.map((p) => p.textContent).join(' | '))
const submit = async () => { for (const b of await page.$$('button[type=submit]')) await b.click() }

// 1. From sign in -> forgot (email carried over)
await page.goto(`${BASE}/signin`, { waitUntil: 'networkidle0' })
await page.type('input[type=email]', SELLER)
for (const a of await page.$$('main a')) if ((await a.evaluate((e) => e.textContent)).includes('Forgot your password')) { await a.click(); break }
await wait(600)
check(page.url().startsWith(`${BASE}/forgot`), `"Forgot your password?" opens the reset page (${page.url().replace(BASE, '')})`)
check((await page.$eval('input[type=email]', (i) => i.value)) === SELLER, 'email is carried over from sign in')
if (SHOTS) await page.screenshot({ path: `${SHOTS}/r1-forgot.png`, fullPage: true })
await submit()
await wait(1200)
check(page.url().startsWith(`${BASE}/reset?email=`), 'goes to the "choose a new password" step')
const dev = await page.$eval('main code', (c) => c.textContent).catch(() => null)
check(/^\d{6}$/.test(dev ?? ''), `dev mode shows the reset code (${dev})`)

// 2. Validation and wrong code
await fill('Reset code', '000000')
await fill('New password', 'short')
await submit()
await wait(300)
check((await errText()).includes('at least 10'), 'short password rejected before sending')
await fill('New password', NEW_PW)
await submit()
await wait(900)
check((await errText()).includes('not correct'), `wrong code rejected: "${await errText()}"`)
if (SHOTS) await page.screenshot({ path: `${SHOTS}/r2-wrong-code.png`, fullPage: true })

// 3. Correct code -> signed in, notice shown
await fill('Reset code', dev)
await submit()
await wait(1500)
check(page.url().endsWith('/account?reset=1'), `lands on account page (${page.url().replace(BASE, '')})`)
check((await page.$eval('main', (m) => m.innerText)).includes('Password changed.'), 'shows "Password changed" notice')
if (SHOTS) await page.screenshot({ path: `${SHOTS}/r3-account.png`, fullPage: true })

// 4. Security effects
check(!(await (await api('/auth/me', null, oldDevice)).json()).user, 'old device was signed out')
check((await api('/auth/login', { email: SELLER, password: OLD_PW })).status === 401, 'old password no longer works')
check((await api('/auth/login', { email: SELLER, password: NEW_PW })).status === 200, 'new password works')
const reuse = await api('/auth/reset', { email: SELLER, code: dev, password: 'another good password' })
check(reuse.status === 422, `a used code can't be used again (${reuse.status})`)

// 5. Unknown email gets the same answer
const known = await api('/auth/forgot', { email: SELLER })
const unknown = await api('/auth/forgot', { email: `nobody.${ts}@example.edu` })
const ub = await unknown.json()
check(unknown.status === 202 && known.status === 202 && ub.ok === true && !ub.devCode, 'unknown email: same 202 "ok" answer (no hint the account is missing)')
const ur = await api('/auth/reset', { email: `nobody.${ts}@example.edu`, code: '123456', password: NEW_PW })
check(ur.status === 422 && (await ur.json()).error.field === 'code', 'reset for unknown email fails like a wrong code')

// 6. Guessing is limited: 5 wrong tries kill the code
sql(`DELETE FROM email_verifications WHERE purpose='reset' AND user_id=(SELECT id FROM users WHERE email='${SELLER}')`)
const fresh = (await (await api('/auth/forgot', { email: SELLER })).json()).devCode
const wrongCode = fresh === '111111' ? '222222' : '111111'
for (let i = 0; i < 5; i++) await api('/auth/reset', { email: SELLER, code: wrongCode, password: NEW_PW })
const after5 = await (await api('/auth/reset', { email: SELLER, code: fresh, password: NEW_PW })).json()
check(/expired|too many/i.test(after5.error.message), `after 5 wrong guesses even the right code is refused: "${after5.error.message}"`)
sql(`DELETE FROM auth_failures WHERE key LIKE 'email:%@example.edu'`)

// 7. A reset code doesn't cancel an email-verification code
const u = await (await api('/auth/signup', { fullName: 'Unverified Tester', email: UNVERIFIED, password: OLD_PW, acceptGuidelines: true })).json()
await api('/auth/forgot', { email: UNVERIFIED })
const v = await api('/auth/verify', { email: UNVERIFIED, code: u.devCode })
check(v.status === 200, `verification code still works after requesting a reset (${v.status})`)

// 8. Too many requests from one device
let limited = 0
for (let i = 0; i < 12; i++) if ((await api('/auth/forgot', { email: `spray${i}.${ts}@example.edu` })).status === 429) limited++
check(limited > 0, `one device can't spray reset emails (${limited} of 12 blocked)`)
sql(`DELETE FROM auth_failures WHERE key LIKE 'reset-ip:%'`)

// 9. "Password changed" email is sent (logged by the dev server instead of emailed)
await wait(500)
if (SERVER_LOG) {
  const log = readFileSync(SERVER_LOG, 'utf8')
  check(log.includes('Your Pride Market password was changed') && log.includes(SELLER), '"your password was changed" email sent to the owner')
  check(log.includes('is your Pride Market password reset code'), 'reset code email sent')
} else console.log('   SKIP emails (set SERVER_LOG to the dev server log to check them)')

// 10. Phone + dark
const m = await (await browser.createBrowserContext()).newPage().then(skipSplash)
await m.setViewport({ width: 390, height: 844 })
await m.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
await m.goto(`${BASE}/reset?email=${encodeURIComponent(SELLER)}`, { waitUntil: 'networkidle0' })
check((await m.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'phone layout fits')
if (SHOTS) await m.screenshot({ path: `${SHOTS}/r4-mobile-dark.png`, fullPage: true })

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
