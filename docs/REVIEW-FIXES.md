# Banker review: implemented fixes and open work

Review date: 2026-09-30. This is a change record, not institutional certification.

| Critique | Change | Remaining limitation |
|---|---|---|
| No inspectable conclusion | Offline sponsor sheet, readable IC memo and restored case narrative show why the modeled asking price fails the hurdle. | Synthetic decision only. No completed real-company investment conclusion. |
| Fixed debt bid | Optional debt-capacity and repriced-financing solves enforce analyst-supplied entry leverage, loan-to-value, equity and annual cash/covenant limits. | Fixed tranche mix and terms; no lender negotiation, downside-optimized sizing, rollover, preferred waterfall, recap or refinancing. |
| Thin comp economics | Growth, EBITDA margin and an explicitly defined annual ROIC proxy appear beside candidate multiples. | No broad licensed universe, forward consensus or automatic economic approval. Missing ROIC inputs stay missing. |
| Mixed periods/provenance | Shared compatibility filter for beta, exit-multiple defaults and comps; builder rejects incompatible statement dates/currencies; four MSFT peer observations quarantined with a new version entry. | Calendarization and documented economic rationale still required. |
| Unreliable defaults | M&A fees and three annual synergy phases are editable. Monte Carlo accepts explicit correlations and labels them uncalibrated. No invented exit multiple when compatible peers are absent. | Universal scenario priors, mechanical forecast fades and shock distributions remain assumptions pending evidence. |
| Arithmetic/specification defects | Correct even-sample beta/ROE/valuation medians, withhold bank value on missing growth, stop cross-currency size ranking, retain one shared WACC in the DCF view. User beta overrides remain model assumptions rather than rewriting the provider observation. | Financial models still depend on input completeness and jurisdiction-specific definitions. |
| IRM evidence overstated | Withdraw old numerical diagnostics; correct cash-flow fiscal matching, dividend units, currency guards, debt-value and size-premium shortcuts; record actual exclusions on future runs. | Corrected live diagnostics not rerun. Ratings, Kelly sizing and heuristics are not outcome-calibrated. |
| Hard-to-review presentation | Readable memo sections, scenario table, offline sheet at the top of README, restored narrative, source hashes in sponsor results. | Real evidence cannot be supplied by presentation work. |
| Ambiguous verification | README distinguishes recorded Excel evidence from current JS/browser tests. | Existing Excel evidence covers 305 DCF cells in five synthetic cases; it is not a fresh Excel run or whole-workbook assurance. |

## Conventions retained deliberately

- `waccPath` denotes spot rates by cash-flow maturity: each annual cash flow discounts at its own rate raised to that maturity (mid-year if selected). It is not a series of one-year forward rates. Terminal capitalization and terminal discounting use scalar `wacc`. Export formulas follow this convention.
- Standalone ratio DCF and sponsor cash taxes do not carry NOLs. The linked three-statement path supports NOL carryforwards; tax-law limitations require additional modeling.
- Sponsor debt maturity is settled before terminal sale proceeds, the revolver is assumed available throughout, and the synthetic case sweeps 100% of excess cash. These remain explicit conventions, not lender facts.
- Legacy LBO already supports interim distributions; the newer sponsor model does not. The valuation view already contains a football-field chart.
- Static risk-free/ERP fallbacks remain labeled assumptions when a dated rate is unavailable. Initial terminal-growth anchoring now uses the selected risk-free rate rather than a separate fallback.

## Proof and release boundary

Run `npm test`, the browser suite against a local server (`npm run test:ui` with Playwright available), and `node scripts/worked-sponsor.cjs`. Regression coverage includes hand-calculated debt caps and a binding interest-coverage case, repriced debt, a still-feasible search ceiling, missing bank growth, fiscal matching, dividend yield units, currencies, economic metrics, merger phases and WACC view consistency.

Root client files remain canonical; `node scripts/sync-frontend.cjs` generates the frontend mirror and `--check` detects drift. A bundler migration is not part of this financial correction.

The workspace contained extensive unrelated modified and untracked work before this review. It remains uncommitted: source hashes improve reproducibility but do not fix commit hygiene. Review and commit the complete intended release separately; do not imply these outputs already exist in a clean tagged revision.

The remaining substantive work is still segment and consensus builds, sourced transaction precedents, quarterly statements, acquisition accounting/combined balance sheets, tax and FX structuring, contractual financing, a real completed investment case and out-of-sample rating validation. See [the broader remediation record](REMEDIATION.md).
