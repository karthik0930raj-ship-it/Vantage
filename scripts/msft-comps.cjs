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
  const sales = sum(r.sales.slice(0,4)), ebit = sum(r.ebit), eps = sum(r.eps)
  const claims = r.debt-r.cash+(r.common===null ? 0 : r.equity-r.common)
  const ev = r.close*r.shares+claims
  return {...r, sales, ebit, eps, claims, ev, growth:sales/sum(r.sales.slice(4))-1,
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
const names = ['DCF',...labels]
const core = peers.filter(p=>['ORCL','CRM','ADBE'].includes(p.ticker))
const report = `# Microsoft | Trading comparables • 16 December 2026

![Valuation football field](MSFT-football-field.svg)

| USD per share | Low | Base or median | High | Mid vs close | Peer multiples (25th / 50th / 75th) |
|---|---:|---:|---:|---:|---|
${ranges.map((v,i)=>'| '+names[i]+' | '+v.map(dollars).join(' | ')+' | '+pct(v[1]/ms.close-1)+' | '+(i?multiples(methods[i-1]).map(n=>fmt(n)+'×').join(' / '):'10% / 9% / 8% WACC')+' |').join('\n')}

**Interpretation.** Microsoft earns ${pct(ms.margin)} operating margins versus a ${pct(multiples('margin')[1])} peer median, so a common sales multiple penalizes its profitability. Favor EBIT over sales for the operating comparison. P/E retains investment gains and tax effects. Do not average these signals. Removing Amazon and Alphabet changes the EBIT indication to ${dollars(price('EBIT',multiples('EBIT',core)[1]))}. With only three software names left, selection matters.

## Trailing results and market values

USD millions except price and EPS. Growth compares four quarters with the preceding four. Microsoft is excluded from all percentiles.

| Name | Through | Close | Sales | Growth | EBIT | Margin | EPS | EV | EV/EBIT | EV/Sales | P/E |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
${[ms,...peers].map(p=>[p.ticker,p.end,dollars(p.close),p.sales,pct(p.growth),p.ebit,pct(p.margin),fmt(p.eps),Math.round(p.ev),...methods.map(k=>fmt(p[k])+'×')].join(' | ')).join('\n')}

Oracle overlaps in databases and cloud infrastructure but carries substantial borrowings. Salesforce and Adobe benchmark recurring enterprise applications with less infrastructure exposure. Amazon and Alphabet compete in cloud but retail and advertising influence consolidated economics. No standalone AWS or Google Cloud multiple is observable here.

## Audit trail

| Company | Shares (m) | Debt | Cash + ST investments | Other claims proxy | Net claims | Stock Analysis sources |
|---|---:|---:|---:|---:|---:|---|
${[ms,...peers].map(p=>{
  const url='https://stockanalysis.com/stocks/'+p.ticker.toLowerCase()+'/'
  return [p.ticker,p.shares,p.debt,p.cash,p.common===null?'—':p.equity-p.common,p.claims,'[Close]('+url+'history/) · [Income]('+url+'financials/?p=quarterly) · [Balance]('+url+'financials/balance-sheet/?p=quarterly)'].join(' | ')
}).join('\n')}

- [Frozen inputs](../examples/MSFT-comps.json) captured December 20, 2026, newest quarter first. December 16 unadjusted closes, latest quarter-end common shares and vendor total debt including leases. Alphabet A price proxies all classes. Other claims use reported equity less common equity where separately available, otherwise no adjustment. Debt and other claims use carrying amounts. Lease treatment may differ across issuers.
- EV = close × shares + net claims. Implied Microsoft price = (peer multiple × Microsoft trailing operating income or sales − ${ms.claims}) / ${ms.shares}. P/E uses the sum of four reported quarterly EPS figures (${dollars(ms.eps)} for Microsoft). Percentiles use inclusive linear interpolation.
- [Saved DCF](MSFT-interview.xlsx) Base B91/B90/B89 holds operating inputs constant. Its detailed claims and dilution differ from the standardized trading screen. The chart uses a fixed Excel snapshot. Refresh those cells in [the generator](../scripts/msft-comps.cjs) after scenario edits.
- Vendor data can be revised. No point-in-time archive, full filing tie-out, nonrecurring adjustments or independent review. Rebuild from repository root with node scripts/msft-comps.cjs.
`
fs.writeFileSync('reports/MSFT-COMPS.md',report)
const max = Math.ceil(Math.max(ms.close,...ranges.flat())/100)*100
const x = v=>155+585*v/max
const label = (a,b,t,c='#dce7ee',size=15,anchor='start')=>
  `<text x="${a}" y="${b}" fill="${c}" font-size="${size}" text-anchor="${anchor}">${t}</text>`
let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1020 365" font-family="Arial,sans-serif" role="img" aria-label="Microsoft DCF and peer valuation ranges in dollars per share">
<rect width="1020" height="365" rx="10" fill="#10212e"/>
${label(28,39,'Microsoft   /   Valuation per share', '#ffffff',24)}
${label(990,38,'16 DEC 2026', '#abc0ce',14,'end')}
${label(x(ms.close),76,'Close $422.29','#ffca78',15,'middle')}
${label(880,76,'Low     /     Mid     /     High','#abc0ce',14,'middle')}`
for(let v=0;v<=max;v+=100){
  svg+=`<path d="M${x(v)} 90v185" stroke="#334753"/>`+label(x(v),298,'$'+v,'#abc0ce',13,'middle')
}
ranges.forEach(([lo,mid,hi],i)=>{
  const y=111+i*48
  svg+=label(28,y+5,names[i])+label(880,y+5,[lo,mid,hi].map(fmt).join('   /   '),'#edf4f7',15,'middle')+
    `<path d="M${x(lo)} ${y}H${x(hi)}" stroke="${i?'#74afe1':'#4eccab'}" stroke-width="14"/><circle cx="${x(mid)}" cy="${y}" r="6" fill="white" stroke="#10212e" stroke-width="2"/>`
})
svg+=`<path d="M${x(ms.close)} 84v192" stroke="#ffca78" stroke-width="2" stroke-dasharray="4 4"/>`+
  label(28,340,'DCF shows 10% to 8% WACC with a 9% base. Peer bars show the middle 50% of five companies. Dots mark base or median.','#abc0ce',14)+'</svg>\n'
fs.writeFileSync('reports/MSFT-football-field.svg',svg)
