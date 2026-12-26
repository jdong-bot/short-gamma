import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createGame, advance, hedgeNow, snapshot, prepareBenchmarks, scoreGame } from '../src/game.js'
import { settle } from '../src/hedge.js'

test('one observation every 500 ms, immutable controls, duplicate taps and expiry', () => {
  const start = createGame(1234)
  assert.deepEqual(snapshot(start), snapshot(createGame(1234)))
  const first = hedgeNow(start)
  assert.equal(hedgeNow(first), first)
  assert.equal(snapshot(start).shares, 0)
  assert.equal(snapshot(first).shares, snapshot(first).delta)
  assert.equal(snapshot(advance(first, 499)).spot, 100)
  assert.notEqual(snapshot(advance(first, 500)).spot, 100)
  const last = advance(first, 59999)
  assert.equal(snapshot(last).tick, 119)
  const end = advance(last, 61000)
  assert.equal(hedgeNow(end), end)
  assert.equal(snapshot(end).done, true)
  assert.throws(() => advance(last, 1))
  assert.throws(() => scoreGame(last))
})

test('same path, exact date replay, percentile midranks and reusable benchmarks', t => {
  const before = performance.now()
  const bank = prepareBenchmarks()
  const ready = performance.now()
  assert.equal(bank.length, 2000)
  let state = createGame(7)
  for (let day = 0; day < 30; day++) state = hedgeNow(advance(state, day*2000))
  const final = advance(state, 60000)
  const result = scoreGame(final, bank)
  const scored = performance.now()
  assert.deepEqual(result.you, result.daily)
  assert.deepEqual(result, scoreGame(final, bank))
  const skipped = scoreGame(advance(createGame(7),60000), bank)
  assert.deepEqual(skipped.you, result.never)
  assert.equal(skipped.you.percentile.costs, 50)
  const ranks = bank.filter(m => settle(m,{ every: 4 }).pnl < result.you.pnl).length
  assert.equal(result.you.percentile.pnl, ranks/20)
  for (const row of Object.values(result)) {
    assert.ok(Math.abs(row.pnl+row.costs-row.error) < 1e-12)
    assert.ok(Object.values(row.percentile).every(x => x >= 0 && x <= 100))
  }
  t.diagnostic('2,000 paths in '+(ready-before).toFixed(0)+' ms, score in '+(scored-ready).toFixed(0)+' ms')
})
