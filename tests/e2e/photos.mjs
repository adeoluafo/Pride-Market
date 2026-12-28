// Photo uploads: UI flow + security checks.
import { execSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import puppeteer from 'puppeteer-core'
// Tests skip the once-per-visit splash screen (it has its own test in splash.mjs).
import { CHROME, ROOT, fixture } from './config.mjs'
const skipSplash = async (p) => { await p.evaluateOnNewDocument(() => { sessionStorage.setItem("lub-splash", "1"); localStorage.setItem("pm-tour-auto", "off") }); return p }

const BASE = 'http://localhost:5199'
const SHOTS = (process.argv[2] || '.')
const FILES = `${SHOTS}\\files`
mkdirSync(FILES, { recursive: true })
const PROJECT = ROOT
const ts = Date.now()
const SELLER = `e2e.photo.${ts}@example.edu`
const OTHER = `e2e.photo2.${ts}@example.edu`
const PW = 'purple lions run'
const problems = []
const check = (ok, msg) => { console.log(`   ${ok ? 'PASS' : 'FAIL'} ${msg}`); if (!ok) problems.push(msg) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const sql = (q) => execSync(`npx wrangler d1 execute lubusiness-db --local --command "${q}"`, { cwd: PROJECT, stdio: 'pipe' })

// ---- API helpers with cookies ----
async function api(path, { method = 'GET', body, cookie, type = 'application/json' } = {}) {
  const r = await fetch(`${BASE}/api/v1${path}`, {
    method,
    redirect: 'manual',
    headers: { origin: BASE, ...(body !== undefined ? { 'content-type': type } : {}), ...(cookie ? { cookie } : {}) },
    body: body === undefined ? undefined : type === 'application/json' ? JSON.stringify(body) : body,
  })
  return r
}
async function makeSeller(email, bizName) {
  const s = await (await api('/auth/signup', { method: 'POST', body: { fullName: 'Photo Tester', email, password: PW, acceptGuidelines: true } })).json()
  await api('/auth/verify', { method: 'POST', body: { email, code: s.devCode } })
  sql(`UPDATE users SET student_status='approved' WHERE email='${email}'`)
  const login = await api('/auth/login', { method: 'POST', body: { email, password: PW } })
  const cookie = login.headers.get('set-cookie').split(';')[0]
  await api('/businesses', { method: 'POST', cookie, body: { name: bizName, bio: 'Test', contactType: 'instagram', contactValue: 'https://instagram.com/test' } })
  return cookie
}

const sellerCookie = await makeSeller(SELLER, `Photo Test ${ts}`)
const otherCookie = await makeSeller(OTHER, `Other Test ${ts}`)

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true })

// ---- Make realistic test photos in the browser: a big "phone" JPEG and a transparent PNG ----
const gen = await browser.newPage().then(skipSplash)
const makeImage = (w, h, type, label, hue) =>
  gen.evaluate(
    (w, h, type, label, hue) => {
      const c = document.createElement('canvas')
      c.width = w
      c.height = h
      const x = c.getContext('2d')
      if (type === 'image/jpeg') {
        const g = x.createLinearGradient(0, 0, w, h)
        g.addColorStop(0, `hsl(${hue},70%,55%)`)
        g.addColorStop(1, `hsl(${hue + 60},70%,35%)`)
        x.fillStyle = g
        x.fillRect(0, 0, w, h)
        for (let i = 0; i < 400; i++) { x.fillStyle = `hsla(${(hue + i) % 360},80%,60%,.4)`; x.beginPath(); x.arc(Math.random() * w, Math.random() * h, 20 + Math.random() * 80, 0, 7); x.fill() }
      } else {
        x.fillStyle = `hsl(${hue},70%,45%)`
        x.beginPath(); x.arc(w / 2, h / 2, h / 3, 0, 7); x.fill()
      }
      x.fillStyle = '#fff'
      x.font = `bold ${Math.round(h / 8)}px sans-serif`
      x.fillText(label, w * 0.08, h * 0.55)
      return c.toDataURL(type, 0.95).split(',')[1]
    },
    w, h, type, label, hue,
  )
