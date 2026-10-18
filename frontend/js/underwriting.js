import { capitalStructure } from './capital-structure.js';
import { peerApproval } from './forward-comps.js';
// Evidence controls check completeness and arithmetic, never authenticity.
export function discountEvidence(d,currency){
  const x=d?.discountRate,sources=new Set((d?.sources||[]).map(s=>s.id)),fields=['rf','beta','erp','preTaxDebt'];
  const ready=x&&x.currency===currency&&x.asOf===d.valuationDate&&fields.every(k=>Number.isFinite(x[k]?.value)&&sources.has(x[k].sourceId)&&x[k].rationale?.trim());
  if(!ready)return{supported:false,reason:'Dated, currency-matched risk-free, beta, ERP and debt-cost evidence required.'};
  if(x.rf.value<0||x.beta.value<0||x.erp.value<0||x.preTaxDebt.value<0)return{supported:false,reason:'Discount-rate assumptions must be nonnegative.'};
  return{supported:true,values:Object.fromEntries(fields.map(k=>[k,x[k].value])),reason:'Analyst-supplied source references; not independently verified.'};
}

export function calibrationStatus(d,co,base){
  const rate=discountEvidence(d,co.cur),sources=new Set((d?.sources||[]).map(s=>s.id));
  const supported=x=>x&&x.asOf===d.valuationDate&&sources.has(x.sourceId)&&x.conclusion?.trim();
  const rateMatches=rate.supported&&Object.entries(rate.values).every(([k,v])=>base[k]===v);
  const terminal=base.tvMethod==='EXIT'?supported(d?.underwriting?.terminal):base.terminal&&JSON.stringify(base.terminal)===JSON.stringify(d?.terminalModel)&&supported(d?.underwriting?.terminal);
  const documented=Boolean(rateMatches&&terminal&&supported(d?.underwriting?.assumptions)&&supported(d?.underwriting?.probabilities));
  return{documented,reason:documented?'Source-linked underwriting records supplied; authenticity and independent review remain outstanding.':'Generic or incompletely documented assumptions: company-calibrated underwriting required.'};
}

export function terminalDiagnostics(base,result,comps){
  const peerMedian=comps?.st?.evEbitda?.median;
  const peerBasis=comps?.basis==='APPROVED_NTM'?'APPROVED NTM':'CANDIDATE';
  const implied=result.tvImpliedExitMultiple;
  const peerPremium=Number.isFinite(peerMedian)&&peerMedian>0&&Number.isFinite(implied)?implied/peerMedian-1:null;
  return{tvShare:result.tvShare??null,concentrationTriggered:result.tvTrigger===true,impliedMultiple:implied??null,peerMedian:Number.isFinite(peerMedian)?peerMedian:null,peerPremium,
    normalized:result.terminal?.basis==='NORMALIZED_REINVESTMENT',
    peerBasis,peerStatus:peerPremium==null?'UNAVAILABLE — no eligible peer median; sanity check incomplete':peerPremium>0?`ABOVE ${peerBasis} MEDIAN — economic justification required`:`AT OR BELOW ${peerBasis} MEDIAN — exit comparability still requires review`,
    convention:`Terminal value divided by final explicit-year EBITDA; ${peerBasis.toLowerCase()} trading multiples are a sanity check, not exit precedents. Current NTM and terminal-year EBITDA have different timing and maturity; no automatic pass follows from this comparison.`};
}

export function debtPresentValue(schedule,currency,valuationDate){
  const fail=reason=>({value:null,maturities18m:null,error:reason});
  if(!/^\d{4}-\d{2}-\d{2}$/.test(valuationDate||'')||!Number.isFinite(Date.parse(valuationDate))||!schedule||schedule.currency!==currency||schedule.asOf!==valuationDate||!Array.isArray(schedule.instruments)||!schedule.instruments.length)return fail('Dated debt schedule in valuation currency required.');
  let value=0,maturities18m=0,face=0;
  for(const d of schedule.instruments){
    if(!d.id||!d.sourceId||!Number.isFinite(d.face)||d.face<0||!Number.isFinite(d.yield)||d.yield<=-1||!Array.isArray(d.cashflows)||!d.cashflows.length)return fail('Instrument face, yield, source and contractual cash flows required.');
    let principal=0,previous=0;
    for(const c of d.cashflows){
      if(!Number.isFinite(c.years)||c.years<=previous||!Number.isFinite(c.interest)||c.interest<0||!Number.isFinite(c.principal)||c.principal<0)return fail('Ordered future cash flows must separate cash interest and principal.');
      value+=(c.interest+c.principal)/(1+d.yield)**c.years;
      principal+=c.principal;if(c.years<=1.5)maturities18m+=c.principal;previous=c.years;
    }
    if(Math.abs(principal-d.face)>Math.max(.01,d.face*1e-8))return fail('Scheduled principal does not reconcile to instrument face.');
    face+=d.face;
  }
  return {value,maturities18m,face,error:null};
}

export function underwritingGaps(d,co){
  const gaps=[],sources=new Set((d.sources||[]).map(s=>s.id));
  const supported=x=>x&&sources.has(x.sourceId)&&typeof x.conclusion==='string'&&x.conclusion.trim()&&x.asOf===d.valuationDate;
  const evidence=d.underwriting||{};
  for(const [key,label] of Object.entries({segments:'Segment forecasts and consolidated reconciliation',estimates:'Guidance / consensus / house estimate comparison',claims:'Security-by-security diluted equity and capital claims',commercial:'Customer, pricing, market-share and competitive diligence',assumptions:'Forecast assumption rationale and sensitivities',probabilities:'Scenario probability rationale and calibration limitations',excel:'Independent Excel recalculation and output reconciliation'})){
    if(!supported(evidence[key]))gaps.push(`${label}: dated supporting analysis missing.`);
  }
  const debt=debtPresentValue(d.debtSchedule,co.cur,d.valuationDate);
  if(co.debt>0&&(debt.error||Math.abs(debt.face-co.debt)>Math.max(1,co.debt*1e-6)||d.debtSchedule.instruments.some(i=>!sources.has(i.sourceId))))gaps.push('Complete sourced debt cash flows must reconcile to reported debt; refinancing and contractual covenants require review.');
  if(!Array.isArray(d.peers)||d.peers.length<2||d.peers.some(p=>!p.rationale||!p.differences||!sources.has(p.sourceId)))gaps.push('Peer economics, material differences and source references are missing.');
  if(co.prov==='LIVE'){
    const capital=capitalStructure(co,d);
    if(!capital.supported)gaps.push(...capital.issues.map(i=>'Capital / dilution: '+i));
    if(!Array.isArray(d.peers)||d.peers.filter(p=>peerApproval(d,p).approved).length<2)gaps.push('At least two explicitly APPROVED peers with dated revenue mix, growth, margin, returns and accounting assessments required.');
  }
  if(d.diligence?.some(i=>i.status==='RESOLVED'&&(!i.evidenceExcerpt||!i.testPerformed||!i.reviewedBy||i.reviewedBy===d.analyst)))gaps.push('Resolved diligence requires observed evidence, a performed test and a separate reviewer; selecting an assumption is insufficient.');
  return gaps;
}
