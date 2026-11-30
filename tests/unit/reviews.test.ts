import { describe, expect, it } from 'vitest'
import { parseReplyInput, parseReviewInput, parseReviewReport, reviewerName, summarise } from '../../shared/reviews.ts'

describe('reviewerName', () => {
  it('shows first name and last initial only', () => {
    expect(reviewerName('Jordan Taylor Smith')).toBe('Jordan S.')
    expect(reviewerName('  ada   lovelace ')).toBe('ada L.')
    expect(reviewerName('Prince')).toBe('Prince')
    expect(reviewerName('   ')).toBe('Lincoln student')
  })
})

describe('summarise', () => {
  it('averages to one decimal and counts each star', () => {
    expect(summarise({ 5: 2, 4: 1 })).toEqual({ average: 4.7, count: 3, stars: [2, 1, 0, 0, 0] })
    expect(summarise({})).toEqual({ average: null, count: 0, stars: [0, 0, 0, 0, 0] })
    expect(summarise({ 1: 1, 2: 1 }).average).toBe(1.5)
  })
})

describe('parseReviewInput', () => {
  it('accepts 1-5 whole stars with an optional comment', () => {
    expect(parseReviewInput({ rating: 5, body: '  Great braids!\n\n\n\nWould book again ' })).toEqual({
      ok: true,
      value: { rating: 5, body: 'Great braids!\n\nWould book again' },
    })
    expect(parseReviewInput({ rating: 3 })).toEqual({ ok: true, value: { rating: 3, body: '' } })
  })
  it('rejects bad ratings and long comments', () => {
    for (const rating of [0, 6, 4.5, '5', null]) expect(parseReviewInput({ rating }).ok).toBe(false)
    expect(parseReviewInput({ rating: 4, body: 'x'.repeat(1001) })).toMatchObject({ ok: false, field: 'body' })
    expect(parseReviewInput('nope').ok).toBe(false)
  })
})

describe('parseReplyInput', () => {
  it('treats an empty reply as removing it', () => {
    expect(parseReplyInput({ reply: '  ' })).toEqual({ ok: true, value: { reply: null } })
    expect(parseReplyInput({ reply: 'Thank you!' })).toEqual({ ok: true, value: { reply: 'Thank you!' } })
    expect(parseReplyInput({}).ok).toBe(false)
  })
})

describe('parseReviewReport', () => {
  it('needs a known reason', () => {
    expect(parseReviewReport({ reason: 'spam' })).toEqual({ ok: true, value: { reason: 'spam', details: '' } })
    expect(parseReviewReport({ reason: 'boring' }).ok).toBe(false)
  })
})
