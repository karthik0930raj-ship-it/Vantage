# Microsoft | Trading comparables • 16 December 2026

![Valuation football field](MSFT-football-field.svg)

| USD per share | Low | Base or median | High | Mid vs close | Peer multiples (25th / 50th / 75th) |
|---|---:|---:|---:|---:|---|
| DCF | $321.14 | $381.54 | $466.08 | -9.6% | 10% / 9% / 8% WACC |
| EV / EBIT | $351.17 | $400.23 | $434.86 | -5.2% | 16.41× / 18.64× / 20.22× |
| EV / sales | $155.09 | $160.08 | $297.26 | -62.1% | 3.53× / 3.63× / 6.57× |
| P / E | $266.14 | $267.00 | $367.57 | -36.8% | 13.89× / 13.94× / 19.18× |

**Interpretation.** Microsoft earns 47.1% operating margins versus a 33.3% peer median, so a common sales multiple penalizes its profitability. Favor EBIT over sales for the operating comparison. P/E retains investment gains and tax effects. Do not average these signals. Removing Amazon and Alphabet changes the EBIT indication to $351.17. With only three software names left, selection matters.

## Trailing results and market values

USD millions except price and EPS. Growth compares four quarters with the preceding four. Microsoft is excluded from all percentiles.

| Name | Through | Close | Sales | Growth | EBIT | Margin | EPS | EV | EV/EBIT | EV/Sales | P/E |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
MSFT | Sep 30, 2026 | $422.29 | 346445 | 17.9% | 163191 | 47.1% | 19.16 | 3205770 | 19.64× | 9.25× | 22.04×
CRM | Oct 31, 2026 | $156.77 | 45309 | 12.4% | 9735 | 21.5% | 11.25 | 159726 | 16.41× | 3.53× | 13.94×
ORCL | Nov 30, 2026 | $112.42 | 77808 | 27.5% | 27437 | 35.3% | 5.86 | 511434 | 18.64× | 6.57× | 19.18×
GOOGL | Sep 30, 2026 | $266.00 | 471098 | 22.2% | 156976 | 33.3% | 19.15 | 3173460 | 20.22× | 6.74× | 13.89×
AMZN | Sep 30, 2026 | $250.29 | 797455 | 15.4% | 101866 | 12.8% | 12.37 | 2896500 | 28.43× | 3.63× | 20.23×
ADBE | Nov 27, 2026 | $201.28 | 26642 | 12.1% | 9590 | 36.0% | 18.27 | 78491 | 8.18× | 2.95× | 11.02×

Oracle overlaps in databases and cloud infrastructure but carries substantial borrowings. Salesforce and Adobe benchmark recurring enterprise applications with less infrastructure exposure. Amazon and Alphabet compete in cloud but retail and advertising influence consolidated economics. No standalone AWS or Google Cloud multiple is observable here.

## Audit trail

| Company | Shares (m) | Debt | Cash + ST investments | Other claims proxy | Net claims | Stock Analysis sources |
|---|---:|---:|---:|---:|---:|---|
MSFT | 7427 | 133931 | 64509 | — | 69422 | [Close](https://stockanalysis.com/stocks/msft/history/) · [Income](https://stockanalysis.com/stocks/msft/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/msft/financials/balance-sheet/?p=quarterly)
CRM | 796 | 42263 | 7326 | — | 34937 | [Close](https://stockanalysis.com/stocks/crm/history/) · [Income](https://stockanalysis.com/stocks/crm/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/crm/financials/balance-sheet/?p=quarterly)
ORCL | 3139 | 187854 | 34738 | 5432 | 158548 | [Close](https://stockanalysis.com/stocks/orcl/history/) · [Income](https://stockanalysis.com/stocks/orcl/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/orcl/financials/balance-sheet/?p=quarterly)
GOOGL | 12294 | 150331 | 265098 | 18023 | -96744 | [Close](https://stockanalysis.com/stocks/googl/history/) · [Income](https://stockanalysis.com/stocks/googl/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/googl/financials/balance-sheet/?p=quarterly)
AMZN | 10811 | 304841 | 114226 | — | 190615 | [Close](https://stockanalysis.com/stocks/amzn/history/) · [Income](https://stockanalysis.com/stocks/amzn/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/amzn/financials/balance-sheet/?p=quarterly)
ADBE | 387 | 6543 | 5947 | — | 596 | [Close](https://stockanalysis.com/stocks/adbe/history/) · [Income](https://stockanalysis.com/stocks/adbe/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/adbe/financials/balance-sheet/?p=quarterly)

- [Frozen inputs](../examples/MSFT-comps.json) captured December 20, 2026, newest quarter first. December 16 unadjusted closes, latest quarter-end common shares and vendor total debt including leases. Alphabet A price proxies all classes. Other claims use reported equity less common equity where separately available, otherwise no adjustment. Debt and other claims use carrying amounts. Lease treatment may differ across issuers.
- EV = close × shares + net claims. Implied Microsoft price = (peer multiple × Microsoft trailing operating income or sales − 69422) / 7427. P/E uses the sum of four reported quarterly EPS figures ($19.16 for Microsoft). Percentiles use inclusive linear interpolation.
- [Saved DCF](MSFT-interview.xlsx) Base B91/B90/B89 holds operating inputs constant. Its detailed claims and dilution differ from the standardized trading screen. The chart uses a fixed Excel snapshot. Refresh those cells in [the generator](../scripts/msft-comps.cjs) after scenario edits.
- Vendor data can be revised. No point-in-time archive, full filing tie-out, nonrecurring adjustments or independent review. Rebuild from repository root with node scripts/msft-comps.cjs.
