// Independent Heston inversion. Complex numbers as [real, imaginary].
const add = ([a,b],[c,d]) => [a+c,b+d]
const sub = ([a,b],[c,d]) => [a-c,b-d]
const mul = ([a,b],[c,d]) => [a*c-b*d,a*d+b*c]
const scale = ([a,b],x) => [a*x,b*x]
const div = (a,[c,d]) => scale(mul(a,[c,-d]),1/(c*c+d*d))
const exp = ([a,b]) => scale([Math.cos(b),Math.sin(b)],Math.exp(a))
const log = ([a,b]) => [Math.log(Math.hypot(a,b)),Math.atan2(b,a)]
const one = [1,0]

export function hestonCall({ spot, strike, time, rate, yieldRate, vol, heston }, n = 4000) {
  const { kappa, longVariance, volOfVol: xi, rho } = heston
  const forward = spot*Math.exp((rate-yieldRate)*time)
  // Characteristic function of log(S_T / F). Use exp(-dT) to avoid branch jumps.
  function cf(u) {
    const iu = [-u[1],u[0]]
    const b = sub([kappa,0],scale(iu,rho*xi))
    const d = exp(scale(log(add(mul(b,b),scale(add(mul(u,u),iu),xi*xi))),.5))
    const g = div(sub(b,d),add(b,d))
    const e = exp(scale(d,-time)), den = sub(one,mul(g,e))
    const C = scale(sub(scale(sub(b,d),time),scale(log(div(den,sub(one,g))),2)),
      kappa*longVariance/(xi*xi))
    const D = scale(mul(sub(b,d),div(sub(one,e),den)),1/(xi*xi))
    return exp(add(C,scale(D,vol*vol)))
  }
  function probability(shift) {
    const du = 180/n
    let sum = 0
    for (let i = 0; i < n; ++i) {
      const u = (i+.5)*du
      sum += mul(exp([0,u*Math.log(forward/strike)]),cf([u,shift]))[1]/u
    }
    return .5 + sum*du/Math.PI
  }
  return Math.exp(-rate*time)*(forward*probability(-1) - strike*probability(0))
}
