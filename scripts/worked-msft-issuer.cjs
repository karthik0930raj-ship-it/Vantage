/* Frozen real-issuer research. No provider request, no ratings or approval record. */
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const root=path.resolve(__dirname,'..'),read=name=>JSON.parse(fs.readFileSync(path.join(root,name),'utf8'));
const evidence=read('examples/MSFT-issuer-evidence.json'),house=read('examples/MSFT-house-forecast.json'),actual=evidence.actuals;
const sum=a=>a.reduce((s,v)=>s+v,0),sha=s=>crypto.createHash('sha256').update(s).digest('hex');
function writeReport(name,content){const file=path.join(root,'reports',name);if(process.argv.includes('--check'))assert.equal(fs.readFileSync(file,'utf8'),content,'Stored issuer output differs: '+name);else fs.writeFileSync(file,content);}
const fixed=v=>Number.isFinite(v)?v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}):'Unavailable';
const bn=v=>fixed(v/1000),pct=v=>fixed(v*100)+'%',pp=v=>fixed(v*100)+'pp';
assert.equal(sum(actual.segments.map(s=>s.revenue)),actual.revenue);
assert.equal(sum(actual.segments.map(s=>s.operatingIncome)),actual.operatingIncome);
assert.equal(actual.totalAssets-actual.totalLiabilities-actual.bookEquity,0);
for(const field of ['segmentGrowth','segmentEbitMargins'])for(const series of house[field])assert.equal(series.length,10);
function model(over={}){
  const p={...house,...over},claims=actual.currentFinancialDebt+actual.longTermFinancialDebt+actual.financeLeaseDebt-actual.cash-actual.shortTermInvestments;
  let prevRev=actual.revenue,segments=actual.segments.map(s=>s.revenue),rows=[];
  for(let y=0;y<10;y++){
    segments=segments.map((rev,i)=>rev*(1+p.segmentGrowth[i][y]+(p.growthShift||0)));
    const ebitBySegment=segments.map((rev,i)=>rev*(p.segmentEbitMargins[i][y]+(p.marginShift||0))),revenue=sum(segments),ebit=sum(ebitBySegment),da=revenue*p.daRevenue[y],capex=revenue*(p.allInCapexRevenue[y]+(p.capexShift||0)),deltaNwc=(revenue-prevRev)*p.incrementalOperatingNwcRevenue;
    const nopat=ebit*(1-p.tax),fcff=nopat+da-capex-deltaNwc,df=(1+p.wacc)**(-(y+1));
    rows.push({fiscalYear:2027+y,revenue,segmentRevenue:[...segments],segmentEbit:ebitBySegment,ebit,margin:ebit/revenue,da,capex,deltaNwc,nopat,fcff,df,pv:fcff*df});prevRev=revenue;
  }
  const last=rows.at(-1),terminalRevenue=last.revenue*(1+p.terminalGrowth),terminalNopat=terminalRevenue*p.terminalEbitMargin*(1-p.tax),reinvestment=terminalNopat*p.terminalGrowth/p.terminalRoic,terminalFcff=terminalNopat-reinvestment,terminalDa=terminalRevenue*p.terminalDaRevenue,terminalNwc=last.revenue*p.terminalGrowth*p.incrementalOperatingNwcRevenue,terminalCapex=terminalDa+reinvestment-terminalNwc,tv=terminalFcff/(p.wacc-p.terminalGrowth),pvTv=tv/(1+p.wacc)**10,pvF=sum(rows.map(r=>r.pv)),ev=pvF+pvTv,equity=ev-claims,price=equity/actual.annualWeightedDilutedShares;
  assert.ok(p.wacc>p.terminalGrowth&&terminalCapex>=0&&Number.isFinite(price));
  const independentlySummed=rows.reduce((v,r,i)=>v+r.fcff/Math.pow(1+p.wacc,i+1),0)+terminalFcff/(p.wacc-p.terminalGrowth)/Math.pow(1+p.wacc,10);
  assert.ok(Math.abs(independentlySummed-ev)<1e-7);
  return {parameters:p,claims,rows,terminal:{revenue:terminalRevenue,nopat:terminalNopat,reinvestment,fcff:terminalFcff,da:terminalDa,capex:terminalCapex,capexDa:terminalCapex/terminalDa},tv,pvTv,pvF,ev,equity,price,tvShare:pvTv/ev,impliedExitMultiple:tv/(last.ebit+last.da)};
}
const base=model(),downside=model(house.scenarios.downside),upside=model(house.scenarios.upside),entry=base.price*(1-house.marginOfSafety);
const sensitivity=[.08,.09,.10].map(wacc=>({wacc,values:[.025,.03,.035].map(terminalGrowth=>model({wacc,terminalGrowth}).price)}));
const roicSensitivity=[.10,.15,.20].map(terminalRoic=>({terminalRoic,...model({terminalRoic})}));
const slowerRecovery=model({allInCapexRevenue:house.allInCapexRevenue.map((v,i)=>i>=5?v+.05:v)});
const checks={segmentRevenueResidual:sum(actual.segments.map(s=>s.revenue))-actual.revenue,segmentEbitResidual:sum(actual.segments.map(s=>s.operatingIncome))-actual.operatingIncome,balanceSheetResidual:actual.totalAssets-actual.totalLiabilities-actual.bookEquity,baseFcffResidual:Math.max(...base.rows.map(r=>Math.abs(r.fcff-r.nopat-r.da+r.capex+r.deltaNwc))),baseEquityBridgeResidual:base.ev-base.claims-base.equity,weightedFy27MarginContraction:actual.operatingIncome/actual.revenue-base.rows[0].margin};
assert.ok(checks.weightedFy27MarginContraction>0&&checks.weightedFy27MarginContraction<.01,'FY27 house margin should match stated guidance band');
const result={version:'MSFT conditional underwriting 1',researchDate:evidence.researchDate,valuationAnchor:evidence.valuationAnchor,posture:evidence.posture,evidenceExtractionSha256:sha(fs.readFileSync(path.join(root,'examples/MSFT-issuer-evidence.json'))),houseForecastSha256:sha(fs.readFileSync(path.join(root,'examples/MSFT-house-forecast.json'))),generatorSha256:sha(fs.readFileSync(__filename)),checks,base,downside,upside,sensitivity,roicSensitivity,slowerRecovery,entryCeiling:entry,marketPrice:null,independentReview:'NOT PERFORMED',releasedRating:null};
writeReport('MSFT-ISSUER-MODEL.json',JSON.stringify(result,null,2)+'\n');
const table=(head,rows)=>'| '+head.join(' | ')+' |\n| '+head.map(()=>'---').join(' | ')+' |\n'+rows.map(r=>'| '+r.join(' | ')+' |').join('\n');
const release=evidence.sources[0].url,call=evidence.sources[1].url,sec=evidence.sources[2].url,metrics=evidence.sources[3].url;
const md=`# Microsoft: demand is established; cash returns on AI capacity remain the decision hinge

**Decision: WATCHLIST / REQUIRE PRICE DISCIPLINE.** Under the explicit house assumptions below, the model supports a retrospective entry ceiling of **$${fixed(entry)} per share**, 20% below base modeled value of **$${fixed(base.price)}**. Do not initiate from this document: the relevant market price, dated consensus, full claims/dilution verification and a second person's review remain missing. This is a completed conditional research conclusion about Microsoft, with a reproducible operating case and falsifiers. It does not release an IRM rating or establish a trade today.

Prepared **${evidence.researchDate}**. Currency USD; schedule amounts in USD billion, shares in million; fiscal years end June 30. Valuation anchor **${evidence.valuationAnchor}**; the earnings release was published **${evidence.earningsReleaseDate}**. The first-publication time of every filing-note observation has not been independently verified. This is retrospective underwriting using later-published actuals, never a backdated information set or historical return study. Values must be rebased to a trade date with then-current cash, claims, shares and stub cash flows before market use.

## Evidence and the investment question

The business thesis is that cloud demand can fund a large capacity expansion without permanently reducing cash returns. The stock thesis is narrower: pay only for a conservative cash-recovery path and retain a buffer for forecast error. Without a verified contemporaneous quote or consensus, **no market mispricing, Street beat, current upside or target return is claimed**. The burden of proof sits with capex recovery, not a claim that Microsoft is a high-quality company.

FY2026 reported revenue was $${bn(actual.revenue)}bn and operating profit $${bn(actual.operatingIncome)}bn. CFO less cash PP&E purchases equals $${bn(actual.cashFromOperations-actual.cashCapex)}bn; this is a historical cash-flow subtotal, not fully distributable owner cash. GAAP net income includes investment gains; the model starts from operating income and gives no separate credit for OpenAI or other equity investments. Source: [official FY2026 release, statements and segment table](${release}).

The demand evidence includes Azure growth of 43% in Q4; however, the cloud gross margin declined from 68% in Q4 FY2025 to 65% in Q4 FY2026. Growth with weaker cloud unit profitability is consistent with an investment cycle; it does not prove attractive returns on incremental capital. Source: [official investor metrics and definitions](${metrics}).

## Actuals, forecast and guidance bridge

${table(['Segment / FY2026 actual','Revenue ($bn)','Operating profit ($bn)','FY2027 house growth','FY2027 house EBIT margin'],actual.segments.map((s,i)=>[s.name,bn(s.revenue),bn(s.operatingIncome),pct(house.segmentGrowth[i][0]),pct(house.segmentEbitMargins[i][0])]))}

Segment actuals reconcile to consolidated revenue and operating profit with zero residual. These are directly extracted issuer figures, not FMP fallback values. Forward growth and margins are house estimates. Source for actuals: [release, segment results](${release}).

${table(['Management guidance / July 29 2026','House forecast / assumption','Read-through'],[
 ['FY2027 revenue and operating profit grow double digits',pct(base.rows[0].revenue/actual.revenue-1)+' revenue; '+pct(base.rows[0].ebit/actual.operatingIncome-1)+' EBIT growth','Consistent with broad guide; no full-year numeric company range'],
 ['FY2027 operating margin down less than 1pp',pp(checks.weightedFy27MarginContraction)+' contraction','Weighted segment margin mechanically reconciles'],
 ['FY2027 effective tax approximately 20%',pct(house.tax),'Same headline rate; geographic tax details remain open'],
 ['FY2027 capex grows; calendar 2026 ~$175bn after lease reclassification','$'+bn(base.rows[0].capex)+'bn FY2027 economic capex','Fiscal versus calendar and cash versus lease-inclusive amounts differ'],
 ['FY2027 free cash flow positive','$'+bn(base.rows[0].fcff)+'bn unlevered FCFF','Direction compatible; definition differs from company CFO less cash PP&E']
 ])}

Management's guidance and useful-life update are from the [official FY2026 Q4 transcript](${call}). The change in reported capex classification is not evidence of lower economic spending. Annual Street consensus is **UNAVAILABLE**. This is a management-versus-house bridge; obtain a dated provider snapshot before adding a house-versus-Street bridge.

## Ten-year operating underwriting

${table(['FY','PBP revenue','IC revenue','MPC revenue','Total revenue','EBIT margin','Economic capex','D&A estimate','ΔNWC','FCFF'],base.rows.map(r=>[r.fiscalYear,...r.segmentRevenue.map(bn),bn(r.revenue),pct(r.margin),bn(r.capex),bn(r.da),bn(r.deltaNwc),bn(r.fcff)]))}

All schedule amounts are $bn. Revenue = sum of three segment builds; EBIT = sum(segment revenue × segment EBIT margin); NOPAT = EBIT × (1 − 20%); **FCFF = NOPAT + D&A − economic capex − Δoperating NWC**. Incremental NWC is 1% of the revenue increase, an explicit simplifying assumption. No cash-flow, balance-sheet or equity plug is used; this is an operating FCFF model, not a complete linked three-statement forecast.

Economic capex comprises assumed cash purchases and future finance-lease asset additions. Existing finance-lease principal is deducted once in the valuation bridge and is not deducted again from FCFF. Operating-lease expense remains in EBIT. The exact classification and forward lease renewal burden require further diligence. The house D&A path is separate from the reported composite “depreciation, amortization, and other”; that composite is not treated as pure D&A. GAAP operating margins retain SBC cost and SBC is not added back. No assumed buyback lift is used.

The material judgment is that capex falls from 45% to 14% of revenue over ten years while IC revenue compounds. This is **not** management guidance: it assumes monetization, utilization and replacement efficiency overcome current build intensity. PBP growth decelerates as premium penetration matures, IC slows as capacity/demand normalize, and MPC starts with contraction. Source-linked rationale and every annual assumption are in [house forecast](../examples/MSFT-house-forecast.json).

## DCF, claims and terminal economics

Use a **9% underwriting discount hurdle**, with 8–10% sensitivity. This is not an independently calibrated Microsoft WACC. Each annual FCFF discounts at its end-year maturity; terminal value discounts at year 10. No current-date stub is claimed.

Terminal FY2037 revenue grows 3%; EBIT margin normalizes to 44%, tax stays 20%, and ROIC is assumed 15%. **Terminal FCFF = terminal NOPAT × (1 − g/ROIC)**. Reinvestment therefore equals 20% of terminal NOPAT. Terminal capex is D&A + reinvestment − ΔNWC, giving capex/D&A of ${fixed(base.terminal.capexDa)}×. Positive terminal growth is funded by reinvestment; capex is not forced to equal D&A.

${table(['Bridge','Amount'],[
 ['PV explicit ten-year FCFF ($bn)',bn(base.pvF)],['PV terminal ($bn)',bn(base.pvTv)],['Enterprise value ($bn)',bn(base.ev)],
 ['Financial debt + finance leases ($bn)',bn(actual.currentFinancialDebt+actual.longTermFinancialDebt+actual.financeLeaseDebt)],['Cash + short-term investments ($bn)',bn(actual.cash+actual.shortTermInvestments)],['Net modeled claims ($bn)',bn(base.claims)],['Common equity ($bn)',bn(base.equity)],['Diluted-share proxy (million)',fixed(actual.annualWeightedDilutedShares)],['Model value / share', '$'+fixed(base.price)],['PV terminal / EV',pct(base.tvShare)],['TV / FY2036 EBITDA estimate',fixed(base.impliedExitMultiple)+'×']
 ])}

Debt and liquid-asset figures: [issuer balance sheet](${release}). The $66.594bn finance-lease liability was observed in the indexed [SEC FY2026 10-K Note 13](${sec}); the full SEC page could not be opened in this run, so this evidence is explicitly weaker than the opened issuer statements. Confirm the full note independently. Deducting this lease claim reduces value by **$${fixed(actual.financeLeaseDebt/actual.annualWeightedDilutedShares)} per share** versus omitting it. Reported annual weighted diluted shares are a proxy; build an actual treasury-method capitalization schedule before reliance. Equity/other investments of $${bn(actual.equityAndOtherInvestmentsExcluded)}bn are excluded, giving no credit to investment optionality. Unknown preferred/minority/pension/tax claims remain open, not verified zeros.

Base terminal concentration is ${pct(base.tvShare)}, just below the project's 65% screen. This is still a majority of value and passing that arbitrary screen does not validate the forecast. A longer explicit horizon reduces dependence on an immediate perpetual normalization but requires ten years of explicit assumptions. Terminal FCFF is $${bn(base.terminal.fcff)}bn versus final explicit FCFF of $${bn(base.rows.at(-1).fcff)}bn: the ROIC-consistent reinvestment reset removes the unusually low final-year capex ratio rather than perpetuating it. The implied EBITDA multiple is a sanity-check output, **not** an approved peer exit multiple; no compatible sourced peer set is available in this memo.

## Scenarios, sensitivity and price discipline

${table(['Case','Model value / share','TV / EV','Mechanism'],[
 ['Downside','$'+fixed(downside.price),pct(downside.tvShare),'Growth -5pp; margins -4pp; capex +3pp; 10% hurdle; terminal g2.5%, ROIC10%, margin38%'],
 ['Base','$'+fixed(base.price),pct(base.tvShare),'Disclosed segment builds; 9% hurdle; g3%, ROIC15%, terminal margin44%'],
 ['Upside','$'+fixed(upside.price),pct(upside.tvShare),'Growth +3pp; margin +1pp; capex -3pp; 8% hurdle; g3.5%, ROIC20%, margin46%']
 ])}

No case probabilities are invented and no probability-weighted investment return is presented. At the conditional entry ceiling, the downside represents **${pct(downside.price/entry-1)}** model-value change. This is loss severity under assumptions, not a forecast trading loss or probability.

${table(['Discount hurdle / terminal growth','2.5%','3.0%','3.5%'],sensitivity.map(s=>[pct(s.wacc),...s.values.map(v=>'$'+fixed(v))]))}

At 9% hurdle and 3% terminal growth, ROIC 10% / 15% / 20% produces modeled values of ${roicSensitivity.map(r=>'$'+fixed(r.price)).join(' / ')}. Holding capex 5pp higher in FY2032–FY2036 lowers base value to $${fixed(slowerRecovery.price)}, a **${pct(slowerRecovery.price/base.price-1)}** change. This isolates the cash-recovery thesis rather than presenting a rate-only wiggle grid.

The entry rule is **P ≤ 0.80 × base modeled value**, conditional on the operating thesis and evidence checks. It is a 20% error buffer, not an expected 20% return. No annualized stock return can be computed without an actual entry quote, a realization horizon and distributions. Rebase the threshold before market use. Above the rebased threshold: pass on initiation; below it: investigate, do not automatically buy.

## What proves or kills the thesis

${table(['Observable test','House condition','Disconfirming evidence / action','Time to truth'],[
 ['Intelligent Cloud growth','FY2027 30% with sustained conversion','Two consecutive quarters below 25%: rebuild growth/lease commitments; do not increase exposure','FY2027 reported quarters'],
 ['Consolidated EBIT margin','FY2027 '+pct(base.rows[0].margin),'More than 2pp below FY2026 for two quarters: downgrade margin recovery assumption','FY2027 reported quarters'],
 ['Economic capacity spending','Capex/revenue is at or below 34% by FY2029','Above 40% in FY2029 without faster growth: use delayed-recovery sensitivity, lower ceiling','Annual filings plus lease notes'],
 ['Cash and customer collection','Growth converts to positive cash after cash PP&E','Negative trailing CFO less cash PP&E despite double-digit revenue: freeze initiation and reconcile WC/taxes/leases','Every quarter; use matched trailing periods'],
 ['Terminal capital efficiency','15% normalized ROIC supports 3% growth','Evidence only supports ≤10% incremental ROIC: lower terminal FCFF, not a higher arbitrary exit multiple','Capacity-cohort disclosure / annual review']
 ])}

These thresholds are house decision rules, not observed management promises. The downside mechanism is capacity built ahead of monetization, utilization/rent and depreciation pressures weakening margin, and persistent reinvestment suppressing cash conversion. Contracted demand may support volume while leaving price and return on capital uncertain. Diversified software revenue is a mitigant, not proof that cloud investment returns are adequate.

## Catalysts, implementation and outstanding diligence

The next evidence window is the FY2027 Q1 result and full-year cash/lease disclosures. No earnings date is asserted until the issuer calendar confirms it. Monitor reported IC growth, cloud gross margin, capex including lease additions, operating rents, CFO and cash PP&E; distinguish an accounting-classification change from a change in economic spending. Refresh at each result, re-underwrite on the falsifiers above, and preserve the prior model state.

This is absolute company-underwriting work without a benchmark-relative portfolio allocation. It has no liquidity/positioning or risk-budget assessment and supplies no position size. Real investment use requires: a timestamped quote; dated consensus with fiscal definitions; full 10-K lease/debt/tax notes; point-in-time dilution and restricted cash; reconciled future lease commitments; cloud capacity/utilization economics; an approved peer set; and an independent human who recomputes the exact state. Customer concentration and contract profitability remain open. Operating estimates cannot be certified by filled source fields.

The completed conclusion is to **wait for a price that protects against the cash-recovery uncertainty**. Current-price attractiveness remains unassessed. Independent review: **NOT PERFORMED**. IRM release: **NO RATING**. This memo leaves the previously withdrawn company dossiers withdrawn.

## Reproducibility and source limits

Run \`node scripts/worked-msft-issuer.cjs\`. [Evidence extraction](../examples/MSFT-issuer-evidence.json), [forward assumptions](../examples/MSFT-house-forecast.json) and [complete schedules/checks](MSFT-ISSUER-MODEL.json) retain the source URLs, dates, definitions and input hashes. The generator checks actual segment totals, balance identity, the equity bridge and FCFF arithmetic. These are implementation checks, not an independent spreadsheet replication or human approval. Local hashes identify the extraction and generator; they do not authenticate the original document or prove immutability. Full raw-page archival failed in the direct shell request and is not claimed.
`;
writeReport('MSFT-ISSUER-MEMO.md',md);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inline=s=>esc(s).replace(/\[([^\]]+)\]\(([^)]+)\)/g,(_,l,u)=>'<a href="'+u+'">'+l+'</a>').replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>').replace(/`([^`]+)`/g,'<code>$1</code>');
const lines=md.split('\n'),parts=[];
for(let i=0;i<lines.length;i++){
 const line=lines[i];if(!line.trim())continue;
 if(line.startsWith('|')){const block=[];while(i<lines.length&&lines[i].startsWith('|'))block.push(lines[i++]);i--;const cells=l=>l.split('|').slice(1,-1).map(c=>c.trim());parts.push('<div class="table-wrap"><table><thead><tr>'+cells(block[0]).map(c=>'<th>'+inline(c)+'</th>').join('')+'</tr></thead><tbody>'+block.slice(2).map(l=>'<tr>'+cells(l).map(c=>'<td>'+inline(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>');continue;}
 if(line.startsWith('# '))parts.push('<header><p class="eyebrow">VANTAGE / REAL ISSUER UNDERWRITING</p><h1>'+inline(line.slice(2))+'</h1></header>');else if(line.startsWith('## '))parts.push('<h2>'+inline(line.slice(3))+'</h2>');else parts.push('<p>'+inline(line)+'</p>');
}
const html='<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Microsoft — conditional issuer underwriting</title><style>body{margin:0;background:#f3f4f1;color:#17251e;font:16px/1.65 Segoe UI,Arial,sans-serif}main{max-width:1100px;margin:auto;padding:48px 40px 80px;background:white}header{border-bottom:3px solid #196246;padding-bottom:28px}.eyebrow{font-size:12px;letter-spacing:.12em;color:#196246}h1{max-width:900px;font-size:40px;line-height:1.13;letter-spacing:-.025em}h2{font-size:24px;margin:48px 0 16px;border-top:1px solid #d7dfd9;padding-top:24px}p{max-width:95ch}a{color:#176246;overflow-wrap:anywhere}code{font-size:14px}table{border-collapse:collapse;width:100%;font:13px/1.55 Consolas,monospace}th,td{padding:12px 10px;text-align:right;border-bottom:1px solid #dce3dd;vertical-align:top;min-width:80px}th:first-child,td:first-child{text-align:left}th{background:#e9f0eb;font-family:Segoe UI,Arial,sans-serif;text-align:left}.table-wrap{overflow:auto;margin:24px 0}main>p:first-of-type{font-size:18px;border-left:3px solid #196246;padding:20px;background:#edf3ee}@media(max-width:700px){main{padding:24px 16px 48px}h1{font-size:30px}h2{font-size:22px}th,td{min-width:65px;font-size:12px;padding:10px 8px}p{overflow-wrap:anywhere}}@media print{body{background:white}main{padding:0;max-width:none}h1{font-size:28px}h2{break-after:avoid}.table-wrap{overflow:visible}table{font-size:10px}th,td{min-width:0;padding:6px}a{color:#17251e}}</style><main>'+parts.join('\n')+'</main></html>';
writeReport('MSFT-ISSUER-MEMO.html',html);
console.log(JSON.stringify({base:base.price,downside:downside.price,upside:upside.price,entryCeiling:entry,tvShare:base.tvShare,checks},null,2));
