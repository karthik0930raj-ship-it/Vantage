const fs=require('node:fs')
const pages=[
['Investment banking case study','Microsoft','Valuation and capital allocation','December 16, 2026  /  Public markets and M&A','VANTAGE   •   Independent research'],
['Recommendation','Pass at $422.29','The DCF implies 9.6% downside. Peers imply 6.6% downside after excluding operating leases from debt.','Method|Per share|vs. close\nDCF at 9% WACC|$381.54|−9.6%\nTrading EV/EBIT|$394.41|−6.6%\nAcquisition EV/sales|$506.34|+19.9%','Use the DCF for the decision. Acquisition prices reflect what strategic buyers paid for smaller businesses.','MSFT-interview.xlsx • Base B12 and MSFT-COMPS.md'],
['Operating performance','Agents and Infra generated 88% of Q1 EBIT','The segment earned a 52.8% operating margin. A change in the cost of serving AI workloads would materially affect consolidated profit.','USD billions|FY26 sales|Q1 FY27 sales|Q1 EBIT\nAgents and Infra|268.13|76.80|40.56\nDevices and Consumer|63.71|15.48|5.36\nConsolidated|331.84|92.28|45.92','Monitor cloud utilization and price per workload together. Revenue growth alone cannot show whether new capacity pays for itself.','Microsoft FY26 recast exhibit 99.1 and September 2026 Form 10-Q • totals before rounding'],
['Forecast','The house forecast trails consensus by $13bn','Holding consumer sales flat year over year for the remaining quarters puts the entire gap in Agents and Infra.','FY27, USD billions|House|Street scenario\nDevices and Consumer|63.20|63.20\nAgents and Infra|319.77|332.80\nConsolidated|382.96|396.00\nAgents growth, Q2–Q4|17.69%|24.00%','Only the consolidated consensus was available. The segment split is an inference, and displayed totals reflect rounding.','MSFT-TRADE-DATE.md • December 16 Kaplio benchmark and house forecast'],
['Capital investment','Equipment replacement is central to cash flow','The model assumes $180bn of FY28 capital expenditure and a five-year equipment life.','Model step|Treatment\nOpening assets|Exclude land and estimate remaining lives\nNew capacity|Begin depreciation at midyear\nOperating profit|Replace embedded depreciation by asset cohort\nFree cash flow|Add back D&A, deduct capex and incremental working capital','A longer useful life can raise reported EBIT without reducing the cash cost of replacing servers. Check commissioning delays and retirements.','MSFT-interview.xlsx • Base G16, C44 and rows 46–72'],
['Discounted cash flow','A one-point WACC change can reverse the call','At 8%, the valuation clears the market price. At 10%, it falls more than $100 below the close.','WACC|DCF per share|Difference to close\n8%|$466.08|+$43.79\n9%|$381.54|−$40.75\n10%|$321.14|−$101.15','These sensitivities hold operating assumptions constant. The midpoint is the saved underwriting case.','MSFT-interview.xlsx • Base B89–B91'],
['Reverse DCF','The close implies a 51.31% terminal margin','At the model’s growth, reinvestment and discount rates, the price requires 731 basis points more margin than the base case.','Operating margin|Level\nBase terminal assumption|44.00%\nTrailing reported margin|47.10%\nImplied by $422.29|51.31%','Other combinations could support the price. Look for sustained utilization gains and evidence that customers will pay more for AI features.','MSFT-interview.xlsx • Base B85 and MSFT-COMPS.md'],
['Public markets','Microsoft trades above the median on EBIT','Its 47.1% operating margin makes a common sales multiple a poor guide to value.','Company|LTM sales, $bn|EBIT margin|EV/EBIT\nMicrosoft|346.4|47.1%|19.48×\nAdobe|26.6|35.4%|8.28×\nSalesforce|45.3|20.3%|17.09×\nOracle|77.8|33.1%|18.21×\nAlphabet|471.1|33.3%|20.09×\nAmazon|797.5|13.1%|26.79×','Excluding Alphabet and Amazon lowers the median indication to $369.92. Their advertising and retail operations complicate the cloud comparison.','MSFT-AUDIT.md and MSFT-COMPS.md • latest fiscal quarters ending September to November 2026'],
['Filing review','Reported EBIT raises the peer value by $24.51','Oracle remains the median. Its lower reported operating income increases the multiple from 17.09× to 18.21× at unchanged EV.','LTM EBIT, $m|Vendor|Filed|Change\nSalesforce|9,735|9,204|−531\nOracle|27,437|25,756|−1,681\nAmazon|101,866|104,366|+2,500\nAdobe|9,590|9,428|−162','Sales and liquidity matched across six issuers. Alphabet EPS rises to $19.16. Adobe uses average basic shares. Amazon financing obligations are rounded.','MSFT-AUDIT.md • annual plus current interim less prior comparable interim'],
['Strategic transactions','Five software deals imply 10.98× median sales','The sample spans two buyers and seven years. The two recent IBM deals imply $480.82 per Microsoft share.','Target|Buyer|Year|EV, $bn|EV/sales\nMuleSoft|Salesforce|2018|6.5|21.93×\nRed Hat|IBM|2018|34.0|10.77×\nTableau|Salesforce|2019|15.7|13.18×\nHashiCorp|IBM|2024|6.4|10.98×\nConfluent|IBM|2025|11.0|9.88×','Control and buyer synergies may already be reflected in the announced EV. Applying another premium risks double counting.','MSFT-COMPS.md • IBM and Salesforce announcements and target filings'],
['Valuation ranges','The market sits inside both primary ranges','',null,'The DCF varies WACC. Trading and transaction ranges use the 25th and 75th percentiles. Each method answers a different question.','MSFT-football-field.svg • December 16 closing price'],
['Acquisition review','Activision added $51bn of goodwill','Microsoft closed the acquisition on October 13, 2023, primarily in cash. The final allocation assigns 68% of consideration to goodwill.','Final allocation|USD billions\nCash and other assets|15.479\nIdentifiable intangible assets|21.969\nAssumed liabilities|(13.041)\nGoodwill|51.001\nConsideration|75.408','The hypothetical cash-funded opening balance sheet balances at $425.017bn using June 2023 Microsoft balances.','Microsoft FY25 annual report • Note 7 and MSFT-Activision.xlsx rows 24–36 and 60–71'],
['Financing alternatives','Every modeled structure dilutes first-year EPS','The model holds FY23 earnings constant and compares each financing structure with $9.68 standalone EPS.','Funding|Year 1 EPS|Year 1 change|Run rate change\nCash at 4% lost yield|$9.32|−3.74%|−2.96%\nDebt at 5.5%|$9.20|−4.97%|−4.20%\nStock at $330|$9.36|−3.40%|−2.65%\n50% cash, 25% each debt and stock|$9.30|−3.96%|−3.19%','Stock is least dilutive at the assumed issue price. EPS alone does not measure whether the acquisition earned its cost of capital.','MSFT-Activision.xlsx • illustrative alternatives, Merger rows 38–58'],
['Synergy analysis','The cash case falls $3.42bn short of break-even','The model assumes half of the annual benefit arrives in the first year, alongside $400m of integration costs.','Pretax earnings contribution|USD millions\nAnnual cost savings|500\n$300m sales uplift at 40% contribution|120\nYear 1 realized benefit|310\nYear 1 benefit required for EPS neutrality|3,733','The two largest modeled expenses are $3.06bn of net annual intangible amortization and $3.02bn of foregone treasury income.','MSFT-Activision.xlsx • Merger rows 36, 47–49 and 57'],
['Pro forma reconciliation','A $1.73bn income gap explains the EPS difference','Microsoft disclosed $71.383bn of FY23 pro forma income versus $69.657bn in the illustrative cash case.','Bridge using 7,472m shares|EPS\nModel|$9.322363\nNet income difference|+$0.231037\nShare basis and reporting precision|−$0.003399\nPublished pro forma|$9.550000','Reversing $13m of legacy amortization explains $10.27m after tax. Removing the assumed integration cost alone leaves $1.41bn unexplained.','Microsoft FY25 Note 7 • assumed July 1, 2022 close • MSFT-Activision.xlsx rows 74–81'],
['Decision and diligence','Revisit the pass when the economics change','A higher valuation requires evidence that the incremental return on cloud investment can support the market price.','Priority|Evidence to request\nCloud revenue|Compare remaining growth with the 24% Street scenario\nAsset productivity|Track utilization and replacement spending by cohort\nValuation|Verify finance leases and award-level dilution\nActivision|Obtain the detailed pro forma journal entries','Until those checks are complete, use $381.54 as the base case and $394.41 as a peer cross-check.','VANTAGE • Historical case study • Supporting evidence in reports/MSFT-AUDIT.md']
]
pages.splice(5,0,['Integrated forecast','Capital spending absorbs most FY28 operating cash','The model generates $227.8bn of operating cash in FY28. After $180bn of investment and $41.9bn of dividends, liquidity rises by $5.8bn.','USD billions|FY27 remaining 9M|FY28|FY29|FY30\nRevenue|290.7|435.2|490.7|548.6\nNet income|90.6|139.8|158.3|179.0\nCash from operations|134.9|227.8|272.8|320.2\nClosing liquidity|44.9|50.7|98.5|180.5','The model assumes a 30% payout and no net new financing. Rising cash in later years makes capital allocation a key sensitivity.','MSFT-Master.xlsx • Statements rows 11–49 • FY27 excludes the September quarter'])
pages[0][2]='Valuation, reinvestment and acquisition economics'
pages[0][3]='Public markets advisory     /     December 16, 2026'
pages[0][4]='Independent portfolio case study   •   Financial analysis in USD'
pages.splice(-1,0,['December 18 update','The later close raises the bar for a buy','At $452.15, even two years of consensus sales leave 4.2% downside. The original December 16 analysis remains separate.','December 18 reference|House|Consensus sales\nFY27 sales, billions|$382.96|$396.09\nDCF per share|$386.06|$433.13\nReturn to value|−14.6%|−4.2%','Both forecasts reverse the $4.82bn first-quarter working capital release and deduct the $7.28bn dividend. The house case needs a 55.85% terminal margin to justify the close.','MSFT-Rolling.xlsx • Rebased and Street • Estimates retrieved December 21, after the reference close'])
const figures={
 1:[381.54,394.41,506.34],
 2:[40.56,5.36,45.92],
 6:[466.08,381.54,321.14],
 7:[44,47.1,51.31],
 8:[19.48,8.28,17.09,18.21,20.09,26.79],
 10:[21.93,10.77,13.18,10.98,9.88],
 13:[3.74,4.97,3.40,3.96],
 14:[500,120,310,3733]
}
function exhibit(i,t){
 if(!i)return ''
 if(!t)return '<img src="MSFT-football-field.svg" alt="Valuation ranges">'
 const data=t.split('\n').map(r=>r.split('|')),v=figures[i]
 const th={1:'Value',2:'EBIT',6:'Value',7:'Margin',8:'EV / EBIT',10:'EV / sales',13:'Dilution',14:'EBIT'}
 return '<table>'+data.map((r,j)=>'<tr>'+r.map(c=>'<td>'+c+'</td>').join('')+(v?'<td class="bars">'+(j?'<div><span style="width:'+100*v[j-1]/Math.max(...v)+'%"></span></div>':th[i])+'</td>':'')+'</tr>').join('')+'</table>'
}
const design=`
*{print-color-adjust:exact}section{padding:39px 62px;border-top:7px solid #173654}
small{display:block;letter-spacing:2px;text-transform:uppercase;font-size:14px}
h1{font: bold 42px/1.12 Arial;color:#112e4b;letter-spacing:-1.25px;margin:21px 0 12px}
p{font-size:21px;line-height:1.39;margin-bottom:24px}
table{font:19px Arial;font-variant-numeric:tabular-nums}
td{padding:10px 14px;border-color:#d6e0ea}
tr:first-child{background:#163551;font-weight:bold;font-size:17px}
tr:nth-child(even){background:#f3f7fa}
.bars{width:26%;text-align:left}
.bars div{height:12px;background:#e1e8ed}
.bars span{display:block;height:100%;background:#427395}
tr:nth-child(2) span{background:#008576}
aside{padding:13px 0 0;border-top:2px solid #16776e;font:21px/1.35 Georgia;color:#163551}
footer{left:62px;right:62px;bottom:22px;font-weight:400}
section:first-child{border-top:12px solid #35bba1;background:#102c47}
section:first-child h1{font:112px Georgia;color:white;letter-spacing:-4px;margin:89px 0 5px}
section:first-child aside{font:20px Arial;margin-top:54px;padding-top:19px}
section:first-child p{font-size:33px}
section:nth-child(9) td{padding:7px 12px}
section:nth-child(12) img{width:940px}
section:nth-child(12) aside{border:0;margin-top:0}
section:last-child tr:last-child{font-weight:bold}
`
const html=`<!doctype html><meta charset="utf-8"><title>Microsoft | VANTAGE</title><style>
@page{size:1280px 720px;margin:0}*{box-sizing:border-box}body{margin:0;font:22px/1.35 Arial;color:#132e42;background:#eee}section{position:relative;width:1280px;height:720px;padding:42px 68px;break-after:page;background:white}small,footer{font: bold 16px Arial;letter-spacing:1px;color:#146b63}h1{font:normal 45px Georgia;margin:19px 0 12px}p{margin:0 0 20px;color:#375266}table{width:100%;border-collapse:collapse;font-size:20px;font-variant-numeric:tabular-nums}td{padding:8px 14px;text-align:right;border-bottom:1px solid #cddada}td:first-child{text-align:left}tr:first-child{background:#183950;color:white}tr:nth-child(even){background:#edf5f4}aside{margin-top:20px;color:#11665b;font-size:21px}footer{position:absolute;bottom:26px;left:68px;right:68px;font-size:14px;letter-spacing:0;color:#566b78;border-top:1px solid #bfcecf;padding-top:12px}b{float:right}section:first-child{background:#102c40;color:white;padding-top:104px}section:first-child h1{font-size:110px;margin-top:110px}section:first-child p{color:white;font-size:36px}section:first-child :is(aside,small,footer){color:#96e2d1}img{width:970px;display:block;margin:auto}${design}</style>`+pages.map(([k,h,p,t,a,s],i)=>`<section><small>VANTAGE　 /　 ${k.toUpperCase()}</small><h1>${h}</h1><p>${p}</p>${exhibit(i,t)}<aside>${a}</aside><footer><b>${i+1}　 /　${pages.length}</b>${s}</footer></section>`).join('')
fs.writeFileSync('reports/MSFT-Pitchbook.html',html)
;(async()=>{
 const b=await require('playwright').chromium.launch({channel:'chrome'})
 try{
 const p=await b.newPage()
 await p.goto(require('url').pathToFileURL(require('path').resolve('reports/MSFT-Pitchbook.html')).href)
 const bad=await p.locator('section').evaluateAll(ss=>ss.flatMap((s,i)=>s.querySelector('aside').getBoundingClientRect().bottom>s.querySelector('footer').getBoundingClientRect().top-6?[i+1]:[]))
 if(bad.length)throw Error('Overlap '+bad)
 await p.pdf({path:'reports/MSFT-Pitchbook.pdf',printBackground:true,preferCSSPageSize:true})
 }finally{await b.close()}
})()
