const fs=require('node:fs'),path=require('node:path');
const {saveSnapshot,hash}=require('../lib/research-snapshot.cjs');
const root=path.resolve(__dirname,'..');
(async()=>{
 const files=['examples/case-MSFT.json','examples/case-NVDA.json','js/engines.js','js/irm.js','js/state.js','js/analysis.js','js/underwriting.js','js/research.js','js/capital-structure.js','js/operating-build.js','examples/MSFT-operating-drivers.json','reports/MSFT-REVIEW-PACKET.json','docs/OUTCOME-STUDY-PROTOCOL.md','js/forward-comps.js','js/transaction-analysis.js','js/sponsor-capital.js','lib/observation-recorder.cjs','lib/validation-readiness.cjs','scripts/validate-irm.cjs','examples/quarterly-dossier.json','examples/transaction-workbenches.json','docs/MAJOR-REVIEW-FIXES.md'];
 const artifacts=files.map(file=>{const bytes=fs.readFileSync(path.join(root,file));return{path:file,sha256:hash(bytes),content:bytes.toString('utf8')};});
 const live=process.argv.includes('--live'),tickers=['MSFT','AAPL','NVDA','GOOGL','META','AMD','INTC'];
 const base=process.env.VANTAGE_SNAPSHOT_URL||'http://localhost:3126';
 const observations=live?await Promise.all(tickers.map(async ticker=>{
   const requestedAt=new Date().toISOString();
   try{const response=await fetch(`${base}/api/company/${ticker}`,{signal:AbortSignal.timeout(20000)});
     if(!response.ok)return{ticker,requestedAt,status:'UNAVAILABLE',httpStatus:response.status};
     const data=await response.json();
     if(data.prov!=='LIVE'||data.stale||!data.retrievedAt)return{ticker,requestedAt,status:'INELIGIBLE_PROVIDER_RESPONSE',data};
     return{ticker,requestedAt,receivedAt:new Date().toISOString(),status:'CAPTURED_PROVIDER_RESPONSE',data,eligibility:'PENDING — verify quote timestamps, filing availability, corporate actions and cache lineage'};
   }catch(e){return{ticker,requestedAt,status:'UNAVAILABLE',reason:e.name==='TimeoutError'?'TIMEOUT':'PROVIDER_REQUEST_FAILED'};}
 })):[];
 const saved=saveSnapshot(root,{basis:live?'ARTIFACT_ARCHIVE_WITH_PROVIDER_ATTEMPTS':'EXISTING_ARTIFACT_ARCHIVE',cohort:tickers,observations,artifacts,limitations:['Captured now; prior artifact dates are not point-in-time observation dates.','Provider responses require timestamp and publication-availability review before outcome-study admission.','Missing/delisted/failed observations are retained. No retrospective replacement.','No outcome labels or validation conclusions exist yet.']});
 console.log(JSON.stringify({snapshot:saved.file,sha256:saved.sha256,capturedProviderResponses:observations.filter(x=>x.status==='CAPTURED_PROVIDER_RESPONSE').length,failedOrIneligible:observations.filter(x=>x.status!=='CAPTURED_PROVIDER_RESPONSE').length,eligibleForOutcomeStudy:false}));
})().catch(e=>{console.error(e.message);process.exitCode=1});
