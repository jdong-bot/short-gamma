# Using the modules

Import the JavaScript files directly. There is no DOM, timer, worker or drawing code in the engine. The demo owns those parts. Run `node scripts/demo.js` for a local example.

## Surface

```js
import { totalVariance, density, checkSurface, surfaceGrid } from './src/surface.js'

const p = { level: .2, skew: -.45, curvature: 1, term: 0 }
const w = totalVariance(0, 1, p)
const probabilityPerDollar = density(105, 100, 1, p)
const checks = checkSurface(p, 2)
const rows = surfaceGrid(p, { columns: 41, rows: 25 })
```

- `totalVariance(k, time, p = {})` returns a number. Use k = log(strike/forward) and time in years.
- `density(strike, forward, time, p = {})` returns the risk-neutral density per unit of strike. Negative values signal a problem.
- `checkSurface(p = {}, maxTime = 2)` returns `{ calendar, butterfly, wing, bend, minG, witness }`. Status values are `pass`, `fail` and, for butterfly, `unresolved`. The witness gives the sampled time and k with lowest g. Wing and bend are the two bound expressions in the [method](METHOD.md).
- `surfaceGrid(p = {}, grid = {})` returns rows of increasing time, each containing increasing k. Points are `{ k, time, w, vol, g }`. Grid defaults are 25 rows, 41 columns, minTime 1/12, maxTime 2 and span 0.35 on either side of zero. Pass the same maximum time to the checker.

The example shows all parameter defaults. Level is the one-year ATM volatility, skew is the SSVI correlation in (−1,1), curvature is nonnegative and term tilts ATM total variance. The parameterisation and checks assume positive maturities.

## Game

```js
import { createGame, advance, hedgeNow, snapshot, prepareBenchmarks, scoreGame } from './src/game.js'

const bank = prepareBenchmarks()
let state = createGame(42)
state = hedgeNow(state)
state = advance(state, 2100)
state = hedgeNow(state)
const view = snapshot(state)
state = advance(state, 60000)
const scores = scoreGame(state, bank)
```

- `createGame(seed = 1)` returns the initial state. Treat it and its typed arrays as read-only. Use a different seed for a new path. Reuse the seed to replay.
- `advance(state, elapsedMs)` returns a new state at the **absolute** elapsed time. Pass monotonic milliseconds since the round began. Skipping frames is safe. Time stops at 60,000 ms.
- `hedgeNow(state)` returns the updated state. Repeated taps within a 500 ms tick or after expiry do nothing. Advance to the tap timestamp first.
- `snapshot(state)` returns `{ tick, done, day, remainingMs, spot, premium, delta, shares, costs, prices, dates, canHedge }`. Only this view is intended for drawing. The game state contains the precomputed future path.
- `prepareBenchmarks(seed = 729413)` returns 2,000 marked paths. Reuse this bank across rounds. The two typed arrays per path total about 3.7 MiB across the bank. See [the worker](../demo/worker.js) for off-thread preparation and scoring.
- `scoreGame(state, bank)` requires expiry. Omitting the bank generates one on demand. The result has `you`, `never`, `daily` and `band`, each with `{ pnl, costs, error, percentile: { pnl, costs, absError } }`. Costs are positive. Error is the signed net result before fees. Percentiles range from 0 to 100, with half weight for ties. Higher means larger, including for fees and absolute error.

The game uses the baseline contract and four observations per day. “You” replays the exact tap indices, recalculating the hedge from each path. It cannot infer how you would have reacted to other prices. Daily trades each fourth tick. The 0.05 band responds to each path separately. Never holds zero shares throughout. Each score compares with the distribution of that same policy.

## Research

```js
import { blackScholes, impliedVol } from './src/black.js'
import { simulate, pathGenerator } from './src/paths.js'
import { prepare, settle, hedge } from './src/hedge.js'
import { summarize, sweep } from './src/study.js'

const time = 30/365
const model = { spot: 100, vol: .2, time, steps: 120 }
const sale = { type: 'call', strike: 100, time, vol: .2, cost: .001 }
const option = { ...sale, spot: model.spot }
const greeks = blackScholes(option)
const inversion = impliedVol(option, greeks.price)
const path = simulate(model, 42)
const result = hedge(path, sale, { every: 4 })
const marks = prepare(path, sale)
const band = settle(marks, { band: .05 })
const next = pathGenerator(model, 42)
const sample = summarize(Array.from({ length: 200 }, () => hedge(next(), sale, { days: [] }).pnl))
const study = sweep({ model, sale, paths: 1000, seed: 42, policies: [{ every: 4 }, { band: .05 }] })
```

Supply the same optional `rate` and `yieldRate` in model and sale for consistent carry. Both default to zero. Option type defaults to call. Implied volatility ignores any input vol and returns `{ ok: true, vol }` or `{ ok: false, reason, lower, upper }` for quote failures. Invalid contract inputs throw.

For Heston add `heston: { kappa: 2, longVariance: .04, volOfVol: .35, rho: -.7 }` to model. Initial variance is vol squared. Add `jumps: { intensity: 2, mean: -.08, sd: .1 }` to either diffusion for compound Poisson jumps. Intensity is annual. Mean and sd describe each log jump.

A policy has one key. Use `every` for intervals in ticks, `band` for half-width in shares or `days` for explicit zero-based **tick indices** before expiry. The last form trades only at those indices. Empty means never. The sale cost is a decimal fraction of notional. The [ledger identities](METHOD.md#short-option-ledger) define the returned fields.

The study returns configuration, variance attribution, its difference from first-policy gross P&L (first minus attribution) and one row per policy. Each estimate has `value` and `se`. The `vsFirst` block contains paired differences. See [the runner](../study/run.js) for all study settings.