const files = {
  big: `${FILES}\\phone-photo.jpg`,
  second: `${FILES}\\second.jpg`,
  png: `${FILES}\\logo.png`,
  third: `${FILES}\\third.jpg`,
  fake: `${FILES}\\not-really.png`,
}
writeFileSync(files.big, Buffer.from(await makeImage(4032, 3024, 'image/jpeg', 'Hoodie front', 20), 'base64'))
writeFileSync(files.second, Buffer.from(await makeImage(3000, 4000, 'image/jpeg', 'Back', 210), 'base64'))
writeFileSync(files.png, Buffer.from(await makeImage(900, 700, 'image/png', 'Logo', 280), 'base64'))
writeFileSync(files.third, Buffer.from(await makeImage(2000, 1500, 'image/jpeg', 'Detail', 120), 'base64'))
writeFileSync(files.fake, '<html><script>alert(1)</script></html>')
console.log('   test photo sizes (KB):', Object.fromEntries(Object.entries(files).map(([k, f]) => [k, Math.round(execSync(`powershell -c "(Get-Item '${f}').Length"`).toString() / 1024)])))

// ---- Seller UI: new listing with 2 photos picked before saving ----
const ctx = await browser.createBrowserContext()
const page = await ctx.newPage().then(skipSplash)
page.on('pageerror', (e) => { console.log('  pageerror', e.message); problems.push('pageerror') })
await page.setViewport({ width: 1280, height: 900 })
await page.goto(`${BASE}/signin`, { waitUntil: 'networkidle0' })
await page.type('input[type=email]', SELLER)
await page.type('input[type=password]', PW)
await page.click('button[type=submit]')
await wait(1200)

await page.goto(`${BASE}/dashboard/listings/new`, { waitUntil: 'networkidle0' })
const typeLabel = async (label, value) => {
  const id = await page.$$eval('label', (ls, l) => ls.find((x) => x.textContent.trim().startsWith(l) && x.htmlFor)?.htmlFor, label)
  await page.type(`[id="${id}"]`, value)
}
await typeLabel('Title', 'Orange LU hoodie')
const catId = await page.$$eval('label', (ls) => ls.find((x) => x.textContent.trim().startsWith('Category'))?.htmlFor)
await page.select(`[id="${catId}"]`, 'fashion')
await typeLabel('Description', 'Heavyweight hoodie in Lincoln orange, sizes S to XL. Printed on campus.')
await typeLabel('Price', '35')

const fileInput = await page.$('input[type=file]')
await fileInput.uploadFile(files.big, files.second)
await wait(2500)
check((await page.$$('main fieldset li img')).length === 2, 'two photos queued before first save')
check((await page.$eval('aside img', (i) => i.src)).startsWith('blob:'), 'live preview shows the cover photo')
await (await page.$('input[type=file]')).uploadFile(files.fake)
await wait(800)
const fakeErr = await page.$eval('main fieldset p[role=alert]', (e) => e.textContent).catch(() => 'NONE')
check(fakeErr.includes("couldn't be opened"), `fake image rejected in browser: "${fakeErr}"`)
const altId = await page.$$eval('label', (ls) => ls.find((x) => x.textContent.trim() === 'Describe photo 1')?.htmlFor)
await page.type(`[id="${altId}"]`, 'Orange hoodie, front view')
if (SHOTS) await page.screenshot({ path: `${SHOTS}\\p1-editor-pending.png`, fullPage: true })

for (const b of await page.$$('button[type=submit]')) if ((await b.evaluate((e) => e.textContent)).includes('Publish')) await b.click()
await wait(3500)
check(page.url().includes('/dashboard?saved=published'), `published and returned to dashboard (${page.url()})`)
const thumb = await page.$eval('td img', (i) => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })).catch(() => null)
check(thumb?.ok && thumb.src.startsWith('/api/v1/images/'), 'dashboard shows cover thumbnail')
if (SHOTS) await page.screenshot({ path: `${SHOTS}\\p2-dashboard.png`, fullPage: true })

