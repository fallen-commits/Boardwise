import argon2 from 'argon2'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { connectDatabase, queryDatabase } from './db.js'
import { changeFriendship, friendshipActions, listFriendships, searchFriendships } from './friendships.js'
import { createChallenge, friendGame, friendPlay } from './friend-games.js'
import { validateLogin, validateRegistration } from './validation.js'

const COOKIE_NAME = 'boardwise_session'
const SESSION_SECONDS = 30 * 24 * 60 * 60
const MAX_BODY_BYTES = 16 * 1024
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

async function readJson(request, maxBytes = MAX_BODY_BYTES) {
  if (!String(request.headers['content-type'] || '').toLowerCase().includes('application/json')) {
    throw httpError(415, 'json_required', 'This request must use JSON.')
  }

  let size = 0
  const chunks = []
  for await (const chunk of request) {
    size += chunk.length
    if (size > maxBytes) throw httpError(413, 'body_too_large', 'That request is too large.')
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
  return { id: row.id, username: row.username, createdAt: row.created_at, hasPicture: Boolean(row.has_picture) }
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
      'INSERT INTO users (id, username, username_normalized, email, email_normalized, password_hash) VALUES ($1, $2, $3, $4, $5, $6) RETURNING id, username, created_at',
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
    'SELECT id, username, password_hash, created_at, profile_picture IS NOT NULL AS has_picture FROM users WHERE username_normalized = $1 OR email_normalized = $1 LIMIT 1',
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

async function requireSessionUser(request, response) {
  const token = readCookie(request, COOKIE_NAME)
  if (!token) throw httpError(401, 'not_authenticated', 'You are not signed in.')

  const found = await queryDatabase(
    'SELECT u.id, u.username, u.created_at, u.profile_picture IS NOT NULL AS has_picture FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = $1 AND s.expires_at > NOW() LIMIT 1',
    [hashToken(token)],
  )

  if (!found.rows.length) {
    setSessionCookie(response, '', 0)
    throw httpError(401, 'not_authenticated', 'Your session has expired.')
  }

  return found.rows[0]
}

async function profilePicture(request, response, method, searchParams) {
  const user = await requireSessionUser(request, response)
  if (method === 'GET') {
    const username = (searchParams.get('username') ?? user.username).toLowerCase()
    const { rows } = await queryDatabase('SELECT profile_picture FROM users WHERE username_normalized = $1', [username])
    const source = rows[0]?.profile_picture
    if (!source) throw httpError(404, 'picture_not_found', 'This account has no profile picture.')
    const comma = source.indexOf(',')
    response.setHeader('Content-Type', source.slice(5, source.indexOf(';')))
    return response.end(Buffer.from(source.slice(comma + 1), 'base64'))
  }

  if (method !== 'POST') throw httpError(405, 'invalid_method', 'That picture action is unavailable.')
  requireBrowserRequest(request)
  const input = await readJson(request, 384 * 1024)
  const picture = input?.picture
  if (picture !== null) {
    const match = typeof picture === 'string' && /^data:image\/(webp|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(picture)
    const bytes = match && Buffer.from(match[2], 'base64')
    const validHeader = match && (match[1] === 'webp'
      ? bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP'
      : bytes.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex')))
    if (!validHeader || bytes.toString('base64') !== match[2] || bytes.length > 280 * 1024) {
      throw httpError(400, 'invalid_picture', 'Choose a supported profile picture and try again.')
    }
  }
  if (picture !== null && input.onlyIfMissing === true) {
    await queryDatabase('UPDATE users SET profile_picture = $1 WHERE id = $2 AND profile_picture IS NULL', [picture, user.id])
  } else {
    await queryDatabase('UPDATE users SET profile_picture = $1 WHERE id = $2', [picture, user.id])
  }
  return sendJson(response, 200, { ok: true })
}

async function friendGameApi(request, response, method, searchParams) {
  const user = await requireSessionUser(request, response)
  if (method === 'GET') {
    const id = searchParams.get('id')
    return sendJson(response, 200, id ? { game: await friendGame(user.id, id) } : await friendPlay(user.id))
  }
  if (method !== 'POST') throw httpError(405, 'invalid_method', 'That match action is unavailable.')
  requireBrowserRequest(request)
  const input = await readJson(request)
  if (!input?.action) throw httpError(400, 'invalid_action', 'Choose a match action.')
  const game = input.action === 'challenge'
    ? await createChallenge(user.id, input)
    : await friendGame(user.id, input.id, input)
  return sendJson(response, 200, { game })
}

async function socialApi(request, response, route, method, searchParams) {
  const user = await requireSessionUser(request, response)
  if (route === '/api/social' && method === 'GET') {
    return sendJson(response, 200, await listFriendships(user.id))
  }
  if (route === '/api/social/search' && method === 'GET') {
    const prefix = (searchParams.get('q') ?? '').trim().toLowerCase()
    if (!/^[a-z0-9_]{2,20}$/.test(prefix)) {
      throw httpError(400, 'invalid_search', 'Enter at least two characters of a username.')
    }
    return sendJson(response, 200, { users: await searchFriendships(user.id, prefix) })
  }
  if (route !== '/api/social' || method !== 'POST') {
    throw httpError(405, 'invalid_method', 'That friendship action is unavailable.')
  }

  requireBrowserRequest(request)
  const input = await readJson(request)
  const action = input?.action
  const username = typeof input?.username === 'string' ? input.username.trim().toLowerCase() : ''
  if ((action !== 'send' && !friendshipActions.has(action)) || !/^[a-z0-9_]{3,20}$/.test(username)) {
    throw httpError(400, 'invalid_friendship_action', 'Choose a valid username and friendship action.')
  }
  const { rows } = await queryDatabase('SELECT id FROM users WHERE username_normalized = $1', [username])
  const target = rows[0]
  if (!target) throw httpError(404, 'user_not_found', 'That Boardwise user was not found.')
  if (target.id === user.id) throw httpError(400, 'self_request', 'You cannot add yourself as a friend.')
  if (!await changeFriendship(action, user.id, target.id)) {
    throw httpError(409, 'friendship_conflict', 'That friendship or request has already changed.')
  }
  return sendJson(response, 200, { ok: true })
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

function handleFailure(error, response) {
  const code = error?.code
  const unavailable = [
    'BOARDWISE_DB_CONFIG', 'ECONNREFUSED', 'ENOTFOUND', 'EHOSTUNREACH',
    '28P01', '3D000', '42P01',
  ].includes(code) || (typeof code === 'string' && code.startsWith('08'))

  if (unavailable) {
    const message = code === '42P01'
      ? 'The account database has not been initialized. Run npm run migrate.'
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

async function chessComRatings(request, response, username) {
  validateChessComLookup(request, username, 'ratings')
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
  const ratings = {}
  for (const mode of ['bullet', 'blitz', 'rapid']) {
    const rating = data['chess_' + mode]?.last?.rating
    if (Number.isInteger(rating) && rating > 0) ratings[mode] = rating
  }
  sendJson(response, 200, { ratings })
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
    if (route === '/api/chess-com/avatar' && method === 'GET') return await chessComAvatar(request, response, searchParams.get('username') ?? '')
    if (route === '/api/me' && method === 'GET') {
      return sendJson(response, 200, { user: publicUser(await requireSessionUser(request, response)) })
    }
    if (route === '/api/friend-games') return await friendGameApi(request, response, method, searchParams)
    if (route === '/api/profile-picture') return await profilePicture(request, response, method, searchParams)
    if (route === '/api/social' || route === '/api/social/search') {
      return await socialApi(request, response, route, method, searchParams)
    }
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
