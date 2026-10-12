// Provider-independent financial-period and missing-data controls.
const number = v => v === null || v === undefined || v === '' || v === 'None' ? null : Number.isFinite(Number(v)) ? Number(v) : null;
const period = r => r?.date || r?.fiscalDateEnding || null;
const fields = ['revenue','ebitda','da','ebit','interest','netIncome','capex','cash','debt','assets','liab','equity','cfo','shortDebt','longDebt','restrictedCash','unrestrictedCash'];
function missingYear(){return Object.fromEntries([['date',null],['prov','UNAVAILABLE'],...fields.map(k=>[k,null])]);}
function padHistory(hist){const rows=hist.slice(-5);while(rows.length<5)rows.unshift(missingYear());return rows;}
function matchPeriod(rows, reference){const date=period(reference);return date?rows.find(r=>period(r)===date)||{}:{};}
function trailingFour(rows, currency){
  const sorted=(Array.isArray(rows)?rows:[]).filter(r=>period(r)).sort((a,b)=>period(b).localeCompare(period(a))).slice(0,4);
  if(sorted.length!==4||new Set(sorted.map(period)).size!==4)return null;
  if(sorted.some(r=>r.reportedCurrency&&currency&&r.reportedCurrency!==currency))return null;
  if(sorted.some((r,i)=>i>0&&((Date.parse(period(sorted[i-1]))-Date.parse(period(r)))/86400000<60||(Date.parse(period(sorted[i-1]))-Date.parse(period(r)))/86400000>120)))return null;
  const sumField=key=>{const vs=sorted.map(r=>number(r[key]));return vs.every(v=>v!==null)?vs.reduce((a,b)=>a+b,0):null;};
  const ebitdas=sorted.map(r=>number(r.ebitda)??(number(r.operatingIncome)!==null&&number(r.depreciationAndAmortization)!==null?number(r.operatingIncome)+number(r.depreciationAndAmortization):null));
  return {revenue:sumField('revenue'),ebitda:ebitdas.every(v=>v!==null)?ebitdas.reduce((a,b)=>a+b,0):null,netIncome:sumField('netIncome'),interest:sumField('interestExpense'),basis:'LTM',asOf:period(sorted[0]),periods:sorted.map(period),currency};
}
function stampCompany(data, now=new Date().toISOString()){
  data.hist=padHistory(Array.isArray(data.hist)?data.hist:[]);
  const latest=data.hist[4];
  // Delivery time is not the time at which the provider supplied the quote.
  data.responseDeliveredAt=now;
  data.retrievedAt=data.quoteRetrievedAt||data.retrievedAt||now;
  data.financialsAsOf=latest.date||null;
  data.dataIssues=[];
  if(!data.ltm?.basis)data.ltm={revenue:latest.revenue,ebitda:latest.ebitda,netIncome:latest.netIncome,basis:'FY',asOf:latest.date||null};
  if(data.ltm.basis!=='LTM')data.dataIssues.push('Trailing four quarters unavailable; reference financials use the latest annual period.');
  if(data.hist.some(h=>h.prov==='UNAVAILABLE'))data.dataIssues.push('Historical periods are missing; no values have been synthesized.');
  if(!latest.date)data.dataIssues.push('Financial statement period unavailable.');
  if(latest.currency&&data.cur&&latest.currency!==data.cur){data.currencyMismatch=true;data.dataIssues.push('Statement currency differs from valuation currency; a reviewed FX bridge is required.');}
  if(data.sharesDil==null)data.dataIssues.push('Fully diluted shares unavailable.');
  data.provMap={...data.provMap};
  for(const field of fields)if(!Number.isFinite(latest[field]))data.provMap[field]='UNAVAILABLE';
  for(const field of ['price','shares','sharesDil','debt','cash','beta','hi52','lo52','tax','daPct','capexPct'])if(!Number.isFinite(data[field]))data.provMap[field]='UNAVAILABLE';
  if(!Number.isFinite(latest.revenue)){data.debt=null;data.cash=null;data.unrestrictedCash=null;data.dataIssues.push('Quote-only response: financial valuation is unavailable.');}
  return data;
}
function peerCandidateIssues(subject,income,balance,profile){
  const issues=[];
  const sd=Date.parse(subject?.date),pd=Date.parse(income?.date);
  if(!Number.isFinite(sd)||!Number.isFinite(pd)||Math.abs(sd-pd)>100*86400000)issues.push('Annual periods missing or more than 100 days apart; calendarization required.');
  if(!income?.date||balance?.date!==income.date)issues.push('Peer income and balance-sheet dates do not align.');
  if(!income?.reportedCurrency||balance?.reportedCurrency!==income.reportedCurrency||profile?.currency!==income.reportedCurrency)issues.push('Quote and statement currencies missing or inconsistent; FX bridge required.');
  return issues;
}
module.exports={number,period,missingYear,padHistory,matchPeriod,trailingFour,stampCompany,peerCandidateIssues};
