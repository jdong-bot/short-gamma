/** @typedef {{spot:number, strike:number, time:number, type?:'call'|'put',
 * rate?:number, yieldRate?:number}} Contract */

const pdf = x => Math.exp(-.5 * x * x) / Math.sqrt(2 * Math.PI)

// Integral from zero. The positive-term expansion avoids cancellation near ATM.
function center(x) {
  let sum = x, term = x
  for (let i = 3; i < 75; i += 2) {
    term *= x*x / i
    if (sum + term === sum) break
    sum += term
  }
  return pdf(x) * sum
}

/** Standard normal CDF. @param {number} x */
export function normal(x) {
  const z = Math.abs(x)
  if (z < 2) return .5 + center(x)
  if (z > 38.5) return x < 0 ? 0 : 1
  // Laplace's continued fraction for the Mills ratio, evaluated backwards.
  let f = 0
  for (let i = Math.ceil(400 / (z*z)) + 12; i; --i) f = i / (z + f)
  const tail = pdf(z) / (z + f)
  return x < 0 ? tail : 1 - tail
}

/** @param {Contract} q */
function terms({ spot, strike, time, rate = 0, yieldRate = 0, type = 'call' }) {
  if (![spot, strike, time, rate, yieldRate].every(Number.isFinite) ||
      spot <= 0 || strike <= 0 || time < 0 || !['call','put'].includes(type))
    throw new RangeError('Invalid option terms')
  const dq = Math.exp(-yieldRate * time)
  const a = spot * dq, b = strike * Math.exp(-rate * time)
  if (!(a > 0 && b > 0 && Number.isFinite(a + b))) throw new RangeError('Discount overflow')
  const s = type === 'call' ? 1 : -1
  return { dq, a, b, s, lower: Math.max(s * (a-b), 0), upper: s > 0 ? a : b }
}

/** European price and long Greeks, annual theta and per-unit vega and rho.
 * @param {Contract & {vol:number}} q */
export function blackScholes(q) {
  const { spot, time, vol, rate = 0, yieldRate = 0 } = q
  if (!Number.isFinite(vol) || vol < 0) throw new RangeError('Invalid volatility')
  const { a, b, dq, s, lower, upper } = terms(q)
  const root = Math.sqrt(time), width = vol * root
  if (!width) {
    const weight = a === b ? .5 : +(s * (a-b) > 0)
    return { price: lower, delta: s * dq * weight, gamma: 0,
      vega: a === b ? a * root * pdf(0) : 0, rho: s * time * b * weight,
      theta: time ? s * weight * (yieldRate*a - rate*b) : 0 }
  }
  const m = Math.abs(a-b) < .5*b ? Math.log1p((a-b)/b) : Math.log(a) - Math.log(b)
  const d1 = m / width + width/2, d2 = m / width - width/2
  const n1 = normal(s*d1), n2 = normal(s*d2), density = pdf(d1)
  // Price the out-of-the-money side, then apply parity to recover intrinsic.
  const side = a <= b ? 1 : -1
  const extra = Math.abs(d1) < .5 && Math.abs(d2) < .5
    ? side * (a-b)/2 + a*center(d1) - b*center(d2)
    : side * (a * normal(side*d1) - b * normal(side*d2))
  return {
    price: Math.min(upper, lower + Math.max(0, extra)),
    delta: s * dq * n1, gamma: dq * density / (spot * width),
    vega: a * root * density, rho: s * time * b * n2,
    theta: -a * density * vol / (2*root) + s * (yieldRate*a*n1 - rate*b*n2)
  }
}

/** Safeguarded Newton with bisection fallback. Search in total standard deviation.
 * @param {Contract} q @param {number} price */
export function impliedVol(q, price) {
  const { lower, upper } = terms(q)
  const fail = reason => ({ ok: false, reason, lower, upper })
  if (!Number.isFinite(price) || price < lower || price > upper) return fail('outside-bounds')
  if (!q.time) return fail('expired')
  if (price === upper) return fail('no-finite-vol')
  if (price === lower) return { ok: true, vol: 0 }
  const root = Math.sqrt(q.time)
  let lo = 0, hi = 1, x = Math.min(.25*root, .5)
  const value = width => blackScholes({ ...q, vol: width / root })
  while (value(hi).price < price && hi < 128) hi *= 2
  if (value(hi).price < price) return fail('unbracketed')
  for (let i = 0; i < 128; i++) {
    const g = value(x), error = g.price - price
    if (!error || hi-lo < 1e-13 * x) return { ok: true, vol: x / root }
    if (error > 0) hi = x
    else lo = x
    const next = x - error * root / g.vega
    const margin = .05*(hi-lo)
    x = next > lo+margin && next < hi-margin ? next : (lo+hi)/2
  }
  return fail('no-convergence')
}
