import assert from 'node:assert/strict'
import { test } from 'node:test'
import { simulate, pathGenerator } from '../src/paths.js'
import { hestonCall } from '../test-support/heston.js'

const heston = { kappa: 2, longVariance: .04, volOfVol: .35, rho: -.7 }
const jumps = { intensity: 3, mean: -.12, sd: .22 }
const q = { spot: 100, strike: 105, time: 1, steps: 192, vol: .2, rate: .04, yieldRate: .01 }

test('seeded GBM, Heston and jump paths reproduce, with and without combinations', () => {
  for (const model of [{}, { heston }, { jumps }, { heston, jumps }]) {
    const a = simulate({ ...q, ...model }, 7)
    assert.deepEqual(a, simulate({ ...q, ...model }, 7))
    assert.notDeepEqual(a, simulate({ ...q, ...model }, 8))
    assert.equal(a.length, q.steps+1)
    assert.ok(a.every(x => x > 0 && Number.isFinite(x)))
  }
  assert.deepEqual(simulate(q, 1), simulate({ ...q, jumps: { ...jumps, intensity: 0 } }, 1))
  assert.throws(() => simulate({ ...q, heston: { ...heston, rho: 2 } }, 1))
})

function estimate(model, payoff, n) {
  let sum = 0, squares = 0
  const next = pathGenerator(model, 13079)
  for (let i = 0; i < n; i++) {
    const x = payoff(next().at(-1))
    sum += x
    squares += x*x
  }
  return { mean: sum/n, se: Math.sqrt((squares/n-(sum/n)**2)/(n-1)) }
}

test('martingale check including multiple jumps per observation', () => {
  for (const model of [{}, { jumps }]) {
    const { mean, se } = estimate({ ...q, ...model, steps: 2 }, s => s, 80000)
    assert.ok(Math.abs(mean-100*Math.exp(.03)) < 3.5*se)
  }
})

test('full truncation vs characteristic-function Heston call', t => {
  const model = { ...q, heston }
  const price = hestonCall(model)
  assert.ok(Math.abs(price-hestonCall(model, 8000)) < 1e-9)
  const { mean, se } = estimate(model, s => Math.exp(-.04)*Math.max(0,s-q.strike), 60000)
  t.diagnostic(JSON.stringify({ price, mean, se }))
  assert.ok(Math.abs(mean-price) < 3.5*se && se < .055)
})
