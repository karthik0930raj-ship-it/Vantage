# VANTAGE — Financial Research & Transaction Modeling

[Editable Microsoft master workbook](reports/MSFT-Master.xlsx) · [Microsoft investment banking pitchbook • 17 slides](reports/MSFT-Pitchbook.pdf) · [Filing checks and EPS bridge](reports/MSFT-AUDIT.md)

## Investment decisions

**Microsoft update · December 18 close.** The [rolling master workbook](reports/MSFT-Rolling.xlsx) values Microsoft at $387.68 per share under the house forecast and $434.76 using two years of consensus sales. Both fall below the $452.15 close, by 14.3% and 3.8% respectively. Start with **Rebased!B12** and **Street!B12**. Rows 57–60 show how the segment mix changes earnings. Estimates were retrieved on December 21, so this comparison uses information available after the close.

**December 16 case studies** · The pitchbook and interview cases use the earlier valuation date. The rolling workbook also changes cash flow timing and the treatment of the unreported quarters. Keep each valuation paired with its own reference price.

| Case | Decision | Editable Excel model |
|---|---|---|
| Microsoft · Investment banking | **Pass at $422.29.** The two-segment DCF gives $381.54 per share. The market price implies a 51.31% terminal operating margin versus 44% modeled. | [Microsoft DCF](reports/MSFT-interview.xlsx) |
| WD-40 · Private equity | **Pass at $222.53.** The highest bid is $67.14m EV, or about $3.83 per share, funded entirely with equity. The 30% equity floor permits $45.40m debt at a lower $53.79m bid. | [WD-40 LBO](reports/WD40-equity-floors.xlsx) |

[Read the two 60-second pitches, investment cases and verification record](reports/INTERVIEW-CASES.md)

The workbooks open directly in Excel. Microsoft uses $180bn FY2028 capex and a five-year equipment life. WD-40 assumes 9% capex, −3% annual downside growth, a 20% base IRR hurdle, 1.00× downside equity recovery and $10m retained cash at exit. The one-turn stress haircut reduces exit EV to zero at the bid ceiling.

