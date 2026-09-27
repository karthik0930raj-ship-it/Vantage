# VANTAGE — Financial Research & Transaction Modeling

VANTAGE is a research workstation with DCF, comparable-company analysis, scenario valuation,
transaction screening, linked financial statements, filing-level reconciliation and a
documented review workflow. It is a software project, not investment advice — see
[Limitations](#limitations).

## Run

Node.js 22.7 or later (tested on Node 24).

```sh
node server.js
```

Open http://localhost:3000. `PORT` selects another port. Provider credentials belong in the
root `.env` or environment variables; see `.env.example`. Financial tools run without an AI
key; the optional AI endpoint returns unavailable when none is configured. No required npm
dependencies. The root `index.html`, `js/`, `css/`, and `server.js` are canonical;
`backend/server.js` forwards to the root server. After editing client files, run
`node scripts/sync-frontend.cjs` to update the standalone frontend mirror; tests detect drift.

## What's inside

- **Interactive universe:** the home page explores the 20-company local dataset with combined search, sector, country, and data-basis filters; a selectable growth/net-margin map; sortable results; issuer details and annual revenue history; a browser-local watchlist; and filtered CSV export. Financial inputs retain their currency, annual period, and demo/provider labels. The explorer reads the current in-memory company records; opening a company's research workspace uses the existing provider-loading flow. It does not bulk-refresh the universe or issue investment recommendations. `DESIGN.md` documents the Stitch design specification.

- **Valuation:** five-year FCFF DCF (Gordon or exit-multiple terminal value, claims bridge,
  linked three-statement option), trading comps, verified-only precedent transactions,
  bear/base/bull scenarios anchored to each company's own history, Monte Carlo with
  correlated rate draws, reverse DCF, sensitivity grids.
- **Deals:** LBO with cash-free/debt-free option, sweep, capped revolver, covenant checks and
  return attribution; M&A accretion/dilution with explicit funding mix, target-cash usage,
  synergy phasing and break-even synergies.
- **Rating pipeline (IRM 2026-01):** twelve stages from tie-out QA through sector routing,
  viability solve, solvency gate, triangulation, probability ledger, risk index, rating
  decision, four-engine position sizing and governance. Specification: [docs/IRM_METHODOLOGY.md](docs/IRM_METHODOLOGY.md).
- **Bank valuation:** justified P/B — (ROE−g)/(Re−g) — and Gordon DDM on reported ROE and
  payout; FCFF and LBO remain blocked for financial institutions by design.
- **Discount rates:** CAPM with bottom-up relevered peer beta (Hamada), explicit size-premium
  buckets, live FRED risk-free rates with provenance.
- **Review workflow:** source register, sourced earnings adjustments, diligence tracker,
  balanced three-statement forecast with NOL carryforward, named independent review that
  invalidates on any input change.
- **Earnings quality:** cash conversion (CFO/NI) and accrual-ratio checks in the model auditor.

## Appearance and runtime efficiency

The workstation starts in dark mode. The header theme button switches to light mode
and saves the choice locally. Switching themes preserves in-progress form entries;
charts follow the active palette and printed reports retain a light background.

Page initialization probes data providers but does not call the AI inference endpoint.
Static assets use asynchronous file reads and ETag revalidation. The frontend sync
command writes only changed files. Financial calculations and review gates retain
their existing test coverage; these changes do not claim a measured latency gain.

## Filing reconciliation

```sh
node scripts/reconcile-xbrl.cjs            # default: MSFT AAPL NVDA
node scripts/reconcile-xbrl.cjs JPM XOM    # any SEC registrant by ticker
```

Pulls the latest 10-K facts from SEC XBRL companyfacts (as-filed evidence) and compares them
line-by-line to the provider (FMP) figures the terminal consumes. Reports are written to
`reports/reconciliation-<TICKER>.md` with a `reports/RECONCILIATION.md` summary. As of
2026-09-26, all provider-comparable lines for MSFT (FY2026), AAPL (FY2025) and NVDA (FY2026)
reconcile to the filings at zero variance; the cover-page share count is filing-only. Cited URLs can additionally be snapshotted with content digests: `curl -X POST localhost:3000/api/archive -d '{"url":"https://…"}'` returns a SHA-256 + fetch timestamp for the dossier's source register (archives are stored server-side and never served).

## Office exports (Excel + PowerPoint)

The Report tab exports, with zero dependencies (`js/office.js` — a minimal ZIP plus OOXML writer):

- **Excel model** (`.xlsx`, seven tabs: Assumptions, DCF, Comps, Scenarios & Decision, QoE, Sources, Process). The DCF tab carries real formulas wired to the Assumptions tab — cached values ship in the file and the workbook is flagged for full recalculation, so the model re-solves in Excel when an assumption changes. Auditable cell-by-cell, not a value dump.
- **IC deck** (`.pptx`, 16:9) — thesis, valuation triangulation, range vs market, risk & decision, recommendation and next steps, all from the same calculation path as the app and workbook.

## Completed real-company case

**The three-minute read: [docs/CASE-STORY.md](docs/CASE-STORY.md)** — the core case end-to-end without opening the application.

`examples/case-MSFT.json` is a fully populated, current case: a dated source register (SEC 10-K FY2026 plus FMP endpoints, all with `accessedAt`), four live-sourced peers (GOOGL, META, NVDA, AMD — EV/EBITDA, EV/Revenue, P/E as of the build date), a five-year linked three-statement forecast opened from the as-filed balance sheet (DSO/DIO/DPO, tax rate and cost of debt are FY2026 actuals), a QoE bridge, the IRM-structured research notes and conclusion, a transaction-process track and a hash-chained version record. Rebuild it against live data with `node scripts/build-case-msft.cjs`. The revenue-growth fade is the one judgment input and is disclosed as such; the rating itself remains withheld until a named independent reviewer records (by design).

## Diligence modules (`js/diligence.js`)

- **Quality of earnings**: reported → normalized EBITDA bridge with one-time / run-rate / pro-forma classification; unsourced lines are flagged, never silently blended.
- **Quantified revenue build**: volume × price with churn, expansion, gross adds and price escalation — commercial diligence as numbers, not narrative.
- **Sector forecast templates**: Software, Banking, Industrial, Insurance and Infrastructure each carry their own required driver architecture (customers × ACV with churn for software; loans × NIM with CET1 for banks; capacity × tariff × availability for infrastructure); `validateForecastDrivers` gates the model on them.
- **Quarterly granularity**: annual flows expand with a seasonality vector (weights must sum to 1); balance-sheet items interpolate without plugs; stub periods ride on partial weights.
- **Calendarization**: peer fiscal ends are aligned to the subject's reference date before comps comparability is claimed.
- **Transaction process mechanics**: a dated stage log (TEASER → NDA → IOI → MGMT PRESENTATION → LOI → DUE DILIGENCE → SPA → SIGNING → CLOSING) with current-stage and next-stage resolution; invalid entries are flagged.

## Institutional controls

Every dossier action can append to a SHA-256 hash chain (`chainVersion` / `validateChain` in `js/research.js`): any retro-edit of a recorded version is detected by its own hash. The reviewer-must-differ approval record continues to invalidate on any input change; exported packages carry the chain.

## Research workflow

1. Open a company; inspect data mode, financial reference basis and as-of dates.
2. Reconcile source filings, capital structure, accounting adjustments and peer selection.
3. Set operating assumptions, discount rates, capital claims and scenarios. DCF floors common
   equity at zero and exposes claim shortfalls.
4. In **REVIEW**, write the thesis, variant view, valuation rationale, downside, catalysts,
   strategic alternatives, recommendation and next steps; add sources, adjustments and
   diligence. Every resolved item cites a source ID.
5. Supply a balanced opening balance sheet and five years of drivers; the linked forecast
   flows into DCF and scenarios. Download the synthetic schema example — it is not a real analysis.
6. Resolve the listed blockers. A different named reviewer records review of the exact model
   state; any changed input invalidates that record.
7. Export the decision report, quoted CSV or complete JSON package. Research is
   session-local — export before closing the page.

## Data integrity

- `DEMO` is deterministic synthetic data and never produces an approved rating or size.
- `LIVE` is provider-delivered data, not independently verified filings; `CALC` describes
  arithmetic only. Use the reconciliation script for filing-level evidence.
- FMP quarterly statements aggregate to LTM only with four distinct consecutive quarters in
  one currency; otherwise figures stay labeled `FY`. Missing historical slots stay null —
  no synthetic backfill in the live path. Quote-only provider fallbacks never invent a sector.
- Comparables exclude mixed provenance and mismatched period bases (peer reference ends within
  100 days). This screens for comparability; it does not prove it.
- Precedent valuation requires verified transaction records with source URLs and currency
  consistency. Synthetic transaction valuations are never generated.
- Historical price charts are unavailable for live data until a real series is connected;
  synthetic price walks are demo-only. Static serving is limited to public assets.

## Model conventions

**DCF:** five annual periods, end-year discounting by default with an explicit mid-year
option, FCFF, Gordon growth or EBITDA exit multiple; nonpositive terminal FCFF or EBITDA
blocks the respective terminal value. The equity bridge deducts net *claims* (debt +
preferred + minorities + pension + leases − non-operating assets) and the label matches.
Default exit multiples come from the same-sector peer median and terminal growth from a
nominal-growth anchor (risk-free − 1.5pp, capped 3%) — both analyst-editable. Explicit
negative forecast margins are supported; review point-in-time dilution even when the
provider supplies weighted-average diluted shares.

**Linked statements:** opening accounts must balance. Forecasts link earnings, working-capital
days, capex, debt movements, distributions and equity funding — no cash or equity plug.
Interest uses beginning debt; statutory tax with an optional opening NOL pool on book taxes
(`opening.nol`); FCFF keeps the unlevered statutory tax. Lease, deferred-tax and multi-tranche
schedules remain outside this annual model.

**LBO:** explicit sponsor equity, fees, beginning-balance interest, original-principal
amortization, working capital, cash sweep, retained cash, capped revolver, and an optional
cash-free/debt-free opening (`targetCash0`). Liquidity or covenant breaches withhold returns.
Single entry/exit IRR and MOIC; no interim distributions, recaps or refinancing. Return
attribution (operating growth, multiple change, deleveraging, cash build, acquired cash, fees)
reconciles to the equity delta.

**M&A:** same-currency screen with explicit cash/debt/stock funding shares, target-cash usage,
target debt refinancing with interest add-back, after-tax funding costs, phased synergies,
incremental PPA amortization and integration cost. Break-even synergies solve Y1 EPS
neutrality at the Y1 realization rate. Negative acquirer EPS produces no percentage accretion.
Full purchase accounting, tax structuring and regulatory analysis remain deal-specific.

**Scenarios, ratings, sizing:** views and exports share one calculation path. Scenario deltas
derive from each company's reported history (growth dispersion, margin trough/peak, beta-scaled
WACC shifts); probabilities start at the pre-registered 30/50/20 prior. CAPM cost of equity and
an explicit realization horizon replace a WACC multiplier. Monte Carlo uses a deterministic
seed, an explicit growth–margin correlation and a shared WACC–TGR rate factor, and counts
rejected draws. Fair-value realization returns are illustrations, not forecasts. Missing
evidence blocks ratings and sizing.

