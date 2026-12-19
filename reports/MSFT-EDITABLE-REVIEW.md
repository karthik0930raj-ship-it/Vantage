# Microsoft | December 16, 2026 editable valuation

[Excel model](MSFT-recast-DCF.xlsx) · [Prior fixed forecast and $366.69 to $381.07 bridge](MSFT-TRADE-DATE.md)

Base $381.11, downside $181.12, upside $662.18. The [December 16 close](https://stockanalysis.com/stocks/msft/history/?period=daily) of $422.29 agrees with [Kaplio](https://kaplio.com/ticker/MSFT/estimates). Its $396bn FY27 estimate is consolidated. The $13.04bn gap is attributable to Agents and Infra only if consumer estimates match.

## Reconciliation

The prior $381.0681 plus $0.6470 from the revised D&A schedule less $0.6084 from the partial claims bridge gives $381.1066 before display rounding. Excel B81:B83 shows the effects for each scenario. The terminal EBIT margin remains an independent normalized assumption.

[Microsoft September 10-Q](https://www.sec.gov/Archives/edgar/data/789019/000119312526436133/msft-20260930.htm) provides the following inputs in USD millions.

- Note 6 reports gross PP&E 474,052 less accumulated depreciation 127,208. Exclude 10,665 land from the depreciable base. Allocate 336,179 pro rata between servers, network equipment and software (244,840 gross) and remaining depreciable assets. Net carrying values by vintage are estimates.
- Excel B44:G44 controls the equipment share, new and remaining lives and amortization tail. Rows 46–67 show 22 cohorts. The opening balance includes Q1 spending. Future FY27 additions exclude 39,367 cash PP&E and 5,192 new lease assets. Model spending as commissioned at midpoint. No separate construction lag, disposals, FX or payable changes modeled.
- Rows 68–72 combine depreciation with 11,100 actual Q1 depreciation and annual intangible amortization. Note 8 supplies Q1 amortization of 1,000 and remaining amounts of 2,144 / 2,173 / 1,962 / 1,490 / 1,141. Spread 8,841 thereafter over an assumed ten years. The prior D&A embedded in segment EBIT is reversed and scheduled D&A charged by sales share. Tax depreciation assumed equal to book.
- B76:B79 starts with 4,391 + 31,090 + 70,973 − (64,509 − 4,000) = 45,945. Add the 7,279 declared December 10 distribution and deduct estimated 77/92 of Q2 FCFF (2,748.62). Partial net claims equal 50,475.38. Weighted diluted shares of 7,446 include 20 of awards.

## Verification and open evidence

Desktop Excel full recalculation matched all three VANTAGE values. Setting FY28 capex to 180,000 and equipment life to five years yielded $381.54 in both after browser reload. Reset and reload restored $381.11. Applied scenarios are stored per browser origin. The Excel file retains changes when saved.

Obtain December cash and financing records, executed repurchases, award register, individual asset commissioning records and archived segment estimates for independent sign-off. Confirm actual dividend settlement, capital commitments, tax lives and quarterly weights. The declared amount and modeled FCFF are estimates of balance movements.
