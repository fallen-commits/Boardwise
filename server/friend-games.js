import { randomUUID } from 'node:crypto'
import { Chess } from 'chess.js'
import { connectDatabase, queryDatabase } from './db.js'

const timeControls = { bullet: [1, 2], blitz: [3, 5], rapid: [10, 15, 30] }
const gameQuery = `SELECT g.*, a.username AS challenger_name, b.username AS opponent_name
  FROM friend_games g JOIN users a ON a.id = g.challenger JOIN users b ON b.id = g.opponent`

function fail(status, message) {
  throw Object.assign(new Error(message), { status, code: 'friend_game_error' })
}

function gameView(row, userId) {
  return {
    id: row.id, challenger: row.challenger_name, opponent: row.opponent_name,
    incoming: row.opponent === userId, color: row.white === userId ? 'w' : 'b',
    speed: row.speed, minutes: row.minutes, rated: row.rated, status: row.status,
    pgn: row.pgn, whiteMs: row.white_ms, blackMs: row.black_ms,
    turnStartedAt: row.turn_started_at, result: row.result, serverTime: Date.now(),
  }
}

export async function friendPlay(userId) {
  const [games, friends] = await Promise.all([
    queryDatabase(`${gameQuery} WHERE $1 IN (g.challenger, g.opponent)
      AND g.status IN ('pending', 'active') ORDER BY g.created_at DESC`, [userId]),
    queryDatabase(`SELECT u.username, u.profile_picture IS NOT NULL AS "hasPicture",
      jsonb_build_object('bullet', COALESCE(bullet.elo, 800), 'blitz', COALESCE(blitz.elo, 800),
        'rapid', COALESCE(rapid.elo, 800)) AS ratings
      FROM friendships f JOIN users u ON u.id = CASE WHEN f.user_low = $1 THEN f.user_high ELSE f.user_low END
      LEFT JOIN friend_game_ratings bullet ON bullet.user_id = u.id AND bullet.speed = 'bullet'
      LEFT JOIN friend_game_ratings blitz ON blitz.user_id = u.id AND blitz.speed = 'blitz'
      LEFT JOIN friend_game_ratings rapid ON rapid.user_id = u.id AND rapid.speed = 'rapid'
      WHERE $1 IN (f.user_low, f.user_high) AND f.accepted_at IS NOT NULL ORDER BY u.username_normalized`, [userId]),
  ])
  return { games: games.rows.map(row => gameView(row, userId)), friends: friends.rows }
}

export async function createChallenge(userId, { username, speed, minutes, color, rated }) {
  if (typeof username !== 'string' || !Object.hasOwn(timeControls, speed) ||
    !timeControls[speed].includes(minutes) || !['w', 'b'].includes(color) || typeof rated !== 'boolean') {
    fail(400, 'Choose a valid friend, time control, and color.')
  }
  const id = randomUUID()
  const result = await queryDatabase(`INSERT INTO friend_games
    (id, challenger, opponent, white, speed, minutes, rated, status, white_ms, black_ms)
    SELECT $1, $2, u.id, CASE WHEN $3 = 'w' THEN $2 ELSE u.id END, $4, $5, $6, 'pending', $7, $7
    FROM users u JOIN friendships f ON f.user_low = LEAST($2::uuid, u.id) AND f.user_high = GREATEST($2::uuid, u.id)
    WHERE u.username_normalized = $8 AND f.accepted_at IS NOT NULL
    ON CONFLICT DO NOTHING`, [id, userId, color, speed, minutes, rated, minutes * 60000, username.toLowerCase()])
  if (!result.rowCount) fail(409, 'Choose an existing friend with no open challenge or match between you.')
  return friendGame(userId, id)
}

async function updateRatings(client, row, result) {
  const ids = [row.challenger, row.opponent].sort()
  await client.query(`INSERT INTO friend_game_ratings (user_id, speed)
    SELECT id, $2 FROM unnest($1::uuid[]) AS id ORDER BY id ON CONFLICT DO NOTHING`, [ids, row.speed])
  const { rows } = await client.query(`SELECT user_id, elo FROM friend_game_ratings
    WHERE user_id = ANY($1::uuid[]) AND speed = $2 ORDER BY user_id FOR UPDATE`, [ids, row.speed])
  const white = rows.find(rating => rating.user_id === row.white)
  const black = rows.find(rating => rating.user_id !== row.white)
  const score = result.startsWith('White wins') ? 1 : result.startsWith('Black wins') ? 0 : 0.5
  const delta = Math.round(32 * (score - 1 / (1 + 10 ** ((black.elo - white.elo) / 400))))
  await client.query(`UPDATE friend_game_ratings SET elo = GREATEST(0, elo + CASE WHEN user_id = $1 THEN $3::integer ELSE -$3::integer END)
    WHERE user_id = ANY($2::uuid[]) AND speed = $4`, [row.white, ids, delta, row.speed])
}

export async function friendGame(userId, id, input = {}) {
  if (typeof id !== 'string' || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id)) fail(404, 'Match not found.')
  const client = await connectDatabase()
  try {
    await client.query('BEGIN')
    const { rows } = await client.query(`${gameQuery} WHERE g.id = $1 AND $2 IN (g.challenger, g.opponent) FOR UPDATE OF g`, [id, userId])
    const row = rows[0]
    if (!row) fail(404, 'Match not found.')
    const { action } = input
    const previousStatus = row.status
    const now = Date.now()
    if (row.status === 'pending' && action) {
      if (action === 'accept' && row.opponent === userId) {
        row.status = 'active'
        row.turn_started_at = new Date(now)
      } else if ((action === 'decline' && row.opponent === userId) || (action === 'cancel' && row.challenger === userId)) {
        row.status = 'closed'
      } else fail(409, 'That challenge action is unavailable.')
    } else if (row.status === 'active') {
      const chess = new Chess()
      if (row.pgn) chess.loadPgn(row.pgn)
      const turn = chess.turn()
      const clock = turn === 'w' ? 'white_ms' : 'black_ms'
      const remaining = Math.max(0, row[clock] - Math.max(0, now - row.turn_started_at.getTime()))
      const player = row.white === userId ? 'w' : 'b'
      if (!remaining) {
        row[clock] = 0
        row.result = (turn === 'w' ? 'Black' : 'White') + ' wins on time'
      } else if (action === 'resign') {
        row[clock] = remaining
        row.result = (player === 'w' ? 'Black' : 'White') + ' wins by resignation'
      } else if (action === 'move') {
        if (turn !== player) fail(409, 'Wait for your turn.')
        try { chess.move({ from: input.from, to: input.to, promotion: input.promotion }) }
        catch { fail(400, 'That move is illegal.') }
        row[clock] = remaining
        row.turn_started_at = new Date(now)
        row.pgn = chess.pgn()
        if (chess.isCheckmate()) row.result = (turn === 'w' ? 'White' : 'Black') + ' wins by checkmate'
        else if (chess.isDraw()) row.result = 'Draw'
      } else if (action) fail(409, 'That match action is unavailable.')
      if (row.result) {
        row.status = 'finished'
        row.turn_started_at = null
        if (row.rated) await updateRatings(client, row, row.result)
      }
    } else if (action) fail(409, 'That match has ended.')
    if (action || row.status !== previousStatus) {
      await client.query(`UPDATE friend_games SET status=$2, pgn=$3, white_ms=$4, black_ms=$5,
        turn_started_at=$6, result=$7 WHERE id=$1`,
      [id, row.status, row.pgn, row.white_ms, row.black_ms, row.turn_started_at, row.result])
    }
    await client.query('COMMIT')
    return gameView(row, userId)
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
