# Critical review C1–C4: changes and unresolved evidence

Historical September 30 patch. See [October 18 remediation](AUDIT-REMEDIATION-2026-10-18.md) for the causal issuer rebuild and coherent frozen Office exports; formulas/recalculation statements below describe the older export version.

2026-09-30. Software controls and review preparation are complete for this patch; independent human work and investment validation are not.

## C1 — terminal concentration

The DCF, valuation, IRM executive display, report, CSV/JSON review package, workbook and deck expose terminal concentration or its supporting metrics. TV / final explicit-year EBITDA is calculated next to a compatible candidate-peer median, with its premium shown when available. Missing peers produce UNAVAILABLE. The >65% Stage-6 condition is visible as a concentration exception; the model does not force a result below that threshold.

The Gordon model now supports a distinct normalized terminal year. NOPAT is based on next-year revenue, terminal EBIT margin and tax; reinvestment rate = growth / ROIC; FCFF = NOPAT less reinvestment. Capex follows D&A + reinvestment − change in NWC. This keeps growth and reinvestment linked and exposes capex/D&A rather than imposing equality. Negative implied capex and invalid growth/ROIC combinations are rejected. Excel formulas reflect this same terminal method. Existing Excel reconciliation evidence predates this extension; current proof consists of independent hand calculations and export-formula checks, not a fresh Excel run of normalized terminal cases.

The [MSFT report](../reports/MSFT-TERMINAL-REVIEW.md) reproduces the stored linked forecast across explicit WACC and ROIC sensitivities. It uses 3% terminal growth for that comparison. Under that convention TV/EV is approximately 81.3% at 8.3% WACC, and normalization can increase concentration. These are illustrative sensitivities, not a new MSFT target price or calibrated cost of capital. The reviewer-suggested 7.3–7.8% range is tested, not certified.

**Still open:** company-specific risk-free/ERP/beta/debt-yield evidence, defensible terminal capital economics and calendarized peers. The app can consume source-linked discountRate inputs and terminalModel assumptions through the dossier. It cannot infer credible inputs from the issuer's reputation or a desired output. The stored case now registers these exceptions explicitly.

## C2 — uncalibrated rating display

Generic or incompletely supported cases say **NO RATING — generic defaults; company-calibrated underwriting required**. This shared decision feeds the executive summary, report, IRM view and exports. The concealed modelRating field is null; generic diagnostic scripts also suppress issuer taxonomy labels. Source-linked inputs do not release ratings: independent review and outcome validation remain separate unmet requirements, and released sizing stays zero. The executive summary no longer says a local review record alone authorizes ratings or sizing.

## C3 — independent review

Review status explicitly says whether a review was performed for the current state. Exported packages carry the exact serialized model state and its standard SHA-256. The [MSFT packet](../reports/MSFT-REVIEW-PACKET.json) and [blank response template](../reports/MSFT-REVIEW-RESPONSE.template.json) are ready for a real second person to inspect, recompute and respond to. The response must identify the state hash and actual findings; it must be retained separately. The verifier checks bytes, not independence.

An independent Node crypto comparison exposed a pre-existing SHA-256 length-encoding defect. New entries now use standard SHA-256. Old chain entries remain unchanged and are counted/labeled as legacy nonstandard hashes. The old attestation was a concatenated hash, not HMAC; new attestations use standard HMAC-SHA256-v2 verified against Node crypto, and old attestations are rejected for new verification. Unicode, block-boundary messages and long keys are covered. This correction is evidence of computational checking, not a second human's approval.

**Still open:** no actual second human has completed this review, and no external identity/retention system is implemented. No reviewer name or approval has been fabricated.

## C4 — prospective evidence

The validation status page no longer presents the withdrawn five-name table as current evidence. The old artifact remains in a clearly withdrawn archive. A [prospective study protocol](OUTCOME-STUDY-PROTOCOL.md), exclusive-create snapshots and timestamped provider-attempt records now exist. Source code, assumptions and raw responses/failures are preserved. Capture time is never backdated to a financial period. Provider responses begin ineligible until timestamp, filing-availability and corporate-action checks are performed.

The first live capture attempted all seven registered tickers; none yielded an eligible fresh response. That failure is recorded, not replaced with demo data. Subsequent artifact-only snapshots preserve code corrections without pretending to be market observations. No automatic recurring collector was installed. Use `npm run capture:research` with the local server; resolve provider availability before expecting usable observations.

**Still open:** independent financial-model replication, verified prospective market/filing data, matured outcomes, broader cohorts, benchmark comparisons and untouched holdouts. Ninety days can establish collection discipline and some short-horizon outcomes; it cannot establish twelve-month rating validity.

## Checks

`npm test` covers financial and export regressions, normalized terminal arithmetic, calibration guards, standard hashes/HMAC and snapshot invariants. `npm run test:ui` covers desktop/mobile views, terminal inputs, headline suppression and exported exact-state hashes. `npm run review:msft` rebuilds the exception packet; `node scripts/verify-review-packet.cjs` checks its embedded digest. No tests are described as independent investment validation.
