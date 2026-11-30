// Shared settings for the browser tests.
import { fileURLToPath } from 'node:url'

/** The project folder (two levels up from this file). */
export const ROOT = fileURLToPath(new URL('../..', import.meta.url))

/** Your installed Chrome. Set CHROME_PATH if yours lives somewhere else (Mac: /Applications/Google Chrome.app/Contents/MacOS/Google Chrome). */
export const CHROME = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'

/** A test photo in tests/e2e/fixtures. */
export const fixture = (name) => fileURLToPath(new URL(`fixtures/${name}`, import.meta.url))
