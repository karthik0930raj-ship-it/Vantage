import { sum } from './utils.js';

// A deliberately explicit annual model: no balancing plug or inferred historical accounts.
// ponytail: single debt balance and statutory taxes; NOLs, leases and multiple tranches need separate schedules.
export function threeStatement(input){
  const fail=error=>({error,rows:[],checks:[]});
  if(!input?.opening||!Array.isArray(input.years)||!input.years.length||input.years.length>10)return fail('Opening balance sheet and 1–10 annual forecasts required.');
  const o=input.opening,openingFields=['revenue','cash','receivables','inventory','ppe','otherAssets','payables','debt','otherLiabilities','equity'];
  if(!openingFields.every(k=>Number.isFinite(o[k]))||o.revenue<=0||openingFields.filter(k=>k!=='equity').some(k=>o[k]<0))return fail('Every opening account must be explicit and finite; negative assets or debt are invalid.');
  const balance=b=>b.cash+b.receivables+b.inventory+b.ppe+b.otherAssets-b.payables-b.debt-b.otherLiabilities-b.equity;
  const tolerance=Math.max(0.01,(o.cash+o.receivables+o.inventory+o.ppe+o.otherAssets)*1e-8);
  if(Math.abs(balance(o))>tolerance)return fail('Opening balance sheet does not balance. Correct the source accounts; no equity plug is inserted.');
  const fields=['growth','ebitdaMargin','da','capex','dso','dio','dpo','cogsPct','tax','interestRate','debtDraw','debtRepay','dividends','equityRaise'];
  let prev={...o};const rows=[],checks=[];
  // Optional opening NOL pool (opening.nol): losses build the pool, profits consume it
  // against book taxes. FCFF keeps the unlevered statutory tax — disclosed, conservative.
  let nol=Number.isFinite(o.nol)&&o.nol>=0?o.nol:0;
  for(const [index,y] of input.years.entries()){
    if(!fields.every(k=>Number.isFinite(y[k]))||y.growth<=-1||y.tax<0||y.tax>=1||y.cogsPct<0||y.cogsPct>1||y.ebitdaMargin>1||fields.filter(k=>!['growth','ebitdaMargin'].includes(k)).some(k=>y[k]<0))return fail(`Year ${index+1}: complete valid driver assumptions required.`);
    const revenue=prev.revenue*(1+y.growth),cogs=revenue*y.cogsPct,ebitda=revenue*y.ebitdaMargin,ebit=ebitda-y.da;
    if(y.da>prev.ppe+y.capex||y.debtRepay>prev.debt+y.debtDraw)return fail(`Year ${index+1}: depreciation exceeds PP&E or repayment exceeds debt.`);
    const interest=prev.debt*y.interestRate,ebt=ebit-interest,nolUsed=Math.min(nol,Math.max(0,ebt)),taxes=Math.max(0,ebt-nolUsed)*y.tax,netIncome=ebt-taxes;
    nol=nol-nolUsed+Math.max(0,-ebt);
    const receivables=revenue*y.dso/365,inventory=cogs*y.dio/365,payables=cogs*y.dpo/365;
    const deltaNwc=receivables+inventory-payables-(prev.receivables+prev.inventory-prev.payables);
    const cfo=netIncome+y.da-deltaNwc,cfi=-y.capex,cff=y.debtDraw-y.debtRepay+y.equityRaise-y.dividends;
    const row={year:index+1,revenue,cogs,ebitda,da:y.da,ebit,interest,taxes,netIncome,nolUsed,nolPool:nol,deltaNwc,cfo,cfi,cff,fcff:ebit-Math.max(0,ebit)*y.tax+y.da-y.capex-deltaNwc,
      cash:prev.cash+cfo+cfi+cff,receivables,inventory,payables,ppe:prev.ppe+y.capex-y.da,otherAssets:prev.otherAssets,
      debt:prev.debt+y.debtDraw-y.debtRepay,otherLiabilities:prev.otherLiabilities,equity:prev.equity+netIncome+y.equityRaise-y.dividends};
    row.balanceCheck=balance(row);row.cashCheck=row.cash-prev.cash-cfo-cfi-cff;
    checks.push({year:row.year,balanced:Math.abs(row.balanceCheck)<=tolerance,cashTies:Math.abs(row.cashCheck)<=tolerance,liquidity:row.cash>=(input.minimumCash??0)});
    rows.push(row);prev=row;
  }
  return{rows,checks,passed:checks.every(c=>c.balanced&&c.cashTies&&c.liquidity),convention:'Beginning debt interest; NOL carryforward on book taxes (opening pool via opening.nol); FCFF keeps the unlevered statutory tax; explicit financing; no cash or balance-sheet plugs.'};
}