Generic FCFF/LBO models are blocked for financial institutions. Conglomerates, real estate and
other specialist cases require separately reviewed methods.

## Structured dossier schema

See `examples/research-dossier.json` for a **synthetic** example. Sources use
`{id, url, period, accessedAt}`; adjustments use `{label, amount, rationale, sourceId}` and
are disclosed rather than silently applied; diligence items use
`{question, owner, priority, status, resolution, sourceId}`. Optional `companyEvidence` is
`{debtMaturities18m, goingConcern, sourceId}`. Source IDs must exist in the register. These
fields document human review; the application does not verify the linked filing's contents.

## Verification

```sh
node scripts/sync-frontend.cjs
node tests/run.cjs
```

The suite includes hand-calculated financial cases at 1e-8 tolerance, invalid-input checks,
missing-data and period tests, review invalidation, corrected reference assertions, and view
rendering across sectors. An optional Playwright smoke test (`node tests/ui.test.cjs`, server
on port 3126) covers tabs, research editing, exports, zero inputs, mobile overflow and
restricted static paths with API responses mocked.

## Limitations

This application does not provide investment advice, suitability assessment, regulatory
approval or firm endorsement, and it does not certify provider accuracy or investment
performance. The IRM thresholds and scenario priors are pre-registered analyst assumptions,
not empirically validated parameters — no backtest has been run (IRM §16.3). Automated checks,
tie-outs and review records are process controls, not independent verification; a recorded
review is not proof the underlying diligence happened. Before using a real case, independently
reconcile financial statements, benchmark the models, document company-specific operating
drivers and validate transaction assumptions. A named review entry is not evidence that this
work occurred, and the application does not establish analyst, associate or VP competence.

## Validation & verification status

- **IRM construct validity (stage 1)**: `node scripts/validate-irm.cjs` runs the full
  decision pipeline on live real-company data and reports rank correlations against
  independent risk proxies — `reports/IRM-VALIDATION.md`. Outcome backtesting requires
  point-in-time financials and remains open (IRM §16.3).
- **Completed cases**: `node scripts/build-case.cjs [TICKER]` builds a full dossier for
  any registered ticker with a known CIK; `case-MSFT.json` and `case-NVDA.json` ship built.
- **Worked transaction**: `node scripts/worked-lbo.cjs` anchors the LBO engine to a real
  company's fetched capital structure (single-tranche screen, disclosed).
- **Engine review**: the engines are written to be independently checkable — pure
  functions, one calculation path, invariants asserted in tests (attribution ties,
  bridge identities, probability floors). Independent review of the engine code itself
  is explicitly invited; the review *gate* inside the app requires a reviewer different
  from the preparer, and the same standard applies to this repository.
- CI runs the full suite on every push (`.github/workflows/ci.yml`).
