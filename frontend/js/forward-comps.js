import { applyCapitalStructure, resolvedNetClaims } from './capital-structure.js';
import { stats6, qtile } from './utils.js';
export function consensusEvidence(co,raw,dossier){
  const supplied=dossier?.consensus;
  if(supplied&&dossier.sources?.some(s=>s.id===supplied.sourceId))return supplied;
  const confirmation=dossier?.consensusCurrency;
  if(raw&&!raw.currency&&confirmation?.value===co.cur&&confirmation.asOf===raw.lastUpdated?.slice(0,10)&&dossier.sources?.some(s=>s.id===confirmation.sourceId))return {...raw,currency:confirmation.value};
  return raw;
}
export function forwardMultiples(co,est,asOf=new Date().toISOString()){
  const unavailable=reason=>({reason,ntm:null,years:[]});
  const now=Date.parse(asOf),stamp=Date.parse(est?.lastUpdated),quote=Date.parse(co.retrievedAt),trade=Date.parse(co.quoteAsOf);
  if(co.prov!=='LIVE'||co.stale||!Number.isFinite(now)||!Number.isFinite(quote)||quote>now||now-quote>7*86400000||!Number.isFinite(trade)||trade>now||now-trade>7*86400000)return unavailable('Fresh, dated reported market data and an actual quote timestamp required (maximum seven days for both trade and retrieval).');
  if(!est||est.error||est.stale||est.ticker!==co.ticker||!Number.isFinite(stamp)||stamp>now||now-stamp>7*86400000)return unavailable('Fresh, dated issuer consensus required (maximum seven days).');
  if(!est.currency||est.currency!==co.cur)return unavailable('Estimate currency is unverified or differs from the valuation currency.');
  const claims=resolvedNetClaims(co),capitalShares=co.capitalBridge?.supported?co.capitalBridge.dilutedShares:co.shares;
  const ev=claims!=null&&co.price>0&&capitalShares>0?co.price*capitalShares+claims:null,bank=/bank|financial|insurance/i.test(co.sector||'');
  const mult=m=>({evRevenue:ev!=null&&!bank&&m.revenue>0?ev/m.revenue:null,evEbitda:ev!=null&&!bank&&m.ebitda>0?ev/m.ebitda:null,pe:co.price>0&&m.eps>0?co.price/m.eps:null});
  if(!Array.isArray(est.years))return unavailable('Consensus years must be an array of dated estimates.');
  const years=est.years.filter(y=>typeof y?.date==='string'&&Number.isFinite(Date.parse(y.date))&&Date.parse(y.date)>now).sort((a,b)=>a.date.localeCompare(b.date)).map(y=>{const m=Object.fromEntries(['revenue','ebitda','eps'].map(k=>[k,Number.isFinite(y[k]?.avg)?y[k].avg:null]));return{date:y.date,...m,...mult(m)};});
  const [a,b]=years,span=a&&b?(Date.parse(b.date)-Date.parse(a.date))/86400000:0,days=a?(Date.parse(a.date)-now)/86400000:0;
  if(span<330||span>400||days<=0||days>span)return{years,ntm:null,reason:'Two adjacent annual estimate periods required for calendarized NTM.'};
  const weight=days/span,m=Object.fromEntries(['revenue','ebitda','eps'].map(k=>[k,Number.isFinite(a[k])&&Number.isFinite(b[k])?a[k]*weight+b[k]*(1-weight):null]));
  return {years,ntm:{...m,...mult(m),weight,periods:[a.date,b.date]},capitalSupported:co.capitalBridge?.supported===true,reason:'NTM calendarized from annual consensus; assumes uniform within-year seasonality. Use quarterly consensus for seasonal businesses.'+(ev==null?' EV multiples withheld: sourced capital claims and dilution are incomplete.':'')};
}

