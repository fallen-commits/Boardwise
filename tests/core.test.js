import test from 'node:test'
import assert from 'node:assert/strict'
import { newGame, position, submitMove, outcome, drawClaim, importPgn, exportPgn, restoreGame, uci } from '../src/core/game.js'
import { createClock, remainingAt, pauseClock, startClock, switchClock, formatClock } from '../src/core/clock.js'

function play(moves, game = newGame()) {
  return moves.reduce((state, move) => {
    const result = submitMove(state, move)
    assert.ok(result, 'Expected legal move ' + move)
    return result.game
  }, game)
}

test('illegal moves and player permissions preserve position', () => {
  const game = newGame()
  assert.equal(submitMove(game, 'e2e5'), null)
  assert.equal(submitMove(game, 'e2e4', ['b']), null)
  assert.equal(uci(submitMove(game, 'e4').move), 'e2e4')
})

test('castling, en passant and all promotions', () => {
  for (const [move, square] of [['O-O', 'f1'], ['O-O-O', 'd1']]) {
    const game = play([move], newGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'))
    assert.equal(position(game).get(square).type, 'r')
  }
  const ep = play(['e4','a6','e5','d5','exd6'])
  assert.equal(position(ep).get('d5'), undefined)
  for (const type of ['q','r','b','n']) {
    const game = play(['a7a8' + type], newGame('7k/P7/8/8/8/8/8/7K w - - 0 1'))
    assert.equal(position(game).get('a8').type, type)
  }
})

test('checkmate, check, stalemate and dead material', () => {
  const mate = position(play(['f3','e5','g4','Qh4#']))
  assert.ok(mate.isCheck())
  assert.deepEqual(outcome(mate), { reason: 'Checkmate', winner: 'b' })
  assert.equal(outcome(position(newGame('7k/5K2/6Q1/8/8/8/8/8 b - - 0 1'))).reason, 'Stalemate')
  assert.equal(outcome(position(newGame('7k/8/8/8/8/8/8/7K w - - 0 1'))).reason, 'Insufficient material')
})

test('claimable draws and automatic draws have separate thresholds', () => {
  const cycle = ['Nf3','Nf6','Ng1','Ng8']
  const twice = position(play([...cycle, ...cycle]))
  assert.equal(drawClaim(twice), 'Threefold repetition')
  assert.equal(outcome(twice), null)
  assert.equal(outcome(position(play(Array.from({length: 4}, () => cycle).flat()))).reason, 'Fivefold repetition')
  const before = position(newGame('7k/8/8/8/8/8/8/R6K w - - 99 1'))
  assert.equal(drawClaim(before, 'Ra2'), 'Fifty-move rule')
  assert.match(before.fen(), /99 1$/)
  assert.equal(outcome(position(newGame('7k/8/8/8/8/8/8/R6K w - - 150 1'))).reason, 'Seventy-five-move rule')
})

test('FEN, PGN, undo, redo, branching and restoration', () => {
  const game = importPgn('1. e4 e5 2. Nf3 *')
  assert.equal(position(game, 1).turn(), 'b')
  assert.equal(position(game, 2).turn(), 'w')
  assert.deepEqual(importPgn(exportPgn(game)).moves, game.moves)
  assert.deepEqual(restoreGame(JSON.stringify(game)), game)
  assert.deepEqual(submitMove({ ...game, cursor: 1 }, 'c5').game.moves, ['e2e4', 'c7c5'])
  assert.throws(() => position(newGame('invalid fen')))
})

test('timestamp clocks pause, switch, increment and expire', () => {
  const start = startClock(createClock(10, 2), 'w', 100)
  assert.deepEqual(remainingAt(start, 4100), { w: 6000, b: 10000 })
  assert.equal(remainingAt(pauseClock(start, 4100), 99999).w, 6000)
  const moved = switchClock(start, 'w', 'b', 4100)
  assert.deepEqual(remainingAt(moved, 9100), { w: 8000, b: 5000 })
  assert.equal(remainingAt(moved, 99999).b, 0)
  assert.equal(formatClock(59901), '01:00')
  assert.equal(formatClock(10001), '00:11')
  assert.equal(formatClock(10000), '0:10.00')
  assert.equal(formatClock(9007), '0:09.01')
  assert.equal(formatClock(1), '0:00.01')
  assert.equal(formatClock(0), '0:00.00')
})

test('rejects FEN positions that could expose impossible legal moves', () => {
  assert.throws(() => newGame('Kk6/8/8/8/8/8/8/8 w - - 0 1'), /just moved/)
  assert.throws(() => newGame('4k3/8/8/8/8/8/8/4K3 w KQ - 0 1'), /Castling rights/)
  assert.throws(() => newGame('4k3/8/8/4P3/8/8/8/4K3 w - d6 0 1'), /En passant/)
  assert.doesNotThrow(() => newGame('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'))
})
