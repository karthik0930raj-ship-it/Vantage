# Microsoft | Trading comparables and precedent transactions • 16 December 2026

![Valuation football field](MSFT-football-field.svg)

| USD per share | Low | Base or median | High | Mid vs close | Multiples (25th / 50th / 75th) |
|---|---:|---:|---:|---:|---|
| DCF | $321.14 | $381.54 | $466.08 | -9.6% | 10% / 9% / 8% WACC |
| EV / EBIT | $369.92 | $394.41 | $435.69 | -6.6% | 17.09× / 18.21× / 20.09× |
| EV / sales | $156.31 | $157.92 | $275.49 | -62.6% | 3.47× / 3.51× / 6.03× |
| P / E | $266.00 | $267.00 | $367.57 | -36.8% | 13.88× / 13.94× / 19.18× |
| M&A EV/sales | $496.78 | $506.34 | $608.95 | 19.9% | 10.77× / 10.98× / 13.18× |

**Interpretation.** Microsoft earns 47.1% operating margins versus a 33.1% peer median, so a common sales multiple penalizes its profitability. Favor EBIT over sales for the operating comparison. P/E retains investment gains and tax effects. Do not average these signals. Removing Amazon and Alphabet changes the EBIT indication to $369.92. With only three software names left, selection matters.



## Precedent transactions

**The median acquisition multiple of 10.98× implies $506.34 per Microsoft share**, 19.9% above the close. The two 2024–25 deals alone imply 10.43× or $480.82. Both recent deals share a buyer, so this is a sensitivity with limited independent evidence.