const substance=x=>typeof x==='string'&&x.trim()&&!/^(OPEN|TBD|TODO|PENDING|CANDIDATE|N\/A)\b/i.test(x.trim());
export function peerApproval(subjectDossier,peer){
 const records=(Array.isArray(subjectDossier?.peers)?subjectDossier.peers:[]).filter(r=>r?.ticker===peer?.ticker),r=records.length===1?records[0]:null;
 const sources=new Set((Array.isArray(subjectDossier?.sources)?subjectDossier.sources:[]).filter(s=>s?.id&&/^https?:\/\//.test(s.url||'')&&s.period&&s.accessedAt).map(s=>s.id)),issues=[];
 if(!r||r.status!=='APPROVED')issues.push('Explicit APPROVED peer record required; candidate status is not approval.');
 if(r?.asOf!==subjectDossier?.valuationDate)issues.push('Peer approval must match the valuation date.');
 if(!sources.has(r?.sourceId)||!substance(r?.rationale)||!substance(r?.differences))issues.push('Registered source, economic rationale and material differences required.');
 for(const key of ['revenueMix','growth','margins','returns','accounting'])if(!substance(r?.economics?.[key]))issues.push(`${key}: economic comparability assessment required.`);
 return{approved:issues.length===0,record:r,issues};
}

// Calendarized NTM metrics feed the applied method. Candidate screening statistics
// never enter fair-value outputs, and historical medians are not fallback values.
export function approvedForwardComps(co,candidates,{dossier,dossiers={},estimates={},asOf=new Date().toISOString(),stat='median'}={}){
 const subject=applyCapitalStructure(co,dossier),subjectForward=forwardMultiples(subject,consensusEvidence(subject,estimates[co.ticker],dossier),asOf);
 const valuationDateMatches=typeof asOf==='string'&&dossier?.valuationDate===asOf.slice(0,10);
 const uniqueCandidates=[...new Map((Array.isArray(candidates)?candidates:[]).filter(p=>p?.ticker&&p.ticker!==co.ticker).map(p=>[p.ticker.toUpperCase(),p])).values()];
 const minimumPeers=2,rows=uniqueCandidates.map(raw=>{
  const p=applyCapitalStructure(raw,dossiers[raw.ticker]),approval=peerApproval(dossier,p);
  const estimate=consensusEvidence(p,estimates[p.ticker],dossiers[p.ticker]),forward=forwardMultiples(p,estimate,asOf);
  const sourceSupported=Boolean(estimate?.source==='fmp'||estimate?.sourceId&&dossiers[p.ticker]?.sources?.some(s=>s.id===estimate.sourceId));
  const matchingCapitalDate=p.capitalBridge?.asOf===dossier?.valuationDate;
  const applied=approval.approved&&p.capitalBridge?.supported&&matchingCapitalDate&&forward.ntm&&sourceSupported;
  const mc=p.price>0&&p.capitalBridge?.supported?p.price*p.capitalBridge.dilutedShares:null,claims=resolvedNetClaims(p);
  return{p,forward,approval,applied:Boolean(applied),approvalStatus:applied?'APPLIED — approved, sourced NTM':approval.approved?'APPROVED — inputs incomplete':'SCREEN CANDIDATE — not applied',availability:[...approval.issues,...(!p.capitalBridge?.supported?['Capital and dilution evidence incomplete.']:[]),...(!matchingCapitalDate?['Peer capital-register date differs from subject valuation date.']:[]),...(!sourceSupported?['Consensus source reference missing.']:[]),...(!forward.ntm?[forward.reason]:[])],mc,ev:mc!=null&&claims!=null?mc+claims:null,evRev:forward.ntm?.evRevenue??null,evEbitda:forward.ntm?.evEbitda??null,pe:forward.ntm?.pe??null};
 });
 const applied=rows.filter(r=>r.applied),pool=k=>applied.map(r=>r[k]).filter(v=>Number.isFinite(v)&&v>0),st={};
 for(const key of ['evEbitda','evRev','pe']){const values=pool(key);st[key]=values.length>=minimumPeers?stats6(values):null;}
 const supportedSubjectEstimate=consensusEvidence(subject,estimates[co.ticker],dossier),subjectSource=Boolean(supportedSubjectEstimate?.source==='fmp'||supportedSubjectEstimate?.sourceId&&dossier?.sources?.some(s=>s.id===supportedSubjectEstimate.sourceId));
 const claims=resolvedNetClaims(subject),sh=subject.capitalBridge?.dilutedShares,bank=/bank|financial|insurance/i.test(co.sector||''),metric=subjectForward.ntm;
 const implied=(m,v,equity)=>{const value=m*v,eq=equity?value:value-claims;return{ev:equity?null:value,eq,price:Math.max(0,eq)/sh};};
 const mk=(key,v,equity=false)=>{
  const s=st[key],m=s?.[stat];
  if(!valuationDateMatches||!subject.capitalBridge?.supported||!subjectSource||!metric||!s||!Number.isFinite(m)||!(m>0)||!(v>0)||!(sh>0)||!equity&&(claims==null||bank))return null;
  return{mult:m,...implied(m,v,equity),p25:implied(s.p25,v,equity),p75:implied(s.p75,v,equity),basis:'NTM — calendarized sourced consensus',peerCount:pool(key).length};
 };
 const evEbitda=mk('evEbitda',metric?.ebitda),evRev=mk('evRev',metric?.revenue),pe=mk('pe',metric?.eps*sh,true);
 const evPrices=[evEbitda?.price,evRev?.price].filter(Number.isFinite).sort((a,b)=>a-b),blend=bank?pe?.price??null:evPrices.length?qtile(evPrices,.5):null;
 return{rows,st,peers:applied.map(r=>r.p),candidatePeers:rows.map(r=>r.p),appliedPeers:applied.map(r=>r.p),subjectForward,evEbitda,evRev,pe,blend,blendBasis:bank?'approved NTM P/E':'median of approved NTM EV-method prices',basis:'APPROVED_NTM',minimumPeers,status:!valuationDateMatches?'UNAVAILABLE — dossier valuation date differs from the NTM comparison date':blend==null?'UNAVAILABLE — approved NTM comp valuation requirements are incomplete':'APPLIED — approved NTM peers; source authenticity remains unverified',limitations:['Valuation, capital-register and peer-approval dates must match the NTM comparison date.','At least two approved, fully evidenced peers per applied metric; a two-name set is thin and must be expanded for a robust conclusion.','Annual consensus calendarization assumes uniform seasonality. Quarterly consensus is required where this is material.','No historical or candidate multiple is substituted when approved NTM evidence is absent.']};
}

// Revenue-mix overlap: 100 × sum(min(subject share, peer share)) in one documented taxonomy.
// Deliberately no size proxy or unsourced growth/margin weighting disguised as approval.
export function businessComparability(a,b){
  const valid=x=>x&&x.taxonomy&&x.sourceId&&Number.isFinite(Date.parse(x.asOf))&&Array.isArray(x.segments)&&x.segments.length&&new Set(x.segments.map(s=>s?.name)).size===x.segments.length&&x.segments.every(s=>s?.name&&Number.isFinite(s.share)&&s.share>=0&&s.share<=1)&&Math.abs(x.segments.reduce((n,s)=>n+s.share,0)-1)<1e-6;
  if(!valid(a)||!valid(b)||a.taxonomy!==b.taxonomy||Math.abs(Date.parse(a.asOf)-Date.parse(b.asOf))>100*86400000)return null;
  return 100*a.segments.reduce((n,s)=>n+Math.min(s.share,b.segments.find(p=>p.name===s.name)?.share||0),0);
}
