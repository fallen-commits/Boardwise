import argon2 from 'argon2'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { connectDatabase, queryDatabase } from './db.js'
import { extractChessComRatings, validateLogin, validateProfilePicture, validateRegistration } from './validation.js'

const COOKIE_NAME = 'boardwise_session'
const SESSION_SECONDS = 30 * 24 * 60 * 60
const MAX_BODY_BYTES = 16 * 1024
const MAX_PROFILE_PICTURE_BYTES = 1024 * 1024
const PUBLIC_USER_COLUMNS = 'id, username, created_at, chess_com_username, chess_com_bullet_rating, chess_com_blitz_rating, chess_com_rapid_rating, (profile_picture IS NOT NULL) AS has_profile_picture'
const rateLimits = new Map()

function sendJson(response, status, payload) {
  response.statusCode = status
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(payload))
}

function httpError(status, code, message) {
  const error = new Error(message)
  error.status = status
  error.code = code
  return error
}

async function readJson(request) {
  if (!String(request.headers['content-type'] || '').toLowerCase().includes('application/json')) {
    throw httpError(415, 'json_required', 'This request must use JSON.')
  }

  let size = 0
  const chunks = []
  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_BODY_BYTES) throw httpError(413, 'body_too_large', 'That request is too large.')
    chunks.push(chunk)
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw httpError(400, 'invalid_json', 'The request could not be read.')
  }
}

function readCookie(request, name) {
  for (const part of (request.headers.cookie || '').split(';')) {
    const value = part.trim()
    if (value.startsWith(name + '=')) return value.slice(name.length + 1)
  }
  return ''
}

function setSessionCookie(response, token, maxAge = SESSION_SECONDS) {
  const attributes = [
    COOKIE_NAME + '=' + token,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=' + maxAge,
  ]
  if (process.env.NODE_ENV === 'production') attributes.push('Secure')
  response.setHeader('Set-Cookie', attributes.join('; '))
}

function hashToken(token) {
  return createHash('sha256').update(token).digest('hex')
}

function checkRateLimit(request, key, maximum, windowMs) {
  const address = request.headers['cf-connecting-ip'] || request.socket.remoteAddress || 'unknown'
  const bucketKey = key + ':' + address
  const now = Date.now()
  const current = rateLimits.get(bucketKey)

  if (!current || now >= current.resetAt) {
    rateLimits.set(bucketKey, { count: 1, resetAt: now + windowMs })
    return 0
  }

  current.count += 1
  if (current.count > maximum) return Math.max(1, Math.ceil((current.resetAt - now) / 1000))

  if (rateLimits.size > 5000) {
    for (const [keyToClean, entry] of rateLimits) {
      if (now >= entry.resetAt) rateLimits.delete(keyToClean)
    }
  }
  return 0
}

function requireBrowserRequest(request) {
  if (request.headers['x-boardwise-request'] !== '1') {
    throw httpError(403, 'invalid_request', 'This request was not accepted.')
  }
}

function publicUser(row) {
  const ratings = {
    bullet: row.chess_com_bullet_rating,
    blitz: row.chess_com_blitz_rating,
    rapid: row.chess_com_rapid_rating,
  }
  const hasRatings = Object.values(ratings).some(Number.isInteger)
  return {
    id: row.id,
    username: row.username,
    createdAt: row.created_at,
    chessComUsername: row.chess_com_username ?? null,
    chessComRatings: hasRatings ? ratings : null,
    hasProfilePicture: Boolean(row.has_profile_picture),
  }
}

async function createSession(client, userId) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_SECONDS * 1000)
  await client.query(
    'INSERT INTO user_sessions (id, user_id, token_hash, expires_at) VALUES ($1, $2, $3, $4)',
    [randomUUID(), userId, hashToken(token), expiresAt],
  )
  return token
}

