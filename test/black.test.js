import { test } from 'node:test'
import assert from 'node:assert/strict'
import { blackScholes as bs, impliedVol as iv } from '../src/black.js'

const close = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, a + ' vs ' + b)
const quote = { spot: 42, strike: 40, time: .5, rate: .1, vol: .2 }

test('Hull, European call and put, and a dividend-paying parity pair', () => {
  close(bs(quote).price, 4.7594224, 5e-8)
  close(bs({ ...quote, type: 'put' }).price, .8085994, 5e-8)
  const q = { ...quote, yieldRate: .035 }
  close(bs(q).price - bs({ ...q, type: 'put' }).price,
    42 * Math.exp(-.035 * .5) - 40 * Math.exp(-.1 * .5))
})

test('all five Greeks match central differences for calls and puts with carry', () => {
  for (const type of ['call', 'put']) {
    const q = { ...quote, type, yieldRate: .06, rate: -.02 }
    const g = bs(q)
    const move = (key, h) => bs({ ...q, [key]: q[key] + h }).price
    const d = (key, h = 1e-5) => (move(key, h) - move(key, -h)) / (2*h)
    close(g.delta, d('spot'), 2e-8)
    close(g.gamma, (move('spot', .001) - 2*g.price + move('spot', -.001)) / 1e-6, 1e-7)
    close(g.vega, d('vol'), 2e-8)
    close(g.theta, -d('time'), 2e-8)
    close(g.rho, d('rate'), 2e-8)
  }
})

test('expiry, zero variance, very short tenors and both tails', () => {
  close(bs({ ...quote, time: 0 }).price, 2)
  close(bs({ ...quote, vol: 0 }).price, 42 - 40 * Math.exp(-.05))
  close(bs({ ...quote, spot: 40, time: 0 }).delta, .5)
  close(bs({ ...quote, spot: 40, rate: 0, time: 1e-16 }).price, 40*.2e-8/Math.sqrt(2*Math.PI), 1e-16)
  for (const strike of [1e-200, 1e200]) {
    for (const type of ['call','put']) {
      const g = bs({ ...quote, strike, type, time: 1e-9 })
      assert.ok(Object.values(g).every(Number.isFinite) && g.price >= 0)
    }
  }
  assert.throws(() => bs({ ...quote, spot: 0 }))
})

test('IV round trips across moneyness, rates, time and volatility where identifiable', () => {
  let count = 0
  for (const type of ['call', 'put'])
    for (const strike of [10, 50, 85, 99, 100, 110, 150, 250, 900])
      for (const time of [1/365, .1, 1, 5])
        for (const vol of [.05, .15, .6, 1.5, 3])
          for (const rate of [-.02, .07]) {
            const q = { spot: 100, strike, time, type, yieldRate: .03, rate }
            const { price, vega } = bs({ ...q, vol })
            if (vega < 1e-4) continue
            const result = iv(q, price)
            assert.ok(result.ok)
            close(result.vol, vol, 2e-8)
            count++
          }
  assert.ok(count > 380)
})

test('IV flags invalid quotes and unidentifiable boundaries', () => {
  for (const p of [-1, 2, 43]) assert.equal(iv(quote, p).reason, 'outside-bounds')
  assert.equal(iv(quote, 42).reason, 'no-finite-vol')
  assert.equal(iv({ ...quote, time: 0 }, 2).reason, 'expired')
  assert.equal(iv(quote, bs({ ...quote, vol: 0 }).price).vol, 0)
  assert.equal(iv({ ...quote, type: 'put' }, 40).reason, 'outside-bounds')
})

test('deep out-of-the-money quotes retain invertible tail value', () => {
  for (const time of [1e-7, 1/365, .1, 1, 5]) {
    for (const m of [-30, -12, -6, 6, 12, 30]) {
      const vol = .45, strike = 100*Math.exp(m*vol*Math.sqrt(time))
      const q = { time, strike, spot: 100, type: m > 0 ? 'call' : 'put' }
      const price = bs({ ...q,vol }).price
      assert.ok(price > 0)
      close(iv(q, price).vol,vol,1e-9)
    }
  }
})
