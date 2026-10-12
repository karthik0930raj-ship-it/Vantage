> WITHDRAWN NUMERICAL DIAGNOSTICS (2026-09-30): the original script mismatched cash-flow periods and treated dividends per share as a yield. Its currency and debt-value assumptions also required correction. The historical table below is retained as an audit record only; do not interpret its ratings, returns, correlations or FCF margins. The corrected script has not been rerun on fresh provider data.

# Archived IRM diagnostics — superseded (2026-09-27)

**Scope.** The full IRM decision pipeline ran on 5 live real-company datasets (FMP statements + provider fiscal years; filing reconciliation not demonstrated for this sample). This study tests whether the framework's scores co-vary with independent risk proxies. It is NOT an outcome backtest: outcome validation requires point-in-time financials and subsequent-return data that current sources do not provide (IRM §16.3).

| Ticker | R_idx | D | ER_base | ER_req | Archived heuristic label | Triggers | Net debt/EBITDA | Beta | NI vol | FCF margin | Gate |
|---|---|---|---|---|---|---|---|---|---|---|---|
| MSFT | 0.59 | 2.22 | -11.8% | 17.6% | AVOID / UNDERWEIGHT | 1/7 | 0.52 | 1.108 | 0.116 | 0.196 | clear |
| AAPL | 0.52 | 2.22 | -36.1% | 15.9% | AVOID / UNDERWEIGHT | 1/7 | 0.53 | 1.085 | 0.092 | 0.223 | clear |
| NVDA | 0.48 | 5.34 | -5.3% | 57.6% | HOLD / AVOID | 2/7 | 0.01 | 2.217 | 2.402 | 0.038 | clear |
| GOOGL | 0.48 | 2.83 | -22.0% | 26.0% | AVOID / UNDERWEIGHT | 1/7 | 0.16 | 1.225 | 0.227 | 0.166 | clear |
| META | 0.48 | 4.25 | -18.2% | 45.4% | AVOID / UNDERWEIGHT | 2/7 | 0.46 | 1.243 | 0.452 | 0.195 | clear |

## Archived rank correlations — not interpretable pending rerun

| Relationship | ρ | Reading |
|---|---|---|
| R_idx vs leverage (ND/EBITDA) | 0.90 | scores rise with leverage as designed |
| R_idx vs beta | -0.80 | withdrawn; negative correlation is not absence of association |
| R_idx vs earnings volatility | -0.80 | withdrawn; uncalibrated register |
| ER_base vs leverage | -0.60 | expected: levered names show lower DCF expected returns at market prices |
| ER_base vs earnings volatility | 0.70 | weak |

## Exclusions (engine guards fired, recorded not hidden)

- INTC: Gordon terminal blocked — negative terminal FCFF (the guard working as designed).
- AMD: incomplete operating inputs — negative pre-tax income makes the statutory tax rate undefined.

## Caveat on ratings

All ER_base figures come from GENERIC data-anchored defaults (peer-anchored exit, rf-anchored terminal growth), not company-calibrated underwriting. The original numerical comparison is withdrawn. Generic defaults cannot establish company-specific mispricing.

## Verdict

This study does **not establish construct or outcome validity**: 5 companies, cross-sectional, single period. The thresholds remain uncalibrated against outcomes. Next stages, in order: (1) assemble point-in-time financial snapshots and run the same pipeline as-of historical dates; (2) measure subsequent 12-month drawdowns and defaults against the trigger set T; (3) recalibrate the bands. Until then the framework is a documented, tested process — not a validated rating model.
