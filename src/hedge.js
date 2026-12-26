import { blackScholes } from './black.js'

/** @typedef {Omit<import('./black.js').Contract,'spot'> & {vol:number,cost?:number}} Sale
 * @typedef {{every:number}|{band:number}|{days:number[]}} Policy
 * Explicit dates ("days") are zero-based observation indices, excluding expiry. */

/** Mark the option once per observation, shared by all policies on this path.
 * @param {ArrayLike<number>} path @param {Sale} sale */
export function prepare(path, sale) {
  const { time, strike, type = 'call', rate = 0, yieldRate = 0, vol, cost = 0 } = sale
  const n = path.length-1
  if (!(n > 0 && time > 0 && Number.isFinite(cost) && cost >= 0 &&
      Number.isFinite(path[n]) && path[n] > 0)) throw new RangeError('Invalid path, tenor or cost')
  const dt = time/n, delta = new Float64Array(n)
  let premium = 0, gamma = 0, theta = 0, varianceEdge = 0
  for (let i = 0; i < n; ++i) {
    const spot = path[i], move = path[i+1]-spot
    const g = blackScholes({ spot, strike, type, rate, yieldRate, vol, time: (n-i)*dt })
    if (!i) premium = g.price
    delta[i] = g.delta
    gamma -= .5*g.gamma*move*move
    theta -= g.theta*dt
    varianceEdge += .5*g.gamma*((vol*spot)**2 * dt - move*move)
  }
  const payoff = Math.max(0, (type === 'call' ? 1 : -1)*(path[n]-strike))
  return { path, delta, premium, payoff, gamma, theta, varianceEdge, cost,
    interest: Math.expm1(rate*dt), reinvest: Math.expm1(yieldRate*dt) }
}

/** Replicate one short option, tracking the pre-fee and fee cash accounts separately.
 * @param {ReturnType<typeof prepare>} marks @param {Policy} policy */
export function settle(marks, policy) {
  const { path, delta, premium, payoff, gamma, theta, varianceEdge, cost, interest, reinvest } = marks
  const n = delta.length
  const every = 'every' in policy ? policy.every : undefined
  const band = 'band' in policy ? policy.band : undefined
  const dates = 'days' in policy ? new Set(policy.days) : undefined
  if (['every','band','days'].filter(k => k in policy).length !== 1 ||
      !(Number.isSafeInteger(every) && every > 0 || Number.isFinite(band) && band >= 0 ||
        dates && [...dates].every(i => Number.isInteger(i) && i >= 0 && i < n)))
    throw new RangeError('Expected a positive interval, nonnegative band or valid dates')
  let shares = 0, cash = premium, fees = 0, costs = 0, trades = 0
  let hedgePnl = 0, funding = 0, dividends = 0, deltaMismatch = 0
  for (let i = 0; i <= n; i++) {
    let target = shares
    if (i === n) target = 0
    else if (dates ? dates.has(i) : i === 0 || (every && i % every === 0)) target = delta[i]
    else if (band !== undefined) target = Math.max(delta[i]-band, Math.min(shares, delta[i]+band))
    const order = (target-shares)*path[i]
    if (order) trades++
    cash -= order
    costs += cost*Math.abs(order)
    fees += cost*Math.abs(order)
    shares = target
    if (i === n) break
    const move = path[i+1]-path[i]
    hedgePnl += shares*move
    deltaMismatch += (shares-delta[i])*move
    funding += cash*interest
    cash += cash*interest
    fees += fees*interest
    // Continuous yield reinvested in shares without transaction costs.
    dividends += shares*reinvest*path[i+1]
    shares += shares*reinvest
  }
  const error = cash - payoff
  const residual = error - (gamma + theta + deltaMismatch + funding + dividends)
  return { premium, hedgePnl, funding, dividends, costs, costCarry: fees-costs, payoff,
    gamma, theta, deltaMismatch, residual, varianceEdge, error, pnl: error-fees, trades }
}

/** @param {ArrayLike<number>} path @param {Sale} sale @param {Policy} policy */
export function hedge(path, sale, policy) {
  return settle(prepare(path, sale), policy)
}