[Run locally](#run) · [OpenBB and Excel setup](#openbb-live-research) · [Approval workflow](#microsoft-review-and-approval)

## Microsoft master workbook

In VANTAGE, open **MSFT → DCF → Edit forecast and review cash flows → Base**. Under **Three statements**, expand **Edit financing and distributions** to set annual rates, payouts, debt, buybacks and net lease financing. Select **Apply and recalculate** to save changes in this browser. **Export master Excel** downloads the applied scenarios, Base statements and saved Activision inputs. Desktop Excel recalculates on open. The standalone DCF download is still available. On a new browser, the DCF starts with its original forecast. To reproduce the portfolio case, set FY28 capex to 180000 and equipment life to 5.

Open **Decision** for the valuation ranges and model checks. **Base** drives the income statement, cash flow and balance sheet in **Statements**. The first forecast period covers October 2026 through June 2027 using the September 10-Q opening balances. FY28–36 are full fiscal years. Cash flow after financing rolls into liquidity. Unlevered cash flow feeds the base DCF. Downside and Upside use independent assumptions.

The workbook also includes editable peers, acquisition precedents, consensus attribution and the Activision merger. See **Basis** for assumptions including the 30% payout, constant borrowing balances and simplified working capital. The illustrative financing policy does not represent management guidance. Rebuild on Windows with desktop Excel using scripts/msft-master.ps1 from the repository root.

## Microsoft valuation · December 16, 2026

**The $422.29 close sits inside both the DCF and EV/EBIT ranges.** The saved DCF gives $381.54 at 9% WACC, 9.6% below the close. Applying the five peers’ median 19.86× reported trailing operating income gives $426.96, 1.1% above the close. The pass decision rests on the DCF. The trading screen indicates roughly fair value.

![Microsoft valuation football field comparing DCF, public trading multiples and precedent transactions](reports/MSFT-football-field.svg)

**What would a strategic buyer pay for comparable software assets?** Five acquisitions by IBM and Salesforce imply a 10.77×–13.18× interquartile range on trailing sales. Applying those multiples to Microsoft gives **$493.08–$605.25 per share**, with a 10.98× median of **$502.64**, 19.0% above the close.

Three deals date to 2018–19. Using only IBM’s acquisitions of HashiCorp and Confluent lowers the median indication to $477.12. The deals cover individual software products and platforms at a fraction of Microsoft’s scale. Their prices may include control and synergy value, so the standalone decision still rests on the DCF and trading comparisons.

[Review all five transactions, announcement sources and revenue calculations](reports/MSFT-COMPS.md#precedent-transactions)

**Peer selection matters.** Oracle, Salesforce and Adobe alone imply $371.97 using median EV/EBIT. Including Amazon and Alphabet captures competing cloud businesses but also introduces retail and advertising exposure. Microsoft’s 47.1% operating margin exceeds the 33.1% peer median, making EV/sales a weak guide to its value.

[Peer financials, source links and valuation bridges](reports/MSFT-COMPS.md) · [Saved Excel DCF](reports/MSFT-interview.xlsx) · [Frozen quarterly inputs](examples/MSFT-comps.json)

The chart uses a saved Excel sensitivity and trailing vendor financials. Filing checks confirmed sales and liquidity and changed four operating income figures. The revised median adds $26.73 per share. [Peer Excel](reports/MSFT-Peers.xlsx) and MSFT → Peers show the capital and EPS checks. Adobe uses average basic shares. Amazon financing obligations are rounded. Alphabet LTM EPS rises to $19.16.

## Microsoft × Activision Blizzard · M&A case

[Download the editable merger workbook](reports/MSFT-Activision.xlsx) or open **MSFT → M&A → Edit custom case** in VANTAGE. Edits save in the browser. **Export merger Excel** downloads the current assumptions. In Excel, edit Merger B2:B17 using percentage points. Check rows 23, 71 and 72 before using the results.

**All four funding structures dilute first-year EPS.** Against $9.68 standalone, the cash case needs $3.73bn of realized pretax synergies to break even. The model assumes $310m in year one, half of $500m cost savings plus a 40% contribution on $300m incremental revenue. EPS dilution alone cannot establish whether the acquisition created value.

| Financing | Year 1 EPS | Year 1 change | Run-rate change |
|---|---:|---:|---:|
| Cash at 4% foregone yield | $9.32 | −3.74% | −2.96% |
| Debt at 5.5% | $9.20 | −4.97% | −4.20% |
| Stock issued at $330 | $9.36 | −3.40% | −2.65% |
| 50% cash / 25% debt / 25% stock | $9.30 | −3.96% | −3.19% |

**Reported transaction.** Microsoft closed on October 13, 2023, primarily in cash. [FY25 Note 7](https://www.microsoft.com/investor/reports/ar25/) allocates $75.408bn of consideration to $24.407bn of net identifiable assets and $51.001bn goodwill. The cash scenario combines [June 2023 Microsoft balances](https://www.microsoft.com/investor/reports/ar23/) with closing fair values, giving $425.017bn of assets and matching liabilities plus equity. This is a hypothetical opening balance sheet.

**Earnings basis.** Activision LTM net income equals [FY22 $1,513m](https://www.sec.gov/Archives/edgar/data/718877/000162828023004842/atvi-20221231.htm) plus [H1 2023 $1,328m less H1 2022 $675m](https://www.sec.gov/Archives/edgar/data/718877/000162828023026269/atvi-20230630.htm). The cash case is $0.23 below Microsoft's disclosed $9.55 FY23 pro forma EPS. The model assumes straight-line class amortization, a $13m legacy amortization reversal, 21% tax and $400m integration costs. Financing, synergy and cost assumptions are illustrative. Merger rows 74–81 bridge the $0.23 difference through $1,726.31m of net income and share-basis rounding. Microsoft does not disclose enough to allocate that difference among individual drivers.

## OpenBB live research

**MSFT → DCF → Refresh OpenBB** bypasses the 15-minute application cache. Six issuers load sequentially. The latest successful snapshot persists locally alongside the saved scenarios. Apply forecast edits before exporting. **Export master Excel** embeds the snapshot in **OpenBB** with separate **Rebased** and **Street** valuations. Use the connected copy below for ongoing market updates. The GitHub template starts without a live snapshot.

**Connected Excel master on Windows.** After the first successful background refresh, run `./scripts/connect-msft-excel.ps1` once from the repo in PowerShell with desktop Excel installed. Open the resulting MSFT-Live.xlsx. To start from your own rolling master export, pass `-Source "C:\path\to\master.xlsx"` and choose a new relative output path with `-Output`. The connector refuses to overwrite an existing file. GitHub carries the installer and portable snapshot because the connected copy contains a machine-specific file path.

Excel reads the validated local feed on a five-minute timer while open. Allow the local data connection if prompted. Refresh on open is requested, but Excel may initially show cached values. Check OpenBB B2 (UTC retrieval time) and B3 (trade date) or use Data > Refresh All. The scheduled job and the app's Refresh OpenBB button publish the same feed. Only market inputs change. Base, Downside, Upside, financing and deal edits stay in their respective files. **Two-way scenario sync** checks the project-root MSFT-Live.xlsx every five seconds on the local Node server. On Windows, keep Excel open in the same signed-in session. Press Enter in Excel or Apply in VANTAGE. The sync reads unsaved numeric inputs and writes only changed cells to the exact open workbook. Save in Excel to persist changes. The app never forces a save of unrelated work. If Excel is busy or read-only, sync pauses. Desktop Excel and personal OneDrive paths are supported. If the file is closed, VANTAGE updates the saved workbook and keeps the previous copy in tmp/msft-before-sync.xlsx.

The 313 shared inputs cover Base, Downside, Upside and Statements financing. Keep the sheet layout and numeric constants. OpenBB data and merger inputs remain separate. Changes to different cells merge automatically against the last shared values. When both sides edit one cell differently, the DCF panel lists both values by sheet and address. Choose VANTAGE or Excel separately for each cell. Unresolved values stay on their original sides. Without a shared baseline, differing saved values require review. Invalid combinations pause sync until corrected. Unapplied browser drafts pause imports. Keep the repo in place and use the connected workbook for future refreshes. Ordinary browser downloads are snapshots.

**Scenario history.** Keep VANTAGE running in a browser. Under MSFT → DCF → Scenario history, compare any two versions. Select the current version on the right to restore the left one. In the connected workbook use Data → Refresh All, then enter version numbers in Versions B2 and B3. Filter column D to Changed. To restore B2, type the instruction shown in C5 into B5 and press Enter. Wait for B5 to clear, save in Excel and refresh. VersionData lists UTC timestamps, source, change counts, restore references and every input. A stale request is rejected. Clear B5 and compare again.

The local log starts at installation and records distinct validated workbook states observed by sync. Multiple edits between polls can share a version. Unapplied drafts, unsynced conflicts, market data and merger inputs are excluded. Restore uses current market data. Drafts identify the source application. Submission and decision events record the authenticated local account. Back up .vantage/microsoft alongside the workbook. These files are private to this installation and can be modified locally.

### Microsoft review and approval

Start the updated server on port 3195, or set Approvals B5 to its local URL. The operator provisions separate accounts in a private terminal, once per person. Replace the example names with the actual account names. Each command displays a random credential once. Deliver it privately to its owner and keep it out of spreadsheets, Git and chat.

```powershell
node scripts/msft-account.mjs analyst.name preparer
node scripts/msft-account.mjs reviewer.name reviewer
```

Open MSFT → DCF → Review and approval, or use Approvals A6 in the connected workbook. Review the assumptions and version history. Enter your own account, credential and reason for each action. A preparer submits a Draft. A different reviewer approves or requests changes. The preparer can resubmit after addressing comments. Any new scenario version or restore starts in Draft. Approval applies only to the 313 synced inputs. Market data, forecasts calculated from those inputs and deal terms require separate review.

Excel reads the decision log every minute while open. Use Data → Refresh All after changes. The cached status checks the current inputs against VersionData. Confirm the verified status in VANTAGE before use. Excel cells cannot grant approval. Open the review panel again if another user changes the decision.

**Trust boundary.** Existing history is sealed on first import with unknown historical authors. HMAC-linked events bind snapshots, UTC times, actors and reasons. A separate key and latest digest under the server user's home directory (`.vantage-review`) detect modified or missing entries. Restrict access to this directory and back it up securely. Credential hashes are stored there per workspace. Remove the relevant user account file to revoke access. The server operator controls account provisioning and the key. Local administrators can replace both stores. This is a local review control with no independent identity proofing.

**Optional immutable retention.** Use a separately administered S3 Object Lock bucket with versioning, restricted AWS SDK access and an approved retention period. Run `npm ci`. Set `AWS_PROFILE`, `AWS_REGION`, `VANTAGE_WORM_ACCOUNT` (12-digit owner and caller account), `VANTAGE_WORM_BUCKET` and `VANTAGE_WORM_DAYS` in the terminal and server environment. Run `node scripts/msft-s3.mjs` for a read-only check of identity, bucket ownership, versioning, Object Lock and public access blocks. The SDK uses the standard credential chain. Never commit credentials. For an existing log, stop the server, run `node scripts/msft-account.mjs --enable-archive` from that terminal, then restart with the same settings. This sends the full history and subsequent scenario snapshots and notes to that bucket. Compliance retention cannot be shortened during the selected period. Enable only with authorization. The server checks object version, SHA-256 checksum, compliance mode and retention before committing decisions. Archive failures block decisions. Successful writes produce local verification receipts in the review account directory. The preflight alone does not verify permission to write locked objects. Preserve the independent bucket and local backups. Recovery and reconciliation after storage failures require operator review.

**Background refresh on Windows.** With OpenBB and SEC access configured, run `./scripts/install-msft-refresh.ps1` once in PowerShell. Task Scheduler runs `node server.js --refresh-msft` hourly while signed in, including when the app and browser are closed. The PC needs to be online. Check `Get-ScheduledTaskInfo 'VANTAGE Microsoft OpenBB'` for status or use `Unregister-ScheduledTask 'VANTAGE Microsoft OpenBB'` to remove it. The worker replaces tmp/msft-market.json only after validation. Reopen VANTAGE or wait up to one minute for the local snapshot. Browser scenarios remain local. The worker also publishes the validated Excel feed to `tmp/msft-excel.csv`.

[Rolling master workbook](reports/MSFT-Rolling.xlsx) · December 18, 2026 close $452.15, retrieved December 21. Rebased $387.68 and Street $434.76 with FY28 capex of $180bn and five-year equipment life. All 992 rolling formulas matched desktop Excel after recalculation.

**Read Rebased and Street for current statements and DCF.** Original Statements and saved cases retain their dates. Rows 80–85 use the [September filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm) and FY26 recast revenue of $268,127m Agents and Infra and $63,712m Devices and Consumer. The importer checks segment revenue and EBIT against consolidated YTD figures. Rows 57–61 apply separate growth and margins to unreported sales, allocate the D&A adjustment by forecast revenue and preserve actual EBIT. Street assigns the two-year consensus sales gap to Agents. FY36 drivers repeat thereafter. Changes to SEC tags, missing facts or delayed consensus can hold back the refresh.

**Quarterly timing.** Rows 87–90 difference [SEC cash flow facts](https://data.sec.gov/api/xbrl/companyfacts/CIK0000789019.json) for the last completed fiscal year. Rows 62–73 allocate forecast operating flows by quarterly CFO and investment by cash PP&E plus finance lease additions. Only unreported quarters receive forecast flows. Quarter-end discounting moves completed but unreported quarters into estimated liquidity. Intra-quarter cash generation is excluded until quarter end. Future timing, working capital, financing, dilution and the $4bn reserve remain assumptions.

The peer median excludes Microsoft and requires three observations per multiple on the same close date. The forward P/E indication applies that median to Microsoft EPS. Check the displayed dates before using a saved snapshot. Retrieval time does not establish estimate vintage. Failed refreshes retain the previous snapshot.

**Financials → Import annual statements** retrieves 11 lines across the income statement, balance sheet and cash flow statement for up to three fiscal years. Each line shows the provider figure, matching SEC amount, difference, status and filing link. This separate research view leaves stored models, assumptions and historical price dates intact.

**Peers → Compare forward multiples** accepts up to six US tickers. It shows current and next fiscal year earnings and revenue estimates, analyst coverage, forward P/E and price/sales. Dates vary by issuer. These are provider fiscal periods, not calendarized next-twelve-month estimates. Use only US-listed companies reporting in USD. Coverage can change near a fiscal year rollover.

### Local setup

Windows PowerShell, tested with Python 3.13 and Node 24. From the project root run

```powershell
py -3.13 -m venv tmp/obb
tmp/obb/Scripts/python -m pip install -r requirements-openbb.txt
npm start
```

On Linux or macOS use python3 -m venv tmp/obb and tmp/obb/bin/python for pip. Alternatively set OPENBB_PYTHON to the interpreter path. Configure SEC_USER_AGENT in the local .env with your actual organization and email in parentheses. Restart Node after environment changes. Keep .env private. The integration uses the [OpenBB Yahoo Finance provider](https://pypi.org/project/openbb-yfinance/) and [SEC Company Facts](https://www.sec.gov/search-filings/edgar-application-programming-interfaces). No paid key is needed. Provider terms and availability apply. The other models work without Python.

### Verification and limitations

- GET /api/openbb/MSFT runs a local Python worker and independently queries SEC data. One import runs at a time. Successful results cache for 15 minutes. Missing provider values stay unavailable.
- The comparison uses the most recently filed matching 10-K or amendment, US GAAP tags and 350–380 day flows or closing balances. It compares absolute PP&E purchases and tolerates one dollar or half a cent of EPS difference. Differences require review. This is a current restated view, unsuitable for point-in-time backtests.
- Forward P/E requires a close within seven days and positive USD earnings consensus with coverage. P/S uses positive USD sales consensus and recent SEC common shares filed by the trade date. Price history uses split-adjusted closes. Analyst estimates may use adjusted earnings. The timestamp indicates retrieval, not the latest analyst revision.
- December 21, 2026 live check matched 33 of 33 Microsoft annual observations for FY24–26. The six-name peer screen withheld Alphabet P/S without a recent eligible share fact and Adobe current-year P/E without qualifying EPS. Historical valuation workbooks remain dated December 16.

## Earlier Microsoft models and review history

The [default DCF](reports/MSFT-recast-DCF.xlsx) gives $381.11 per share. [Default assumptions and review items](reports/MSFT-EDITABLE-REVIEW.md)

**Original underwriting:** [open the Microsoft conditional investment memo](reports/MSFT-ISSUER-MEMO.html),
[read the text memo](reports/MSFT-ISSUER-MEMO.md), or [inspect the complete forecast and sensitivities](reports/MSFT-ISSUER-MODEL.json).
It rebuilds Microsoft's three reported segments from official FY2026 sources, compares house FY2027
estimates with management guidance, and concludes watchlist with a conditional price ceiling.
The valuation uses a retrospective June 30, 2026 anchor; current price, dated Street consensus and
independent human review remain unavailable. It is not a current-price buy recommendation or an IRM rating.
Reproduce with `node scripts/worked-msft-issuer.cjs`. [Evidence extraction](examples/MSFT-issuer-evidence.json)
and [explicit forward assumptions](examples/MSFT-house-forecast.json) remain separate.

**Latest audit response:** [October 18 model, evidence and export remediation](docs/AUDIT-REMEDIATION-2026-10-18.md).
The issuer forecast now uses causal operating/capital drivers; dated quarterly cash flows control discounting;
real-company comps require approved NTM peers and sourced capital registers. Terminal concentration remains
visible, and no independent underwriting or outcome-validation claim is made.

**Earlier critical remediation:** [C1–C7 results, verification and remaining evidence](docs/CRITICAL-REMEDIATION-C1-C7.md).
Linked funding failures block valuation; operating simulations rebuild statements; retained target cash is paid;
stale source vintages survive fallback; incomplete filing reconciliation fails. `node tests/run.cjs` checks these controls and the saved issuer output.

**Transaction training output:** [open the offline sponsor investment sheet](reports/SPONSOR-IC.html),
[read the full memo](reports/SPONSOR-IC.md), or [follow the worked decision](docs/CASE-STORY.md).
The synthetic case rejects the modeled asking price and exposes its open diligence.
No server is required to read the sheet. [Banker-review fixes and remaining work](docs/REVIEW-FIXES.md).

**Critical-review follow-up:** [MSFT terminal-value exception report](reports/MSFT-TERMINAL-REVIEW.md),
[C1–C4 changes and unresolved evidence](docs/CRITICAL-REVIEW-FIXES.md), and
[prospective outcome-study protocol](docs/OUTCOME-STUDY-PROTOCOL.md).
Generic assumptions produce **NO RATING**. No second-human case review or outcome validation
has been completed; the first provider capture attempts failed and were retained as failures.

**Major-review follow-up:** [M1–M8 changes, usage and remaining limits](docs/MAJOR-REVIEW-FIXES.md).
Real issuers no longer receive fabricated fallback financials, news or filings. The workstation
now includes linked quarterly drivers, calendarized forward comps, source-based business-mix
comparisons, PPA, credit/refinancing and SOTP workbenches. Fresh provider responses are archived
prospectively when requested. [Measured test coverage](reports/TEST-COVERAGE.md) accompanies
1,000 seeded property cases; these are not evidence of investment performance.

VANTAGE is a research workstation with DCF, comparable-company analysis, scenario valuation,
transaction screening, linked financial statements, filing-level reconciliation and a
documented review workflow. It is a software project, not investment advice — see
[Limitations](#limitations).

## Run

Node.js 22.7 or later (tested on Node 24).

```sh
npm ci
npm start
```

Open http://localhost:3000. `PORT` selects another port. Provider credentials belong in the
root `.env` or environment variables; see `.env.example`. Financial tools run without an AI
key; the optional AI endpoint returns unavailable when none is configured. The AWS SDK dependencies support optional archive verification and the test suite. The root `index.html`, `js/`, `css/`, and `server.js` are canonical;
`backend/server.js` forwards to the root server. After editing client files, run
`node scripts/sync-frontend.cjs` to update the standalone frontend mirror; tests detect drift.

## What's inside

- **Sponsor IC:** multi-tranche buyout underwriting, downside survival, covenant headroom, maximum bid, equity gain attribution and an exportable investment committee memo. Includes a synthetic worked case and explicit evidence gaps. See [Private equity workflow](docs/PRIVATE-EQUITY.md).

- **Interactive universe:** the home page explores the 20-company local dataset with combined search, sector, country, and data-basis filters; a selectable growth/net-margin map; sortable results; issuer details and annual revenue history; a browser-local watchlist; and filtered CSV export. Financial inputs retain their currency, annual period, and demo/provider labels. The explorer reads the current in-memory company records; opening a company's research workspace uses the existing provider-loading flow. It does not bulk-refresh the universe or issue investment recommendations. `DESIGN.md` documents the Stitch design specification.

- **Valuation:** one-to-ten-year FCFF DCF (Gordon or exit-multiple terminal value, claims bridge,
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

- **Excel frozen snapshot** (`.xlsx`): Assumptions, DCF, Comps, Scenarios & Decision, QoE, Sources and Process, plus available linked statements, debt schedule and dated cash flows. All analysis cells preserve the same captured values; editing assumptions does not recalculate the snapshot. Valuation date and export time are separate. Microsoft Excel roundtrip evidence covers 765 numeric cells across five synthetic snapshots and assumption-edit isolation (`reports/excel-reconciliation.json`). This is Office preservation evidence, not independent model recalculation or a fully linked editable workbook.
- **IC deck** (`.pptx`, 16:9) — thesis, valuation triangulation, range vs market, risk & decision, recommendation and next steps, all from the same calculation path as the app and workbook.

## Company screening drafts

The shipped MSFT and NVDA cases are incomplete, unreviewed screening drafts. Their prior
company-specific conclusions and completed-diligence assertions have been withdrawn.
All forward drivers, including unchanged historical ratios, are assumptions. Candidate
peers require documented economic comparability. Unknown maturities and audit conclusions
remain null. Rebuild with `node scripts/build-case.cjs TICKER`; fetching a new dataset
is not independent reconciliation. See [remediation status](docs/REMEDIATION.md).

## Diligence modules (`js/diligence.js`)

- **Quality of earnings**: reported → normalized EBITDA bridge with one-time / run-rate / pro-forma classification; unsourced lines are flagged, never silently blended.
- **Quantified revenue build**: volume × price with churn, expansion, gross adds and price escalation — commercial diligence as numbers, not narrative.
- **Sector forecast templates**: Software, Banking, Industrial, Insurance and Infrastructure each carry their own required driver architecture (customers × ACV with churn for software; loans × NIM with CET1 for banks; capacity × tariff × availability for infrastructure); `validateForecastDrivers` gates the model on them.
- **Illustrative annual allocation**: annual flows are allocated with four weights summing to 1 and stocks interpolated. This is not a quarterly three-statement model and does not support stub periods.
- **Linked quarterly model** (`js/research.js`): a separate explicit-driver path models 20 future fiscal quarters, reconciles their flows and closing balances, and discounts quarter-end FCFF on actual/365 from the dossier valuation date. Opening accounts must be explicitly bridged to that date; elapsed quarters belong in sourced actuals, not future forecasts. The first forecast can be a stub; no automatic daily revenue proration or annual allocation enters this model. Annual display rows reconcile to the quarter calculations. Download the fictional quarterly dossier from REVIEW.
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
npm run test:coverage
```

The suite includes hand-calculated financial cases at 1e-8 tolerance, invalid-input checks,
missing-data and period tests, review invalidation, corrected reference assertions, and view
rendering across sectors. An optional Playwright smoke test (`node tests/ui.test.cjs`, server
on port 3126) covers tabs, research editing, exports, zero inputs, mobile overflow and
restricted static paths with API responses mocked.
`npm run test:ui` runs all browser suites, including the new workbenches, fresh unavailable
states, quarterly linkage, forward multiples and print charts. Set `VANTAGE_TEST_URL` to use
a server port other than 3126.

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

See [current remediation and remaining gaps](docs/AUDIT-REMEDIATION-2026-10-18.md). Local review cannot release an
investment rating or portfolio allocation. Microsoft Excel preserves all 765 numeric cells across five
synthetic snapshots and confirms assumption-edit isolation; `reports/excel-reconciliation.json`
records this export test. No independent recalculation, company-input validation or investment-outcome evidence follows.

- **IRM readiness inventory (not validation)**: `node scripts/validate-irm.cjs` makes no provider requests
  and checks saved snapshot digests, timestamps, capture failures and freshness evidence. It never
  reports score correlations as validation or promotes captures to independent admission. Trading-day
  maturity requires an explicitly supplied sourced session calendar. `--strict` returns nonzero while
  investment validation remains absent. See `reports/IRM-VALIDATION.md` and the registered protocol;
  independent outcome testing remains open (IRM §16.3).
- **Unreviewed screening drafts**: `node scripts/build-case.cjs [TICKER]` builds an incomplete screening dossier for
  registered tickers with a known CIK; `case-MSFT.json` and `case-NVDA.json` ship built.
- **Worked transaction**: `node scripts/worked-lbo.cjs` anchors the LBO engine to a real
  company's fetched capital structure (single-tranche screen, disclosed).
- **Engine review**: the engines are written to be independently checkable — pure
  functions, one calculation path, invariants asserted in tests (attribution ties,
  bridge identities, probability floors). Independent review of the engine code itself
  is explicitly invited; the review *gate* inside the app requires a reviewer different
  from the preparer, and the same standard applies to this repository.
- CI runs the full suite on every push (`.github/workflows/ci.yml`).
