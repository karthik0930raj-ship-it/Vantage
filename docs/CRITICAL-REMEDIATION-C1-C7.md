# Critical remediation — 12 October 2026

This records changes after the MD audit. It does not convert the earlier audit into a new independent investment approval.

| Issue | Result | Verification / remaining limitation |
|---|---|---|
| C1: unfinished real-company work | Partially mitigated | Microsoft conditional memo, official segment actuals, ten-year house forecast, guidance bridge, downside, sensitivities and falsifiers now exist. Current quote, Street consensus, complete claims/dilution, calibrated WACC and a separate human's review remain open. The June 30 anchor is retrospective, not a current target or backtest. |
| C2: failed linked model / stale assumptions | Fixed | Requested invalid or unfunded linked forecasts return no valuation. Company/dossier changes invalidate cached DCF, scenarios and simulation generations; removed rate/terminal evidence clears. Invalid workbook valuation exports are blocked. |
| C3: ineffective operating shocks | Fixed | Annual and quarterly statements are rebuilt for Monte Carlo / reverse-DCF operating changes. Funding failures are excluded and counted; distribution outputs explicitly describe conditioning on valid funded draws. Source drivers are required. |
| C4: retained cash acquired free | Fixed | Retained target cash is paid in sources and uses. The reproduced equity check is 520 and one-year IRR 12.0192%, rather than 420 / 38.6905%. Attribution excludes any supposed free acquired-cash gain. |
| C5: stale data presented fresh | Fixed | Original source fetch/quote/financial timestamps survive delivery, cache errors and provider composition. Stale responses cannot record live success or enter fresh capture. UI prioritizes stale and shows source timestamps; client quotes expire after 60 seconds. |
| C6: invalid reconciliation PASS | Fixed | Finite values, exact fiscal start/end, annual/instant basis, currency and original 10-K vintage are prerequisites. Required missing evidence blocks the report and produces nonzero exit. |
| C7: unpreserved release | Prepared and committed as part of this remediation | Source, examples, reports, scripts and tests are included; secrets, tool caches and scratch output are excluded. LF checkout conventions keep source hashes reproducible; historical snapshots retain their bytes. Clean-clone verification and release identifier are reported in the delivery message. No remote publication is implied. |

## Reproduce

- `node tests/run.cjs`: includes linked controls, provider freshness, reconciliation eligibility and exact issuer-output reproduction.
- `node tests/linked-controls-ui.test.cjs`: exercises dossier import, linked Monte Carlo, blocked failed valuation and stale LIVE labels. Browser tests use mocked APIs; set the normal Playwright module path and a local test URL.
- `node scripts/worked-msft-issuer.cjs --check`: checks the saved issuer memo/model without rewriting it.
- `node scripts/excel-fixtures.cjs`: creates explicitly fictional, unit-consistent workbook cases.
- `pwsh -NoProfile -File scripts/reconcile-excel.ps1`: independent installed-Excel calculation. Five cases / 305 DCF cells passed locally. This is numerical verification, not source authenticity or complete transaction verification.
- `node scripts/sync-frontend.cjs --check`: verifies checked-in deployment assets; CI now checks before any regeneration.

The Microsoft issuer memo is the reader-facing research artifact. Its watchlist/price-discipline conclusion remains conditional on the disclosed house estimates and missing evidence. Previously withdrawn screening dossiers remain withdrawn, and the app releases no IRM investment rating or allocation.