async function register(request, response) {
  const retryAfter = checkRateLimit(request, 'register', 8, 15 * 60 * 1000)
  if (retryAfter) {
    response.setHeader('Retry-After', String(retryAfter))
    return sendJson(response, 429, { error: 'rate_limited', message: 'Too many sign-up attempts. Try again later.' })
  }

  requireBrowserRequest(request)
  const checked = validateRegistration(await readJson(request))
  if (!checked.ok) return sendJson(response, 400, checked.error)

  const account = checked.value
  const passwordHash = await argon2.hash(account.password, { type: argon2.argon2id })
  const client = await connectDatabase()

  try {
    await client.query('BEGIN')
    const result = await client.query(
      'INSERT INTO users (id, username, username_normalized, email, email_normalized, password_hash) VALUES ($1, $2, $3, $4, $5, $6) RETURNING ' + PUBLIC_USER_COLUMNS,
      [randomUUID(), account.username, account.usernameNormalized, account.email, account.emailNormalized, passwordHash],
    )
    const user = result.rows[0]
    const token = await createSession(client, user.id)
    await client.query('COMMIT')
    setSessionCookie(response, token)
    return sendJson(response, 201, { user: publicUser(user) })
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    if (error.code === '23505') {
      return sendJson(response, 409, { error: 'account_exists', message: 'That username or email is already in use.' })
    }
    throw error
  } finally {
    client.release()
  }
}

async function login(request, response) {
  const retryAfter = checkRateLimit(request, 'login', 12, 15 * 60 * 1000)
  if (retryAfter) {
    response.setHeader('Retry-After', String(retryAfter))
    return sendJson(response, 429, { error: 'rate_limited', message: 'Too many login attempts. Try again later.' })
  }

  requireBrowserRequest(request)
  const checked = validateLogin(await readJson(request))
  if (!checked.ok) return sendJson(response, 400, checked.error)

  const credentials = checked.value
  const found = await queryDatabase(
    'SELECT password_hash, ' + PUBLIC_USER_COLUMNS + ' FROM users WHERE username_normalized = $1 OR email_normalized = $1 LIMIT 1',
    [credentials.identifier],
  )
  const user = found.rows[0]

  if (!user || !(await argon2.verify(user.password_hash, credentials.password))) {
    return sendJson(response, 401, {
      error: 'invalid_credentials',
      message: 'The username/email or password was incorrect.',
    })
  }

  const client = await connectDatabase()
  let token
  try {
    token = await createSession(client, user.id)
  } finally {
    client.release()
  }

  setSessionCookie(response, token)
  return sendJson(response, 200, { user: publicUser(user) })
}

async function currentUser(request, response) {
  const token = readCookie(request, COOKIE_NAME)
  if (!token) return sendJson(response, 401, { error: 'not_authenticated', message: 'You are not signed in.' })

  const found = await queryDatabase(
    'SELECT u.id, u.username, u.created_at, u.chess_com_username, u.chess_com_bullet_rating, u.chess_com_blitz_rating, u.chess_com_rapid_rating, (u.profile_picture IS NOT NULL) AS has_profile_picture FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > NOW() LIMIT 1',
    [hashToken(token)],
  )

  if (!found.rows.length) {
    setSessionCookie(response, '', 0)
    return sendJson(response, 401, { error: 'not_authenticated', message: 'Your session has expired.' })
  }

  return sendJson(response, 200, { user: publicUser(found.rows[0]) })
}

async function logout(request, response) {
  requireBrowserRequest(request)
  const token = readCookie(request, COOKIE_NAME)
  if (token) {
    await queryDatabase('DELETE FROM user_sessions WHERE token_hash = $1', [hashToken(token)])
  }
  setSessionCookie(response, '', 0)
  return sendJson(response, 200, { ok: true })
}

async function authenticatedUser(request, response) {
  const token = readCookie(request, COOKIE_NAME)
  if (!token) throw httpError(401, 'not_authenticated', 'You are not signed in.')

  const found = await queryDatabase(
    'SELECT u.id FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > NOW() LIMIT 1',
    [hashToken(token)],
  )

  if (!found.rows.length) {
    setSessionCookie(response, '', 0)
    throw httpError(401, 'not_authenticated', 'Your session has expired.')
  }

  return found.rows[0]
}

function handleFailure(error, response) {
  const code = error?.code
  const unavailable = [
    'BOARDWISE_DB_CONFIG', 'ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH',
    '28P01', '3D000', '42P01', '42703',
  ].includes(code) || (typeof code === 'string' && code.startsWith('08'))

  if (unavailable) {
    const message = code === '42P01'
      ? 'The account database has not been initialized. Run npm run migrate.'
      : code === '42703'
        ? 'The account database schema needs updating. Run npm run migrate.'
        : 'The account database is not ready. Check DATABASE_URL and PostgreSQL.'
    return sendJson(response, 503, { error: 'database_unavailable', message })
  }

  console.error('Boardwise API request failed:', error?.message || 'Unknown error')
  return sendJson(response, 500, { error: 'server_error', message: 'Something went wrong. Please try again.' })
}

