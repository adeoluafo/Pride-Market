// Runs the browser tests against your local dev server, then deletes the test accounts they made.
//
//   npm run dev                          (in one terminal; it must be on port 5199: npx vite --port 5199)
//   npm run test:e2e                     (in another: every suite except "live")
//   npm run test:e2e -- push gate        (just these suites)
//   npm run test:e2e -- live             (read-only check of the real site; creates nothing)
//
// Screenshots land in tests/e2e/shots/<suite>/ (not saved in git). Open them to eyeball the pages.
import { execSync, spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { ROOT } from './config.mjs'

const LOCAL = ['journey', 'gate', 'reviews', 'links', 'photos', 'reset', 'mobile', 'notifications', 'push', 'profile-photos', 'bio', 'tour']
const picked = process.argv.slice(2)
const suites = picked.length ? picked : LOCAL
const local = suites.some((s) => s !== 'live')

if (local) {
  try {
    await fetch('http://localhost:5199/api/v1/health')
  } catch {
    console.error('The dev server is not running on port 5199. Start it with:  npx vite --port 5199')
    process.exit(1)
  }
}

const failed = []
for (const name of suites) {
  const shots = `${ROOT}tests/e2e/shots/${name}`
  mkdirSync(shots, { recursive: true })
  console.log(`\n=== ${name}`)
  const run = spawnSync(process.execPath, [`${ROOT}tests/e2e/${name}.mjs`, '.'], { cwd: shots, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] })
  process.stdout.write(run.stdout ?? '')
  if (run.status !== 0 || !run.stdout?.includes('ALL CHECKS PASSED')) failed.push(name)
}

if (local) {
  execSync('npx wrangler d1 execute lubusiness-db --local --file=tests/e2e/cleanup.sql', { cwd: ROOT, stdio: 'ignore' })
  console.log('\n(test accounts removed from your local database)')
}
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : `\nAll ${suites.length} suites passed.`)
process.exit(failed.length ? 1 : 0)
