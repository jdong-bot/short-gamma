# Method and sources

All observations are simulated. Amounts are dollars for a European option on one share. Time is in years. Rates, yields and volatilities are annual decimals. The interactive surface is a separate experiment. It does not supply prices to the hedge study.

## Experiment

Start at $100 and sell a $100 call for $2.28715, with 30/365 years left. Use a 20% volatility for pricing and hedging. Under the baseline, spot follows geometric Brownian motion with the same volatility. Rates and yield are zero. Divide the life into 120 equal intervals, so “daily” means four steps. Ignore weekends. Charge 10 basis points of stock notional on each trade including entry and liquidation.

Compare 10 clocks and 10 band half-widths on the same 50,000 paths. A separate 6,000-path exploratory run (seed 809) informed the choice of comparison. The headline contrasts a round 0.05 band with daily hedging on a fresh seed. It makes no claim of optimality. Each rule has its own worst 2,500 outcomes. We estimate the difference between the two tail means, not the tail of the pairwise differences.

| Check | Observation | Interpretation |
| --- | --- | --- |
| Discrete replication | Pre-fee error SD fell from $0.3581 to $0.1813 for 30 versus 120 intervals. The fitted log-log slope was −0.485 over 10, 15, 20, 30, 60 and 120 intervals. | Close to −½. This is a descriptive fit over a finite grid. |
| Volatility mismatch | In 25,000 fresh runs at 24% implied, 20% simulated and zero fees, mean P&L was $0.45522 (SE $0.00152). The gamma estimate was $0.45483 (SE $0.00148). | The paired gap of $0.00039 (SE $0.00018) is small but just over two SEs. The discrete approximation misses higher-order moves, especially near expiry. The exact difference between model premiums is $0.45726. |
| Costs | The 0.05 band saved $0.03754 (SE $0.00014) in fees versus daily. Its net SD fell by $0.07516 (SE $0.00145) and tail loss by $0.30080 (SE $0.00682). | Both outcomes improved against this clock. Most of the mean improvement was lower turnover. The band also had lower pre-fee SD and more opportunities to respond. |
| Jumps | Add two expected jumps per year, log size distributed as N(−0.08, 0.10²). On 25,000 paired paths, tail loss rose to $8.242 daily and $8.019 for the band. | The gap was $0.223 (SE $0.032). Keep the diffusion premium unchanged to stress misspecification. The jump model has more total variance. This does not isolate jump shape at equal variance. |

