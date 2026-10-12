const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
let clock=Date.parse('2026-10-12T00:00:00Z'),upstreamFailed=false;
class ClockDate extends Date{constructor(...args){super(...(args.length?args:[clock]));}static now(){return clock;}}
const income=[{date:'2025-12-31',reportedCurrency:'USD',revenue:1000,operatingIncome:170,netIncome:100,interestExpense:30,weightedAverageShsOut:100,weightedAverageShsOutDil:102,incomeBeforeTax:120,incomeTaxExpense:0}];
const balance=[{date:'2025-12-31',totalDebt:300,cashAndCashEquivalents:100,restrictedCash:0}];
const cashflow=[{date:'2025-12-31',depreciationAndAmortization:30,capitalExpenditure:-40,netCashProvidedByOperatingActivities:130}];
const sandbox={__dirname:root,process:{env:{FMP_API_KEY:'offline-fixture',FINNHUB_API_KEY:'offline-fixture'}},console:{log(){},warn(){}},Date:ClockDate,Buffer,URL,URLSearchParams,AbortSignal,setTimeout,clearTimeout,setImmediate,
 require:name=>name==='fs'?{readFileSync(){throw Error('Credentials excluded');},existsSync:()=>false}:name==='http'?{createServer:()=>({listen(){}})}:name.startsWith('./')?require(path.join(root,name)):require(name),
 fetch:async url=>{
  const u=new URL(url);
  if(u.hostname==='finnhub.io')return{ok:true,status:200,json:async()=>u.pathname.endsWith('/quote')?{c:11}:u.pathname.endsWith('/profile2')?{name:'Offline company',shareOutstanding:.0001,currency:'USD'}:{metric:{}}};
  if(upstreamFailed)throw Error('Offline upstream failure');
  const ep=u.pathname.split('/').at(-1),data=ep==='profile'?[{symbol:'TEST',currency:'USD',price:10,sector:'Software',beta:1}]:ep==='quote'?[{price:10,sharesOutstanding:100}]:ep==='income-statement'?(u.searchParams.has('period')?[]:income):ep==='balance-sheet-statement'?balance:ep==='cash-flow-statement'?cashflow:[];
  return{ok:true,status:200,json:async()=>data};
 }};
vm.runInNewContext(fs.readFileSync(path.join(root,'server.js'),'utf8')+'\nglobalThis.api={getCompanyFromChain,PROVIDERS,companyCache,fetchFinnhubCompany};',sandbox);
const api=sandbox.api;api.PROVIDERS.forEach(p=>p.configured=()=>p.id==='fmp');
(async()=>{
 const initial=await api.getCompanyFromChain('TEST'),firstTime=initial.retrievedAt;
 assert.equal(initial.tax,0,'A reported zero tax expense is not replaced by 25%.');
 assert.equal(initial.provMap.ebitda,'CALC');
 clock+=14*86400000;upstreamFailed=true;
 const stale=await api.getCompanyFromChain('TEST');
 assert.equal(stale.stale,true);assert.equal(stale.quoteStale,true);assert.equal(stale.financialsStale,true);
 assert.equal(stale.retrievedAt,firstTime);assert.equal(stale.financialsRetrievedAt,firstTime);
 assert.equal(stale.rawRetrievals.quote.fetchedAt,firstTime);assert.equal(stale.rawRetrievals.quote.stale,true);
 assert.equal(stale.responseDeliveredAt,new ClockDate().toISOString());assert.equal(stale.staleAge,14*86400);
 assert.equal(api.PROVIDERS[0].okCount,1,'Expired cache must not record another live provider success.');
 assert.equal(api.PROVIDERS[0].lastSuccess,firstTime);
 const record=require('../lib/observation-recorder.cjs').createObservationRecorder(root,()=>{throw Error('Stale response must not be archived as fresh');});
 assert.equal(record(stale).status,'NOT_CAPTURED');
 api.PROVIDERS.forEach(p=>p.configured=()=>p.id==='finnhub');
 const fallback=await api.getCompanyFromChain('TEST');
 assert.equal(fallback.source,'finnhub');assert.equal(fallback.quoteRetrievedAt,new ClockDate().toISOString());
 assert.equal(fallback.financialsRetrievedAt,firstTime);assert.equal(fallback.stale,true);
 assert.equal(fallback.sources.financials,'fmp');assert.equal(fallback.provMap.ebitda,'CALC');
 assert.equal(fallback.beta,null);assert.equal(fallback.provMap.beta,'UNAVAILABLE');
 assert.equal(api.PROVIDERS[1].okCount,0,'A fresh fallback quote cannot certify expired financial evidence.');
 // A fallback quote with still-valid financial evidence preserves its original vintage.
 clock=Date.parse(firstTime)+3*3600000;
 const freshFallback=await api.getCompanyFromChain('TEST');
 assert.equal(freshFallback.stale,false);assert.equal(freshFallback.financialsRetrievedAt,firstTime);
 assert.equal(freshFallback.retrievedAt,new ClockDate().toISOString());
 let captures=0,stored=null;
 const sourceRecorder=require('../lib/observation-recorder.cjs').createObservationRecorder(root,(_root,payload)=>{captures++;stored=payload;return{sha256:'offline-capture-'+captures,capturedAt:new ClockDate().toISOString()};});
 const firstCapture=sourceRecorder(freshFallback);
 const anotherDelivery={...freshFallback,responseDeliveredAt:new ClockDate(clock+1000).toISOString(),rawRetrievals:Object.fromEntries(Object.entries(freshFallback.rawRetrievals).map(([k,e])=>[k,e?{...e,cacheAgeMs:99999}:e]))};
 assert.equal(sourceRecorder(anotherDelivery),firstCapture);assert.equal(captures,1,'Repeated delivery of identical source evidence is deduplicated.');
 assert.equal(stored.company.responseDeliveredAt,freshFallback.responseDeliveredAt,'Snapshot retains full original delivery metadata.');
 sourceRecorder({...freshFallback,financialsRetrievedAt:new ClockDate(clock).toISOString()});assert.equal(captures,2,'A new financial source vintage must remain a new observation.');
 let requests=0,invalidations=0;
 const browser={window:{__providers:[{configured:true}]},location:{protocol:'http:'},console,Date:ClockDate,UNIVERSE:{},S:{dcf:{},scen:{},irm:{},mc:{}},genCo:()=>null,byTicker:()=>null,toastMsg(){},settingsHTML(){},render(){},invalidateModel(){invalidations++;},fetch:async()=>({ok:true,json:async()=>{requests++;return{ticker:'TEST',prov:'LIVE',retrievedAt:new ClockDate().toISOString()};}})};
 const loader=fs.readFileSync(path.join(root,'js/loader.js'),'utf8').replace(/^import .*;\r?$/gm,'').replace(/export /g,'');
 vm.runInNewContext(loader+'\nglobalThis.company=fetchCompanyData;',browser);
 await browser.company('TEST');await browser.company('TEST');assert.equal(requests,1);
 clock+=61000;await browser.company('TEST');assert.equal(requests,2,'Expired client quote must be fetched again.');assert.equal(invalidations,2);
 console.log('PASS cache freshness: original source timestamps, stale propagation, inherited provenance, missing beta, snapshot exclusion/deduplication and client expiry.');
})().catch(e=>{console.error(e);process.exitCode=1;});
