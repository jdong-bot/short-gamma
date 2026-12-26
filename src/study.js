import { pathGenerator } from './paths.js'
import { prepare, settle } from './hedge.js'

function average(x) {
  let sum = 0
  for (const v of x) sum += v
  return sum/x.length
}

function deviation(x, mean = average(x)) {
  let ss = 0
  for (const v of x) ss += (v-mean)**2
  return Math.sqrt(ss/(x.length-1))
}

// Store one influence value per path, preserving the pairing across policies.
function estimate(value, influence) {
  return { value, se: deviation(influence)/Math.sqrt(influence.length), influence }
}
const meanOf = x => estimate(average(x), x)
const spreadOf = x => {
  const mean = average(x), sd = deviation(x, mean)
  return estimate(sd, x.map(v => sd ? (v-mean)**2/(2*sd) : 0))
}

function tailOf(x) {
  const sorted = Float64Array.from(x).sort()
  const cutoff = sorted[Math.ceil(.05*x.length)-1]
  // Loss ES, including the fractional observation at the 5% quantile.
  const scores = x.map(v => -cutoff + Math.max(0, cutoff-v)/.05)
  return meanOf(scores)
}

function publicStats(stats, base) {
  const out = {}
  for (const [key, { value, se, influence }] of Object.entries(stats)) {
    if (base) {
      const b = base[key]
      const differences = influence.map((v,i) => v-b.influence[i])
      out[key] = { value: value-b.value, se: deviation(differences)/Math.sqrt(influence.length) }
    } else out[key] = { value, se }
  }
  return out
}

/** @param {number[]|Float64Array} pnl Signed net outcomes. */
export function summarize(pnl) {
  if (pnl.length < 2 || !pnl.every(Number.isFinite)) throw new RangeError('Invalid sample')
  return publicStats({ mean: meanOf(pnl), sd: spreadOf(pnl), es05: tailOf(pnl) })
}

/** Same simulated observations for every policy. Paired differences relative to the first.
 * @param {{model:import('./paths.js').Model, sale:import('./hedge.js').Sale,
 * paths:number, seed:number, policies:import('./hedge.js').Policy[]}} config */
export function sweep(config) {
  const { model, sale, paths, seed, policies } = config
  if (!Number.isInteger(paths) || paths < 2 || !policies.length || model.time !== sale.time)
    throw new RangeError('Check path count, policies and maturities')
  const next = pathGenerator(model, seed)
  const samples = () => new Float64Array(paths)
  const edge = samples(), difference = samples()
  const runs = policies.map(policy => ({
    policy, net: samples(), gross: samples(), costs: samples(), trades: samples()
  }))
  for (let i = 0; i < paths; i++) {
    const m = prepare(next(), sale)
    edge[i] = m.varianceEdge
    for (const r of runs) {
      const h = settle(m, r.policy)
      r.net[i] = h.pnl
      r.gross[i] = h.error
      r.costs[i] = h.costs
      r.trades[i] = h.trades
    }
    difference[i] = runs[0].gross[i]-edge[i]
  }
  let base
  const rows = runs.map(({ policy, net, gross, costs, trades }) => {
    const stats = { mean: meanOf(net), sd: spreadOf(net), es05: tailOf(net),
      grossMean: meanOf(gross), grossSd: spreadOf(gross), cost: meanOf(costs), trades: meanOf(trades) }
    base ??= stats
    return { policy, ...publicStats(stats), vsFirst: publicStats(stats, base) }
  })
  return { config, ...publicStats({ varianceEdge: meanOf(edge), firstGrossMinusEdge: meanOf(difference) }), rows }
}