export const reviewSections=['thesis','variantView','valuationRationale','downside','catalysts','alternatives','recommendation','nextSteps'];
export function blankDossier(){return{analyst:'',valuationDate:'',sources:[],notes:Object.fromEntries(reviewSections.map(k=>[k,''])),adjustments:[],diligence:[],threeStatement:null,approval:null};}
export function validateDossier(d){
  if(!d||typeof d!=='object'||Array.isArray(d)||!d.notes||!Array.isArray(d.sources)||!Array.isArray(d.adjustments)||!Array.isArray(d.diligence))throw new Error('Dossier requires notes, sources, adjustments and diligence arrays.');
  if(typeof d.analyst!=='string'||typeof d.valuationDate!=='string'||reviewSections.some(k=>typeof d.notes[k]!=='string'))throw new Error('Analyst, valuation date and every research note must be text.');
  if(d.sources.some(s=>!s||typeof s.id!=='string'||typeof s.url!=='string'||!/^https?:\/\//i.test(s.url)||!s.period||!s.accessedAt))throw new Error('Each source needs id, HTTP(S) URL, period and accessedAt.');
  if(d.sources.some(s=>s.archive&&(!/^[0-9a-f]{64}$/.test(s.archive.sha256||'')||!s.archive.fetchedAt)))throw new Error('Archived sources need a 64-hex SHA-256 digest and a fetch timestamp (see POST /api/archive).');
  if(new Set(d.sources.map(s=>s.id)).size!==d.sources.length)throw new Error('Source IDs must be unique.');
  if(d.companyEvidence&&(!Number.isFinite(d.companyEvidence.debtMaturities18m)||d.companyEvidence.debtMaturities18m<0||typeof d.companyEvidence.goingConcern!=='boolean'||!d.sources.some(s=>s.id===d.companyEvidence.sourceId)))throw new Error('Company evidence requires nonnegative 18-month maturities, a boolean goingConcern and valid sourceId.');
  if(d.adjustments.some(a=>!Number.isFinite(a.amount)||!a.rationale||!d.sources.some(s=>s.id===a.sourceId)))throw new Error('Each earnings adjustment needs a finite amount, rationale and valid sourceId.');
  if(d.diligence.some(i=>!i.question||!i.owner||!['OPEN','RESOLVED'].includes(i.status)||!['HIGH','MEDIUM','LOW'].includes(i.priority)||i.status==='RESOLVED'&&(!i.resolution||!d.sources.some(s=>s.id===i.sourceId))))throw new Error('Diligence items require question, owner, priority, status, and sourced resolutions.');
  if(d.threeStatement){const result=threeStatement(d.threeStatement);if(result.error)throw new Error(result.error);}
  return d;
}
export function reviewStatus(co,base,scenarios,dossier=blankDossier(),context={}){
  const blockers=[],warnings=[...(co.dataIssues||[])];
  if(co.prov!=='LIVE')blockers.push('Synthetic data: demonstration only.');
  if(co.currencyMismatch)blockers.push('Statement and valuation currencies differ.');
  if(co.stale)blockers.push('Provider data is stale. Refresh and reconcile before review.');
  if(co.ltm?.basis!=='LTM')blockers.push('Verified trailing financials are unavailable.');
  if(!co.financialsAsOf||!co.ltm?.asOf)blockers.push('Financial as-of dates are missing.');
  if(dossier.valuationDate&&co.ltm?.asOf&&Date.parse(dossier.valuationDate)-Date.parse(co.ltm.asOf)>200*86400000)blockers.push('Trailing financials are more than 200 days old at the valuation date.');
  if(dossier.valuationDate&&co.ltm?.asOf&&Date.parse(co.ltm.asOf)>Date.parse(dossier.valuationDate))blockers.push('Financial reference period is after the valuation date.');
  if(![co.price,co.sharesDil,co.debt,co.cash,(co.ltm?.basis==='LTM'?co.ltm.interest:co.hist?.[4]?.interest)].every(Number.isFinite))blockers.push('Critical price, diluted shares, cash, debt or interest data is missing.');
  if(/bank|financial|insurance|reit|real estate|conglomerate/i.test(co.sector))blockers.push('Sector-specific valuation requires a separately reviewed model.');
  if(!dossier.analyst||!/^\d{4}-\d{2}-\d{2}$/.test(dossier.valuationDate||''))blockers.push('Analyst and valuation date are required.');
  if(!dossier.sources.length)blockers.push('Source-document register is empty.');
  if(reviewSections.some(k=>!String(dossier.notes?.[k]||'').trim()))blockers.push('Complete thesis, variant view, valuation rationale, downside, catalysts, alternatives, recommendation and next steps.');
  if(!dossier.diligence.length)blockers.push('Record diligence questions and their resolution.');
  if(dossier.diligence.some(i=>i.priority==='HIGH'&&i.status!=='RESOLVED'))blockers.push('High-priority diligence remains open.');
  const statements=dossier.threeStatement?threeStatement(dossier.threeStatement):null;
  if(!statements?.passed)blockers.push('A balanced, funded three-statement forecast is required.');
  if(statements&&statements.rows.length!==5)blockers.push('Valuation requires five linked forecast years.');
  if(statements&&Number.isFinite(co.hist?.[4]?.revenue)&&Math.abs(dossier.threeStatement.opening.revenue-co.hist[4].revenue)>Math.max(1,Math.abs(co.hist[4].revenue)*1e-6))blockers.push('Opening model revenue does not reconcile to the latest annual filing.');
  if(scenarios.some(s=>s.r?.error||!Number.isFinite(s.price))||Math.abs(sum(scenarios.map(s=>s.prob))-1)>1e-8)blockers.push('Valuation scenarios are invalid or probabilities do not sum to 100%.');
  if(co.debtMaturities18m==null||co.goingConcern==null)blockers.push('Debt maturity and going-concern review not documented in company data.');
  warnings.push('Automated checks do not verify source authenticity, commercial diligence or reviewer identity.');
  // Approval is deliberately an exported review record, never an automatic certification.
  const a=dossier.approval,signature=JSON.stringify({co,base,context,scenarios:scenarios.map(s=>({prob:s.prob,price:s.price})),dossier:{...dossier,approval:null}});
  const approved=blockers.length===0&&a?.signature===signature&&a.reviewer&&a.reviewer!==dossier.analyst&&a.date;
  return{blockers,warnings,statements,signature,approved:Boolean(approved),status:blockers.length?'BLOCKED':approved?'REVIEW RECORDED':'READY FOR INDEPENDENT REVIEW'};
}

/* ---- Institutional controls: tamper-evident version chain ------------
   Every dossier action appends a hash-linked entry (SHA-256 over the
   previous hash + who/what/when + the reviewed state digest). Editing any
   recorded entry retroactively invalidates every later hash. */
function sha256(msg){ // FIPS 180-4, hex — sync, dependency-free, browser and node
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  const rr=(x,n)=>(x>>>n)|(x<<(32-n));
  const utf8=[...new TextEncoder().encode(msg)],bitLen=utf8.length*8;
  utf8.push(0x80);while(utf8.length%64!==56)utf8.push(0);
  const hi=Math.floor(bitLen/2**32),lo=bitLen>>>0;for(let i=7;i>=0;i--)utf8.push(i>=4?(hi>>>((7-i)*8))&255:(lo>>>((7-i)*8))&255);
  let h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const w=new Array(64);
  for(let i=0;i<utf8.length;i+=64){
    for(let t=0;t<16;t++)w[t]=utf8[i+t*4]<<24|utf8[i+t*4+1]<<16|utf8[i+t*4+2]<<8|utf8[i+t*4+3];
    for(let t=16;t<64;t++){const s0=rr(w[t-15],7)^rr(w[t-15],18)^(w[t-15]>>>3),s1=rr(w[t-2],17)^rr(w[t-2],19)^(w[t-2]>>>10);w[t]=(w[t-16]+s0+w[t-7]+s1)|0}
    let[a,b,c,d,e,f,g,hh]=h;
    for(let t=0;t<64;t++){const S1=rr(e,6)^rr(e,11)^rr(e,25),ch=(e&f)^(~e&g),t1=(hh+S1+ch+K[t]+w[t])|0,S0=rr(a,2)^rr(a,13)^rr(a,22),mj=(a&b)^(a&c)^(b&c),t2=(S0+mj)|0;
      hh=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0}
    h=[(h[0]+a)|0,(h[1]+b)|0,(h[2]+c)|0,(h[3]+d)|0,(h[4]+e)|0,(h[5]+f)|0,(h[6]+g)|0,(h[7]+hh)|0];
  }
  return h.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');
}
export function chainVersion(dossier,actor,action,stateDigest=null){
  if(typeof actor!=='string'||!actor.trim())throw new Error('Version entries require an actor identity.');
  const chain=Array.isArray(dossier?.versions)?dossier.versions:[];
  const prev=chain.length?chain[chain.length-1].hash:'GENESIS';
  const ts=new Date().toISOString();
  const entry={seq:chain.length+1,ts,actor,action,prev,stateDigest};
  entry.hash=sha256(`${prev}|${ts}|${actor}|${action}|${stateDigest||''}`);
  return{...dossier,versions:[...chain,entry]};
}
export function validateChain(dossier){
  const chain=Array.isArray(dossier?.versions)?dossier.versions:[],bad=[];
  chain.forEach((e,i)=>{
    const prev=i?chain[i-1].hash:'GENESIS';
    const expect=sha256(`${prev}|${e.ts}|${e.actor}|${e.action}|${e.stateDigest||''}`);
    if(e.prev!==prev||e.hash!==expect||e.seq!==i+1)bad.push(e.seq??i+1);
  });
  return{valid:!bad.length&&!!chain.length,checked:chain.length,invalid:bad,
    why:chain.length?`${chain.length} version(s) checked; ${bad.length?`chain broken or tampered at seq ${bad.join(', ')}`:'chain intact — any retro-edit of a recorded entry invalidates every later hash.'}`:'No versions recorded.'};
}

/* ---- Reviewer attestation: a signed claim, not proof -----------------
   The reviewer signs the exact reviewed-state signature with a shared
   secret (HMAC via SHA-256). A local name alone proves nothing; the
   attestation binds the identity claim to the model state so a different
   reviewer or a changed model cannot reuse it. It is still workflow
   evidence — not independent verification. */
export function attestApproval(approval,signature,reviewer,secret){
  if(typeof secret!=='string'||!secret)throw new Error('An attestation requires a reviewer secret.');
  if(typeof reviewer!=='string'||!reviewer)throw new Error('An attestation requires a reviewer identity.');
  const mac=sha256(`IRM-ATTEST|${reviewer}|${secret}|${signature}`);
  return{...approval,attestation:{mac,at:new Date().toISOString()}};
}
export function checkAttestation(approval,signature,secret){
  const a=approval?.attestation;
  if(!a||typeof secret!=='string'||!secret)return{valid:false,why:'No attestation recorded.'};
  const expect=sha256(`IRM-ATTEST|${approval.reviewer}|${secret}|${signature}`);
  return{valid:a.mac===expect,why:a.mac===expect?`Attestation binds reviewer "${approval.reviewer}" to this exact model state. It is workflow evidence, not independent verification.`:'Attestation mismatch — reviewer identity, secret or model state differs.'};
}
