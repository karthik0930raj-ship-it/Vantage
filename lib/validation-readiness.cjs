// Read-only prospective capture inspection. Local digests do not establish independent
// review, historical availability, outcome validity or an authorization to release ratings.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
const ms=x=>typeof x==='string'&&/T.*(?:Z|[+-]\d{2}:\d{2})$/.test(x)?Date.parse(x):NaN;
// The server archive and cohort archive can contain the very same retrieval.
const vintageKey=d=>hash(JSON.stringify([d?.ticker,d?.source,d?.quoteRetrievedAt||d?.retrievedAt,d?.financialsRetrievedAt,d?.quoteAsOf,...['income','balance','cashflow'].map(k=>d?.rawRetrievals?.[k]?.fetchedAt)]));
function walkFiles(dir){if(!fs.existsSync(dir))return [];return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walkFiles(path.join(dir,e.name)):[path.join(dir,e.name)]).sort();}
function embeddedChecks(value,location,checks,errors){
 if(!value||typeof value!=='object')return;
 if(typeof value.content==='string'&&value.sha256!=null){const valid=/^[a-f0-9]{64}$/.test(value.sha256)&&hash(Buffer.from(value.content,'utf8'))===value.sha256;checks.push({location,kind:'embedded-content',valid});if(!valid)errors.push(`${location}: embedded content digest mismatch`);}
 if(typeof value.stateJson==='string'&&value.stateSha256!=null){const valid=/^[a-f0-9]{64}$/.test(value.stateSha256)&&hash(Buffer.from(value.stateJson,'utf8'))===value.stateSha256;checks.push({location,kind:'review-state',valid});if(!valid)errors.push(`${location}: embedded review-state digest mismatch`);}
 for(const[k,v]of Object.entries(value)){if(k==='content'&&typeof v==='string'&&value.path?.endsWith('.json')){try{embeddedChecks(JSON.parse(v),location+'.parsedContent',checks,errors);}catch{errors.push(`${location}: archived JSON content cannot be parsed`);}}else if(v&&typeof v==='object')embeddedChecks(v,location+'.'+k,checks,errors);}
}
function responseReadiness(data,capturedAt){
 const reasons=[],capture=ms(capturedAt);if(!data||data.prov!=='LIVE')reasons.push('Not a LIVE provider response');
 if(data?.stale||data?.quoteStale||data?.financialsStale)reasons.push('Response explicitly stale');
 const quote=ms(data?.quoteRetrievedAt||data?.retrievedAt),financials=ms(data?.financialsRetrievedAt);
 if(!Number.isFinite(quote)||quote>capture||capture-quote>120000)reasons.push('Quote retrieval lineage missing, future or older than two minutes at capture');
 if(!Number.isFinite(financials)||financials>capture||capture-financials>86400000)reasons.push('Financial retrieval lineage missing, future or older than one day at capture');
 for(const key of ['income','balance','cashflow']){const e=data?.rawRetrievals?.[key],t=ms(e?.fetchedAt);if(!e||e.stale||!Number.isFinite(t)||t>capture||capture-t>86400000)reasons.push(`${key} retrieval evidence missing / stale`);}
 if(!Number.isFinite(ms(data?.quoteAsOf))||ms(data.quoteAsOf)>capture)reasons.push('Actual quote timestamp unavailable or future');
 return {freshEvidence:reasons.length===0,reasons,independentAdmission:false};
}
function calendarReadiness(calendar){
 if(!calendar)return {valid:false,reason:'No independently sourced exchange session calendar supplied; trading-day maturity is not assessable.'};
 if(!calendar.market||!calendar.timeZone||!calendar.currency||!calendar.source?.url||!/^https?:\/\//.test(calendar.source.url)||!calendar.source.asOf||!Number.isFinite(ms(calendar.coverageStartAt))||!Number.isFinite(ms(calendar.coverageEndAt))||ms(calendar.coverageStartAt)>=ms(calendar.coverageEndAt)||!Array.isArray(calendar.sessions)||!calendar.sessions.length)return {valid:false,reason:'Calendar metadata, coverage bounds, source and explicit UTC session opens/closes are required.'};
 let prior=-Infinity;
 for(const s of calendar.sessions){const open=ms(s?.openAt),close=ms(s?.closeAt);if(!Number.isFinite(open)||!Number.isFinite(close)||open>=close||open<=prior||open<ms(calendar.coverageStartAt)||close>ms(calendar.coverageEndAt))return {valid:false,reason:'Calendar sessions must be valid, nonoverlapping and ordered UTC timestamps inside the supplied coverage window.'};prior=close;}
 return {valid:true,reason:'Supplied calendar accepted for session arithmetic only; its completeness and independence remain unverified.'};
}
function maturity(capturedAt,asOf,calendar,calendarStatus){
 const days=(ms(asOf)-ms(capturedAt))/86400000,base={calendarAgeDays:Number.isFinite(days)?Math.max(0,Math.floor(days)):null};
 if(!calendarStatus.valid)return {...base,status:'NOT_ASSESSABLE',horizons:null};
 const capture=ms(capturedAt),now=ms(asOf);
 if(capture<ms(calendar.coverageStartAt)||capture>ms(calendar.coverageEndAt))return {...base,status:'NOT_ASSESSABLE',horizons:null};
 const future=calendar.sessions.filter(s=>ms(s.openAt)>capture),horizons={};
 for(const n of [21,63,126,252]){const endpoint=future[n-1];horizons[n]={status:!endpoint?'CALENDAR_COVERAGE_MISSING':ms(endpoint.closeAt)<=now?'TIME_ELAPSED_ONLY':'NOT_YET_ELAPSED',endAt:endpoint?.closeAt||null};}
 return {...base,status:'SUPPLIED_CALENDAR_ARITHMETIC_ONLY',horizons};
}
function inspectSnapshots(root,{asOf=new Date().toISOString(),calendar=null}={}){
 if(!Number.isFinite(ms(asOf)))throw Error('Readiness asOf must be an explicit timestamp with timezone.');
 const dir=path.join(root,'snapshots'),files=walkFiles(dir),json=files.filter(f=>f.endsWith('.json')),errors=[],snapshots=[],embedded=[],observations=[],calendarStatus=calendarReadiness(calendar);
 for(const sidecar of files.filter(f=>f.endsWith('.sha256')))if(!fs.existsSync(sidecar.slice(0,-7)+'.json'))errors.push(`${path.relative(root,sidecar)}: orphan digest sidecar`);
 for(const file of json){
  const relative=path.relative(root,file).replaceAll('\\','/'),bytes=fs.readFileSync(file),digest=hash(bytes),stem=path.basename(file,'.json'),sidecar=file.slice(0,-5)+'.sha256';let data=null;
  const fileErrors=[];
  if(!fs.existsSync(sidecar))fileErrors.push('SHA-256 sidecar missing');else{const content=fs.readFileSync(sidecar,'utf8').trim(),match=content.match(/^([a-f0-9]{64})\s+(.+)$/);if(!match||match[1]!==digest||match[2]!==path.basename(file))fileErrors.push('Sidecar digest or target filename mismatch');}
  try{data=JSON.parse(bytes);}catch{fileErrors.push('Snapshot JSON cannot be parsed');}
  if(data){
   const t=ms(data.capturedAt),captureStem=Number.isFinite(t)?new Date(t).toISOString().replace(/[:.]/g,'-'):null;
   if(data.schema!=='VANTAGE-OBSERVATION-1')fileErrors.push('Snapshot schema not recognized');
   if(!Number.isFinite(t)||t>ms(asOf))fileErrors.push('Capture timestamp missing, invalid or future');
   if(captureStem&&stem!==captureStem+'-'+digest.slice(0,12))fileErrors.push('Timestamp / digest filename mismatch');
   if(Number.isFinite(t)&&path.basename(path.dirname(file))!==new Date(t).toISOString().slice(0,10))fileErrors.push('Capture directory date mismatch');
   if(data.eligibleForOutcomeStudy!==false)fileErrors.push('Unsafe admission assertion; local flags never authorize outcome-study admission');
   embeddedChecks(data,relative,embedded,fileErrors);
   const attempts=Array.isArray(data.observations)?data.observations:[];
   for(const o of attempts){const captured=o?.status==='CAPTURED_PROVIDER_RESPONSE',readiness=responseReadiness(o?.data,data.capturedAt);observations.push({snapshot:relative,ticker:o?.ticker||null,status:o?.status||'UNRECOGNIZED',sourceVintageKey:captured?vintageKey(o.data):null,capturedProviderResponse:captured,...readiness});}
   if(data.kind==='provider-observation'){const readiness=responseReadiness(data.company,data.capturedAt);observations.push({snapshot:relative,ticker:data.company?.ticker||null,status:'SERVER_PROVIDER_OBSERVATION',sourceVintageKey:vintageKey(data.company),capturedProviderResponse:true,...readiness});}
   snapshots.push({file:relative,sha256:digest,capturedAt:data.capturedAt,basis:data.basis||data.kind||'UNSPECIFIED',artifacts:Array.isArray(data.artifacts)?data.artifacts.length:0,attempts:attempts.length,...maturity(data.capturedAt,asOf,calendar,calendarStatus),integrity:fileErrors.length?'FAIL':'PASS'});
  }
  errors.push(...fileErrors.map(e=>relative+': '+e));
 }
 const byStatus={};for(const o of observations)byStatus[o.status]=(byStatus[o.status]||0)+1;
 const captures=observations.filter(o=>o.capturedProviderResponse),uniqueCaptures=new Set(captures.map(o=>o.sourceVintageKey)),freshCaptures=new Set(captures.filter(o=>o.freshEvidence).map(o=>o.sourceVintageKey));
 return {generatedAt:asOf,status:'NOT VALIDATED — PROSPECTIVE OPERATIONS ONLY',validated:false,ratingReleaseAllowed:false,releasedPositionCap:0,integrityPassed:errors.length===0,calendar:calendarStatus,counts:{snapshots:json.length,sidecars:files.filter(f=>f.endsWith('.sha256')).length,embeddedDigestChecks:embedded.length,artifactOnlySnapshots:snapshots.filter(s=>!s.attempts&&s.basis!=='provider-observation').length,providerAttempts:observations.filter(o=>o.status!=='SERVER_PROVIDER_OBSERVATION').length,capturedResponseRecords:captures.length,capturedProviderResponses:uniqueCaptures.size,duplicateCaptureRecords:captures.length-uniqueCaptures.size,distinctCapturedIssuers:new Set(captures.map(o=>o.ticker)).size,freshResponseEvidence:freshCaptures.size,failedOrIneligibleResponses:observations.filter(o=>!o.capturedProviderResponse).length,independentlyAdmittedObservations:0,independentlyVerifiedOutcomes:0},byStatus,snapshots,observations,embedded,errors,limitations:['Integrity checks compare local bytes and embedded content with local digests; they do not prove external immutability or human identity.','Freshness is evaluated at actual capture time, not report generation time; actual quote publication and financial availability still need independent review.','Captured-response totals deduplicate ticker/provider/retrieval-vintage keys across cohort and server archives. Duplicate records and distinct issuer counts are separate. Provider captures, repeated issuer vintages and calendar age are not independent outcome samples.','No independent admission, total-return/corporate-action dataset, preregistered benchmark/cost implementation, separate replication or untouched holdout study is supplied.','An eligible flag, reviewer name, filename or passed hash cannot promote this report to validation or release ratings.']};
}
function readinessMarkdown(r){
 const lines=[`# IRM validation readiness — ${r.generatedAt.slice(0,10)}`,'',`**${r.status}.** NO RATING. Released position cap: zero. This is an operations/integrity inventory; no construct validity, predictive validity or calibration is established.`,'',`Inspected at ${r.generatedAt}; existing capture timestamps remain unchanged. No live provider requests are made by this report.`,'','| Evidence count | Observed |','|---|---:|',...Object.entries(r.counts).map(([k,v])=>`| ${k} | ${v} |`),'',`Local snapshot integrity: **${r.integrityPassed?'PASS for inspected bytes':'FAIL — inspect exceptions below'}**. A passing integrity check authorizes no investment output.`, '', '## Snapshot inventory','','| File | Actual capture UTC | Calendar age (days) | Artifacts | Attempts | Local integrity | Trading-day maturity |','|---|---|---:|---:|---:|---|---|',...r.snapshots.map(s=>`| [${path.basename(s.file)}](../${s.file}) | ${s.capturedAt} | ${s.calendarAgeDays??'UNAVAILABLE'} | ${s.artifacts} | ${s.attempts} | ${s.integrity} | ${s.status} |`),'','## Provider operations','','| Status | Count |','|---|---:|',...Object.entries(r.byStatus).map(([k,v])=>`| ${k} | ${v} |`),'',r.calendar.reason,'','Calendar age is not trading-day maturity. Even TIME_ELAPSED_ONLY means only that a supplied calendar endpoint has passed; it does not supply an outcome return, drawdown, corporate-action adjustment or independent review.','', '## Integrity exceptions','',...(r.errors.length?r.errors.map(e=>'- '+e):['No local integrity mismatches detected.']),'','## Release blockers','',...r.limitations.map(e=>'- '+e),'','The original author-run cross-sectional diagnostic is [withdrawn](archive/IRM-DIAGNOSTICS-2026-09-27-WITHDRAWN.md). Correlations that reuse risk-score inputs cannot validate the score. The old provider-correlation path has been removed from scripts/validate-irm.cjs; the command now only produces this prospective-readiness inventory.','','Follow the [registered outcome protocol](../docs/OUTCOME-STUDY-PROTOCOL.md): independently review data availability/vintages, freeze cohorts/rules/benchmarks, independently reproduce the model, collect matured total-return outcomes and evaluate untouched forward holdouts before any release decision.'];
 return lines.join('\n')+'\n';
}
module.exports={inspectSnapshots,responseReadiness,calendarReadiness,maturity,readinessMarkdown};
