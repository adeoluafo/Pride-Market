import { describe, expect, it } from 'vitest'
import { renderNotification, snippet } from '../../shared/notifications.ts'
import { timeAgo } from '../../src/lib/format.ts'

describe('renderNotification', () => {
  it('describes a new review with its comment', () => {
    const r = renderNotification('review_new', { reviewer: 'Jordan B.', business: 'Rae Lashes', rating: 5, snippet: 'Lovely!' })
    expect(r.title).toBe('New 5-star review')
    expect(r.body).toBe('Jordan B. on Rae Lashes: “Lovely!”')
  })

  it('handles a rating without a comment', () => {
    expect(renderNotification('review_new', { reviewer: 'Jordan B.', business: 'Rae Lashes', rating: 4 }).body).toBe(
      'Jordan B. rated Rae Lashes.',
    )
  })

  it('counts repeated contact taps without saying who', () => {
    expect(renderNotification('contact', { listing: 'Lash refill' }).title).toBe('Someone wants to reach you')
    const many = renderNotification('contact', { listing: 'Lash refill' }, 3)
    expect(many.title).toBe('3 students want to reach you')
    expect(many.body).toContain('Lash refill')
  })

  it('groups admin seller applications', () => {
    expect(renderNotification('admin_seller_request', { name: 'Sam Seller' }).body).toBe('Sam Seller wants to sell on Pride Market.')
    expect(renderNotification('admin_seller_request', {}, 2).title).toBe('2 new seller applications')
  })
})

describe('snippet', () => {
  it('collapses whitespace and shortens long text', () => {
    expect(snippet('  a\n\nb  ')).toBe('a b')
    const s = snippet('x'.repeat(200), 20)
    expect(s).toHaveLength(20)
    expect(s.endsWith('…')).toBe(true)
  })
})

describe('timeAgo', () => {
  const now = Date.parse('2026-11-29T12:00:00Z')
  it('reads like a phone notification list', () => {
    expect(timeAgo('2026-11-29T11:59:30Z', now)).toBe('now')
    expect(timeAgo('2026-11-29T11:55:00Z', now)).toBe('5m ago')
    expect(timeAgo('2026-11-29T09:00:00Z', now)).toBe('3h ago')
    expect(timeAgo('2026-11-27T12:00:00Z', now)).toBe('2d ago')
    expect(timeAgo('2026-11-01T12:00:00Z', now)).toBe('Nov 1, 2026')
  })
})
