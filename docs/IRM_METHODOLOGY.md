# IRM 2026-01 — Rating & Valuation Methodology (v1.0)

This is the pre-registered specification referenced as §5–§16 in `js/irm.js`. It documents
what the implementation does today, the exact constants it uses, and its validation status.
Any change to a constant or rule below is a methodology change and must be versioned.

**Validation status: NONE.** Every threshold below is a pre-registered analyst assumption,
not an empirically calibrated parameter. No backtest has been run against outcomes. The
framework is a decision process, not a validated rating model (see §16.3).

## §5 Pre-registered constants (`IRM` in js/irm.js)

| Rule | Fixed specification |
|---|---|
| Rating taxonomy | STRONG BUY · BUY · HOLD · REDUCE · SELL · SPECULATIVE BUY · HOLD / SPECULATIVE BUY · HOLD / AVOID · AVOID / UNDERWEIGHT |
| Buy bands vs Re | BUY ≥ 1.25×Re · STRONG BUY ≥ 2.0×Re (or ER_bear ≥ Re) |
| Sell bands | HOLD within ±10% · REDUCE ≤ −10% · SELL ≤ −25% |
| Cromwell floor | No scenario probability < 10% if structurally possible; never 0% or 100% |
| Neutral prior | bear 30% / base 50% / bull 20% (`SCEN_PRIOR`, single source in js/utils.js) |
| Kelly multipliers | λ = 1/20 (uncertain tail) to 1/10 (institutional fractional) |
| Sizing | 10% safety buffer · κ = 0.15 · σ_target = 10% · liquidity 5 days × 15% ADV · loss budget 100 bps NAV |
| Solvency gate | Coverage < 1.5× ∨ ND/EBITDA > 5.0× ∨ FCF < 0 with no path ∨ 18m maturities > EBITDA ∨ negative book equity ∨ going-concern language |
| Trigger set T | R_idx ≥ 0.60 ∨ D ≥ 3.0 ∨ coverage < 1.0× ∨ ND/EBITDA > 6.0× ∨ TV > 65% of EV ∨ binary event ∨ liquidity distress |

## §6 Data foundation (tie-outs T1–T8)

T1 market cap, T2 enterprise value, T3 EV/EBITDA, T4 balance-sheet identity, T5 debt
components, T6 dated source periods, T7 fully diluted shares, T8 unrestricted cash.
Open exceptions are logged, passed to QA, and discount DCF confidence to Low in Stage 7.
Tie-outs verify consistency between reported values; they do not verify the filings
themselves — use `scripts/reconcile-xbrl.cjs` for filing-level evidence.

## §7 Sector routing

Deterministic Q1–Q5 tree → FINANCIALS / CYCLICALS / ASSET / GROWTH / STANDARD tracks.
`primaryMethods` lists only implemented methods; a routing label never advertises a model
that does not exist. Implemented: FCFF DCF, trading comps (EV/EBITDA, EV/Revenue, P/E, P/B),
verified precedent transactions, probability-weighted scenarios, Rule-of-40 screen
(growth track), justified P/B + Gordon DDM (financials track). Not implemented and therefore
not promised: RAB/NAV, burn multiple, NRR, unit economics, cost-curve positioning, SOTP.

## §8 Industry-structure prior

The neutral prior (§5) seeds the ledger. Peer fundamentals (count, median margin) are
recorded as context, not evidence. Moving off 30/50/20 requires documented market shares
and pricing power. The three-row prior menu is analyst-selectable; row 1 is the default.

## §9 Driver model & viability solve (Theorem 2)

X*_cov = C/(m·Q), X*_FCF = (C+K)/(m·Q); Γ = X*/X₀ − 1; CAGR over T = 3 years.
**Q and X₀ are never fabricated** — the quantity/price decomposition (subscribers, stores,
customers, ASKs) must come from company disclosures; until supplied, viability is
UNAVAILABLE. Status bands: Γ_FCF ≤ 15% VIABLE · 15–40% CATALYST_REQUIRED · > 40%
RESTRUCTURING_CONDITIONED (bull case must be conditioned; base weight capped ~50%).