const listingId = await page.$eval('td a[href^="/listings/"]', (a) => a.getAttribute('href').split('/')[2])

// ---- Public listing page ----
const visitor = await (await browser.createBrowserContext()).newPage().then(skipSplash)
await visitor.setViewport({ width: 1280, height: 900 })
await visitor.goto(`${BASE}/listings/${listingId}`, { waitUntil: 'networkidle0' })
const main = await visitor.$eval('article img', (i) => ({ w: i.naturalWidth, h: i.naturalHeight, alt: i.alt }))
check(main.w > 0 && Math.max(main.w, main.h) <= 1600, `public page shows resized photo (${main.w}x${main.h})`)
check(main.alt === 'Orange hoodie, front view', `alt text used: "${main.alt}"`)
const thumbs = await visitor.$$eval('article ul img', (is) => is.map((i) => i.alt))
check(thumbs.length === 1 && thumbs[0].includes('photo 2 of 2'), `second photo shown with fallback alt: ${JSON.stringify(thumbs)}`)
if (SHOTS) await visitor.screenshot({ path: `${SHOTS}\\p3-public-listing.png`, fullPage: true })
await visitor.goto(`${BASE}/explore?query=Orange%20LU%20hoodie`, { waitUntil: 'networkidle0' })
check(await visitor.$eval('main article img', (i) => i.complete && i.naturalWidth > 0).catch(() => false), 'search result card shows the photo')
if (SHOTS) await visitor.screenshot({ path: `${SHOTS}\\p4-explore.png` })

const detail = await (await api(`/listings/${listingId}`)).json()
const imgPath = detail.images[0].url.replace('/api/v1', '')
const pub = await api(imgPath)
const bytes = new Uint8Array(await pub.arrayBuffer())
check(pub.status === 200 && pub.headers.get('content-type') === 'image/jpeg', 'image served as image/jpeg')
check(pub.headers.get('cache-control').startsWith('public'), 'public listing photo is cacheable')
check(bytes.length < 1_000_000, `stored photo is small (${Math.round(bytes.length / 1024)} KB, original was much larger)`)
const hasExif = Buffer.from(bytes.subarray(0, 64)).toString('latin1').includes('Exif')
check(!hasExif, 'no EXIF metadata in stored photo')
const etag = pub.headers.get('etag')
const again = await fetch(`${BASE}/api/v1${imgPath}`, { headers: { 'if-none-match': etag } })
check(again.status === 304, `browser cache revalidation returns 304 (${again.status})`)

// ---- Edit: add, describe, reorder, remove (saved mode) ----
await page.goto(`${BASE}/dashboard/listings/${listingId}/edit`, { waitUntil: 'networkidle0' })
await (await page.$('input[type=file]')).uploadFile(files.png)
await wait(2500)
check((await page.$$('main fieldset li img')).length === 3, 'photo added to saved listing immediately')
const alt3 = await page.$$eval('label', (ls) => ls.find((x) => x.textContent.trim() === 'Describe photo 3')?.htmlFor)
await page.type(`[id="${alt3}"]`, 'LU Business logo sticker')
await page.click('h1') // blur saves
await wait(1000)
for (const b of await page.$$('main fieldset button')) if ((await b.evaluate((e) => e.textContent)).startsWith('Make cover')) { await b.click(); break }
await wait(1200)
const order1 = await page.$$eval('main fieldset li input', (is) => is.map((i) => i.value))
check(order1[0] === '' && order1[1] === 'Orange hoodie, front view', `"Make cover" swapped photos 1 and 2 (${JSON.stringify(order1)})`)
for (const b of await page.$$('main fieldset button')) if ((await b.evaluate((e) => e.textContent)).startsWith('Remove')) { await b.click(); break }
await wait(400)
if (SHOTS) await page.screenshot({ path: `${SHOTS}\\p5-remove-confirm.png` })
for (const b of await page.$$('dialog[open] button')) if ((await b.evaluate((e) => e.textContent)).startsWith('Remove photo')) { await b.click(); break }
await wait(1200)
const after = await page.$$eval('main fieldset li input', (is) => is.map((i) => i.value))
check(after.length === 2 && after.includes('LU Business logo sticker'), `remove left 2 photos with saved alt (${JSON.stringify(after)})`)
if (SHOTS) await page.screenshot({ path: `${SHOTS}\\p6-editor-saved.png`, fullPage: true })
await page.setViewport({ width: 390, height: 844 })
await page.reload({ waitUntil: 'networkidle0' })
const sw = await page.evaluate(() => document.documentElement.scrollWidth)
check(sw <= 390, `mobile editor fits (${sw}px)`)
if (SHOTS) await page.screenshot({ path: `${SHOTS}\\p7-mobile-editor.png`, fullPage: true })

