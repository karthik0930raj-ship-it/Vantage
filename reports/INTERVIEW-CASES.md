# VANTAGE | Interview cases · December 16, 2026

[Microsoft · saved case](MSFT-interview.xlsx) · [Microsoft · original settings](MSFT-recast-DCF.xlsx) · [WD-40 · buyout](WD40-equity-floors.xlsx)

[December 18 valuation update](FINANCIAL-AUDIT.md) · [Sponsor decision and exit sensitivity](WD40-IC.md)

## Banking | Microsoft

**60-second pitch**

I’d pass on Microsoft at the December 16 close of $422.29. My DCF came out at $381.54, about 10% below the market. I rebuilt the forecast around Microsoft’s two reporting segments and linked $180 billion of fiscal 2028 capital spending to depreciation, assuming a five-year equipment life. Then I asked what would justify the market price. Holding growth, reinvestment returns and the discount rate fixed, Microsoft would need a long-run operating margin of 51%, versus the 44% I modeled. That puts the focus on how quickly customers start paying for new AI capacity. I’d revisit the decision if cloud pricing and utilization showed Microsoft could earn those margins before the next equipment replacement cycle.

**Walk the spreadsheet.** Base G16 contains $180bn FY28 spending and C44 gives equipment a five-year life. Rows 46–72 translate each vintage into expense and closing net assets. Rows 15–24 replace the D&A embedded in planned EBIT with that expense. Rows 28–39 discount remaining FCFF. B79 deducts estimated net claims and B12 returns equity value per share. B85 solves for the margin required by the close. B89:B91 vary WACC by 100 bp. Downside and upside use their own inputs.

**What explains the Street gap?** FY27 house sales of $382.96bn are $13.04bn below the rounded $396bn benchmark. Flat Q2–Q4 consumer sales imply Agents and Infra needs 24.0% growth to match Street versus 17.69% modeled. A 5% consumer growth assumption at Street reduces that implied Agents gap to $10.65bn. Treat the split as a sensitivity. [Consensus](https://kaplio.com/ticker/MSFT/estimates) · [Recast](https://www.sec.gov/Archives/edgar/data/789019/000119312526436149/msft-ex99_1.htm)

**Why can shorter asset lives raise value?** A dollar of extra depreciation reduces EBIT by a dollar, then gets added back. At a 20% tax rate the net benefit is $0.20 before timing. The case assumes book and tax depreciation coincide. If replacement capex accelerates, that cost can outweigh the shield.

**Where could this valuation fail?** The default case derives 63.26% of EV from terminal cash flow. Moving WACC from 9% to 8% takes default value from $381.11 to $465.61. A change in the opportunity cost of capital can reverse the conclusion. Under the downside plan B85 exceeds 100%, so margin improvement alone cannot support the reference price.

**What evidence changes your view?** Seek realized cloud pricing, utilization and replacement spend. Reconcile December cash, financing, dividend settlement and repurchases to the September balance sheet. Replace weighted diluted shares with an award register. The model estimates pre-close cash from 77 days of Q2 FCFF. Every additional $1bn of claims costs about $0.134 per share. [Quarterly filing](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm) · [Close](https://stockanalysis.com/stocks/msft/history/?period=daily)

## Private equity | WD-40

**Decision — pass.** The $67.14m enterprise value ceiling implies approximately $3.83 per diluted share versus the $222.53 December 16 close. The earlier $546.83m screen used different spending and downside assumptions and is superseded. [Current workbook](WD40-equity-floors.xlsx) · [FY2026 filing](https://www.sec.gov/Archives/edgar/data/105132/000010513226000091/wdfc-20260831.htm) · [Price history](https://stockanalysis.com/stocks/wdfc/history/)

**60-second pitch**

I’d pass on a WD-40 take-private. My maximum bid was $67.14 million in enterprise value, against roughly $3 billion implied by the market price. I required a 20% base return and full recovery of sponsor equity in the downside. I stressed sales down 3% a year and set capex at 9% of sales. The highest bid used no debt because interest consumed cash needed to protect equity. With a 30% equity floor, I could borrow $45.4 million only by cutting the bid to $53.79 million. The biggest judgment call was the exit. A one-turn haircut wiped out the entire exit multiple, so I’d test that assumption against comparable sales before treating the ceiling as a realistic offer.

### Two different financing decisions

| USD millions | Highest bid | Highest borrowing |
|---|---:|---:|
| Entry EV | 67.14 | 53.79 |
| Total uses including 2% fees and $10m opening cash | 78.49 | 64.86 |
| Debt | 0.00 | 45.40 |
| Sponsor equity | 78.49 | 19.46 |
| Equity share of uses | 100% | 30% |
| Five-year base IRR | 22.34% | 48.38% |
| Downside MOIC | 1.00× | 1.00× |

**Why does leverage lower the bid?** At the highest bid, downside year-five cash reaches $88.49m. Reserving $10m leaves $78.49m to return the initial equity. With zero exit EV, subtract the $10m funded at closing and divide by 1.02 to get $67.14m. Debt reduces the initial equity check and adds an equal repayment at exit. Interest consumes additional cash. The 1.00× requirement binds before the base IRR hurdle.

**What makes the stress severe?** FY2026 operating income of $108.937m plus $10.371m D&A implies $119.308m EBITDA. Paying $67.14m gives a 0.56× entry multiple. The base exit holds that multiple flat. The stress case subtracts one turn and floors the result at zero. This is a capital preservation test. The $67.14m result depends heavily on this assumption and is a sponsor-specific bid limit, not an appraisal of fair value.

**What would change the decision?** Check maintenance spending against the 9% capex stress, test the 350 bp margin haircut against distributor inventory and pricing, and source a defensible exit range. The 4× leverage ceiling, 3× coverage floor and half-turn cushions are illustrative annual terms. Confirm quarterly definitions, cash availability and refinancing costs with lenders.

**Where to check the math.** Underwriting B33:B39 shows the highest bid and its funding. B64:B66 shows downside recovery. B80:B84 shows debt capacity and the equity requirement. Floors compares four policies. Sensitivity tests individual debt amounts. The share-price bridge uses August cash and debt and annual diluted weighted shares, so it is indicative.

## Verification record

Desktop Excel full rebuild returned Microsoft default / downside / upside of $381.106647 / $181.124190 / $662.184954. A separate present-value calculation from dated cash flows and terminal economics reconciled to those values. The saved input pair produced $381.539987. These tests share forecast assumptions.

Desktop Excel and VANTAGE agreed on the four WD-40 equity floors. At 30%, both returned $45.404903m maximum debt and $53.788380m EV at that debt level. The $67.142763m highest bid uses zero debt. The saved case uses 9% capex and −3% downside growth.

## Resume wording

- Built a two-segment Microsoft DCF with 22 asset cohorts, a dated cash-flow bridge and reverse valuation, then reconciled three scenarios in desktop Excel.
- Underwrote a hypothetical WD-40 take-private, solved for debt and purchase price under downside constraints, and recommended passing after comparing sponsor returns with public pricing.
