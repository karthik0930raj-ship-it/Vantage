#!/usr/bin/env node
/* End-to-end reconciliation: provider data vs as-filed XBRL facts (SEC companyfacts).
   For each company, extracts the latest 10-K annual figures from SEC XBRL and compares
   them line-by-line to the provider (FMP) figures the terminal would use as inputs.
   Writes reports/reconciliation-<TICKER>.md and a reports/RECONCILIATION.md summary.
   Usage: node scripts/reconcile-xbrl.cjs [TICKER ...]   (default: MSFT AAPL NVDA)
   This compares evidence, not arithmetic: a PASS means provider and filing agree. */
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const env={};try{for(const line of fs.readFileSync(path.join(root,'.env'),'utf8').split('\n')){const m=line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/);if(m)env[m[1]]=m[2].trim();}}catch{}
const FMP=process.env.FMP_API_KEY||env.FMP_API_KEY||'';
const UA='VANTAGE research terminal reconciliation (contact: research@vantage.local)';
const COMPANIES=[
  {ticker:'MSFT',cik:'0000789019',name:'Microsoft Corporation'},
  {ticker:'AAPL',cik:'0000320193',name:'Apple Inc.'},
  {ticker:'NVDA',cik:'0001045810',name:'NVIDIA Corporation'}];
// Ordered tag candidates: first present us-gaap concept supplies the as-filed value.
// Ordered tag candidates: among the tags present, the one carrying the MOST RECENT
// 10-K fact wins — an older tag must not shadow a newer reporting convention.
const LINES=[
  {label:'Revenue',stmt:'is',tags:['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','RevenueFromContractWithCustomerIncludingAssessedTax'],fmp:'revenue'},
  {label:'Net income',stmt:'is',tags:['NetIncomeLoss'],fmp:'netIncome'},
  {label:'Total assets',stmt:'bs',tags:['Assets'],fmp:'totalAssets'},
  {label:'Total liabilities',stmt:'bs',tags:['Liabilities'],fmp:'totalLiabilities'},
  {label:'Stockholders equity',stmt:'bs',tags:['StockholdersEquity'],fmp:'totalStockholdersEquity'},
  {label:'Gross profit',stmt:'is',tags:['GrossProfit'],fmp:'grossProfit'},
  {label:'Operating income',stmt:'is',tags:['OperatingIncomeLoss'],fmp:'operatingIncome'}];