| Announcement | Buyer → target | Microsoft overlap | EV ($m) | LTM end | Revenue bridge ($m) | LTM sales ($m) | EV/sales | Evidence |
|---|---|---|---:|---|---|---:|---:|---|
2018-03-20 | Salesforce → MuleSoft | API integration • Azure Logic Apps | 6500 | 2017-12-31 | 296.456 | 296.456 | 21.93× | [EV](https://www.salesforce.com/news/press-releases/2018/03/20/salesforce-signs-definitive-agreement-to-acquire-mulesoft/) · [FY](https://www.sec.gov/Archives/edgar/data/1374684/000137468418000006/mule10-k12312017.htm)
2018-10-28 | IBM → Red Hat | Hybrid cloud • Azure Arc | 34000 | 2018-08-31 | 2920.5 + 1636.277 − 1400.151 | 3156.626 | 10.77× | [EV](https://uk.newsroom.ibm.com/2018-10-28-IBM-To-Acquire-Red-Hat-Completely-Changing-The-Cloud-Landscape-And-Becoming-Worlds-1-Hybrid-Cloud-Provider) · [FY](https://www.sec.gov/Archives/edgar/data/1087423/000119312519181218/d749698ddef14a1.pdf#page=9) · [YTD](https://www.sec.gov/Archives/edgar/data/1087423/000115752318001953/a51869024_ex991.htm)
2019-06-10 | Salesforce → Tableau | Analytics • Power BI | 15700 | 2019-03-31 | 1155.352 + 282.46 − 246.207 | 1191.605 | 13.18× | [EV](https://www.salesforce.com/news/press-releases/2019/06/10/salesforce-signs-definitive-agreement-to-acquire-tableau/) · [FY](https://www.sec.gov/Archives/edgar/data/1303652/000130365219000007/a10k2018.htm) · [YTD](https://www.sec.gov/Archives/edgar/data/1303652/000130365219000011/a991-01q12019.htm)
2024-04-24 | IBM → HashiCorp | Infrastructure automation • Azure deployment | 6400 | 2024-01-31 | 583.1 | 583.100 | 10.98× | [EV](https://newsroom.ibm.com/2024-04-24-IBM-to-Acquire-HashiCorp-Inc-Creating-a-Comprehensive-End-to-End-Hybrid-Cloud-Platform) · [FY](https://www.sec.gov/Archives/edgar/data/1720671/000114036124025948/ny20021845x1_def14a.htm)
2025-12-08 | IBM → Confluent | Event streaming • Azure Event Hubs | 11000 | 2025-09-30 | 963.642 + 851.929 − 702.422 | 1113.149 | 9.88× | [EV](https://newsroom.ibm.com/2025-12-08-ibm-to-acquire-confluent-to-create-smart-data-platform-for-enterprise-generative-ai) · [FY](https://www.sec.gov/Archives/edgar/data/1699838/000095017025057435/2024_ars.pdf#page=170) · [YTD](https://www.sec.gov/Archives/edgar/data/1699838/000169983825000013/cflt-20250930.htm)

**Selection.** Five strategic software acquisitions with disclosed announcement EV and reported trailing sales. The sample covers only two acquirers and includes smaller, faster-growing targets such as MuleSoft. Its 21.93× multiple falls above the upper quartile. Exclude deals disclosed only as equity value unless a reliable net debt bridge is available.

**Basis.** Add current year-to-date sales to the previous fiscal year and subtract the prior comparable period. Red Hat uses retrospective FY18 data and Tableau uses ASC 606. Some annual figures come from later proxy summaries. Announcement values are approximate and stock consideration can change before close. No adjustment for differences in lease treatment or market cycles.

**Application.** Multiply each unrounded quartile by Microsoft LTM revenue of $346445m, deduct $41945m net claims and divide by 7427m common shares. The median implies $3.80tn EV. Control and buyer synergies may already be reflected in deal prices. Adding a premium would risk double counting. This range illustrates strategic pricing for software assets. Microsoft’s scale, hardware exposure and data-center investment limit its relevance to standalone value.

[Deal inputs](../scripts/msft-deals.cjs)

## Trailing results and market values

USD millions except price and EPS. Growth compares four quarters with the preceding four. Microsoft is excluded from all percentiles.

| Name | Through | Close | Sales | Growth | EBIT | Margin | EPS | EV | EV/EBIT | EV/Sales | P/E |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
MSFT | Sep 30, 2026 | $422.29 | 346445 | 17.9% | 163191 | 47.1% | 19.16 | 3178293 | 19.48× | 9.17× | 22.04×
CRM | Oct 31, 2026 | $156.77 | 45309 | 12.4% | 9204 | 20.3% | 11.25 | 157318 | 17.09× | 3.47× | 13.94×
ORCL | Nov 30, 2026 | $112.42 | 77808 | 27.5% | 25756 | 33.1% | 5.86 | 468946 | 18.21× | 6.03× | 19.18×
GOOGL | Sep 30, 2026 | $266.00 | 471098 | 22.2% | 156976 | 33.3% | 19.16 | 3152952 | 20.09× | 6.69× | 13.88×
AMZN | Sep 30, 2026 | $250.29 | 797455 | 15.4% | 104366 | 13.1% | 12.37 | 2796212 | 26.79× | 3.51× | 20.23×
ADBE | Nov 27, 2026 | $201.28 | 26642 | 12.1% | 9428 | 35.4% | 18.27 | 78040 | 8.28× | 2.93× | 11.02×

Oracle overlaps in databases and cloud infrastructure but carries substantial borrowings. Salesforce and Adobe benchmark recurring enterprise applications with less infrastructure exposure. Amazon and Alphabet compete in cloud but retail and advertising influence consolidated economics. No standalone AWS or Google Cloud multiple is observable here.

## Filing reconciliation

[SEC evidence and limitations](MSFT-AUDIT.md) · [FY, current YTD, prior YTD and liquidity inputs](MSFT-filing-inputs.json)

| Issuer | Vendor operating income | Filed operating income | Change |
|---|---:|---:|---:|
MSFT | 163191 | 163191 | 0
CRM | 9735 | 9204 | -531
ORCL | 27437 | 25756 | -1681
GOOGL | 156976 | 156976 | 0
AMZN | 101866 | 104366 | 2500
ADBE | 9590 | 9428 | -162

## Audit trail

| Company | Shares (m) | Debt | Cash + ST investments | Other claims proxy | Net claims | Stock Analysis sources |
|---|---:|---:|---:|---:|---:|---|
MSFT | 7427 | 106454 | 64509 | 0 | 41945 | [Close](https://stockanalysis.com/stocks/msft/history/) · [Income](https://stockanalysis.com/stocks/msft/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/msft/financials/balance-sheet/?p=quarterly)
CRM | 796 | 39855 | 7326 | 0 | 32529 | [Close](https://stockanalysis.com/stocks/crm/history/) · [Income](https://stockanalysis.com/stocks/crm/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/crm/financials/balance-sheet/?p=quarterly)
ORCL | 3139 | 145366 | 34738 | 5432 | 116060 | [Close](https://stockanalysis.com/stocks/orcl/history/) · [Income](https://stockanalysis.com/stocks/orcl/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/orcl/financials/balance-sheet/?p=quarterly)
GOOGL | 12294 | 129823 | 265098 | 18023 | -117252 | [Close](https://stockanalysis.com/stocks/googl/history/) · [Income](https://stockanalysis.com/stocks/googl/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/googl/financials/balance-sheet/?p=quarterly)
AMZN | 10811 | 204553 | 114226 | 0 | 90327 | [Close](https://stockanalysis.com/stocks/amzn/history/) · [Income](https://stockanalysis.com/stocks/amzn/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/amzn/financials/balance-sheet/?p=quarterly)
ADBE | 387 | 6092 | 5947 | 0 | 145 | [Close](https://stockanalysis.com/stocks/adbe/history/) · [Income](https://stockanalysis.com/stocks/adbe/financials/?p=quarterly) · [Balance](https://stockanalysis.com/stocks/adbe/financials/balance-sheet/?p=quarterly)

- [Frozen inputs](../examples/MSFT-comps.json) captured December 20, 2026, newest quarter first. December 16 unadjusted closes, period-end shares (Adobe uses basic quarterly average) and debt including finance leases. Operating leases are excluded because rent reduces reported EBIT. Alphabet A price proxies all classes. Other claims use reported equity less common equity where separately available, otherwise no adjustment. Debt and other claims use carrying amounts. Lease treatment may differ across issuers.
- EV = close × shares + net claims. Implied Microsoft price = (peer multiple × Microsoft trailing operating income or sales − 41945) / 7427. P/E uses the sum of four reported quarterly EPS figures ($19.16 for Microsoft). Percentiles use inclusive linear interpolation.
- [Saved DCF](MSFT-interview.xlsx) Base B91/B90/B89 holds operating inputs constant. Its detailed claims and dilution differ from the standardized trading screen. The chart uses a fixed Excel snapshot. Refresh those cells in [the generator](../scripts/msft-comps.cjs) after scenario edits.
- Vendor data can be revised. Revenue, operating income and liquidity checked against filings. See the capital audit for the Adobe share proxy, rounded Amazon financing obligations and corrected Alphabet EPS. Rebuild from repository root with node scripts/msft-comps.cjs.
