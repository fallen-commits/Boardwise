import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { extractChessComRatings, validateProfilePicture } from '../server/validation.js'

describe('Chess.com rating import', () => {
  it('extracts bullet, blitz, and rapid ratings from published stats', () => {
    const ratings = extractChessComRatings({
      chess_bullet: { last: { rating: 3398 } },
      chess_blitz: { last: { rating: 3505 } },
      chess_rapid: { last: { rating: 2838 } },
      chess_daily: { last: { rating: 1700 } },
    })
    assert.deepEqual(ratings, { bullet: 3398, blitz: 3505, rapid: 2838 })
  })

  it('ignores missing, invalid, and out-of-range rating values', () => {
    const ratings = extractChessComRatings({
      chess_bullet: { last: { rating: 0 } },
      chess_blitz: { last: { rating: '1200' } },
      chess_rapid: { last: { rating: 12001 } },
    })
    assert.deepEqual(ratings, {})
    assert.equal(extractChessComRatings(null), null)
  })
})

describe('profile picture validation', () => {
  function webpBuffer(size = 16) {
    const buffer = Buffer.alloc(size)
    buffer.write('RIFF', 0, 'ascii')
    buffer.writeUInt32LE(size - 8, 4)
    buffer.write('WEBP', 8, 'ascii')
    return buffer
  }

  it('accepts a valid WebP signature', () => {
    assert.deepEqual(validateProfilePicture(webpBuffer(), 'image/webp'), { ok: true })
  })

  it('rejects other MIME types and invalid image signatures', () => {
    assert.equal(validateProfilePicture(webpBuffer(), 'image/png').status, 415)
    assert.equal(validateProfilePicture(Buffer.from('not an image'), 'image/webp').status, 400)
  })

  it('rejects pictures larger than one megabyte', () => {
    assert.equal(validateProfilePicture(webpBuffer(1024 * 1024 + 1), 'image/webp').status, 413)
  })
})
