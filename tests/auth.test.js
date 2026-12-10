import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { validateLogin, validateRegistration } from '../server/validation.js'

describe('account registration validation', () => {
  it('normalizes usernames and emails for case-insensitive uniqueness', () => {
    const result = validateRegistration({
      username: 'BoardWise_1',
      email: 'Player@Example.com',
      password: 'a-strong-password',
    })

    assert.equal(result.ok, true)
    assert.equal(result.value.usernameNormalized, 'boardwise_1')
    assert.equal(result.value.emailNormalized, 'player@example.com')
  })

  it('rejects usernames outside the allowed format', () => {
    for (const username of ['ab', 'has spaces', 'bad-name', 'waytoolongusernametoolong']) {
      const result = validateRegistration({
        username,
        email: 'player@example.com',
        password: 'a-strong-password',
      })
      assert.equal(result.ok, false)
    }
  })

  it('rejects invalid email addresses and password lengths', () => {
    const base = { username: 'player_one', email: 'player@example.com', password: 'a-strong-password' }
    assert.equal(validateRegistration({ ...base, email: 'not-an-email' }).ok, false)
    assert.equal(validateRegistration({ ...base, password: 'short' }).ok, false)
    assert.equal(validateRegistration({ ...base, password: 'x'.repeat(129) }).ok, false)
  })
})

describe('account login validation', () => {
  it('normalizes the username or email identifier', () => {
    const result = validateLogin({ identifier: ' Player@Example.com ', password: 'password' })
    assert.equal(result.ok, true)
    assert.deepEqual(result.value, { identifier: 'player@example.com', password: 'password' })
  })

  it('rejects missing credentials', () => {
    assert.equal(validateLogin({ identifier: '', password: '' }).ok, false)
    assert.equal(validateLogin(null).ok, false)
  })
})
