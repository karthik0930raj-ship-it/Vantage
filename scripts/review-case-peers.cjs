// Quarantine incompatible stored observations; preserve both the rows and version history.
const fs=require('node:fs'),crypto=require('node:crypto');
(async()=>{
 const {chainVersion,validateChain}=await import('../js/research.js');
 for(const ticker of ['MSFT','NVDA']){
  const file=`examples/case-${ticker}.json`,d=JSON.parse(fs.readFileSync(file,'utf8'));
  const subjectDate=d.sources.find(s=>s.id==='sec-10k-fy2026')?.period.match(/\d{4}-\d{2}-\d{2}/)?.[0];
  if(!subjectDate)throw new Error(`${ticker}: no explicit subject fiscal date`);
  const excluded=(d.peers||[]).filter(p=>!Number.isFinite(Date.parse(p.period))||Math.abs(Date.parse(p.period)-Date.parse(subjectDate))>100*86400000);
  if(!excluded.length){console.log(`${ticker}: no incompatible stored periods`);continue;}
  d.peers=d.peers.filter(p=>!excluded.includes(p));
  d.excludedPeers=[...(d.excludedPeers||[]),...excluded.map(p=>({...p,status:'EXCLUDED — CALENDARIZATION REQUIRED',exclusionReason:`Peer annual period exceeds the 100-day window from subject ${subjectDate}. Retained only as a source observation.`}))];
  d.meta={...d.meta,financialsAsOf:subjectDate,peerAudit:'Period audit only; economic rationale, currencies and sources still require review.'};
  const {versions,...content}=d,digest=crypto.createHash('sha256').update(JSON.stringify(content)).digest('hex');
  const next=chainVersion(d,'Automated period audit (not independent review)','QUARANTINE INCOMPATIBLE PEER PERIODS',digest);
  if(!validateChain(next).valid)throw new Error('Version chain failed');
  fs.writeFileSync(file,JSON.stringify(next,null,2)+'\n');
  console.log(`${ticker}: quarantined ${excluded.length} observations; ${next.peers.length} candidates remain`);
 }
})().catch(e=>{console.error(e.message);process.exitCode=1});
