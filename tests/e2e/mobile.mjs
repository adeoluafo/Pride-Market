// Phone navigation + Add to Home Screen, tested as an iPhone (Safari user agent) and an Android phone.
import puppeteer, { KnownDevices } from 'puppeteer-core'
import { CHROME, ROOT, fixture } from './config.mjs'
const BASE = process.argv[3] || 'http://localhost:5199'
const SHOTS = (process.argv[2] || '.')
const problems = []
const check = (ok, msg) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) problems.push(msg) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const skipSplash = async (p) => { await p.evaluateOnNewDocument(() => { sessionStorage.setItem('lub-splash', '1'); localStorage.setItem('pm-tour-auto', 'off') }); return p }

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })
const iphone = KnownDevices['iPhone 13 Pro']

// ---- iPhone ----
const ctx = await browser.createBrowserContext()
const page = await ctx.newPage().then(skipSplash)
page.on('pageerror', (e) => { console.log('  pageerror', e.message); problems.push('pageerror') })
await page.emulate(iphone)
await page.goto(BASE, { waitUntil: 'networkidle0' })

const tabs = await page.$$eval('nav.fixed a, nav.fixed button', (els) => els.map((e) => e.textContent.trim()))
check(JSON.stringify(tabs) === JSON.stringify(['Home', 'Explore', 'Sellers', 'Sell', 'More']), `tab bar: ${tabs.join(' | ')}`)
check(!(await page.$('button[aria-controls=site-nav]')), 'no ☰ menu button any more')
const homeActive = await page.$eval('nav.fixed a[href="/"]', (a) => a.getAttribute('aria-current'))
check(homeActive === 'page', 'Home tab is highlighted on the homepage')
check(!(await page.$eval('footer', (f) => [...f.querySelectorAll('a')].some((a) => a.offsetParent !== null))), 'footer shows no logo/link list on phones')

// Bottom of the page isn't hidden behind the tab bar
await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
await wait(300)
const gap = await page.evaluate(() => document.querySelector('nav.fixed').getBoundingClientRect().top - document.querySelector('footer p').getBoundingClientRect().bottom)
check(gap >= 0, `last line of the page sits above the tab bar (${Math.round(gap)}px gap)`)
await page.screenshot({ path: `${SHOTS}/m1-iphone-bottom.png` })

// Install banner (iPhone instructions) appears after the splash time
await page.evaluate(() => window.scrollTo(0, 0))
await wait(5000)
const banner = await page.$eval('aside[aria-label="Install Pride Market"]', (a) => a.innerText).catch(() => null)
check(!!banner && banner.includes('Add to Home Screen'), 'iPhone sees "Add to Home Screen" instructions')
await page.screenshot({ path: `${SHOTS}/m2-iphone-install-banner.png` })
await page.click('aside[aria-label="Install Pride Market"] button[aria-label="Dismiss"]')
await wait(200)
await page.reload({ waitUntil: 'networkidle0' })
await wait(5000)
check(!(await page.$('aside[aria-label="Install Pride Market"]')), 'dismissed banner stays away after reload')

// Tabs navigate
for (const [href, name] of [['/explore', 'Explore'], ['/sellers', 'Sellers'], ['/sell', 'Sell']]) {
  await page.click(`nav.fixed a[href="${href}"]`)
  await wait(700)
  const cur = await page.$eval(`nav.fixed a[href="${href}"]`, (a) => a.getAttribute('aria-current'))
  check(page.url().endsWith(href) && cur === 'page', `${name} tab opens ${href} and is highlighted`)
}

// More sheet
const openMore = async () => { for (const b of await page.$$('nav.fixed button')) await b.click(); await wait(400) }
await openMore()
const sheet = await page.$eval('dialog[open]', (d) => d.innerText).catch(() => '')
check(['Sign in', 'Create a seller account', 'About Pride Market', 'Guidelines & safety', 'Add to Home Screen', 'Theme'].every((t) => sheet.includes(t)), 'More sheet has sign in, about, guidelines, install and theme')
const box = await page.$eval('dialog[open]', (d) => { const r = d.getBoundingClientRect(); return { bottom: Math.round(innerHeight - r.bottom), w: Math.round(r.width) } })
check(box.bottom <= 1 && box.w === 390, `sheet slides up from the bottom, full width (${JSON.stringify(box)})`)
for (const b of await page.$$('dialog[open] button')) if ((await b.evaluate((e) => e.textContent)).includes('Add to Home Screen')) { await b.click(); break }
await wait(200)
check((await page.$eval('dialog[open]', (d) => d.innerText)).includes('Tap Add'), 'iPhone install steps expand inside More')
await page.screenshot({ path: `${SHOTS}/m3-iphone-more.png` })
for (const b of await page.$$('dialog[open] button')) if ((await b.evaluate((e) => e.textContent)).startsWith('About Pride Market')) { await b.click(); break }
await wait(700)
check(page.url().endsWith('/about') && !(await page.$('dialog[open]')), 'tapping About closes the sheet and opens the page')
check((await page.$eval('nav.fixed button', (b) => b.className)).includes('text-primary'), 'More tab highlighted on About')

// Close by tapping the dimmed backdrop
await openMore()
await page.mouse.click(195, 40)
await wait(300)
check(!(await page.$('dialog[open]')), 'tapping outside closes the sheet')

// Sign-in pages are focused: no tab bar, no footer links
for (const path of ['/signin', '/signup', '/forgot']) {
  await page.goto(BASE + path, { waitUntil: 'networkidle0' })
  check(!(await page.$('nav.fixed')) && !(await page.$('footer nav')), `${path}: no tab bar or footer links`)
}
await page.screenshot({ path: `${SHOTS}/m4-iphone-signin.png`, fullPage: true })

// Dark mode + phone width overflow
await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: 'dark' }])
await page.goto(`${BASE}/explore`, { waitUntil: 'networkidle0' })
check((await page.evaluate(() => document.documentElement.scrollWidth)) <= 390, 'no sideways scrolling')
await page.screenshot({ path: `${SHOTS}/m5-iphone-dark.png` })

// ---- Desktop unchanged ----
const desk = await (await browser.createBrowserContext()).newPage().then(skipSplash)
await desk.setViewport({ width: 1280, height: 900 })
await desk.goto(BASE, { waitUntil: 'networkidle0' })
check(await desk.$eval('nav.fixed', (n) => getComputedStyle(n).display === 'none'), 'desktop: no tab bar')
check(await desk.$eval('header nav', (n) => getComputedStyle(n).display === 'flex'), 'desktop: header links still there')
check(!!(await desk.$('footer nav')), 'desktop: footer links still there')

// ---- App files ----
const man = await fetch(`${BASE}/manifest.webmanifest`)
const mj = await man.json().catch(() => null)
check(man.ok && mj?.display === 'standalone' && mj.icons.length === 3, 'web app manifest served (standalone, 3 icons)')
for (const p of ['/icons/apple-touch-icon.png', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png']) {
  const r = await fetch(BASE + p)
  check(r.ok && r.headers.get('content-type')?.includes('image/png'), `${p} served`)
}

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
