import { writeFileSync } from 'node:fs'
import { sweep } from '../src/study.js'
import { blackScholes } from '../src/black.js'
import { chart } from './chart.js'

const time = 30/365
const model = { spot: 100, time, steps: 120, vol: .2 }
const sale = { type: 'call', strike: 100, time, vol: .2, cost: .001 }
const policies = [
  ...[4, 1, 2, 6, 8, 12, 20, 30, 60, 120].map(every => ({ every })),
  ...[.02, .03, .04, .05, .06, .07, .08, .1, .12, .15].map(band => ({ band }))
]
const baseline = sweep({ model, sale, paths: 50000, seed: 781421, policies })
const mismatch = sweep({ model, sale: { ...sale, vol: .24, cost: 0 }, paths: 25000,
  seed: 781422, policies: [{ every: 1 }] })
const jumpStress = sweep({ model: { ...model, jumps: { intensity: 2, mean: -.08, sd: .1 } },
  sale, paths: 25000, seed: 781423, policies: [{ every: 4 }, { band: .05 }, { every: 1 }] })

// Least squares slope of log(pre-fee standard deviation) on log(interval count).
const clocks = baseline.rows.filter(r => r.policy.every && r.policy.every <= 12)
const xs = clocks.map(r => Math.log(model.steps/r.policy.every))
const xBar = xs.reduce((s,x) => s+x,0)/xs.length
const slope = clocks.reduce((s,r,i) => s + (xs[i]-xBar)*Math.log(r.grossSd.value),0)
  / xs.reduce((s,x) => s+(x-xBar)**2,0)
const price = vol => blackScholes({ ...sale, spot: model.spot, vol }).price
const daily = baseline.rows[0]
const band = baseline.rows.find(r => r.policy.band === .05)
const reduction = -band.vsFirst.es05.value
const halfWidth = 1.96 * band.vsFirst.es05.se
const results = {
  simulated: true,
  finding: `In the worst 5% of simulations, average net loss per option fell from $${daily.es05.value.toFixed(3)} with daily hedging to $${band.es05.value.toFixed(3)} with a 0.05 delta band. Both rules lost money on average.`,
  tailLossReduction: { value: reduction, pairedSE: band.vsFirst.es05.se,
    monteCarlo95: [reduction-halfWidth, reduction+halfWidth] },
  units: 'Dollars per one-share option except trades and slope. SE across independent paths. ES is positive for losses.',
  comparison: 'vsFirst is row minus first policy on paired paths. Costs include entry and liquidation.',
  premium: price(.2), slope, fitIntervals: clocks.map(r => model.steps/r.policy.every),
  exactMismatchMean: price(.24)-price(.2), baseline, mismatch, jumpStress
}
const format = (_, v) => typeof v === 'number' ? Number(v.toPrecision(10)) : v
writeFileSync(new URL('./RESULTS.json', import.meta.url), JSON.stringify(results,format,2)+'\n')
writeFileSync(new URL('../docs/study.svg', import.meta.url), chart(baseline.rows))
console.log({ slope, premium: price(.2), exactMismatchMean: results.exactMismatchMean,
  estimated: mismatch.rows[0].mean, gammaTheta: mismatch.varianceEdge })
console.table(baseline.rows.map(r => ({ policy: JSON.stringify(r.policy), cost: r.cost.value,
  mean: r.mean.value, sd: r.sd.value, es05: r.es05.value })))
