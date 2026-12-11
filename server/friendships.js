import { queryDatabase } from './db.js'

export async function listFriendships(userId) {
  const { rows } = await queryDatabase(
    `SELECT u.username, u.created_at AS "createdAt", u.profile_picture IS NOT NULL AS "hasPicture", f.requested_by, f.accepted_at
     FROM friendships f
     JOIN users u ON u.id = CASE WHEN f.user_low = $1 THEN f.user_high ELSE f.user_low END
     WHERE $1 IN (f.user_low, f.user_high)
     ORDER BY u.username_normalized`,
    [userId],
  )
  const lists = { friends: [], incoming: [], outgoing: [] }
  for (const row of rows) {
    const list = row.accepted_at ? 'friends' : row.requested_by === userId ? 'outgoing' : 'incoming'
    lists[list].push({ username: row.username, createdAt: row.createdAt, hasPicture: row.hasPicture })
  }
  return lists
}

export async function searchFriendships(userId, prefix) {
  const { rows } = await queryDatabase(
    `SELECT u.username, u.created_at AS "createdAt", u.profile_picture IS NOT NULL AS "hasPicture",
       CASE WHEN f.accepted_at IS NOT NULL THEN 'friend'
            WHEN f.requested_by = $1 THEN 'outgoing'
            WHEN f.requested_by IS NOT NULL THEN 'incoming'
            ELSE 'available' END AS relationship
     FROM users u
     LEFT JOIN friendships f ON f.user_low = LEAST($1::uuid, u.id) AND f.user_high = GREATEST($1::uuid, u.id)
     WHERE u.id <> $1 AND starts_with(u.username_normalized, $2)
     ORDER BY (u.username_normalized = $2) DESC, u.username_normalized
     LIMIT 20`,
    [userId, prefix],
  )
  return rows
}

export async function sendFriendRequest(userId, targetId) {
  const result = await queryDatabase(
    `INSERT INTO friendships (user_low, user_high, requested_by)
     VALUES (LEAST($1::uuid, $2::uuid), GREATEST($1::uuid, $2::uuid), $1)
     ON CONFLICT (user_low, user_high) DO NOTHING`,
    [userId, targetId],
  )
  return result.rowCount === 1
}

const pair = 'user_low = LEAST($1::uuid, $2::uuid) AND user_high = GREATEST($1::uuid, $2::uuid)'

export const friendshipActions = new Map([
  ['accept', `UPDATE friendships SET accepted_at = NOW()
    WHERE ${pair} AND accepted_at IS NULL AND requested_by = $2`],
  ['decline', `DELETE FROM friendships WHERE ${pair} AND accepted_at IS NULL AND requested_by = $2`],
  ['cancel', `DELETE FROM friendships WHERE ${pair} AND accepted_at IS NULL AND requested_by = $1`],
  ['remove', `DELETE FROM friendships WHERE ${pair} AND accepted_at IS NOT NULL`],
])

export async function changeFriendship(action, userId, targetId) {
  if (action === 'send') return sendFriendRequest(userId, targetId)
  const result = await queryDatabase(friendshipActions.get(action), [userId, targetId])
  return result.rowCount === 1
}