// ---- Security ----
const jpeg = new Uint8Array(await (await import('node:fs')).promises.readFile(files.third))
const html = new TextEncoder().encode('<html><script>alert(1)</script></html>')
let r = await api(`/listings/${listingId}/images`, { method: 'POST', cookie: sellerCookie, type: 'image/png', body: html })
check(r.status === 422, `server rejects HTML disguised as PNG (${r.status})`)
r = await api(`/listings/${listingId}/images`, { method: 'POST', cookie: sellerCookie, type: 'image/gif', body: jpeg })
check(r.status === 422, `server rejects unsupported type (${r.status})`)
r = await api(`/listings/${listingId}/images`, { method: 'POST', cookie: sellerCookie, type: 'image/jpeg', body: new Uint8Array(3 * 1024 * 1024 + 10).fill(0xff) })
check(r.status === 422, `server rejects >3 MB upload (${r.status})`)
r = await api(`/listings/${listingId}/images`, { method: 'POST', cookie: otherCookie, type: 'image/jpeg', body: jpeg })
check(r.status === 404, `another seller can't add photos to this listing (${r.status})`)
r = await api(`/listings/${listingId}/images`, { method: 'POST', type: 'image/jpeg', body: jpeg })
check(r.status === 401, `signed-out upload refused (${r.status})`)
const cross = await fetch(`${BASE}/api/v1/listings/${listingId}/images`, { method: 'POST', headers: { origin: 'https://evil.example', cookie: sellerCookie, 'content-type': 'image/jpeg' }, body: jpeg })
check(cross.status === 403, `cross-site upload blocked (${cross.status})`)
const imgs = (await (await api(`/me/listings/${listingId}`, { cookie: sellerCookie })).json()).images
r = await api(`/listings/${listingId}/images/${imgs[0].id}`, { method: 'DELETE', cookie: otherCookie })
check(r.status === 404, `another seller can't delete photos (${r.status})`)

let n = imgs.length
while (n < 5) { r = await api(`/listings/${listingId}/images`, { method: 'POST', cookie: sellerCookie, type: 'image/jpeg', body: jpeg }); n++ }
r = await api(`/listings/${listingId}/images`, { method: 'POST', cookie: sellerCookie, type: 'image/jpeg', body: jpeg })
check(r.status === 422 && (await r.json()).error.message.includes('up to 5'), '6th photo refused')

// Hidden listing: photos disappear for the public but stay visible to the owner
await api(`/listings/${listingId}`, { method: 'PATCH', cookie: sellerCookie, body: { status: 'draft' } })
r = await api(imgPath)
check(r.status === 404, `draft listing photo hidden from public (${r.status})`)
r = await api(imgPath, { cookie: sellerCookie })
check(r.status === 200 && r.headers.get('cache-control').includes('no-store'), `owner still sees draft photo, not cached (${r.status})`)
r = await api(imgPath, { cookie: otherCookie })
check(r.status === 404, `other seller can't see draft photo (${r.status})`)
r = await api('/images/img_doesnotexist')
check(r.status === 404, 'unknown photo id is 404')

await browser.close()
console.log(problems.length ? `FAILURES: ${problems.join(' | ')}` : 'ALL CHECKS PASSED')
