/** @typedef {{spot:number, time:number, steps:number, vol:number,
 * rate?:number, yieldRate?:number,
 * heston?:{kappa:number, longVariance:number, volOfVol:number, rho:number},
 * jumps?:{intensity:number, mean:number, sd:number}} Model */

// xoshiro128** with a Weyl sequence and MurmurHash3 finalizer for seed expansion.
function random(seed) {
  if (!Number.isSafeInteger(seed)) throw new RangeError('Expected an integer seed')
  let state = seed | 0
  function init() {
    state = (state + 0x9e3779b9) | 0
    let x = Math.imul(state ^ (state >>> 16), 0x85ebca6b)
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35)
    return x ^ (x >>> 16)
  }
  let a = init(), b = init(), c = init(), d = init()
  const rotate = (x, n) => (x << n) | (x >>> (32-n))
  function uniform() {
    const result = Math.imul(rotate(b*5, 7), 9) >>> 0
    const t = b << 9
    c ^= a
    d ^= b
    b ^= c
    a ^= d
    c ^= t
    d = rotate(d, 11)
    return (result + .5) / 4294967296
  }
  let spare
  function gaussian() {
    if (spare !== undefined) {
      const z = spare
      spare = undefined
      return z
    }
    const r = Math.sqrt(-2*Math.log(uniform())), angle = 2*Math.PI*uniform()
    spare = r*Math.sin(angle)
    return r*Math.cos(angle)
  }
  return { uniform, gaussian }
}

/** One stream per experiment. Call the returned function once per independent path.
 * @param {Model} model @param {number} seed @returns {() => Float64Array} */
export function pathGenerator(model, seed = 1) {
  const { spot, time, steps, vol, rate = 0, yieldRate = 0, heston, jumps } = model
  const { kappa = 0, longVariance = 0, volOfVol = 0, rho = 0 } = heston ?? {}
  const { intensity = 0, mean = 0, sd = 0 } = jumps ?? {}
  if (!(Number.isSafeInteger(steps) && steps > 0 && spot > 0 && time > 0) ||
      ![spot,time,rate,yieldRate,mean,rho].every(Number.isFinite) || Math.abs(rho) > 1 ||
      ![vol,kappa,longVariance,volOfVol,intensity,sd].every(x => Number.isFinite(x) && x >= 0))
    throw new RangeError('Invalid simulation inputs')
  const { uniform, gaussian } = random(seed)
  const dt = time/steps, orthogonal = Math.sqrt(1-rho*rho)
  const drift = rate - yieldRate - intensity*Math.expm1(mean + sd*sd/2)
  if (intensity*dt > 100000) throw new RangeError('Reduce expected jumps per step')
  if (!Number.isFinite(drift)) throw new RangeError('Jump drift overflow')
  return () => {
    const path = new Float64Array(steps+1)
    path[0] = spot
    let variance = vol*vol
    for (let i = 1; i <= steps; ++i) {
      const v = Math.max(variance, 0), shock = Math.sqrt(v*dt), z = gaussian()
      let change = (drift-v/2)*dt + shock*z
      if (heston) {
        variance += kappa*(longVariance-v)*dt +
          volOfVol*shock*(rho*z + orthogonal*gaussian())
      }
      if (intensity) {
        // Exponential waiting times in units of expected arrivals.
        let remaining = intensity*dt
        while ((remaining += Math.log(uniform())) > 0) change += mean + sd*gaussian()
      }
      path[i] = path[i-1]*Math.exp(change)
      if (!(path[i] > 0 && Number.isFinite(path[i]))) throw new RangeError('Path out of range')
    }
    return path
  }
}

/** @param {Model} model @param {number} seed */
export function simulate(model, seed = 1) {
  return pathGenerator(model, seed)()
}
