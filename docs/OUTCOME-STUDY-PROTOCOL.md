# Prospective IRM outcome study — protocol v1

Registered in the repository on 2026-09-30. **No construct validity, predictive validity or calibration has been established.** The prior five-name table is withdrawn. Regression tests verify implementation, not investment usefulness; author-generated score correlations are exploratory and partly circular when the score includes the correlated variable.

## Capture starts now

Run `node scripts/capture-research.cjs --live` against the local server after the intended observation time. Each run exclusively creates a timestamped JSON snapshot and SHA-256 sidecar in `snapshots/YYYY-MM-DD/`. It stores raw provider responses or failures, source code, the registered protocol and current case artifacts. Existing artifacts are archived at the actual capture time and never relabeled as historically available observations. Running without `--live` captures artifacts only. No scheduled collection has been installed.

Initial fixed coverage cohort: MSFT, AAPL, NVDA, GOOGL, META, AMD, INTC. This narrow technology cohort tests data operations; it is not a representative rating-validation sample. Keep every requested name and every failed observation. Freeze the cohort before outcomes. Expansion across sectors/countries must be a separately versioned prospective cohort; preserve delisted names and coverage failures rather than selecting survivors.

Before admitting a capture to the outcome study, an independent data reviewer must verify financial publication dates, vintage/restatement treatment, actual quote timestamps, currency, provider cache age, corporate actions and total-return data availability. A response labeled LIVE is insufficient. All captures start **ineligible pending review**. A provider failure is an observed operational failure, not a usable financial snapshot.

## Freeze inputs before observing outcomes

Keep raw source bytes, filings and availability timestamps, model/code hashes, forecast assumptions, risk-register rows, scenario probabilities, internal diagnostic scores and any author overrides. Never edit a historical capture. Preserve revision lineage; keep subsequent restatements in new files. Local hashes detect changes against a separately retained digest but are not external immutability. A reviewer should retain a copy outside the preparer's control.

Pre-register the exact scoring implementation and a benchmark before collecting outcome labels. Rule changes create a new version and a new holdout. Score generated with generic inputs stays labeled diagnostic; it is not a recommendation. An independent analyst must recompute a sample in a separate implementation and log discrepancies against exact snapshot hashes before publication.

## Outcomes and evaluation

Evaluate forward 21-, 63-, 126- and 252-trading-day total returns and maximum drawdowns from the next executable market session after capture; use a documented calendar and corporate-action convention. Compare with a preselected broad-market total-return benchmark and sector benchmark in the same currency. Specify transaction costs before economic-performance evaluation. Missing outcomes remain missing; report their count and reasons. These outcome datasets and the independent recomputation are not implemented or supplied yet.

Distinguish three questions: numerical reproducibility, association with independently measured risk, and incremental predictive usefulness. Report sample sizes, sector/regime composition, clustered confidence intervals and baseline performance. Never treat repeated daily observations from seven correlated companies as hundreds of independent observations. Use time-separated development and untouched forward holdout windows; tune thresholds only in development. Report rating frequency, conditional returns/drawdowns, stability and failure cases. Compare R_idx against a simpler leverage/coverage baseline to assess whether it adds information.

## First 90 days

Days 1–30: establish reliable capture, publication/cache timestamp controls, independent snapshot retention and a separately implemented reconciliation sample. Days 31–60: stabilize coverage, freeze benchmarks/cost conventions, review missingness and register the expanded cohort prospectively. Days 61–90: inspect operational reliability and only matured short-horizon outcomes. Do not call 90 days a 12-month validation, retune on the holdout or release rating/position-sizing recommendations from this pilot.

The release criterion is independently reviewed evidence of out-of-sample usefulness and stability against the registered benchmarks, not a deadline or an arbitrary correlation threshold. Until then, the app must display NO RATING and a zero released position cap.

## Operations-readiness inspection — added 2026-10-18

Run `node scripts/validate-irm.cjs` to inspect every saved snapshot, verify its exact-byte SHA-256 sidecar and timestamp/digest filename, check embedded artifact content and review-state digests, retain all recorded failures/ineligible responses and regenerate `reports/IRM-VALIDATION.md` plus `reports/IRM-READINESS.json`. The command no longer fetches a current provider cross-section, runs the score pipeline or presents author-generated score/proxy correlations as validation. Historical archived reports and snapshots are left untouched.

This is an operational inventory, not a financial-model or outcome certification. It always reports `validated: false`, `ratingReleaseAllowed: false`, zero admitted observations and zero independently verified outcome labels. A filename, reviewer name, boolean eligibility flag or passing local digest cannot change those fields. No independent outcome-admission or release authority is implemented. The original cross-section remains withdrawn.

The freshness-evidence count checks source-fetch lineage **at capture time**: quote retrieval no older than two minutes, statement retrievals no older than one day, explicit nonstale income/balance/cash-flow retrieval records, and an actual quote timestamp that is available and not in the future. These conditions do not establish economic freshness, filing publication/availability, corporate actions, original/restated vintage, correct underlying financials or source independence. A recently fetched old market quote remains subject to exchange-calendar and publication review. Report-time age never resets source timestamps.

Calendar-day age is displayed separately from trading-session maturity. With no sourced exchange calendar, 21/63/126/252-session maturity is **NOT ASSESSABLE**, regardless of elapsed calendar days. Optional `--calendar path/to/calendar.json` accepts `{market, currency, timeZone, coverageStartAt, coverageEndAt, source:{url,asOf}, sessions:[{openAt,closeAt}]}` with explicit timezone-bearing timestamps. Sessions must be ordered, nonoverlapping and inside the declared coverage. The first session whose open is strictly after capture is session one; no weekend/holiday calendar is fabricated. Completed endpoints are labeled `TIME_ELAPSED_ONLY`, never as observed returns. The supplied calendar's completeness/source independence still need review. No total-return, drawdown or benchmark performance is inferred from session arithmetic.

Normal exit code zero means the inventory was generated without local integrity failures. `--strict` returns nonzero while validation remains unestablished; any integrity failure also returns nonzero. Neither mode changes the app's NO RATING / zero-cap release gate. Run `node tests/validation-readiness.test.cjs` for offline integrity, missing/stale/future timestamps, unsafe eligibility assertions and calendar-boundary regressions.
