# Short Gamma

**How often should you hedge when every trade costs money?** In this simulation, waiting until the hedge was off by more than 0.05 shares worked better than adjusting it once a day.

In the worst 5% of runs, the average loss fell from **$1.194 to $0.894 per option**. The reduction was **$0.301** before rounding the two losses, with a 95% simulation interval of **$0.287 to $0.314**. Both rules lost money on average.

![Each dot is one hedge rule. A 0.05 band had lower average fees and smaller losses in the worst 5% of runs than a daily hedge.](docs/study.svg)

## Run it

Use Node 22 or newer. No installs or build step.

```sh
node study/run.js
node --test
node scripts/demo.js
```

The first command recreates [the results](study/RESULTS.json) and chart. The last opens a local server. Visit [the demo](http://127.0.0.1:49381/) to play a 60-second round or rotate the volatility surface.

## Why it worked

You collect $2.29 for a promise. In 30 days you pay every dollar a $100 stock finishes above $100. Buying some stock offsets part of that risk. The amount you need, called delta, changes with the price and the time left.

The daily rule buys or sells enough to hit the target. The band checks four times a day and trades just enough to get back inside the limit. It traded **more often** (52 versus 31 trades on average) but moved less stock. At a fee of 0.1% of each trade, it paid 23.5 cents instead of 27.3 cents. Its average net loss was 23.4 cents versus 27.3 cents.

## What held up

- Quadrupling the number of hedge intervals from 30 to 120 nearly halved the spread of errors before fees, from $0.358 to $0.181. That fits the Derman–Kamal square-root rule.
- With the option priced at 24% volatility and the stock simulated at 20%, the average result before fees was $0.455. The gamma and theta estimate was also $0.455 to three decimals. The small difference is in [the method](docs/METHOD.md).
- The band result fits Whalley and Wilmott’s idea of leaving small mismatches alone. The width matters. A 0.15 band had worse tail losses than daily hedging. No single width wins on every measure.

## Where it breaks

All data is simulated. The main comparison uses 50,000 shared paths, a 30-day European call on one share, 20% volatility, zero rates and no dividends. It assumes fractional shares and instant trades. It leaves out market impact, fixed fees and changes in quoted volatility.

With sudden jumps added at the same option price, the worst 5% averaged **$8.02 lost with the band and $8.24 daily**. The interval above measures sampling noise within the first model. It says nothing about how well that model fits a real market.

This is a research exercise. It makes no claim of trading profit and gives no trading advice.

Built with AI agents directed by [Jackson Dong](https://jdong.dev) in Sydney. There's a playable version on [his research page](https://jdong.dev/research). [Method and sources](docs/METHOD.md) · [Site integration](docs/API.md) · [MIT licence](LICENSE)
