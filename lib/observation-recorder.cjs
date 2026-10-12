const {saveSnapshot,hash}=require('./research-snapshot.cjs');
// Capture what this server actually observed, never backdate a current restatement.
function createObservationRecorder(root,save=saveSnapshot){
  const seen=new Map();
  return company=>{
    if(company?.prov!=='LIVE'||company.stale||!company.retrievedAt)return{status:'NOT_CAPTURED',reason:'Fresh dated provider response required'};
    // Source vintage changes matter; delivering the same source response again does not.
    const {responseDeliveredAt,...sourceState}=company;
    if(company.rawRetrievals)sourceState.rawRetrievals=Object.fromEntries(Object.entries(company.rawRetrievals).map(([key,e])=>{
      if(!e||typeof e!=='object')return[key,e];
      const {cacheAgeMs,...sourceEvidence}=e;return[key,sourceEvidence];
    }));
    const digest=hash(JSON.stringify(sourceState)),key=company.ticker+':'+new Date().toISOString().slice(0,10);
    if(seen.get(key)?.digest===digest)return seen.get(key).result;
    try{const saved=save(root,{kind:'provider-observation',company,providerRetrievedAt:company.retrievedAt,limitation:'Observed now; history may already be restated. Local timestamp is not independently attested.'});const result={status:'CAPTURED',sha256:saved.sha256,capturedAt:saved.capturedAt,eligibleForOutcomeStudy:false};seen.set(key,{digest,result});return result;}
    catch{return{status:'CAPTURE_FAILED',reason:'Local snapshot could not be written; this response is not archived'};}
  };
}
module.exports={createObservationRecorder};
