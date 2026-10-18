# IRM validation readiness — 2026-10-18

**NOT VALIDATED — PROSPECTIVE OPERATIONS ONLY.** NO RATING. Released position cap: zero. This is an operations/integrity inventory; no construct validity, predictive validity or calibration is established.

Inspected at 2026-10-18T08:11:11.662Z; existing capture timestamps remain unchanged. No live provider requests are made by this report.

| Evidence count | Observed |
|---|---:|
| snapshots | 11 |
| sidecars | 11 |
| embeddedDigestChecks | 62 |
| artifactOnlySnapshots | 2 |
| providerAttempts | 14 |
| capturedResponseRecords | 14 |
| capturedProviderResponses | 7 |
| duplicateCaptureRecords | 7 |
| distinctCapturedIssuers | 7 |
| freshResponseEvidence | 7 |
| failedOrIneligibleResponses | 7 |
| independentlyAdmittedObservations | 0 |
| independentlyVerifiedOutcomes | 0 |

Local snapshot integrity: **PASS for inspected bytes**. A passing integrity check authorizes no investment output.

## Snapshot inventory

| File | Actual capture UTC | Calendar age (days) | Artifacts | Attempts | Local integrity | Trading-day maturity |
|---|---|---:|---:|---:|---|---|
| [2026-09-30T08-16-31-572Z-104283510e8b.json](../snapshots/2026-09-30/2026-09-30T08-16-31-572Z-104283510e8b.json) | 2026-09-30T08:16:31.572Z | 17 | 10 | 7 | PASS | NOT_ASSESSABLE |
| [2026-09-30T08-26-50-733Z-f93c85165db9.json](../snapshots/2026-09-30/2026-09-30T08-26-50-733Z-f93c85165db9.json) | 2026-09-30T08:26:50.733Z | 17 | 10 | 0 | PASS | NOT_ASSESSABLE |
| [2026-09-30T10-53-02-854Z-63eee6222743.json](../snapshots/2026-09-30/2026-09-30T10-53-02-854Z-63eee6222743.json) | 2026-09-30T10:53:02.854Z | 17 | 16 | 0 | PASS | NOT_ASSESSABLE |
| [2026-10-18T08-05-44-978Z-a79cf8bdd271.json](../snapshots/2026-10-18/2026-10-18T08-05-44-978Z-a79cf8bdd271.json) | 2026-10-18T08:05:44.978Z | 0 | 0 | 0 | PASS | NOT_ASSESSABLE |
| [2026-10-18T08-05-45-073Z-253dca27e957.json](../snapshots/2026-10-18/2026-10-18T08-05-45-073Z-253dca27e957.json) | 2026-10-18T08:05:45.073Z | 0 | 0 | 0 | PASS | NOT_ASSESSABLE |
| [2026-10-18T08-05-45-093Z-af3950710f6c.json](../snapshots/2026-10-18/2026-10-18T08-05-45-093Z-af3950710f6c.json) | 2026-10-18T08:05:45.093Z | 0 | 0 | 0 | PASS | NOT_ASSESSABLE |
| [2026-10-18T08-05-45-097Z-de11e7c0aec2.json](../snapshots/2026-10-18/2026-10-18T08-05-45-097Z-de11e7c0aec2.json) | 2026-10-18T08:05:45.097Z | 0 | 0 | 0 | PASS | NOT_ASSESSABLE |
| [2026-10-18T08-05-45-130Z-228e4f667db0.json](../snapshots/2026-10-18/2026-10-18T08-05-45-130Z-228e4f667db0.json) | 2026-10-18T08:05:45.130Z | 0 | 0 | 0 | PASS | NOT_ASSESSABLE |
| [2026-10-18T08-05-45-737Z-c8f589167251.json](../snapshots/2026-10-18/2026-10-18T08-05-45-737Z-c8f589167251.json) | 2026-10-18T08:05:45.737Z | 0 | 0 | 0 | PASS | NOT_ASSESSABLE |
| [2026-10-18T08-05-45-823Z-f1b1f5230b0a.json](../snapshots/2026-10-18/2026-10-18T08-05-45-823Z-f1b1f5230b0a.json) | 2026-10-18T08:05:45.823Z | 0 | 0 | 0 | PASS | NOT_ASSESSABLE |
| [2026-10-18T08-05-45-827Z-4239ebef1453.json](../snapshots/2026-10-18/2026-10-18T08-05-45-827Z-4239ebef1453.json) | 2026-10-18T08:05:45.827Z | 0 | 22 | 7 | PASS | NOT_ASSESSABLE |

## Provider operations

| Status | Count |
|---|---:|
| UNAVAILABLE | 7 |
| SERVER_PROVIDER_OBSERVATION | 7 |
| CAPTURED_PROVIDER_RESPONSE | 7 |

No independently sourced exchange session calendar supplied; trading-day maturity is not assessable.

Calendar age is not trading-day maturity. Even TIME_ELAPSED_ONLY means only that a supplied calendar endpoint has passed; it does not supply an outcome return, drawdown, corporate-action adjustment or independent review.

## Integrity exceptions

No local integrity mismatches detected.

## Release blockers

- Integrity checks compare local bytes and embedded content with local digests; they do not prove external immutability or human identity.
- Freshness is evaluated at actual capture time, not report generation time; actual quote publication and financial availability still need independent review.
- Captured-response totals deduplicate ticker/provider/retrieval-vintage keys across cohort and server archives. Duplicate records and distinct issuer counts are separate. Provider captures, repeated issuer vintages and calendar age are not independent outcome samples.
- No independent admission, total-return/corporate-action dataset, preregistered benchmark/cost implementation, separate replication or untouched holdout study is supplied.
- An eligible flag, reviewer name, filename or passed hash cannot promote this report to validation or release ratings.

The original author-run cross-sectional diagnostic is [withdrawn](archive/IRM-DIAGNOSTICS-2026-09-27-WITHDRAWN.md). Correlations that reuse risk-score inputs cannot validate the score. The old provider-correlation path has been removed from scripts/validate-irm.cjs; the command now only produces this prospective-readiness inventory.

Follow the [registered outcome protocol](../docs/OUTCOME-STUDY-PROTOCOL.md): independently review data availability/vintages, freeze cohorts/rules/benchmarks, independently reproduce the model, collect matured total-return outcomes and evaluate untouched forward holdouts before any release decision.
