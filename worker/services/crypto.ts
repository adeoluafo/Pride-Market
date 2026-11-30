// Password hashing and token helpers built on WebCrypto (available in Workers).

// Workers caps PBKDF2 at 100k iterations. Stored with the hash so it can be raised later.
const PBKDF2_ITERATIONS = 100_000
const encoder = new TextEncoder()

function toB64(bytes: Uint8Array): string {
  let s = ''
  for (const b of bytes) s += String.fromCharCode(b)
  return btoa(s)
}

function fromB64(b64: string): Uint8Array {
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))
}

function toB64Url(bytes: Uint8Array): string {
  return toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

async function pbkdf2(password: string, salt: Uint8Array, iterations: number): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations },
    key,
    256,
  )
  return new Uint8Array(bits)
}

function timingSafeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const hash = await pbkdf2(password, salt, PBKDF2_ITERATIONS)
  return `pbkdf2-sha256$${PBKDF2_ITERATIONS}$${toB64(salt)}$${toB64(hash)}`
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, iter, saltB64, hashB64] = stored.split('$')
  const iterations = Number(iter)
  if (scheme !== 'pbkdf2-sha256' || !Number.isInteger(iterations) || !saltB64 || !hashB64) return false
  const actual = await pbkdf2(password, fromB64(saltB64), iterations)
  return timingSafeEqual(actual, fromB64(hashB64))
}

// A fixed hash used for unknown emails so sign-in takes the same time either way.
let dummyHash: Promise<string> | null = null
export async function burnPasswordCheck(password: string): Promise<void> {
  dummyHash ??= hashPassword('not-a-real-password-placeholder')
  await verifyPassword(password, await dummyHash)
}

export async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(input))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** 256-bit random token for session cookies. */
export function randomToken(): string {
  return toB64Url(crypto.getRandomValues(new Uint8Array(32)))
}

/** Uniformly random numeric code, e.g. "048213". */
export function randomDigits(length: number): string {
  const out: string[] = []
  const buf = new Uint32Array(1)
  while (out.length < length) {
    crypto.getRandomValues(buf)
    // Reject values that would bias the modulo.
    if (buf[0] < 4_294_967_290) out.push(String(buf[0] % 10))
  }
  return out.join('')
}
