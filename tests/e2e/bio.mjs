import { execSync } from 'node:child_process'
import puppeteer, { KnownDevices } from 'puppeteer-core'
import { CHROME, ROOT, fixture } from './config.mjs'
const BASE = 'http://localhost:5199', PW = 'purple lions run', e = `e2e.bio.${Date.now()}@example.edu`
const post = (p, b, c) => fetch(`${BASE}/api/v1${p}`, { method: 'POST', headers: { origin: BASE, 'content-type': 'application/json', ...(c ? { cookie: c } : {}) }, body: JSON.stringify(b) })
const s = await (await post('/auth/signup', { fullName: 'Rae Seller', email: e, password: PW, acceptGuidelines: true, wantsToSell: true })).json()
await post('/auth/verify', { email: e, code: s.devCode })
execSync(`npx wrangler d1 execute lubusiness-db --local --command "UPDATE users SET student_status='approved' WHERE email='${e}'"`, { cwd: ROOT, stdio: 'pipe' })
const c = (await post('/auth/login', { email: e, password: PW })).headers.get('set-cookie').split(';')[0]
const long = Array.from({ length: 26 }, (_, i) => `word${i}`).join(' ')
const api = await post('/businesses', { name: 'Rae Lashes', bio: long, contactType: 'instagram', contactValue: 'https://instagram.com/raelashes' }, c)
console.log('server refuses 26 words:', api.status, (await api.json()).error?.message)
const b = await puppeteer.launch({ executablePath: CHROME, headless: true })
const p = await (await b.createBrowserContext()).newPage()
await p.evaluateOnNewDocument(() => { try { sessionStorage.setItem('lub-splash', '1'); sessionStorage.setItem('pm-notif-open-banner', '1'); localStorage.setItem('pm-install-dismissed', String(Date.now())) } catch {} })
await p.emulate(KnownDevices['iPhone 13 Pro']); await p.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
await p.setCookie({ name: c.split('=')[0], value: c.split('=').slice(1).join('='), url: BASE })
await p.goto(BASE + '/dashboard/storefront', { waitUntil: 'networkidle0' })
await p.type('input[autocomplete="organization"], main input[type=text]', 'Rae Lashes')
await p.type('textarea', long)
const counter = await p.$$eval('main span[aria-hidden="true"]', (els) => els.map((x) => x.textContent).find((t) => /words/.test(t)))
console.log('counter:', counter)
await p.evaluate(() => document.querySelector('textarea').scrollIntoView({ block: 'center' }))
await p.screenshot({ path: 'shots5/bio-over.png' })
await p.click('button[type=submit]'); await new Promise((r) => setTimeout(r, 800))
console.log('error shown:', await p.$eval('main', (x) => x.innerText.includes('25 words or fewer (it has 26)')))
await b.close()
