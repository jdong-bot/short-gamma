import { pathGenerator, simulate } from './paths.js'
import { prepare, settle } from './hedge.js'

const duration = 60000
const model = { spot: 100, vol: .2, time: 30/365, steps: 120 }
const sale = { strike: model.spot, time: model.time, vol: model.vol, cost: .001 }
const tickOf = elapsed => Math.floor(elapsed * model.steps / duration)

/** @typedef {ReturnType<typeof createGame>} Game
 * @typedef {ReturnType<typeof prepare>[]} Bank */

/** Pure game state. Supply elapsed milliseconds from a monotonic clock.
 * @param {number} seed */
export function createGame(seed = 1) {
  return { seed, elapsed: 0, marks: prepare(simulate(model, seed), sale),
    dates: /** @type {number[]} */ ([]), shares: 0, costs: 0 }
}

/** Absolute elapsed time, independent of frame rate. @param {Game} state @param {number} elapsedMs */
export function advance(state, elapsedMs) {
  if (!Number.isFinite(elapsedMs) || elapsedMs < state.elapsed) throw new RangeError('Time must advance')
  return { ...state, elapsed: Math.min(elapsedMs, duration) }
}

/** Trade to current delta at most once per tick. @param {Game} state */
export function hedgeNow(state) {
  const tick = tickOf(state.elapsed)
  if (tick === model.steps || state.dates.at(-1) === tick) return state
  const { path, delta } = state.marks
  const shares = delta[tick]
  return { ...state, dates: [...state.dates, tick], shares,
    costs: state.costs + Math.abs(shares-state.shares)*path[tick]*sale.cost }
}

/** Only observations up to the current time. @param {Game} state */
export function snapshot(state) {
  const { elapsed, dates, marks: { path, delta, premium } } = state
  const tick = tickOf(elapsed), done = tick === model.steps
  return { tick, done, day: tick/4, remainingMs: duration-elapsed, spot: path[tick],
    premium, delta: done ? 0 : delta[tick], shares: done ? 0 : state.shares,
    costs: state.costs + (done ? Math.abs(state.shares)*path[tick]*sale.cost : 0),
    prices: path.slice(0,tick+1), dates: dates.slice(), canHedge: !done && dates.at(-1) !== tick }
}

/** Reusable across rounds. Keep off the rendering thread on slow devices.
 * @param {number} seed @returns {Bank} */
export function prepareBenchmarks(seed = 729413) {
  const next = pathGenerator(model, seed)
  return Array.from({ length: 2000 }, () => prepare(next(), sale))
}

/** Each policy gets its own percentile distribution. Exact taps become a time schedule.
 * @param {Game} state @param {Bank} [bank] */
export function scoreGame(state, bank) {
  if (state.elapsed < duration) throw new RangeError('Round still running')
  bank ??= prepareBenchmarks()
  if (bank.length !== 2000) throw new RangeError('Expected 2,000 comparison paths')
  /** @param {import('./hedge.js').Policy} policy */
  function compare(policy) {
    const { pnl, costs, error } = settle(state.marks, policy)
    const rank = (x, v) => x > v ? 1 : x === v ? .5 : 0
    let net = 0, fees = 0, miss = 0
    for (const m of bank) {
      const r = settle(m, policy)
      net += rank(pnl, r.pnl)
      fees += rank(costs, r.costs)
      miss += rank(Math.abs(error), Math.abs(r.error))
    }
    return { pnl, costs, error, percentile: { pnl: net/20, costs: fees/20, absError: miss/20 } }
  }
  return { you: compare({ days: state.dates }), never: compare({ days: [] }),
    daily: compare({ every: 4 }), band: compare({ band: .05 }) }
}
