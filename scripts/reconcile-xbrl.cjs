#!/usr/bin/env node
// Finite, exact-period annual provider values against original as-filed 10-K facts.
const fs=require('node:fs'),path=require('node:path'),root=path.join(__dirname,'..');
const COMPANIES=[{ticker:'MSFT',cik:'0000789019',name:'Microsoft Corporation'},{ticker:'AAPL',cik:'0000320193',name:'Apple Inc.'},{ticker:'NVDA',cik:'0001045810',name:'NVIDIA Corporation'}];
const LINES=[
 {label:'Revenue',stmt:'is',tags:['RevenueFromContractWithCustomerExcludingAssessedTax','Revenues','RevenueFromContractWithCustomerIncludingAssessedTax'],fmp:'revenue'},
 {label:'Net income',stmt:'is',tags:['NetIncomeLoss'],fmp:'netIncome'},
 {label:'Total assets',stmt:'bs',tags:['Assets'],fmp:'totalAssets'},
 {label:'Total liabilities',stmt:'bs',tags:['Liabilities'],fmp:'totalLiabilities'},
 {label:'Stockholders equity',stmt:'bs',tags:['StockholdersEquity'],fmp:'totalStockholdersEquity'},
 {label:'Gross profit',stmt:'is',tags:['GrossProfit'],fmp:'grossProfit'},
 {label:'Operating income',stmt:'is',tags:['OperatingIncomeLoss'],fmp:'operatingIncome'}];