function validateChessComLookup(request, username, kind) {
  if (!/^[a-z0-9_-]{1,30}$/i.test(username)) {
    throw httpError(400, 'invalid_username', 'Enter a Chess.com username.')
  }
  if (checkRateLimit(request, 'chess-com-' + kind, 20, 60_000)) {
    throw httpError(429, 'rate_limited', 'Too many imports. Try again in a minute.')
  }

}

async function fetchChessComRatings(username) {
  let stats
  try {
    stats = await fetch('https://api.chess.com/pub/player/' + username.toLowerCase() + '/stats', {
      redirect: 'error', signal: AbortSignal.timeout(10_000),
    })
  } catch {
    throw httpError(502, 'chess_com_unavailable', 'Could not load ratings from Chess.com. Try again.')
  }
  if (stats.status === 404) {
    throw httpError(404, 'chess_com_player_missing', 'That Chess.com username was not found.')
  }
  const data = stats.ok ? await stats.json().catch(() => null) : null
  if (!data) throw httpError(502, 'chess_com_unavailable', 'Could not load ratings from Chess.com. Try again.')
  return extractChessComRatings(data)
}

async function chessComRatings(request, response, username) {
  validateChessComLookup(request, username, 'ratings')
  const ratings = await fetchChessComRatings(username)
  if (!ratings) throw httpError(502, 'chess_com_unavailable', 'Could not read ratings from Chess.com. Try again.')
  sendJson(response, 200, { ratings })
}

async function importChessCom(request, response) {
  requireBrowserRequest(request)
  const account = await authenticatedUser(request, response)
  const input = await readJson(request)
  const username = typeof input?.username === 'string' ? input.username.trim() : ''
  validateChessComLookup(request, username, 'import')

  const ratings = await fetchChessComRatings(username)
  if (!ratings) throw httpError(502, 'chess_com_unavailable', 'Could not read ratings from Chess.com. Try again.')

  try {
    const saved = await queryDatabase(
      'UPDATE users SET chess_com_username = $1, chess_com_bullet_rating = $2, chess_com_blitz_rating = $3, chess_com_rapid_rating = $4 WHERE id = $5 RETURNING ' + PUBLIC_USER_COLUMNS,
      [username.toLowerCase(), ratings.bullet ?? null, ratings.blitz ?? null, ratings.rapid ?? null, account.id],
    )
    return sendJson(response, 200, { user: publicUser(saved.rows[0]) })
  } catch (error) {
    if (error.code === '23505' && error.constraint === 'users_chess_com_username_unique') {
      throw httpError(409, 'chess_com_already_linked', 'That Chess.com account is already linked to another Boardwise account.')
    }
    throw error
  }
}

async function readProfilePicture(request) {
  const contentType = String(request.headers['content-type'] || '').split(';')[0].trim().toLowerCase()
  let size = 0
  const chunks = []

  for await (const chunk of request) {
    size += chunk.length
    if (size > MAX_PROFILE_PICTURE_BYTES) {
      throw httpError(413, 'profile_picture_too_large', 'Profile pictures must be 1 MB or smaller.')
    }
    chunks.push(chunk)
  }

  const image = Buffer.concat(chunks)
  const checked = validateProfilePicture(image, contentType)
  if (!checked.ok) throw httpError(checked.status, checked.code, checked.message)
  return image
}

