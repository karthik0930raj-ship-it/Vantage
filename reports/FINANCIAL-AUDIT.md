# Financial model review | 21 December 2026

**Pass on both cases.** The December 18 Microsoft house DCF gives $386.06 versus $452.15. The [WD-40 sponsor case](WD40-IC.md) allows $67.14m enterprise value versus a $3,018.93m market proxy. These historical exercises use different reference dates. No external auditor, lender or investment committee has signed off.

## Findings and disposition

| Severity | Finding | Correction and effect |
|---|---|---|
| Critical | Microsoft rolling FCFF prorated working capital despite a first-quarter cash release. The September balance also preceded a declared dividend. | [Rolling workbook](MSFT-Rolling.xlsx) Rebased and Street B75:B76, row 31 and B79 reverse the release and deduct the distribution. House fell from $387.68 to $386.06 and Street from $434.76 to $433.13. |
| Major | An intraday tick could be labeled a closing price. | Require a completed regular session on the New York calendar. Replaced the provisional local snapshot with the December 18 close. December 21 estimates make this a retrospective comparison. |
| Major | Peer EV included operating lease debt while EBIT already bore rent. | Peers row 16 excludes row 8 for all six issuers. Median EV/EBIT falls from 19.86× to 18.21×. Implied value falls $32.55 to $394.41. Lower Microsoft claims raise the transaction indication $3.70 to $506.34. [Sources and ranges](MSFT-COMPS.md) |
| Major | WD-40 defaults and legacy exports could diverge from the selected stress. Some debt tests could accept nonpositive seller proceeds. | Applied 9% capex and −3% growth to fresh cases, preserved saved edits, separated template builds and strengthened feasibility checks. Both published books have identical economics. |
| Major, unresolved | Activision reported earnings exceed modeled earnings by $1,726.31m. | [Merger B74:B85](MSFT-Activision.xlsx) bridges $9.322363 + $0.231037 − $0.003399 to $9.55. The arithmetic reconciles. The underlying journal entries remain unavailable. [Evidence and sensitivities](MSFT-AUDIT.md) |

## Microsoft | independent calculation

The [September 10-Q](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm) gives a $4,820m working capital release across receivables, inventory, other current assets, payables, contract liabilities and other current liabilities. The remaining cash use is $4,820m plus 1% of full-year incremental sales, or $5,331m. The $7,279m dividend reduces equity value by $0.98 per share. The model switches to the payout proxy at quarter end.

- FY27 Agents and Infra sales of $319.77bn plus $63.20bn consumer sales give $382.96bn before display rounding. Assigning the entire $13.12bn consensus difference to Agents is a sensitivity. The provider supplied consolidated estimates only.
- House equity equals $1,100.034bn of discounted explicit FCFF plus $1,827.830bn terminal PV less $53.224bn claims, divided by 7,446.195m estimated shares. Claims equal $106.454bn debt less $64.509bn liquidity plus $4bn reserve and the dividend.
- Terminal PV contributes 62.43% of EV. At 8%, 9% and 10% WACC the house values are $470.36, $386.06 and $325.85. At 9%, the close requires 55.85% terminal EBIT margin versus 44% modeled.
- The [December 16 case](MSFT-Master.xlsx) remains $381.54. Its partial-quarter cash bridge and annual discounting after FY27 differ from the rolling quarterly convention. Do not interpret the difference as two days of value creation.

## Verification and limits

Run from the repository root in PowerShell with desktop Excel installed.

1. Run `./scripts/read-financial-audit.ps1` to rebuild all nine published workbooks read-only and reject Excel formula errors.
2. Run `node scripts/financial-audit.mjs` for 557 numerical comparisons plus feasibility assertions. The separate calculations use shared inputs. They reconstruct segment revenue, asset depreciation, quarterly FCFF, discounting, terminal value, dated DCF arithmetic, comparable values, goodwill, cash EPS and the zero-exit WD-40 debt solution. They test all four floors and all 21 sensitivity rows in each LBO.
3. Run `node tests/run.cjs` for application regressions. On the configured local connection, `./scripts/check-msft-live.ps1` matched 994 cells per run at saved settings and $180bn and $190bn FY28 capex. At $190bn, house and Street values were $385.00 and $432.07.

Separate arithmetic cannot validate management forecasts or independently authenticate every input. Obtain the award ledger, intervening cash and financing movements, asset commissioning dates, current lease detail, a point-in-time consensus archive and Activision pro forma entries. Revisit the quarterly allocation, reserve, payout and terminal return assumptions after the next filing. The WD-40 annual bullet structure omits intrayear liquidity risk and depends on hypothetical lender terms. The closed-form debt check applies to the published stress only. See the [IC memo](WD40-IC.md) for underwriting sensitivities.
