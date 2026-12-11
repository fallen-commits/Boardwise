import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { createServer } from 'node:http'
import test from 'node:test'
import pg from 'pg'

const databaseUrl = process.env.BOARDWISE_TEST_DATABASE_URL
const empty = { friends: [], incoming: [], outgoing: [] }
const picture = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a5ZkAAAAASUVORK5CYII='

test('PostgreSQL enforces and persists friendships, friend matches, and ratings', {
  skip: databaseUrl ? false : 'Set BOARDWISE_TEST_DATABASE_URL to run PostgreSQL integration tests.',
}, async () => {
  const admin = new pg.Client({ connectionString: databaseUrl })
  const schema = 'friendship_test_' + randomUUID().replaceAll('-', '')
  await admin.connect()
  let server
  let closeDatabase
  try {
    await admin.query(`CREATE SCHEMA ${schema}`)
    const url = new URL(databaseUrl)
    url.searchParams.set('options', '-c search_path=' + schema)
    process.env.DATABASE_URL = url.toString()
    execFileSync(process.execPath, ['server/migrate.js'], { stdio: 'pipe' })
    const { authApi } = await import('../server/api.js')
    const database = await import('../server/db.js')
    closeDatabase = database.closeDatabase
    server = createServer(authApi)
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const origin = 'http://127.0.0.1:' + server.address().port

    async function request(path, { cookie, body, csrf = true } = {}) {
      const headers = {}
      if (cookie) headers.Cookie = cookie
      if (body !== undefined) {
        headers['Content-Type'] = 'application/json'
        if (csrf) headers['X-Boardwise-Request'] = '1'
      }
      const response = await fetch(origin + '/api' + path, {
        headers, method: body === undefined ? 'GET' : 'POST',
        body: body === undefined ? undefined : JSON.stringify(body),
      })
      return {
        status: response.status,
        data: response.headers.get('content-type')?.startsWith('image/')
          ? Buffer.from(await response.arrayBuffer()) : await response.json(),
        cookie: response.headers.get('set-cookie')?.split(';')[0],
      }
    }

    const joinDates = new Map()
    const password = 'FriendshipTestPassword2026'
    async function register(username) {
      const result = await request('/auth/register', { body: { username, email: username + '@example.test', password } })
      assert.equal(result.status, 201, JSON.stringify(result.data))
      joinDates.set(username, result.data.user.createdAt)
      return result
    }
    async function login(username) {
      const result = await request('/auth/login', { body: { identifier: username, password } })
      assert.equal(result.status, 200)
      return result.cookie
    }
    async function logout(cookie) {
      assert.equal((await request('/auth/logout', { cookie, body: {} })).status, 200)
      assert.equal((await request('/social', { cookie })).status, 401)
    }
    const act = (cookie, action, username, extra = {}) => request('/social', {
      cookie, body: { action, username, ...extra },
    })
    async function expectLists(cookie, expected) {
      const result = await request('/social', { cookie })
      assert.equal(result.status, 200)
      const lists = { ...empty, ...expected }
      for (const [list, entries] of Object.entries(lists)) {
        assert.deepEqual(result.data[list], entries.map(entry => ({ ...entry, createdAt: joinDates.get(entry.username) })))
      }
    }

    const alice = await register('Alice_Test')
    const bob = await register('Bob_Test')
    const third = await register('Other_Test')
    let aliceCookie = alice.cookie
    let bobCookie = bob.cookie
    assert.equal((await request('/social')).status, 401)
    assert.equal((await request('/social/search?q=bo')).status, 401)
    assert.equal((await act(undefined, 'send', 'Bob_Test')).status, 401)
    assert.equal((await request('/social', { cookie: aliceCookie, csrf: false, body: { action: 'send', username: 'Bob_Test' } })).status, 403)
    assert.equal((await act(aliceCookie, 'send', 'ALICE_TEST')).status, 400)
    assert.equal((await act(aliceCookie, 'send', 'Missing_Test')).status, 404)
    assert.equal((await act(aliceCookie, 'approve', 'Bob_Test')).status, 400)

    const matches = await request('/social/search?q=BOB_', { cookie: aliceCookie })
    assert.deepEqual(matches.data, { users: [{ username: 'Bob_Test', createdAt: joinDates.get('Bob_Test'), hasPicture: false, relationship: 'available' }] })
    assert.deepEqual((await request('/social/search?q=alice', { cookie: aliceCookie })).data, { users: [] })
    const simultaneous = await Promise.all([
      act(aliceCookie, 'send', 'Bob_Test', { userId: third.data.user.id }),
      act(bobCookie, 'send', 'Alice_Test'),
    ])
    assert.deepEqual(simultaneous.map(result => result.status).sort(), [200, 409])
    const aliceSent = simultaneous[0].status === 200
    const [senderCookie, receiverCookie, senderName, receiverName] = aliceSent
      ? [aliceCookie, bobCookie, 'Alice_Test', 'Bob_Test']
      : [bobCookie, aliceCookie, 'Bob_Test', 'Alice_Test']
    await expectLists(senderCookie, { outgoing: [{ username: receiverName, hasPicture: false }] })
    await expectLists(receiverCookie, { incoming: [{ username: senderName, hasPicture: false }] })
    assert.equal((await act(senderCookie, 'accept', receiverName)).status, 409)
    assert.equal((await act(receiverCookie, 'cancel', senderName)).status, 409)
    assert.equal((await act(third.cookie, 'accept', senderName)).status, 409)
    assert.equal((await act(senderCookie, 'cancel', receiverName)).status, 200)
    await expectLists(receiverCookie, {})
    assert.equal((await act(aliceCookie, 'send', 'Bob_Test')).status, 200)
    assert.equal((await act(bobCookie, 'decline', 'Alice_Test')).status, 200)
    await expectLists(aliceCookie, {})

    assert.equal((await act(aliceCookie, 'send', 'Bob_Test')).status, 200)
    await logout(aliceCookie)
    await logout(bobCookie)
    aliceCookie = await login('Alice_Test')
    bobCookie = await login('Bob_Test')
    await expectLists(aliceCookie, { outgoing: [{ username: 'Bob_Test', hasPicture: false }] })
    await expectLists(bobCookie, { incoming: [{ username: 'Alice_Test', hasPicture: false }] })
    assert.equal((await act(bobCookie, 'accept', 'Alice_Test')).status, 200)
    assert.equal((await act(aliceCookie, 'send', 'Bob_Test')).status, 409)
    assert.equal((await act(bobCookie, 'accept', 'Alice_Test')).status, 409)
    await logout(aliceCookie)
    await logout(bobCookie)
    aliceCookie = await login('Alice_Test')
    bobCookie = await login('Bob_Test')
    await expectLists(aliceCookie, { friends: [{ username: 'Bob_Test', hasPicture: false }] })
    await expectLists(bobCookie, { friends: [{ username: 'Alice_Test', hasPicture: false }] })

    const avatar = '/profile-picture'
    assert.equal((await request(avatar + '?username=Bob_Test')).status, 401)
    assert.equal((await request(avatar, { body: { picture } })).status, 401)
    assert.equal((await request(avatar, { cookie: bobCookie, csrf: false, body: { picture } })).status, 403)
    assert.equal((await request(avatar, { cookie: bobCookie, body: { picture: 'data:image/svg+xml;base64,PHN2Zz4=' } })).status, 400)
    assert.equal((await request(avatar, { cookie: bobCookie, body: { picture, userId: alice.data.user.id } })).status, 200)
    assert.equal((await request(avatar, { cookie: aliceCookie })).status, 404)
    await expectLists(aliceCookie, { friends: [{ username: 'Bob_Test', hasPicture: true }] })
    assert.deepEqual((await request(avatar + '?username=Bob_Test', { cookie: aliceCookie })).data,
      Buffer.from(picture.split(',')[1], 'base64'))
    await logout(bobCookie)
    bobCookie = await login('Bob_Test')
    assert.equal((await request('/me', { cookie: bobCookie })).data.user.hasPicture, true)
    assert.equal((await request(avatar, { cookie: bobCookie, body: { picture: null } })).status, 200)
    assert.equal((await request(avatar + '?username=Bob_Test', { cookie: aliceCookie })).status, 404)
    await expectLists(aliceCookie, { friends: [{ username: 'Bob_Test', hasPicture: false }] })

    const play = '/friend-games'
    const getPlay = (cookie, id) => request(play + (id ? '?id=' + id : ''), { cookie })
    const gameAction = (cookie, action, values = {}) => request(play, { cookie, body: { action, ...values } })
    const challenge = { username: 'Bob_Test', speed: 'blitz', minutes: 5, color: 'w', rated: true }
    assert.equal((await getPlay()).status, 401)
    assert.equal((await gameAction(third.cookie, 'challenge', challenge)).status, 409)
    assert.equal((await gameAction(aliceCookie, 'challenge', { ...challenge, minutes: 30 })).status, 400)
    const pending = await gameAction(aliceCookie, 'challenge', challenge)
    assert.equal(pending.status, 200, JSON.stringify(pending.data))
    const { id } = pending.data.game
    assert.equal((await getPlay(third.cookie, id)).status, 404)
    assert.equal((await gameAction(aliceCookie, 'accept', { id })).status, 409)
    assert.equal((await gameAction(aliceCookie, 'challenge', challenge)).status, 409)
    assert.equal((await getPlay(bobCookie)).data.games[0].incoming, true)
    const accepted = await gameAction(bobCookie, 'accept', { id })
    assert.equal(accepted.status, 200, JSON.stringify(accepted.data))
    assert.equal(accepted.data.game.color, 'b')
    assert.equal((await gameAction(bobCookie, 'move', { id, from: 'e7', to: 'e5' })).status, 409)
    assert.equal((await gameAction(aliceCookie, 'move', { id, from: 'e2', to: 'e5' })).status, 400)
    assert.equal((await gameAction(aliceCookie, 'move', { id, from: 'e2', to: 'e4' })).status, 200)
    assert.match((await getPlay(bobCookie, id)).data.game.pgn, /1\. e4/)
    assert.equal((await gameAction(bobCookie, 'move', { id, from: 'e7', to: 'e5' })).status, 200)
    const resigned = await gameAction(bobCookie, 'resign', { id })
    assert.equal(resigned.status, 200, JSON.stringify(resigned.data))
    assert.equal(resigned.data.game.result, 'White wins by resignation')
    assert.equal((await gameAction(bobCookie, 'resign', { id })).status, 409)
    assert.deepEqual((await getPlay(aliceCookie)).data.friends[0].ratings, { bullet: 800, blitz: 784, rapid: 800 })
    assert.deepEqual((await getPlay(bobCookie)).data.friends[0].ratings, { bullet: 800, blitz: 816, rapid: 800 })
    const rematch = await gameAction(aliceCookie, 'challenge', { ...challenge, rated: false })
    assert.equal((await gameAction(aliceCookie, 'cancel', { id: rematch.data.game.id })).data.game.status, 'closed')
    const timed = await gameAction(aliceCookie, 'challenge', { ...challenge, rated: false })
    assert.equal((await gameAction(bobCookie, 'accept', { id: timed.data.game.id })).status, 200)
    await database.queryDatabase("UPDATE friend_games SET turn_started_at = NOW() - INTERVAL '10 minutes' WHERE id = $1", [timed.data.game.id])
    assert.equal((await getPlay(bobCookie, timed.data.game.id)).data.game.result, 'Black wins on time')
    assert.equal((await getPlay(aliceCookie)).data.friends[0].ratings.blitz, 784)

    const [low, high] = [alice.data.user.id, bob.data.user.id].sort()
    const insert = 'INSERT INTO friendships (user_low, user_high, requested_by) VALUES ($1,$2,$3)'
    await assert.rejects(database.queryDatabase(insert, [low, high, low]), { code: '23505' })
    await assert.rejects(database.queryDatabase(insert, [high, low, high]), { code: '23514' })
    await assert.rejects(database.queryDatabase(insert, [low, low, low]), { code: '23514' })
    assert.equal((await act(third.cookie, 'remove', 'Alice_Test')).status, 409)
    assert.equal((await act(bobCookie, 'remove', 'Alice_Test')).status, 200)
    await expectLists(aliceCookie, {})
    await expectLists(bobCookie, {})
  } finally {
    if (server?.listening) await new Promise(resolve => server.close(resolve))
    if (closeDatabase) await closeDatabase()
    await admin.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`)
    await admin.end()
  }
})
