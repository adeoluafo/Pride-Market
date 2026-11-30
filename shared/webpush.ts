// Web Push building blocks (pure WebCrypto, no server bindings), used by worker/services/push.ts.

/** Push services run by Google, Mozilla, Apple and Microsoft. Anything else is refused (no SSRF). */
const PUSH_HOSTS = /^(fcm\.googleapis\.com|android\.googleapis\.com|updates\.push\.services\.mozilla\.com|[\w-]+(\.[\w-]+)*\.push\.apple\.com|[\w-]+(\.[\w-]+)*\.notify\.windows\.com)$/

export function isPushEndpoint(raw: string): boolean {
  try {
    const u = new URL(raw)
    return u.protocol === 'https:' && PUSH_HOSTS.test(u.hostname) && raw.length <= 1000
  } catch {
    return false
  }
}

const b64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))
const utf8 = (s: string) => new TextEncoder().encode(s)

export interface Vapid {
  key: Awaited<ReturnType<typeof crypto.subtle.importKey>>
  /** Public key in the form browsers want for applicationServerKey (uncompressed P-256 point). */
  publicKey: string
}

let cached: { jwk: string; vapid: Vapid } | null = null

/** Reads the VAPID private key (a P-256 JWK as JSON, stored as a secret). null when push isn't set up. */
export async function loadVapid(privateJwk: string | undefined): Promise<Vapid | null> {
  if (!privateJwk) return null
  if (cached && cached.jwk === privateJwk) return cached.vapid
  const jwk = JSON.parse(privateJwk) as Parameters<typeof crypto.subtle.importKey>[1] & { x: string; y: string }
  const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign'])
  const point = new Uint8Array(65)
  point[0] = 4
  point.set(fromB64url(jwk.x), 1)
  point.set(fromB64url(jwk.y), 33)
  const vapid = { key, publicKey: b64url(point) }
  cached = { jwk: privateJwk, vapid }
  return vapid
}

/** Signed token telling the push service who is sending (RFC 8292). */
export async function vapidToken(vapid: Vapid, endpoint: string, subject: string): Promise<string> {
  const header = b64url(utf8(JSON.stringify({ typ: 'JWT', alg: 'ES256' })))
  const claims = b64url(
    utf8(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })),
  )
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, vapid.key, utf8(`${header}.${claims}`))
  return `${header}.${claims}.${b64url(new Uint8Array(signature))}`
}