const VINTAGE='ORIGINAL_10_K_AS_FILED';
const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString().slice(0,10)===x;
const days=(start,end)=>(Date.parse(end)-Date.parse(start))/86400000+1;
const annual=(start,end)=>date(start)&&date(end)&&days(start,end)>=330&&days(start,end)<=380;
const period=r=>r?.fiscalDateEnding||r?.date||null;
const money=v=>Number.isFinite(v)?(v<0?'-$':'$')+Math.abs(v).toLocaleString('en-US',{maximumFractionDigits:0}):'UNAVAILABLE';
async function jget(url){const r=await fetch(url,{headers:{'User-Agent':'VANTAGE reconciliation research@vantage.local'}});if(!r.ok)throw Error(`HTTP ${r.status} for ${url.split('?')[0]}`);return r.json();}
function latestAnnual10K(facts,tags,{kind='duration',currency='USD'}={}){
 const observed=[];
 for(const [priority,tag] of tags.entries())for(const u of facts?.facts?.['us-gaap']?.[tag]?.units?.[currency]||[]){
  if(u.form==='10-K'&&date(u.end))observed.push({...u,tag,priority,start:u.start||null,currency,kind,vintage:VINTAGE});
 }
 const end=observed.map(u=>u.end).sort().at(-1);
 const candidates=observed.filter(u=>u.end===end&&(kind==='duration'?annual(u.start,u.end):u.start==null));
 // Later comparative/restated disclosures must not silently replace the original filing.
 // Missing current-period prerequisites cannot be concealed by an older-year fallback.
 candidates.sort((a,b)=>(date(a.filed)?a.filed:'9999-12-31').localeCompare(date(b.filed)?b.filed:'9999-12-31')||String(a.accn||'').localeCompare(String(b.accn||''))||a.priority-b.priority);
 const best=candidates[0];if(!best)return null;const {priority,...fact}=best;return fact;
}
function providerFact(pool,key,x,kind){
 if(!x||!Array.isArray(pool))return null;
 const src=pool.find(r=>period(r)===x.end);if(!src)return null;
 let start=null,durationBasis=null;
 if(kind==='duration'){
  start=src.fiscalDateStarting||src.startDate||src.dateFrom||null;
  if(start)durationBasis='provider explicit start';
  else {
   const prior=pool.filter(r=>r?.period==='FY'&&r.reportedCurrency===src.reportedCurrency&&date(period(r))&&period(r)<x.end&&annual(period(r),x.end)).sort((a,b)=>period(b).localeCompare(period(a)))[0];
   if(prior){start=new Date(Date.parse(period(prior))+86400000).toISOString().slice(0,10);durationBasis='provider previous FY end plus one day';}
  }
 }
 return {end:period(src),start,val:Number.isFinite(src[key])?src[key]:null,currency:src.reportedCurrency||null,kind:kind==='instant'?'instant':src.period==='FY'?'duration':null,durationBasis,source:'FMP',period:period(src)};
}
function compare(x,f){
 const unavailable=why=>({status:'UNAVAILABLE',why});
 if(!x)return unavailable('No finite original 10-K fact with required annual duration / instant and currency.');
 if(!f||!Number.isFinite(x.val)||!Number.isFinite(f.val))return unavailable('Finite filing and provider values required; null is never zero.');
 if(!date(x.end)||!date(f.end)||x.end!==f.end)return unavailable('Exact fiscal end does not match.');
 if(!x.currency||x.currency!==f.currency)return unavailable('Reported currencies do not match.');
 if(!['duration','instant'].includes(x.kind)||x.kind!==f.kind)return unavailable('Annual duration / instant classifications do not match.');
 if(x.kind==='duration'&&(!annual(x.start,x.end)||!annual(f.start,f.end)||x.start!==f.start))return unavailable('Exact annual start/end duration unavailable or does not match.');
 if(x.kind==='instant'&&(x.start!=null||f.start!=null))return unavailable('Balance sheet requires an instant, not a duration fact.');
 if(x.vintage!==VINTAGE||!date(x.filed)||!x.accn)return unavailable('Original as-filed 10-K vintage is not established.');
 const d=f.val-x.val,dPct=x.val?d/x.val:null,tol=Math.max(1,Math.abs(x.val)*.005);
 return {status:Math.abs(d)<=tol?'PASS':'FAIL',d,dPct,tol};
}
function reconcileFacts(co,facts,{is=[],bs=[]}={}){
 const out={co,lines:[],filingUrl:null,providerPeriod:period(is[0]),vintage:VINTAGE};
 const anchor=latestAnnual10K(facts,LINES[0].tags);out.xbrlPeriod=anchor?.end||null;
 for(const line of LINES){const kind=line.stmt==='bs'?'instant':'duration',x=latestAnnual10K(facts,line.tags,{kind}),f=providerFact(line.stmt==='bs'?bs:is,line.fmp,x,kind);const res=compare(x,f);if(!anchor||x?.end!==anchor.end||x?.accn!==anchor.accn)Object.assign(res,{status:'UNAVAILABLE',why:'Required lines must use one fiscal end and the same original 10-K accession.'});out.lines.push({label:line.label,stmt:line.stmt,key:line.fmp,required:true,xbrl:x,fmp:f,res});}
 const first=out.lines.find(l=>l.xbrl);if(first)out.filingUrl=`https://www.sec.gov/Archives/edgar/data/${parseInt(co.cik)}/${first.xbrl.accn.replace(/-/g,'')}/${first.xbrl.accn}-index.htm`;
 return out;
}
async function reconcile(co,{fetchJson=jget,apiKey=''}={}){
 const facts=await fetchJson(`https://data.sec.gov/api/xbrl/companyfacts/CIK${co.cik}.json`);let is=[],bs=[],fmpError=null;
 if(apiKey)try{is=await fetchJson(`https://financialmodelingprep.com/stable/income-statement?symbol=${co.ticker}&period=annual&limit=3&apikey=${apiKey}`);bs=await fetchJson(`https://financialmodelingprep.com/stable/balance-sheet-statement?symbol=${co.ticker}&period=annual&limit=3&apikey=${apiKey}`);}catch(e){fmpError=`Provider unavailable: ${e.message}`;}
 else fmpError='No FMP_API_KEY configured.';
 const out=reconcileFacts(co,facts,{is,bs});if(fmpError)out.fmpError=fmpError;return out;
}
function mdFor(r){
 const lines=[`# Reconciliation — ${r.co.name} (${r.co.ticker})`,'',`- Filing evidence: SEC companyfacts, CIK ${r.co.cik}${r.filingUrl?` — [filing index](${r.filingUrl})`:''}`,
 '- Vintage: ORIGINAL_10_K_AS_FILED; earliest original 10-K filing for the selected fiscal end. Later comparative/restated 10-K and amended 10-K/A facts are excluded. Provider history may be restated; a discrepancy requires review.',
 '- Annual duration: 330–380 inclusive days (52/53-week calendars supported); exact start/end must match. Provider start is explicit or derived from its previous FY end plus one day; absent evidence stays UNAVAILABLE.',
 '- PASS requires finite values, exact period, matching annual/instant basis and currency, filing accession/date. Subsequent numeric tolerance: $1 or 0.5% of filing value, whichever is greater.',
 `- Access date: ${new Date().toISOString().slice(0,10)}`,'','| Line item | Original filing | Tag · period · filed · accession | Provider | Difference | Status / reason |','|---|---:|---|---:|---:|---|'];
 for(const l of r.lines){const x=l.xbrl,f=l.fmp;lines.push(`| ${l.label} | ${x?money(x.val):'UNAVAILABLE'} | ${x?`${x.tag} · ${x.start?x.start+' to ':''}${x.end} · ${x.filed} · ${x.accn}`:'UNAVAILABLE'} | ${f?money(f.val):'UNAVAILABLE'} | ${money(l.res.d)} | **${l.res.status}**${l.res.why?' — '+l.res.why:''} |`);}
 for(const l of r.lines)if(l.fmp?.durationBasis)lines.push(`\nProvider ${l.label} duration evidence: ${l.fmp.durationBasis}.`);
 const complete=r.lines.filter(l=>l.required).every(l=>l.res.status==='PASS');lines.push('',`Verdict: ${complete?'ALL SEVEN REQUIRED LINES RECONCILED — LIMITED TO THESE LINE ITEMS AND THIS FILING VINTAGE.':'NOT COMPLETE — REQUIRED FAIL / UNAVAILABLE LINES PREVENT RECONCILIATION.'}`);if(r.fmpError)lines.push('',r.fmpError);return lines.join('\n');
}
function exitCode(results,failures=[],requested=results.length){return failures.length||!requested||results.length!==requested||results.some(r=>!r.lines.length||r.lines.some(l=>l.required&&l.res.status!=='PASS'))?1:0;}
function configuredKey(){let key=process.env.FMP_API_KEY||'';if(!key)try{key=fs.readFileSync(path.join(root,'.env'),'utf8').match(/^\s*FMP_API_KEY\s*=\s*(.*?)\s*$/m)?.[1]||'';}catch{}return key;}
async function main({tickers=process.argv.slice(2),fetchJson=jget,apiKey=configuredKey(),outputDir=path.join(root,'reports')}={}){
 const requested=(tickers.length?tickers:COMPANIES.map(c=>c.ticker)).map(t=>t.toUpperCase()),results=[],failures=[];fs.mkdirSync(outputDir,{recursive:true});
 for(const ticker of requested){const co=COMPANIES.find(c=>c.ticker===ticker);if(!co){failures.push(`${ticker}: unsupported ticker; supply a configured CIK mapping.`);continue;}try{const r=await reconcile(co,{fetchJson,apiKey});results.push(r);fs.writeFileSync(path.join(outputDir,`reconciliation-${ticker}.md`),mdFor(r)+'\n');}catch(e){failures.push(`${ticker}: ${e.message}`);}}
 const code=exitCode(results,failures,requested.length);fs.writeFileSync(path.join(outputDir,'RECONCILIATION.md'),`# Filing reconciliation summary — ${new Date().toISOString().slice(0,10)}\n\nVintage: ${VINTAGE}. Seven required line items; this does not reconcile every model input.\n\n`+results.map(r=>`- ${r.co.ticker}: ${r.lines.filter(l=>l.res.status==='PASS').length}/${r.lines.length} PASS; ${r.lines.filter(l=>l.res.status==='UNAVAILABLE').length} UNAVAILABLE; ${r.lines.filter(l=>l.res.status==='FAIL').length} FAIL.`).join('\n')+failures.map(e=>'\n- '+e).join('')+`\n\nVerdict: ${code?'NOT COMPLETE — required missing or failed evidence.':'REQUESTED COMPANIES RECONCILED FOR THE SEVEN SPECIFIED LINES.'}\n`);console.log(`Reconciliation ${code?'incomplete':'passed'}; ${results.length}/${requested.length} company reports written.`);return code;
}
module.exports={LINES,COMPANIES,VINTAGE,latestAnnual10K,providerFact,compare,reconcileFacts,reconcile,mdFor,exitCode,main};
if(require.main===module)main().then(code=>{process.exitCode=code;}).catch(e=>{console.error(e.message);process.exitCode=1;});