## §10 Solvency gate (Lemma 1)

Any single firing condition routes to the special-situations track. Incomplete evidence
(unknown maturities, audit language, or cash flow) blocks completion rather than passing.

## §11 Triangulation & dispersion

V_bull/V_bear dispersion D ≥ 3.0 is a trigger. The LBO feasibility gate estimates required
sponsor equity before fees; it does not declare feasibility. Capital claims use one
definition everywhere (DCF bridge, rating triggers, precedent bridge): debt + preferred +
minorities + pension + leases − non-operating assets (`netClaims`).

Discounting is end-year by default with an explicit mid-year option (`midYear`: FCFF at
t−0.5, Gordon TV at 4.5, exit-multiple TV at 5.0) and an optional year-varying WACC path.
WACC weights may use an approximated market value of debt (interest ÷ market yield) instead
of book. The size-premium approximation (`SIZE_PREMIUM_SOURCE` in js/engines.js) is a static
placeholder — verify against the licensed study at the valuation date.

The comps blend is the **median of EV-method implied prices only** (EV/EBITDA with
EV/Revenue as fallback context); P/E is an equity-basis method, reported separately and
never averaged into an enterprise-basis blend. Banks use P/E as the blend by necessity.
Synergies enter as initiatives — owner, realization year, probability, cost-to-achieve —
with expected run-rate = Σ run-rate × probability and a two-year ramp from each
initiative's realization year. LBO returns may include a distribution schedule
(`distributionPct`): IRR is solved on the dated cash flows (equity in, distributions,
exit at t=T), reducing to MOIC^(1/n)−1 when no distributions exist.

## §12 Probability ledger & expectancy

Cromwell-guarded projection preserves the 10% floor and total mass. V_PW = Σ wᵢ·Vᵢ with a
±10-point weight-shift sensitivity band. V_CW = confidence-weighted aggregate (HIGH=3,
MEDIUM=2, LOW=1), excluding V_PW to prevent double counting.

## §13 Risk quantification

R_idx = Σ(Pᵢ·Iᵢ)/(9·N) with P,I ∈ {1,2,3}. Tail escalation: a scored-max item (9/9) forces
VERY HIGH; ≥ 6/9 forces at least HIGH — an average must not hide a single catastrophic exposure.

## §14 Rating decision (Theorem 3)

Expected returns annualize capital growth with reinvested dividends: ER = ((V/P)·(1+dy)^h)^(1/h) − 1.
Standard track bands off ER_base and ER_bear; special-situations track bands off ER_PW with
dual ratings for risk-constrained sleeves (ER_CW disclosed). When earnings volatility σ_EPS
is supplied (from reported history), the volatility-adjusted hurdle ER_req = erReq(σ, c=0.70)
is disclosed alongside the fixed hurdles; it does not alter the pre-registered bands.
Pre-registered re-rating map: upgrade when T clears and price < V_base; downgrade at V_PW.

## §15 Position sizing (Theorem 4)

s = (1 − buffer) · min(s₁…s₄): loss budget B_max/L_max; fractional Kelly λ·f* (from the
Monte Carlo return sample when one has been run, else the three-point scenario ledger);
volatility budget κ·σ_target/σ_name; liquidity cap 5×15%×ADV/NAV. Sizing is zeroed until
independent review is recorded.

## §16 Governance

Mandate segmentation (conservative long-only, special-situations sleeve, strategic acquirer,
LBO, distressed), QA certificate over tie-outs, reviewer-must-differ approval with signature
invalidation on any input change. **§16.3 Validation:** the bands, gates and priors above are
unvalidated process rules. Before any empirical claim: point-in-time backtest of rating bands
and trigger thresholds against realized drawdowns/defaults, and an independent model-validation
writeup. Automated checks are not independent review.