const money=v=>v==null?'—':(v<0?'-$':'$')+Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0});
async function jget(url){const r=await fetch(url,{headers:{'User-Agent':UA}});if(!r.ok)throw new Error(`HTTP ${r.status} for ${url.split('?')[0]}`);return r.json();}
function latestAnnual10K(facts,tags){
  let best=null;
  for(const tag of tags){
    const rows=facts?.facts?.['us-gaap']?.[tag]?.units?.USD||[];
    const annual=rows.filter(u=>u.form==='10-K'&&u.end); // duration facts carry start+end; balance-sheet items are instants (end only)
    if(!annual.length)continue;
    const end=annual.map(u=>u.end).sort().at(-1); // latest fiscal year end
    const cands=annual.filter(u=>u.end===end).sort((a,b)=>Date.parse(a.start||a.end)-Date.parse(b.start||b.end)); // longest duration = full FY
    const pick=cands[0];
    if(!best||end>best.end)best={tag,end:pick.end,start:pick.start||null,val:pick.val,accn:pick.accn,filed:pick.filed};
  }
  return best;
}
function compare(x,f){ // tolerance: $1 or 0.5% of the as-filed value (provider rounding)
  if(x==null)return{status:'UNAVAILABLE',why:'no as-filed 10-K fact'};
  if(f==null)return{status:'UNAVAILABLE',why:'provider did not return this line'};
  const d=f.val-x.val,dPct=x.val?d/x.val:null,tol=Math.max(1,Math.abs(x.val)*0.005);
  return{status:Math.abs(d)<=tol?'PASS':'FAIL',d,dPct,tol};
}
async function reconcile(co){
  const out={co,lines:[],filingUrl:null,providerPeriod:null,xbrlPeriod:null};
  const facts=await jget(`https://data.sec.gov/api/xbrl/companyfacts/CIK${co.cik}.json`);
  const deiShares=(()=>{const rows=facts?.facts?.dei?.EntityCommonStockSharesOutstanding?.units?.shares||[];if(!rows.length)return null;const end=rows.map(r=>r.end).sort().at(-1);const pick=rows.filter(r=>r.end===end).sort((a,b)=>Date.parse(b.filed)-Date.parse(a.filed))[0];return{tag:'dei:EntityCommonStockSharesOutstanding',end,val:pick.val,accn:pick.accn,filed:pick.filed};})();
  for(const line of LINES){
    const x=latestAnnual10K(facts,line.tags);
    out.lines.push({label:line.label,stmt:line.stmt,key:line.fmp,xbrl:x,fmp:null,res:compare(x,null)});
  }
  if(deiShares)out.lines.push({label:'Common shares outstanding (cover page)',stmt:null,key:null,xbrl:deiShares,fmp:null,res:compare(deiShares,null)}); // filing-only: no provider field
  if(FMP){
    let inc=null,bal=null;
    try{
      inc=await jget(`https://financialmodelingprep.com/stable/income-statement?symbol=${co.ticker}&limit=3&apikey=${FMP}`);
      bal=await jget(`https://financialmodelingprep.com/stable/balance-sheet-statement?symbol=${co.ticker}&limit=3&apikey=${FMP}`);
    }catch(e){out.fmpError=`Provider fetch failed (${e.message}) — filing side extracted below; provider side marked UNAVAILABLE.`;}
    if(inc&&bal){
      const fmpLatest={...(inc?.[0]||{}),...(bal?.[0]||{})};
      out.providerPeriod=fmpLatest.fiscalDateEnding||fmpLatest.date||null;
      for(const ln of out.lines){
        if(!ln.xbrl||!ln.key)continue;
        // Search the statement the line belongs to: the two statements share period dates,
        // so an unscoped find() would match the income row and read balance-sheet keys as null.
        const pool=ln.stmt==='bs'?bal:inc;
        const fmpRow=pool.find(x=>x&&(x.fiscalDateEnding===ln.xbrl.end||x.date===ln.xbrl.end));
        const src=fmpRow||pool[0];
        const val=src?src[ln.key]:null;
        ln.fmp={period:src?src.fiscalDateEnding||src.date:null,val:Number.isFinite(+val)?+val:null,source:'FMP'};
        ln.res=compare(ln.xbrl,ln.fmp&&{val:ln.fmp.val});
        if(!fmpRow&&ln.fmp.val!=null)ln.res.periodMatch=false;
      }
    }
  } else {
    out.fmpError='No FMP_API_KEY configured — filing side shown, provider side marked UNAVAILABLE.';
  }
  const first=out.lines.find(l=>l.xbrl);
  if(first)out.filingUrl=`https://www.sec.gov/Archives/edgar/data/${parseInt(co.cik)}/${first.xbrl.accn.replace(/-/g,'')}/${first.xbrl.accn}-index.htm`;
  return out;
}
function mdFor(r){
  const L=[];
  L.push(`# Reconciliation — ${r.co.name} (${r.co.ticker})`);
  L.push('');
  L.push(`- As-filed source: SEC XBRL companyfacts (CIK ${r.co.cik}), latest 10-K annual fact${r.filingUrl?` — [filing index](${r.filingUrl})`:''}`);
  L.push(`- Provider source: FMP${r.providerPeriod?` (period ${r.providerPeriod})`:''}`);
  L.push(`- Access date: ${new Date().toISOString().slice(0,10)}`);
  L.push('');
  L.push('| Line item | As-filed (XBRL) | Tag · period | Provider (FMP) | Δ | Δ% | Status |');
  L.push('|---|---|---|---|---|---|---|');
  for(const l of r.lines){
    const xb=l.xbrl?`${money(l.xbrl.val)}`:'UNAVAILABLE';
    const tag=l.xbrl?`${l.xbrl.tag} · FY end ${l.xbrl.end}`:'—';
    const fp=l.fmp?money(l.fmp.val)+(l.res.periodMatch===false?' (period mismatch — nearest)':''):'UNAVAILABLE';
    const d=l.res.d!=null?money(l.res.d):'—';
    const dP=l.res.dPct!=null?(l.res.dPct*100).toFixed(3)+'%':'—';
    L.push(`| ${l.label} | ${xb} | ${tag} | ${fp} | ${d} | ${dP} | **${l.res.status}** |`);
  }
  const fails=r.lines.filter(l=>l.res.status==='FAIL');
  L.push('');
  L.push(`Verdict: ${fails.length?'RECONCILIATION FAILURES PRESENT — DO NOT USE PROVIDER VALUES WITHOUT REVIEW':r.lines.some(l=>l.res.status==='PASS')?'ALL PROVIDER-COMPARABLE LINES RECONCILED TO THE FILING (filing-only lines marked UNAVAILABLE)':'PARTIAL: filing evidence extracted; provider side incomplete (see UNAVAILABLE rows).'}`);
  if(r.fmpError)L.push('',`_Note: ${r.fmpError}_`);
  return L.join('\n');
}
(async()=>{
  const tickers=process.argv.slice(2).length?process.argv.slice(2).map(t=>t.toUpperCase()):COMPANIES.map(c=>c.ticker);
  const dir=path.join(root,'reports');fs.mkdirSync(dir,{recursive:true});
  const summary=[],failures=[];
  for(const co of COMPANIES.filter(c=>tickers.includes(c.ticker))){
    try{
      const r=await reconcile(co);
      fs.writeFileSync(path.join(dir,`reconciliation-${co.ticker}.md`),mdFor(r)+'\n');
      const comparable=r.lines.filter(l=>l.key);
      const n={ticker:co.ticker,pass:comparable.filter(l=>l.res.status==='PASS').length,total:comparable.length,fails:r.lines.filter(l=>l.res.status==='FAIL').map(l=>l.label)};
      summary.push(n);console.log(`${co.ticker}: ${n.pass}/${n.total} lines reconciled${n.fails.length?' — FAIL: '+n.fails.join(', '):''}`);
    }catch(e){failures.push(`${co.ticker}: ${e.message}`);console.error(`${co.ticker}: RECONCILIATION UNAVAILABLE — ${e.message}`);}
  }
  const all=summary.length&&summary.every(s=>s.pass===s.total);
  fs.writeFileSync(path.join(dir,'RECONCILIATION.md'),
    `# End-to-end reconciliation summary — ${new Date().toISOString().slice(0,10)}\n\n`+
    summary.map(s=>`- **${s.ticker}**: ${s.pass}/${s.total} as-filed lines reconciled to the provider${s.fails.length?` — FAILED: ${s.fails.join(', ')}`:''}`).join('\n')+
    (failures.length?'\n\nUnavailable:\n'+failures.map(f=>`- ${f}`).join('\n'):'')+
    `\n\nVerdict: ${all&&summary.length===3?'THREE COMPANIES RECONCILED END-TO-END (filing ↔ provider)':'NOT COMPLETE — see per-company reports and failures above.'}\n`);
  console.log(`\nSummary written to reports/RECONCILIATION.md (${summary.length} company report(s)).`);
  process.exit(failures.length||summary.some(s=>s.fails.length)?1:0);
})();
