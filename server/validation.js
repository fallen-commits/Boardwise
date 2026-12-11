const USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function validateRegistration(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: { code: 'invalid_input', message: 'Enter your account details and try again.' } }
  }

  const username = typeof input.username === 'string' ? input.username.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim() : ''
  const password = typeof input.password === 'string' ? input.password : ''

  if (!USERNAME_PATTERN.test(username)) {
    return {
      ok: false,
      error: { code: 'invalid_username', message: 'Usernames must be 3–20 characters and use only letters, numbers, or underscores.' },
    }
  }

  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    return { ok: false, error: { code: 'invalid_email', message: 'Enter a valid email address.' } }
  }

  if (password.length < 8 || password.length > 128) {
    return { ok: false, error: { code: 'invalid_password', message: 'Passwords must be between 8 and 128 characters.' } }
  }

  return {
    ok: true,
    value: {
      username,
      usernameNormalized: username.toLowerCase(),
      email,
      emailNormalized: email.toLowerCase(),
      password,
    },
  }
}

export function validateLogin(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { ok: false, error: { code: 'invalid_input', message: 'Enter your username or email and password.' } }
  }

  const identifier = typeof input.identifier === 'string' ? input.identifier.trim().toLowerCase() : ''
  const password = typeof input.password === 'string' ? input.password : ''

  if (!identifier || identifier.length > 254 || !password || password.length > 128) {
    return { ok: false, error: { code: 'invalid_credentials', message: 'Enter your username or email and password.' } }
  }

  return { ok: true, value: { identifier, password } }
}


const MAX_PROFILE_PICTURE_BYTES = 1024 * 1024

export function extractChessComRatings(stats) {
  if (!stats || typeof stats !== 'object' || Array.isArray(stats)) return null

  const ratings = {}
  for (const mode of ['bullet', 'blitz', 'rapid']) {
    const rating = stats['chess_' + mode]?.last?.rating
    if (Number.isInteger(rating) && rating > 0 && rating <= 10000) ratings[mode] = rating
  }
  return ratings
}

export function validateProfilePicture(buffer, contentType) {
  if (contentType !== 'image/webp') {
    return { ok: false, status: 415, code: 'unsupported_image_type', message: 'Profile pictures must be uploaded as WebP images.' }
  }
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return { ok: false, status: 400, code: 'invalid_profile_picture', message: 'The uploaded profile picture is not a valid WebP image.' }
  }
  if (buffer.length > MAX_PROFILE_PICTURE_BYTES) {
    return { ok: false, status: 413, code: 'profile_picture_too_large', message: 'Profile pictures must be 1 MB or smaller.' }
  }
  if (buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WEBP') {
    return { ok: false, status: 400, code: 'invalid_profile_picture', message: 'The uploaded profile picture is not a valid WebP image.' }
  }
  return { ok: true }
}
