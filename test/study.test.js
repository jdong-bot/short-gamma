import { test } from 'node:test'
import assert from 'node:assert/strict'
import { summarize, sweep } from '../src/study.js'

test('5% expected shortfall in loss units and mean SE', () => {
  const v = Array.from({ length: 40 }, (_,i) => i-20)
  const s = summarize(v)
  assert.equal(s.es05.value, 19.5)
  assert.equal(s.mean.value, -.5)
  assert.ok(Math.abs(s.mean.se - Math.sqrt(41/12)) < 1e-12)
  assert.ok(Math.abs(s.sd.value - Math.sqrt(40*41/12)) < 1e-12)
  assert.ok(Math.abs(summarize(v.slice(1)).es05.value - (19 + .95*18)/1.95) < 1e-13)
})

test('paired comparison cancels identical policies and matches pathwise means', () => {
  const model = { spot: 100, vol: .2, time: .5, steps: 12 }
  const sale = { strike: 100, vol: .2, time: .5, cost: .001 }
  const run = () => sweep({ model, sale, paths: 100, seed: 55,
    policies: [{ every: 1 }, { band: 0 }, { every: 3 }] })
  const a = run()
  assert.deepEqual(a, run())
  for (const x of Object.values(a.rows[1].vsFirst)) assert.deepEqual(x, { value: 0, se: 0 })
  for (const row of a.rows) {
    assert.ok(Math.abs(row.mean.value + row.cost.value - row.grossMean.value) < 1e-12)
    assert.ok(Math.abs(row.vsFirst.mean.value - row.mean.value + a.rows[0].mean.value) < 1e-12)
  }
})
