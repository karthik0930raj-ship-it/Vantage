import { netClaims } from './engines.js';
export function consensusEvidence(co,raw,dossier){
  const supplied=dossier?.consensus;
  if(supplied&&dossier.sources?.some(s=>s.id===supplied.sourceId))return supplied;
  const confirmation=dossier?.consensusCurrency;
  if(raw&&!raw.currency&&confirmation?.value===co.cur&&confirmation.asOf===raw.lastUpdated?.slice(0,10)&&dossier.sources?.some(s=>s.id===confirmation.sourceId))return {...raw,currency:confirmation.value};
  return raw;
}
export function forwardMultiples(co,est,asOf=new Date().toISOString()){
  const unavailable=reason=>({reason,ntm:null,years:[]});
  const now=Date.parse(asOf),stamp=Date.parse(est?.lastUpdated),quote=Date.parse(co.retrievedAt);
  if(co.prov!=='LIVE'||co.stale||!Number.isFinite(now)||!Number.isFinite(quote)||quote>now||now-quote>7*86400000)return unavailable('Fresh, dated reported market data required (maximum seven days).');
  if(!est||est.error||est.stale||est.ticker!==co.ticker||!Number.isFinite(stamp)||stamp>now||now-stamp>7*86400000)return unavailable('Fresh, dated issuer consensus required (maximum seven days).');
  if(!est.currency||est.currency!==co.cur)return unavailable('Estimate currency is unverified or differs from the valuation currency.');
  const claims=netClaims(co);if(claims==null||!(co.price>0)||!(co.shares>0))return unavailable('Market capitalization and complete net claims required.');
  const ev=co.price*co.shares+claims,bank=/bank|financial|insurance/i.test(co.sector||'');
  const mult=m=>({evRevenue:!bank&&m.revenue>0?ev/m.revenue:null,evEbitda:!bank&&m.ebitda>0?ev/m.ebitda:null,pe:m.eps>0?co.price/m.eps:null});
  if(!Array.isArray(est.years))return unavailable('Consensus years must be an array of dated estimates.');
  const years=est.years.filter(y=>typeof y?.date==='string'&&Number.isFinite(Date.parse(y.date))&&Date.parse(y.date)>now).sort((a,b)=>a.date.localeCompare(b.date)).map(y=>{const m=Object.fromEntries(['revenue','ebitda','eps'].map(k=>[k,Number.isFinite(y[k]?.avg)?y[k].avg:null]));return{date:y.date,...m,...mult(m)};});
  const [a,b]=years,span=a&&b?(Date.parse(b.date)-Date.parse(a.date))/86400000:0,days=a?(Date.parse(a.date)-now)/86400000:0;
  if(span<330||span>400||days<=0||days>span)return{years,ntm:null,reason:'Two adjacent annual estimate periods required for calendarized NTM.'};
  const weight=days/span,m=Object.fromEntries(['revenue','ebitda','eps'].map(k=>[k,Number.isFinite(a[k])&&Number.isFinite(b[k])?a[k]*weight+b[k]*(1-weight):null]));
  return {years,ntm:{...m,...mult(m),weight,periods:[a.date,b.date]},reason:'NTM calendarized from annual consensus; assumes uniform within-year seasonality. Use quarterly consensus for seasonal businesses.'};
}

// Revenue-mix overlap: 100 × sum(min(subject share, peer share)) in one documented taxonomy.
// Deliberately no size proxy or unsourced growth/margin weighting disguised as approval.
export function businessComparability(a,b){
  const valid=x=>x&&x.taxonomy&&x.sourceId&&Number.isFinite(Date.parse(x.asOf))&&Array.isArray(x.segments)&&x.segments.length&&new Set(x.segments.map(s=>s?.name)).size===x.segments.length&&x.segments.every(s=>s?.name&&Number.isFinite(s.share)&&s.share>=0&&s.share<=1)&&Math.abs(x.segments.reduce((n,s)=>n+s.share,0)-1)<1e-6;
  if(!valid(a)||!valid(b)||a.taxonomy!==b.taxonomy||Math.abs(Date.parse(a.asOf)-Date.parse(b.asOf))>100*86400000)return null;
  return 100*a.segments.reduce((n,s)=>n+Math.min(s.share,b.segments.find(p=>p.name===s.name)?.share||0),0);
}
