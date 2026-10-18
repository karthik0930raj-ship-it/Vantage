# Validation and underwriting remediation

Historical remediation record. [October 18 changes](AUDIT-REMEDIATION-2026-10-18.md) supersede the quarterly, Excel, comp-approval and validation-command descriptions below; the old Excel-formula evidence is not the current frozen-export architecture.

## Corrected behavior

| Issue | Correction | Evidence / boundary |
|---|---|---|
| Growth presented as the only assumption | Builder and shipped drafts now label every forward driver as an assumption. Unsupported company conclusions were withdrawn. | Drafts remain open; no fabricated replacement thesis. |
| Interest divided by yield used as debt value | Removed. WACC uses sourced, dated, currency-matched contractual cash-flow PV, including principal, when face reconciles to reported debt; otherwise book debt is explicitly a proxy. | Hand-calculated finite-maturity regression test. Annual-effective yields and supplied payment times; options, floating-rate resets and accrued-interest conventions need separate modeling. |
| Unknown maturities treated as zero | Builder and drafts retain null. App derives 18-month principal from a complete debt schedule; missing schedules remain unknown. | Missing schedule prevents review completion. |
| Growth fade closes diligence | Draft diligence reopened. Resolutions require an observed excerpt, test performed and a separate named reviewer. | Completeness controls cannot establish authenticity or quality of the review. |
| Sector membership justifies peers | Candidate peers require economic rationale, material differences and source references at review. | Screening multiples remain candidates, not approved comparables; metadata does not prove economic similarity. |
| Uncalibrated probabilities | Review requires a dated rationale and calibration limitations. Ratings and portfolio allocations cannot be released by local approval. | Model diagnostics remain visible; actual position cap is zero. |
| Static size buckets used across currencies | Removed from automatic WACC inputs. An explicit premium needs matching currency/date, a method and source. | Legacy bucket function remains for isolated tests, not application defaults. |
| Quarterly interpolation portrayed as modeling | Relabeled annual allocation only; partial weight arrays rejected. | It is not a quarterly three-statement model or a stub-period model. |
| Five-name correlations establish validity | Generator and existing report now disclaim construct and outcome validity. | No point-in-time out-of-sample outcome study has been performed. |
| Process log implies transaction leadership | Fabricated case process entries removed; completed-case narrative withdrawn. | A stage log cannot demonstrate execution or leadership. |

## Banker-review follow-up

The later [C1–C4 critical review](CRITICAL-REVIEW-FIXES.md) adds terminal normalization and
concentration disclosures, explicit NO RATING headlines, exact-state human-review packets,
prospective capture records, and standard-library verification of corrected SHA-256/HMAC.
No human approval or investment-validity conclusion is implied.

See [implemented corrections and remaining work](REVIEW-FIXES.md) for the 2026-09-30 changes,
including the policy-based debt solve, shared WACC, period guards and offline case output.
The old IRM numerical diagnostic report is now withdrawn after input-mapping defects;
it must not be used as validation evidence.

## Independent Excel reconciliation

Fixed the five-year DCF export's self-references, missing forecast column, first-year growth,
terminal discount conventions, formula caches, malformed QoE row, empty QoE sum and workbook
element order. Linked operating inputs are snapshots rather than a recreated Excel three-statement model.

Run `pwsh -NoProfile -File scripts/reconcile-excel.ps1` on Windows with Microsoft Excel.
The executed test uses Excel `CalculateFullRebuild` and compares **305 DCF cells across five
synthetic cases**: base, mid-year, exit-multiple, year-varying WACC and linked operating forecasts.
Results, Excel version, timestamp and numerical differences are in
`reports/excel-reconciliation.json`. This is numerical output reconciliation for those cases,
not verification of company data, all Excel sheets, or investment usefulness.

## Analyses still missing

These are not represented as completed institutional functionality:

- Segment-level operating drivers and a consolidated reconciliation.
- Dated, comparable management guidance, consensus and house estimates.
- A security-by-security diluted equity and capital-claims model.
- A genuine quarterly three-statement forecast with opening balances, seasonal operating drivers and explicit financing.
- Contract-specific refinancing, floating rates, options, covenant definitions and debt execution terms.
- Full acquisition accounting, purchase-price allocation and a combined balance sheet.
- Company-specific customer/cohort, pricing, market-share and competitive diligence.
- A sourced transaction-specific control path, investment case and executable financing. Sponsor IC is a synthetic training case.
- Point-in-time outcome validation of ratings and sizing, with an independent holdout sample, survivorship controls, benchmark comparisons and trading costs.
- Externally authenticated reviewer identity and an independently retained audit trail. Local chains can be recomputed by a party controlling the application.

Review now exposes missing supporting analyses instead of allowing polished notes alone to
clear those requirements. Supporting records use `underwriting.{segments,estimates,claims,
commercial,assumptions,probabilities,excel}` with `sourceId`, `asOf` and `conclusion`.
Those fields register work for human review; they do not implement or validate the underlying analyses.
Even a completed local record does not release investment ratings or portfolio sizing.

## Scope

Public-equity calculations, annual forecasts, transaction screens and sponsor training have
different depths. None is presented as an end-to-end institutional transaction platform.
Tests establish specified arithmetic and application behavior. Independent financial work
and execution evidence must be assessed separately.