async function profilePicture(request, response, method) {
  const account = await authenticatedUser(request, response)

  if (method === 'GET') {
    const found = await queryDatabase(
      'SELECT profile_picture, profile_picture_content_type FROM users WHERE id = $1 LIMIT 1',
      [account.id],
    )
    const picture = found.rows[0]
    if (!picture?.profile_picture) {
      return sendJson(response, 404, { error: 'picture_not_found', message: 'No profile picture has been saved.' })
    }

    response.statusCode = 200
    response.setHeader('Content-Type', picture.profile_picture_content_type)
    response.setHeader('Content-Length', String(picture.profile_picture.length))
    response.setHeader('Cache-Control', 'private, no-store')
    response.end(picture.profile_picture)
    return
  }

  requireBrowserRequest(request)

  if (method === 'POST') {
    const image = await readProfilePicture(request)
    await queryDatabase(
      "UPDATE users SET profile_picture = $1, profile_picture_content_type = 'image/webp' WHERE id = $2",
      [image, account.id],
    )
    return sendJson(response, 200, { ok: true, hasProfilePicture: true })
  }

  if (method === 'DELETE') {
    await queryDatabase(
      'UPDATE users SET profile_picture = NULL, profile_picture_content_type = NULL WHERE id = $1',
      [account.id],
    )
    return sendJson(response, 200, { ok: true, hasProfilePicture: false })
  }
}

async function chessComAvatar(request, response, username) {
  validateChessComLookup(request, username, 'avatar')
  const options = { redirect: 'error', signal: AbortSignal.timeout(10_000) }
  let image
  try {
    const profile = await fetch('https://api.chess.com/pub/player/' + username.toLowerCase(), options)
    if (profile.status === 404) {
      throw httpError(404, 'chess_com_player_missing', 'That Chess.com username was not found.')
    }
    if (!profile.ok) throw new Error('Chess.com profile request failed')
    const { avatar } = await profile.json()
    if (!avatar) throw httpError(404, 'chess_com_avatar_missing', 'This player has no public profile picture.')
    const url = new URL(avatar)
    if (url.origin !== 'https://images.chesscomfiles.com' || url.username || url.password) {
      throw new Error('Unexpected avatar host')
    }
    image = await fetch(url, options)
  } catch (error) {
    if (error.status) throw error
    throw httpError(502, 'chess_com_unavailable', 'Could not load the Chess.com picture. Try again or import an image file.')
  }

  const type = image.headers.get('content-type')?.split(';')[0]
  if (!image.ok || !image.body || !/^image\/(jpeg|png|webp|gif|avif)$/.test(type)) {
    await image.body?.cancel()
    throw httpError(502, 'chess_com_invalid_avatar', 'Chess.com did not return a supported picture.')
  }
  const chunks = []
  let size = 0
  try {
    for await (const chunk of image.body) {
      size += chunk.length
      if (size > 5 * 1024 * 1024) {
        throw httpError(413, 'chess_com_avatar_too_large', 'That Chess.com profile picture is too large.')
      }
      chunks.push(chunk)
    }
  } catch (error) {
    if (error.status) throw error
    throw httpError(502, 'chess_com_unavailable', 'Could not finish loading the Chess.com picture.')
  }
  response.setHeader('Content-Type', type)
  response.end(Buffer.concat(chunks))
}

async function handle(request, response) {
  response.setHeader('X-Content-Type-Options', 'nosniff')
  response.setHeader('Referrer-Policy', 'same-origin')
  response.setHeader('Cache-Control', 'no-store')

  const { pathname: route, searchParams } = new URL(request.url || '/', 'http://localhost')
  const method = request.method || 'GET'

  try {
    if (route === '/api/health' && method === 'GET') return sendJson(response, 200, { ok: true })
    if (route === '/api/chess-com/ratings' && method === 'GET') return await chessComRatings(request, response, searchParams.get('username') ?? '')
    if (route === '/api/chess-com/import' && method === 'POST') return await importChessCom(request, response)
    if (route === '/api/chess-com/avatar' && method === 'GET') return await chessComAvatar(request, response, searchParams.get('username') ?? '')
    if (route === '/api/profile/picture' && ['GET', 'POST', 'DELETE'].includes(method)) return await profilePicture(request, response, method)
    if (route === '/api/me' && method === 'GET') return await currentUser(request, response)
    if (route === '/api/auth/register' && method === 'POST') return await register(request, response)
    if (route === '/api/auth/login' && method === 'POST') return await login(request, response)
    if (route === '/api/auth/logout' && method === 'POST') return await logout(request, response)
    return sendJson(response, 404, { error: 'not_found', message: 'That API route does not exist.' })
  } catch (error) {
    if (error.status) return sendJson(response, error.status, { error: error.code, message: error.message })
    return handleFailure(error, response)
  }
}

export function authApi(request, response, next = () => {}) {
  if (!request.url || !request.url.startsWith('/api/')) return next()
  void handle(request, response)
}
