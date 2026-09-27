# The core case in three minutes — Microsoft (MSFT), FY2026

*No application required. Everything below traces to `examples/case-MSFT.json`,
`reports/reconciliation-MSFT.md`, and the engines they were built with.*

## The company, from the filing

Microsoft's FY2026 10-K (fiscal year ended 2026-06-30) reports **revenue of $331.8B**
and **net income of $133.7B**. Before any analysis, every provider figure the terminal
consumes was tied to the as-filed XBRL facts: revenue, net income, total assets
($758.4B), total liabilities ($316.0B) and stockholders' equity ($442.4B) all reconcile
**at zero variance** (`node scripts/reconcile-xbrl.cjs`). The balance sheet and cash-flow
lines the model opens from — cash $20.9B, receivables $80.9B, capex $115.9B, dividends
$26.4B — are fetched, dated and attributed (source register: SEC 10-K accession,
SEC XBRL companyfacts, FMP statements; all with `accessedAt`).

## What the market pays

Live same-technology peers (as of the build date): **GOOGL 23.2x, META 18.8x,
NVDA 37.7x, AMD 141.2x** EV/EBITDA. AMD's multiple shows why a mechanical blend is
refused: the comp set is ordered by a scale-comparability score and the blend is the
median of enterprise-basis methods only — P/E is reported separately because it mixes
capital-structure bases.

## The model, in five lines

A five-year linked three-statement forecast opens from the as-filed balance sheet.
DSO (88.9 days), DIO, DPO, the 19.4% effective tax rate and the cost of debt are
**FY2026 actuals**, not assumptions. The single judgment input — a revenue fade from
12% to 8% as the AI/cloud capex cycle normalizes — is disclosed as such in the dossier.
Discounting: bottom-up beta (peers un-levered at their own taxes, median asset beta,
re-levered to Microsoft), an explicit size premium (0% at this scale — the bucket table
is disclosed as an approximation), and market-value debt (interest ÷ market yield).

## The discipline

- Scenario shocks derive from Microsoft's own history, not a universal template; the
  30/50/20 prior is pre-registered and labeled uncalibrated.
- Every DCF input edit is logged with old value, new value, author, date, and the
  re-solved price impact.
- The dossier carries a SHA-256 version chain — retro-editing a recorded version is
  detectable. Sources can be archived server-side (`POST /api/archive`) with content digests.
- **The rating is withheld.** The IRM pipeline computes everything, but until a named
  reviewer who is not the analyst records against the exact model state, the decision
  reads `REVIEW REQUIRED` and position sizing stays zero. That is the point: the
  application does not certify judgment; it disciplines it.

## What to look at, in order

1. `reports/RECONCILIATION.md` — evidence before arithmetic (3 companies, all lines, $0 delta).
2. `examples/case-MSFT.json` — the dossier: sources, peers, forecast drivers, process log, version chain.
3. `node server.js` → open MSFT → **REPORT** tab — executive summary, valuation range,
   football field with the 52-week range and per-method confidence, and the Excel/PPTX exports.
4. `docs/IRM_METHODOLOGY.md` — the rules, and the honest list of what remains unvalidated.
