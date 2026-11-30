import { describe, expect, it } from 'vitest'
import { isPushEndpoint, loadVapid, vapidToken } from '../../shared/webpush.ts'

const fromB64url = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))

async function testKey() {
  const { privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])
  const jwk = await crypto.subtle.exportKey('jwk', privateKey)
  return JSON.stringify(jwk)
}

describe('isPushEndpoint', () => {
  it('accepts the real push services', () => {
    expect(isPushEndpoint('https://fcm.googleapis.com/fcm/send/abc')).toBe(true)
    expect(isPushEndpoint('https://web.push.apple.com/QGx')).toBe(true)
    expect(isPushEndpoint('https://updates.push.services.mozilla.com/wpush/v2/x')).toBe(true)
    expect(isPushEndpoint('https://wns2-bl2p.notify.windows.com/w/?token=x')).toBe(true)
  })
  it('refuses anything else', () => {
    expect(isPushEndpoint('https://evil.example.com/x')).toBe(false)
    expect(isPushEndpoint('http://fcm.googleapis.com/fcm/send/abc')).toBe(false)
    expect(isPushEndpoint('https://fcm.googleapis.com.evil.com/x')).toBe(false)
    expect(isPushEndpoint('https://push.apple.com.evil.com/x')).toBe(false)
    expect(isPushEndpoint('not a url')).toBe(false)
  })
})

describe('VAPID', () => {
  it('has no keys until the secret is set', async () => {
    expect(await loadVapid(undefined)).toBeNull()
  })

  it('signs a token the public key verifies, for the push service it is sent to', async () => {
    const vapid = (await loadVapid(await testKey()))!
    const point = fromB64url(vapid.publicKey)
    expect(point).toHaveLength(65)
    expect(point[0]).toBe(4)

    const token = await vapidToken(vapid, 'https://web.push.apple.com/QGx', 'https://pridemarket.deoluwa.com')
    const [h, c, sig] = token.split('.')
    expect(JSON.parse(new TextDecoder().decode(fromB64url(h)))).toEqual({ typ: 'JWT', alg: 'ES256' })
    const claims = JSON.parse(new TextDecoder().decode(fromB64url(c)))
    expect(claims.aud).toBe('https://web.push.apple.com')
    expect(claims.sub).toBe('https://pridemarket.deoluwa.com')
    expect(claims.exp - Date.now() / 1000).toBeLessThanOrEqual(24 * 3600)

    const pub = await crypto.subtle.importKey('raw', point, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
    const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pub, fromB64url(sig), new TextEncoder().encode(`${h}.${c}`))
    expect(ok).toBe(true)
  })
})
