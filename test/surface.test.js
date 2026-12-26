import { test } from 'node:test'
import assert from 'node:assert/strict'
import { totalVariance, density, checkSurface, surfaceGrid } from '../src/surface.js'
import { blackScholes } from '../src/black.js'

test('SSVI anchors the one-year ATM and flat smiles', () => {
  assert.ok(Math.abs(totalVariance(0, 1) - .04) < 1e-14)
  assert.equal(totalVariance(.7, .2, { curvature: 0 }), totalVariance(0, .2, { curvature: 0 }))
  const grid = surfaceGrid({}, { rows: 3, columns: 5 })
  assert.equal(grid.length, 3)
  assert.equal(grid[0].length, 5)
  assert.equal(grid[0][2].k, 0)
  for (const row of grid) for (const p of row)
    assert.ok(Math.abs(p.vol**2 * p.time - p.w) < 1e-14)
  assert.throws(() => totalVariance(0, 1, { skew: 1 }))
})

test('separates proofs, witnessed violations and inconclusive bounds', () => {
  assert.equal(checkSurface().butterfly, 'pass')
  assert.equal(checkSurface().calendar, 'pass')
  const inverted = { term: -1 }
  assert.equal(checkSurface(inverted).calendar, 'fail')
  assert.ok(totalVariance(0, 2, inverted) < totalVariance(0, 1, inverted))
  assert.equal(checkSurface(inverted, .8).calendar, 'pass')
  assert.equal(checkSurface({ skew: 0, curvature: 2.01 }).butterfly, 'unresolved')
  const bad = checkSurface({ curvature: 5, skew: -.9 })
  assert.equal(bad.butterfly, 'fail')
  assert.ok(bad.minG < 0)
  assert.equal(checkSurface({ curvature: 1.2, level: 2 }).butterfly, 'fail')
})

test('density agrees with discounted call curvature, integrates to one and recovers forward', () => {
  const time = .7, rate = .06, yieldRate = .02
  const forward = 100*Math.exp((rate-yieldRate)*time)
  const call = strike => blackScholes({ spot: 100, strike, time, rate, yieldRate,
    vol: Math.sqrt(totalVariance(Math.log(strike/forward), time)/time) }).price
  for (const k of [70, 95, 105, 140]) {
    const h = .015
    const numeric = Math.exp(rate*time)*(call(k+h)-2*call(k)+call(k-h))/h**2
    assert.ok(Math.abs(numeric - density(k, forward, time)) < 1e-8)
  }
  let mass = 0, first = 0
  for (let i = -8000; i <= 8000; ++i) {
    const strike = forward * Math.exp(i/1000)
    const p = density(strike, forward, time)*strike/1000
    mass += p
    first += p*strike
  }
  assert.ok(Math.abs(mass-1) < 1e-8 && Math.abs(first-forward) < 1e-6)
})
