import { useState } from 'react'
import { linkButton } from './ui/variants'

/** Lets sellers/buyers grab a stable link to post in GroupMe, Instagram bios, flyers, etc. */
export function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false)

  const share = async () => {
    const url = window.location.href
    if (navigator.share) {
      try {
        await navigator.share({ title, url })
        return
      } catch {
        /* user cancelled or unsupported, fall back to copy */
      }
    }
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      window.prompt('Copy this link:', url)
    }
  }

  return (
    <button type="button" className={linkButton} onClick={share}>
      {copied ? 'Link copied' : 'Share'}
      <span className="sr-only" role="status">
        {copied ? 'Link copied to clipboard' : ''}
      </span>
    </button>
  )
}
