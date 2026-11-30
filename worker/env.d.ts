// Secrets are not listed in wrangler.jsonc, so declare them here.
// Set in production with: npx wrangler secret put RESEND_API_KEY
interface Env {
  RESEND_API_KEY?: string
  /** Push notifications: VAPID private key as a P-256 JWK (JSON). Set with: npx wrangler secret put VAPID_PRIVATE_JWK */
  VAPID_PRIVATE_JWK?: string
}