The discrete scaling check follows Michael Kamal, [When You Cannot Hedge Continuously: The Corrections to Black-Scholes](https://emanuelderman.com/wp-content/uploads/1998/12/risk-non_continuous_hedge.pdf) (Goldman Sachs research note, copyright 1998, pp. 2–4), often called the Derman–Kamal result. [Emanuel Derman’s archive](https://emanuelderman.com/when-you-cannot-hedge-continuously-the-corrections-of-black-scholes/) dates the entry to 1999. The PDF credits Kamal with preparing the note.

## Pricing and inversion

Use F = S exp((r−q)T), A = S exp(−qT), B = K exp(−rT), x = σ√T, d₁ = log(F/K)/x + x/2 and d₂ = d₁ − x. Let s be +1 for a call and −1 for a put. Write Φ and φ for the standard normal CDF and density.

```text
V     = s [A Φ(s d₁) − B Φ(s d₂)]
delta = s exp(−qT) Φ(s d₁)
gamma = exp(−qT) φ(d₁) / (S x)
vega  = A φ(d₁) √T
rho   = s T B Φ(s d₂)
theta = −A φ(d₁) σ / (2√T) + s [q A Φ(s d₁) − r B Φ(s d₂)]
```

Greeks are for the long option. Theta uses advancing calendar time. Vega and rho are per unit, so multiply by 0.01 for one percentage point. Compute the cheaper side first and recover intrinsic value by parity. A centred expansion protects very short at-the-money prices. At zero width return discounted intrinsic, half delta at the forward kink and zero gamma by convention. At expiry return zero theta. Singular derivatives at the kink have no ordinary finite value.

The lower price bound is max(s(A−B), 0). The upper bound is A for calls or B for puts. At positive maturity, return zero volatility at the lower bound and a failure at the upper bound. Prices outside the bounds fail explicitly. Double the upper bracket in x, then accept a Newton step using dV/dx = vega/√T only inside the middle 90% of the bracket. Bisect otherwise. Fail after 128 iterations. Very deep in-the-money prices can round to intrinsic, erasing all information about volatility.

- Fischer Black and Myron Scholes (1973), [The Pricing of Options and Corporate Liabilities](https://doi.org/10.1086/260062). Robert C. Merton (1973), [Theory of Rational Option Pricing](https://doi.org/10.2307/3003143), for carry and pricing restrictions.
- John C. Hull (2018), *Options, Futures, and Other Derivatives*, 10th ed., chapters 15, 17 and 19. The textbook case S = 42, K = 40, T = 0.5, r = 10%, q = 0, σ = 20% gives $4.76 and $0.81 rounded. Tests retain more digits and differentiate independently.
- N. M. Temme (2010), *Error Functions, Dawson’s and Fresnel Integrals*, NIST Digital Library of Mathematical Functions, [7.6.2](https://dlmf.nist.gov/7.6#E2) and [7.9.1](https://dlmf.nist.gov/7.9#E1). William H. Press, Saul A. Teukolsky, William T. Vetterling and Brian P. Flannery (1992), *Numerical Recipes in C: The Art of Scientific Computing*, 2nd ed., §9.4, for safeguarded Newton iteration. The bracket thresholds are implementation choices.

## Volatility surface

Follow Jim Gatheral and Antoine Jacquier (2014), [Arbitrage-free SVI volatility surfaces](https://arxiv.org/pdf/1204.0646), equation 4.1, Lemmas 2.2 and 4.2, and Theorems 4.1–4.2. Set k = log(K/F), ρ = skew, η = curvature. The one-year ATM volatility is level. The exponential ATM curve is a choice for this demo.

```text
θ(t) = level² t exp(term (t−1))
ϕ(θ) = η / √θ
w(k,t) = θ/2 [1 + ρϕk + √((ϕk+ρ)² + 1−ρ²)]
implied volatility = √(w/t)
```

For the calendar test at fixed k, d(θϕ)/dθ = ϕ/2 meets the shape restriction. The sign of dθ/dt is the sign of 1 + term t. Test this over the whole requested horizon, including the interior maximum of θ when needed.

Sufficient butterfly conditions are θϕ(1+|ρ|) < 4 and θϕ²(1+|ρ|) ≤ 4. The first expression above 4 is a violation. Losing a sufficient condition alone yields an unresolved result unless we can exhibit a violation. The additional numerical search samples 32 maturities and 241 log-strikes from −2 to 2. It looks for negative g and cannot certify an unsampled region.

```text
g = (1 − k w′/(2w))² − (w′²/4)(1/w + 1/4) + w″/2
d₂ = −(k+w/2)/√w
density(K) = exp(rT) ∂²C/∂K² = φ(d₂) g / (K√w)
```

Primes are analytic k derivatives. The signed density is left intact even on invalid slices. Tests compare it with call-price differences and integrate its mass and first moment. See Douglas T. Breeden and Robert H. Litzenberger (1978), [Prices of State-Contingent Claims Implicit in Option Prices](https://www.gsb.stanford.edu/faculty-research/working-papers/prices-state-contingent-claims-implicit-option-prices).

## Paths

Use xoshiro128** and Box–Muller normals. The integer seed is reduced to 32 bits and expanded into four mixed words. Each sweep consumes one stream in path order. Floating-point library differences across engines may affect the last digits.

For step h use independent standard normals Z and U. Write v⁺ = max(v,0). Start at v = vol². With no Heston block, variance stays constant and the log step is exact GBM. With Heston, keep the raw Euler variance and truncate only its occurrences in the coefficients.

```text
Δlog S = (r−q−λκⱼ−v⁺/2) h + √(v⁺h) Z + ΣY
Δv     = κ(longVariance−v⁺) h + ξ √(v⁺h) [ρZ + √(1−ρ²) U]
κⱼ     = exp(mean + sd²/2) − 1
```

The optional jumps are independent N(mean, sd²) log jumps over a Poisson count with mean λh. Exponential waiting times allow multiple arrivals. The compensator preserves the expected forward. Jump simulation is exact conditional on this diffusion step. Full truncation still has time-step bias.

An independent test integrates the characteristic function of log(S_T/F) using the decaying exponential branch. For Fourier argument u set b = κ−iρξu, d = √(b²+ξ²(u²+iu)), g = (b−d)/(b+d), E = exp(−dT). The log characteristic function is C + Dv₀.

```text
C = κ longVariance [(b−d)T − 2 log((1−gE)/(1−g))] / ξ²
D = (b−d)(1−E) / [ξ²(1−gE)]
```

Fourier inversion gives the exercise probability and its share-measure counterpart by shifting u to u−i. The forward normalisation makes the moment at −i equal to one. The call is exp(−rT) times the forward-weighted share probability minus the strike-weighted exercise probability, both inside the discount. The test uses midpoint quadrature to 180, checks 4,000 against 8,000 panels and compares with 60,000 paths at 192 time steps. This is a benchmark for the stated parameters only.

- David Blackman and Sebastiano Vigna (2018 preprint), [Scrambled Linear Pseudorandom Number Generators](https://arxiv.org/abs/1805.01407). G. E. P. Box and Mervin E. Muller (1958), *A Note on the Generation of Random Normal Deviates*.
- Steven L. Heston (1993), [A Closed-Form Solution for Options with Stochastic Volatility with Applications to Bond and Currency Options](https://doi.org/10.1093/rfs/6.2.327). Hansjörg Albrecher, Philipp Mayer, Wim Schoutens and Jurgen Tistaert (2007), [The Little Heston Trap](https://www.maths.univ-evry.fr/pages_perso/crepey/Equities/HestonTrap.pdf).
- Roger Lord, Remmert Koekkoek and Dick van Dijk (2010), [A comparison of biased simulation schemes for stochastic volatility models](https://ideas.repec.org/a/taf/quantf/v10y2010i2p177-194.html), [working paper and update equations](https://repub.eur.nl/pub/7738/2006-0464.pdf). Robert C. Merton (1976), [Option pricing when underlying stock returns are discontinuous](https://www.sciencedirect.com/science/article/pii/0304405X76900222).

## Short-option ledger

Receive the premium in cash. A trade of ΔH shares at S debits SΔH. Track its fee c S |ΔH| in a separate account. Each account grows at exp(rh), including negative balances. Reinvest dividends in shares at exp(qh) without a trading fee. At expiry liquidate at the last price, charge the last fee and pay the cash payoff. An explicit empty schedule holds no shares. Clocks and bands open at the long option delta. The band clamps existing holdings to [delta−width, delta+width] each tick. A visitor trades to delta only on taps.

```text
error = premium + Σ Hᵢ ΔSᵢ + dividends + funding − payoff
net P&L = error − costs − costCarry
error = gamma + theta + deltaMismatch + dividends + funding + residual
gamma = −½ Σ Γᵢ (ΔSᵢ)²
theta = −Σ Θᵢ h
deltaMismatch = Σ (Hᵢ−Δᵢ) ΔSᵢ
```

Here H is post-trade stock and Δ is option delta. Dividends are the extra shares valued at the end of each step. Funding is interest on pre-fee cash. Cost carry is interest on accumulated fees. Residual reconciles the local Taylor expansion to the exact ledger. It includes higher-order terms and the expiry kink. Attribution always uses the fine observation grid, including skipped trades.

At zero rates and yield, the pricing PDE gives −Θ = ½ΓS²σᵢₘₚ². Hence the approximate gamma and theta sum is ½ Σ Γᵢ Sᵢ² [σᵢₘₚ² − (ΔSᵢ/Sᵢ)²/h] h. Use squared simple returns with left-end gamma. Under the zero-drift simulation, predictable stock positions have zero expected gain. The exact expected pre-fee result under constant volatility is the difference between the two model prices.

- Artur Sepp (2017), [How to optimize volatility trading and delta-hedging strategies under the discrete hedging with transaction costs](https://artursepp.com/2017/05/01/how-to-optimize-volatility-trading-and-delta-hedging-strategies-under-the-discrete-hedging-with-transaction-costs/), for the discrete variance approximation.
- A. E. Whalley and P. Wilmott (1997), [An Asymptotic Analysis of an Optimal Hedging Model for Option Pricing with Transaction Costs](https://doi.org/10.1111/1467-9965.00034), and (1999), [Optimal Hedging of Options with Small but Arbitrary Transaction Cost Structure](https://users.ox.ac.uk/~ofrcinfo/file_links/mf_papers/1999mf09.pdf). Their proportional-cost argument motivates trading to the edge. This experiment uses fixed widths and empirical tail losses. It does not implement their state-dependent utility optimum.

## Uncertainty

For signed net outcomes X let a be the empirical lower 5% quantile. Expected shortfall in loss units is the sample mean of −a + max(a−X,0)/0.05. This averages exactly the worst 5% by mass, including fractional observations. See R. Tyrrell Rockafellar and Stanislav Uryasev (2002), [Conditional Value-at-Risk for General Loss Distributions](https://sites.math.washington.edu/~rtr/papers/rtr187-CVaR2.pdf).

Report sample SD with divisor n−1. Standard errors are the sample SD of per-path scores divided by √n. For a mean the score is X. For SD use (X−mean)²/(2 SD) by differentiating the square root of variance. For shortfall use the expression above, whose population derivative in a vanishes at a continuous quantile. Constants disappear on centring. For comparisons subtract scores path by path before computing the SE. Form the nominal 95% interval as estimate ± 1.96 SE.

These are first-order Monte Carlo errors. Tail inference assumes a regular quantile and independent paths. The interval covers neither strategy selection across the grid nor errors from model choice, trading constraints, drift, calibration, latency or discretisation.
