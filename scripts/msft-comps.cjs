const fs = require('node:fs')
const assert = require('node:assert/strict')
const input = require('../examples/MSFT-comps.json')
const sum = a => a.reduce((x,y)=>x+y,0)
const fmt = n => n.toFixed(2)
const pct = n => (100*n).toFixed(1)+'%'
const dollars = n => '$'+fmt(n)
const [ms, ...peers] = input.map(r => {
  assert.deepEqual([r.sales.length,r.ebit.length,r.eps.length],[8,4,4])
  assert([...r.sales,...r.ebit,...r.eps,r.close,r.shares,r.debt,r.cash].every(n=>n>0))
  const sales = sum(r.sales.slice(0,4)), vendorEbit = sum(r.ebit), eps = sum(require("../js/msft-capital.js").capital[r.ticker][6])
  const [revenue,op,liquid]=require('../reports/MSFT-filing-inputs.json')[r.ticker]
  const trailing=([year,ytd,prior])=>year+ytd-prior
  assert.equal(trailing(revenue),sales)
  assert.equal(sum(liquid),r.cash)
  const ebit=trailing(op)
  const [shares,borrow,operating,finance,other,preferred,quarterly]=require('../js/msft-capital.js').capital[r.ticker]
  const debt=borrow+finance+other
  assert.equal(debt+operating,r.debt)
  assert.equal(shares,r.shares)
  const claims=debt-r.cash+preferred
  const ev = r.close*r.shares+claims
  return {...r, debt,preferred,vendorEbit, sales, ebit, eps, claims, ev, growth:sales/sum(r.sales.slice(4))-1,
    margin:ebit/sales, EBIT:ev/ebit, Sales:ev/sales, PE:r.close/eps}
})
assert.equal(ms.ticker,'MSFT')
assert.equal(ms.close,422.29)
assert.equal(new Set(peers.map(p=>p.ticker)).size,5)
assert(!peers.some(p=>p.ticker===ms.ticker))
const methods = ['EBIT','Sales','PE']
const labels = ['EV / EBIT','EV / sales','P / E']
function multiples(key, group=peers) {
  const sorted = group.map(p=>p[key]).sort((a,b)=>a-b)
  return [.25,.5,.75].map(q=>{
    const i=q*(sorted.length-1), a=Math.floor(i)
    return sorted[a]+(i-a)*(sorted[Math.ceil(i)]-sorted[a])
  })
}
function price(key,m) {
  return key==='PE' ? m*ms.eps : (m*(key==='Sales'?ms.sales:ms.ebit)-ms.claims)/ms.shares
}
for(const k of methods) assert(Math.abs(price(k,ms[k])-ms.close)<1e-8)
const ranges = methods.map(k=>multiples(k).map(m=>price(k,m)))
// Saved interview workbook Base B91, B90 (= B12), B89. Fixed Excel snapshot.
ranges.unshift([321.142084926535,381.539986693423,466.077291792939])
const deals = require('./msft-deals.cjs').map(d=>{
  const sales = d.fy + (d.ytd ? d.ytd[0]-d.ytd[1] : 0)
  assert(d.end < d.date && d.date <= '2026-12-16' && sales>0 && d.ev>0)
  assert.equal(Boolean(d.ytd),Boolean(d.interim))
  return {...d,sales,Sales:d.ev/sales}
})
assert.equal(new Set(deals.map(d=>d.target)).size,5)
const dealTurns = multiples('Sales',deals)
const recent = multiples('Sales',deals.filter(d=>d.date>='2024-01-01'))[1]
const dealPrices = dealTurns.map(m=>price('Sales',m))
ranges.push(dealPrices)
const names = ['DCF',...labels,'M&A EV/sales']
const turns = [null,...methods.map(k=>multiples(k)),dealTurns]
const transactionReport = `## Precedent transactions

**The median acquisition multiple of ${fmt(dealTurns[1])}× implies ${dollars(dealPrices[1])} per Microsoft share**, ${pct(dealPrices[1]/ms.close-1)} above the close. The two 2024–25 deals alone imply ${fmt(recent)}× or ${dollars(price('Sales',recent))}. Both recent deals share a buyer, so this is a sensitivity with limited independent evidence.

| Announcement | Buyer → target | Microsoft overlap | EV ($m) | LTM end | Revenue bridge ($m) | LTM sales ($m) | EV/sales | Evidence |
|---|---|---|---:|---|---|---:|---:|---|
${deals.map(d=>[d.date,d.buyer+' → '+d.target,d.fit,d.ev,d.end,d.fy+(d.ytd?' + '+d.ytd[0]+' − '+d.ytd[1]:''),d.sales.toFixed(3),fmt(d.Sales)+'×','[EV]('+d.release+') · [FY]('+d.annual+')'+(d.interim?' · [YTD]('+d.interim+')':'')].join(' | ')).join('\n')}

**Selection.** Five strategic software acquisitions with disclosed announcement EV and reported trailing sales. The sample covers only two acquirers and includes smaller, faster-growing targets such as MuleSoft. Its ${fmt(deals[0].Sales)}× multiple falls above the upper quartile. Exclude deals disclosed only as equity value unless a reliable net debt bridge is available.

**Basis.** Add current year-to-date sales to the previous fiscal year and subtract the prior comparable period. Red Hat uses retrospective FY18 data and Tableau uses ASC 606. Some annual figures come from later proxy summaries. Announcement values are approximate and stock consideration can change before close. No adjustment for differences in lease treatment or market cycles.

**Application.** Multiply each unrounded quartile by Microsoft LTM revenue of $${ms.sales}m, deduct $${ms.claims}m net claims and divide by ${ms.shares}m common shares. The median implies $${(dealTurns[1]*ms.sales/1e6).toFixed(2)}tn EV. Control and buyer synergies may already be reflected in deal prices. Adding a premium would risk double counting. This range illustrates strategic pricing for software assets. Microsoft’s scale, hardware exposure and data-center investment limit its relevance to standalone value.

[Deal inputs](../scripts/msft-deals.cjs)`
const core = peers.filter(p=>['ORCL','CRM','ADBE'].includes(p.ticker))
fs.writeFileSync('js/msft-screen.js','// Generated by scripts/msft-comps.cjs\nexport const screen = '+JSON.stringify([ms,...peers].map(p=>[p.ticker,p.close,p.cash,p.ebit,p.sales]))+';\n')
const report = `# Microsoft | Trading comparables and precedent transactions • 16 December 2026

![Valuation football field](MSFT-football-field.svg)

| USD per share | Low | Base or median | High | Mid vs close | Multiples (25th / 50th / 75th) |
|---|---:|---:|---:|---:|---|
${ranges.map((v,i)=>'| '+names[i]+' | '+v.map(dollars).join(' | ')+' | '+pct(v[1]/ms.close-1)+' | '+(i?turns[i].map(n=>fmt(n)+'×').join(' / '):'10% / 9% / 8% WACC')+' |').join('\n')}

**Interpretation.** Microsoft earns ${pct(ms.margin)} operating margins versus a ${pct(multiples('margin')[1])} peer median, so a common sales multiple penalizes its profitability. Favor EBIT over sales for the operating comparison. P/E retains investment gains and tax effects. Do not average these signals. Removing Amazon and Alphabet changes the EBIT indication to ${dollars(price('EBIT',multiples('EBIT',core)[1]))}. With only three software names left, selection matters.



${transactionReport}

## Trailing results and market values

USD millions except price and EPS. Growth compares four quarters with the preceding four. Microsoft is excluded from all percentiles.

| Name | Through | Close | Sales | Growth | EBIT | Margin | EPS | EV | EV/EBIT | EV/Sales | P/E |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
${[ms,...peers].map(p=>[p.ticker,p.end,dollars(p.close),p.sales,pct(p.growth),p.ebit,pct(p.margin),fmt(p.eps),Math.round(p.ev),...methods.map(k=>fmt(p[k])+'×')].join(' | ')).join('\n')}

Oracle overlaps in databases and cloud infrastructure but carries substantial borrowings. Salesforce and Adobe benchmark recurring enterprise applications with less infrastructure exposure. Amazon and Alphabet compete in cloud but retail and advertising influence consolidated economics. No standalone AWS or Google Cloud multiple is observable here.

## Filing reconciliation

[SEC evidence and limitations](MSFT-AUDIT.md) · [FY, current YTD, prior YTD and liquidity inputs](MSFT-filing-inputs.json)

| Issuer | Vendor operating income | Filed operating income | Change |
|---|---:|---:|---:|
${[ms,...peers].map(p=>[p.ticker,p.vendorEbit,p.ebit,p.ebit-p.vendorEbit].join(" | ")).join("\n")}

## Audit trail

| Company | Shares (m) | Debt | Cash + ST investments | Other claims proxy | Net claims | Stock Analysis sources |
|---|---:|---:|---:|---:|---:|---|
${[ms,...peers].map(p=>{
  const url='https://stockanalysis.com/stocks/'+p.ticker.toLowerCase()+'/'
  return [p.ticker,p.shares,p.debt,p.cash,p.preferred,p.claims,'[Close]('+url+'history/) · [Income]('+url+'financials/?p=quarterly) · [Balance]('+url+'financials/balance-sheet/?p=quarterly)'].join(' | ')
}).join('\n')}

- [Frozen inputs](../examples/MSFT-comps.json) captured December 20, 2026, newest quarter first. December 16 unadjusted closes, period-end shares (Adobe uses basic quarterly average) and debt including finance leases. Operating leases are excluded because rent reduces reported EBIT. Alphabet A price proxies all classes. Other claims use reported equity less common equity where separately available, otherwise no adjustment. Debt and other claims use carrying amounts. Lease treatment may differ across issuers.
- EV = close × shares + net claims. Implied Microsoft price = (peer multiple × Microsoft trailing operating income or sales − ${ms.claims}) / ${ms.shares}. P/E uses the sum of four reported quarterly EPS figures (${dollars(ms.eps)} for Microsoft). Percentiles use inclusive linear interpolation.
- [Saved DCF](MSFT-interview.xlsx) Base B91/B90/B89 holds operating inputs constant. Its detailed claims and dilution differ from the standardized trading screen. The chart uses a fixed Excel snapshot. Refresh those cells in [the generator](../scripts/msft-comps.cjs) after scenario edits.
- Vendor data can be revised. Revenue, operating income and liquidity checked against filings. See the capital audit for the Adobe share proxy, rounded Amazon financing obligations and corrected Alphabet EPS. Rebuild from repository root with node scripts/msft-comps.cjs.
`
fs.writeFileSync('reports/MSFT-COMPS.md',report)
const max = Math.ceil(Math.max(ms.close,...ranges.flat())/100)*100
const x = v=>155+585*v/max
const label = (a,b,t,c='#dce7ee',size=15,anchor='start')=>
  `<text x="${a}" y="${b}" fill="${c}" font-size="${size}" text-anchor="${anchor}">${t}</text>`
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1020 420" font-family="Arial,sans-serif" role="img" aria-label="Microsoft DCF peer and acquisition valuation ranges in dollars per share">
<rect width="1020" height="420" rx="10" fill="#10212e"/>
${label(28,39,'Microsoft   /   Valuation per share', '#ffffff',24)}
${label(990,38,'16 DEC 2026', '#abc0ce',14,'end')}
${label(x(ms.close),76,'Close $422.29','#ffca78',15,'middle')}
${label(880,76,'Low     /     Mid     /     High','#abc0ce',14,'middle')}`
for(let v=0;v<=max;v+=100){
  svg+=`<path d="M${x(v)} 90v233" stroke="#334753"/>`+label(x(v),346,'$'+v,'#abc0ce',13,'middle')
}
ranges.forEach(([lo,mid,hi],i)=>{
  const y=111+i*48
  svg+=label(28,y+5,names[i].replace('&','&amp;'))+label(880,y+5,[lo,mid,hi].map(fmt).join('   /   '),'#edf4f7',15,'middle')+
    `<path d="M${x(lo)} ${y}H${x(hi)}" stroke="${i===4?'#c8a4f9':i?'#74afe1':'#4eccab'}" stroke-width="14"/><circle cx="${x(mid)}" cy="${y}" r="6" fill="white" stroke="#10212e" stroke-width="2"/>`
})
svg+=`<path d="M${x(ms.close)} 84v240" stroke="#ffca78" stroke-width="2" stroke-dasharray="4 4"/>`+
  label(28,389,'DCF shows 10% to 8% WACC with a 9% base. Blue marks five peers, purple five deals (25th–75th). Dots mark base or median.','#abc0ce',14)+'</svg>\n'
fs.writeFileSync('reports/MSFT-football-field.svg',svg)
