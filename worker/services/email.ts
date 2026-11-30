import { ApiError } from '../lib/http.ts'

/**
 * Email delivery is pluggable via the EMAIL_MODE var:
 *  - "console": local development only. Logs emails to the terminal, and lets the API
 *    echo verification codes back so you can test sign-up without a mail provider.
 *    NEVER use in production.
 *  - "resend":  sends through https://resend.com (set RESEND_API_KEY secret + EMAIL_FROM).
 *  - anything else: email is disabled; sign-up returns 503.
 */
export interface SendResult {
  /** Only present in console mode, so the dev UI can display it. */
  devCode?: string
}

async function sendEmail(env: Env, to: string, subject: string, text: string): Promise<void> {
  switch (env.EMAIL_MODE) {
    case 'console':
      console.log(JSON.stringify({ level: 'info', message: 'DEV email (not sent)', to, subject, text }))
      return

    case 'resend': {
      if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
        throw new ApiError('SERVICE_UNAVAILABLE', 'Email delivery is not configured yet')
      }
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
        body: JSON.stringify({ from: env.EMAIL_FROM, to: [to], subject, text }),
      })
      if (!res.ok) {
        console.error(JSON.stringify({ level: 'error', message: 'email send failed', status: res.status }))
        throw new ApiError('SERVICE_UNAVAILABLE', "We couldn't send the email. Please try again shortly.")
      }
      return
    }

    default:
      throw new ApiError('SERVICE_UNAVAILABLE', 'Seller sign-up is not open yet')
  }
}

export async function sendVerificationCode(env: Env, to: string, code: string): Promise<SendResult> {
  await sendEmail(
    env,
    to,
    `${code} is your Pride Market verification code`,
    [
      `Your Pride Market verification code is: ${code}`,
      '',
      'It expires in 15 minutes. If you did not try to create a Pride Market seller account, you can ignore this email.',
    ].join('\n'),
  )
  return env.EMAIL_MODE === 'console' ? { devCode: code } : {}
}

export async function sendPasswordResetCode(env: Env, to: string, code: string): Promise<SendResult> {
  await sendEmail(
    env,
    to,
    `${code} is your Pride Market password reset code`,
    [
      `Someone asked to reset the password for your Pride Market seller account.`,
      '',
      `Your reset code is: ${code}`,
      '',
      'It expires in 15 minutes. If you did not ask for this, you can ignore this email: your password stays the same.',
    ].join('\n'),
  )
  return env.EMAIL_MODE === 'console' ? { devCode: code } : {}
}

/** Best-effort "your password was changed" notice, so an owner notices a reset they didn't make. */
export async function sendPasswordChangedNotice(env: Env, to: string, name: string, siteOrigin: string): Promise<void> {
  const first = name.split(' ')[0] || 'there'
  try {
    await sendEmail(
      env,
      to,
      'Your Pride Market password was changed',
      [
        `Hi ${first},`,
        '',
        'The password for your Pride Market seller account was just changed, and you were signed out on other devices.',
        '',
        `If this wasn't you, reset your password right away at ${siteOrigin}/forgot and contact the Pride Market team.`,
      ].join('\n'),
    )
  } catch (err) {
    console.error(JSON.stringify({ level: 'warn', message: 'password notice email failed', error: String(err) }))
  }
}

/** Best-effort notice after an admin decision. Never fails the request. */
export async function sendReviewDecision(
  env: Env,
  to: string,
  name: string,
  decision: 'approve' | 'reject',
  note: string | null,
  siteOrigin: string,
): Promise<void> {
  const first = name.split(' ')[0] || 'there'
  const text =
    decision === 'approve'
      ? [
          `Hi ${first},`,
          '',
          "You've been approved as a student seller on Pride Market.",
          `Set up your storefront and publish your first listing: ${siteOrigin}/dashboard`,
          ...(note ? ['', `Note from the reviewer: ${note}`] : []),
        ].join('\n')
      : [
          `Hi ${first},`,
          '',
          "We weren't able to approve your Pride Market seller account.",
          ...(note ? ['', `Reason: ${note}`] : []),
          '',
          'If you think this is a mistake, reply to this email or contact the Pride Market team to appeal.',
        ].join('\n')
  try {
    await sendEmail(
      env,
      to,
      decision === 'approve' ? "You're approved to sell on Pride Market" : 'Update on your Pride Market seller account',
      text,
    )
  } catch (err) {
    console.error(JSON.stringify({ level: 'warn', message: 'review email failed', error: String(err) }))
  }
}
