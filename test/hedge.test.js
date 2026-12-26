import { test } from 'node:test'
import assert from 'node:assert/strict'
import { hedge, prepare } from '../src/hedge.js'
import { blackScholes } from '../src/black.js'

const q = { strike: 100, time: .25, vol: .2, cost: .001 }
const close = (a,b) => assert.ok(Math.abs(a-b) < 1e-11, a + ' vs ' + b)
const path = [100, 105, 101, 98, 107]

test('cash flows include both ends, and never means no stock at inception', () => {
  const { price, delta } = blackScholes({ ...q, spot: 100 })
  const h = hedge(path, q, { every: 4 })
  close(h.costs, delta * 207 * .001)
  close(h.hedgePnl, delta * 7)
  close(h.pnl, price + delta * 7 - 7 - h.costs)
  close(hedge(path, q, { days: [] }).pnl, price - 7)
  assert.deepEqual(h, hedge(path, q, { days: [0] }))
})

test('conserves wealth independently of ledger attribution under nonzero carry', () => {
  for (const type of ['put','call']) {
    const option = { ...q, type, rate: .07, yieldRate: .04 }
    const h = hedge(path, option, { every: 1 })
    let cash = h.premium, shares = 0
    for (let i = 0; i < path.length; ++i) {
      const spot = path[i]
      if (i) {
        cash *= Math.exp(.07/16)
        shares *= Math.exp(.04/16)
      }
      const target = i === 4 ? 0 : blackScholes({ ...option, spot, time: (4-i)/16 }).delta
      cash -= (target-shares)*spot + Math.abs(target-shares)*spot*q.cost
      shares = target
    }
    close(h.pnl, cash - (type === 'put' ? 0 : 7))
    close(h.pnl, h.premium + h.hedgePnl + h.dividends + h.funding - h.payoff - h.costs - h.costCarry)
    close(h.error, h.gamma + h.theta + h.deltaMismatch + h.dividends + h.funding + h.residual)
  }
})

test('band trades to edge, zero width equals every tick, no look-ahead', () => {
  const m = prepare(path, q)
  assert.deepEqual(hedge(path, q, { band: 0 }), hedge(path, q, { every: 1 }))
  const h = hedge(path.slice(0,3), { ...q, time: .125 }, { band: .05 })
  const start = blackScholes({ ...q, spot: 100, time: .125 }).delta
  const next = blackScholes({ ...q, spot: 105, time: .0625 }).delta
  close(h.hedgePnl, start*5 - (next-.05)*4)
  close(m.delta[1], prepare([100,105,40,40,40], q).delta[1])
  assert.throws(() => hedge(path, q, { every: 0 }))
  assert.throws(() => hedge(path, q, { band: -.01 }))
})

test('short gamma and theta use left-end exposure, fine observations and simple returns', () => {
  const h = hedge(path, q, { every: 4 })
  let implied = 0, realised = 0
  for (let i = 0; i < 4; i++) {
    const spot = path[i]
    const { gamma } = blackScholes({ ...q, spot, time: (4-i)/16 })
    const weight = .5*gamma*spot**2
    implied += weight*q.vol**2/16
    realised += weight*(path[i+1]/spot-1)**2
  }
  close(h.theta, implied)
  close(h.gamma, -realised)
  close(h.varianceEdge, implied-realised)
  assert.equal(h.varianceEdge, hedge(path, q, { band: .05 }).varianceEdge)
})
