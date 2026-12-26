/** @typedef {{level?:number, skew?:number, curvature?:number, term?:number}} Surface
 * @typedef {{rows?:number, columns?:number, minTime?:number, maxTime?:number, span?:number}} Grid */

function parameters({ level = .2, skew = -.45, curvature = 1, term = 0 }) {
  if (![level, skew, curvature, term].every(Number.isFinite) ||
      level <= 0 || Math.abs(skew) >= 1 || curvature < 0)
    throw new RangeError('Require level > 0, |skew| < 1 and nonnegative curvature')
  return { level, skew, curvature, term }
}

function atm(t, p) {
  const theta = p.level**2 * t * Math.exp(p.term * (t-1))
  if (!(theta > 0 && Number.isFinite(theta))) throw new RangeError('Invalid time or term structure')
  return theta
}

// SSVI with phi(theta) = eta / sqrt(theta). Derivatives are with respect to k.
function slice(k, t, p) {
  if (!Number.isFinite(k)) throw new RangeError('Invalid log-moneyness')
  const theta = atm(t, p), r = p.skew, phi = p.curvature / Math.sqrt(theta)
  const x = phi * k, h = Math.sqrt((x+r)**2 + 1-r*r)
  const w = theta/2 * (1 + r*x + h)
  const dw = theta/2 * phi * (r + (x+r)/h)
  const ddw = theta/2 * phi**2 * (1-r*r) / h**3
  const g = (1 - k*dw/(2*w))**2 - dw**2/4 * (1/w + .25) + ddw/2
  return { w, g }
}

/** @param {number} k log(strike / forward) @param {number} time years @param {Surface} p */
export function totalVariance(k, time, p = {}) {
  return slice(k, time, parameters(p)).w
}

/** Breeden–Litzenberger probability per unit strike. Preserve negative values.
 * @param {number} strike @param {number} forward @param {number} time @param {Surface} p */
export function density(strike, forward, time, p = {}) {
  if (!(strike > 0 && forward > 0)) throw new RangeError('Expected positive strike and forward')
  const k = Math.log(strike/forward)
  const { w, g } = slice(k, time, parameters(p))
  const d2 = -(k + w/2) / Math.sqrt(w)
  return g * Math.exp(-.5*d2*d2) / (strike * Math.sqrt(2*Math.PI*w))
}

/** Continuous sufficient tests on (0, maxTime], plus a search for counterexamples.
 * @param {Surface} p @param {number} maxTime */
export function checkSurface(p = {}, maxTime = 2) {
  const s = parameters(p)
  atm(maxTime, s)
  const calendar = 1 + s.term*maxTime >= 0 ? 'pass' : 'fail'
  const peak = calendar === 'pass' ? maxTime : -1/s.term
  const factor = 1 + Math.abs(s.skew)
  const wing = Math.sqrt(atm(peak, s)) * s.curvature * factor
  const bend = s.curvature**2 * factor
  let minG = Infinity, witness
  for (let i = 1; i <= 32; ++i) {
    const time = maxTime*(i/32)**2
    for (let j = -120; j <= 120; j++) {
      const k = j/60
      const { g } = slice(k, time, s)
      if (g < minG) {
        minG = g
        witness = { time, k }
      }
    }
  }
  const butterfly = wing > 4 || minG < -1e-12 ? 'fail'
    : wing < 4 && bend <= 4 ? 'pass' : 'unresolved'
  return { calendar, butterfly, wing, bend, minG, witness }
}

/** Rectangular array, time by log-moneyness. @param {Surface} p @param {Grid} grid */
export function surfaceGrid(p = {}, grid = {}) {
  const { rows = 25, columns = 41, minTime = 1/12, maxTime = 2, span = .35 } = grid
  if (![rows, columns].every(n => Number.isSafeInteger(n) && n >= 2) ||
      !(span > 0 && minTime > 0 && maxTime > minTime)) throw new RangeError('Invalid grid')
  const s = parameters(p)
  return Array.from({ length: rows }, (_, i) => {
    const time = minTime + (maxTime-minTime)*i/(rows-1)
    return Array.from({ length: columns }, (_, j) => {
      const k = span * (2*j/(columns-1) - 1)
      const { w, g } = slice(k, time, s)
      return { k, time, w, vol: Math.sqrt(w/time), g }
    })
  })
}
