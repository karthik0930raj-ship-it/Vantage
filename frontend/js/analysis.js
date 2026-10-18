import { S, baseFor, scenFor, irmFor } from './state.js';
import { byTicker } from './data.js';
import { dcf, capm, compsAnalysis, runScen, netClaims, bankEquity } from './engines.js';
import { tieOuts, sectorRoute, industryPrior, viabilitySolve, solvencyGate, computeDispersion, lboFeasibilityGate, evalLedger, confidenceWeightedVal, riskIndex, ratingDecision, positionSizing, governancePack } from './irm.js';
import { blankDossier, reviewStatus, linkedForecast } from './research.js';import { debtPresentValue, calibrationStatus } from './underwriting.js';
import { applyCapitalStructure } from './capital-structure.js';

// All displays and exports consume this same calculation path.
export function analysisFor(ticker){
  const dossier=S.review[ticker]??blankDossier(),e=dossier.companyEvidence,capitalCo=applyCapitalStructure(byTicker(ticker),dossier);
  const debt=debtPresentValue(dossier.debtSchedule,capitalCo.cur,dossier.valuationDate);
  const debtSupported=!debt.error&&Math.abs(debt.face-capitalCo.debt)<=Math.max(1,capitalCo.debt*1e-6)&&dossier.debtSchedule.instruments.every(i=>dossier.sources.some(s=>s.id===i.sourceId));
  const evidence={debtMaturities18m:debtSupported?debt.maturities18m:capitalCo.debt===0?0:null,goingConcern:e&&dossier.sources.some(s=>s.id===e.sourceId)?e.goingConcern:null};
  const co={...capitalCo,...evidence},base=baseFor(ticker),irm=irmFor(ticker);
  const dcfRes=dcf(base),compsRes=compsAnalysis(co,S.excl);
  const discount=capm({rf:base.rf,beta:base.beta??co.beta,erp:base.erp,preTaxDebt:base.preTaxDebt,tax:base.tax,mktCap:co.price*(co.capitalBridge?.supported?co.capitalBridge.dilutedShares:co.shares),debt:co.capitalBridge?.supported?co.capitalBridge.valuationDebt:co.debt,debtMarket:co.capitalBridge?.convertedDebt>0?null:base.debtMarket,sizePremium:base.sizePremium,betaProv:base.betaProv});
  if(base.debtMarketBasis)discount.why+=' '+base.debtMarketBasis;
  // Financial institutions: FCFF is blocked by design, so the base value comes from the
  // justified P/B path (P/B-primary; the DDM is a cross-check unless a reviewer weights
  // it in via irm.bankWDDM). Scenario paths normalize ROE to the stressed income.
  const bank=/bank|financial|insurance/i.test(co.sector||'');
  const bankVal=bank&&Number.isFinite(discount.re)?bankEquity(co,discount.re,{wDDM:irm.bankWDDM??0}):null;
  const raw=base.forecastRows?scenFor(ticker).map(s=>{
    const model=linkedForecast(dossier,s.ov);
    const r=model.error||!model.passed?{error:model.error||'Scenario liquidity fails. Model funding before valuing this scenario.'}:dcf({...base,forecastRows:model.rows,forecastCashFlows:model.quarterRows?.map((r,i)=>({date:r.endDate,fcff:r.fcff,year:1+Math.floor(i/4)}))??null,wacc:base.wacc+s.ov.wacc,tgr:s.ov.tgr});
    return{...s,price:r.price,r};
  }):runScen(co,base,scenFor(ticker));
  if(bankVal&&!raw.some(s=>Number.isFinite(s.price))){
    // Bank scenarios: ±20% reported net income (dividends held, so payout absorbs the shock)
    // against Re ±2pp. Value stays on the reported-equity basis the DCF cannot provide here.
    const ni=co.ltm?.netIncome??co.hist?.[4]?.netIncome??0,baseRoe=ni>0&&Number.isFinite(co.hist?.[4]?.equity)&&co.hist[4].equity>0?ni/co.hist[4].equity:null;
    [[0.8,0.02],[1,0],[1.2,-0.01]].forEach(([mult,reD],i)=>{
      const v=bankEquity({...co,ltm:{...co.ltm,netIncome:ni*mult}},discount.re+reD,{normalizedRoe:Number.isFinite(baseRoe)?baseRoe*mult:null,wDDM:0});
      if(Number.isFinite(v?.value)){raw[i].price=v.value;raw[i].r={};}
    });
  }
  const scenarioPrices={bear:raw[0].price??null,base:raw[1].price??null,bull:raw[2].price??null};
  const prior={bear:raw[0].prob,base:raw[1].prob,bull:raw[2].prob};
  const ledgerRes=evalLedger(prior,irm.adjustments,scenarioPrices);
  const valid=raw.every(s=>Number.isFinite(s.price))&&ledgerRes.sumValid;
  const scen=raw.map((s,i)=>({...s,prob:ledgerRes.weights[['bear','base','bull'][i]]}));
  if(!valid){ledgerRes.v_pw=null;ledgerRes.band=[null,null];ledgerRes.why='Scenario value unavailable: resolve invalid forecasts or probabilities before weighting outcomes.';}
  const precPx=precedentValue(co),basePx=bankVal?.value??dcfRes.price??null,bearPx=scenarioPrices.bear,bullPx=scenarioPrices.bull;
  const tieOutsRes=tieOuts(co),route=sectorRoute(co),indPrior=industryPrior(co,compsRes.peers);
  const viability=viabilitySolve({Q:irm.Q,X0:irm.X0,m:irm.m,C:irm.C,K:irm.K,T:irm.T});
  const quarterlyRecovery=dossier.quarterlyStatement&&base.forecastRows?linkedForecast(dossier):null;
  const recoveryPath=dossier.quarterlyStatement?(quarterlyRecovery?.passed?datedRecoveryCashFlows(quarterlyRecovery.quarterRows,dossier.valuationDate):null):base.forecastRows?.slice(0,2).map((r,i)=>({month:12*(i+1),fcf:r.cfo+r.cfi,cash:r.cash}));
  const gateRes=solvencyGate(co,viability,recoveryPath),D=computeDispersion(bullPx,bearPx),tvPct=dcfRes.tvShare??null,lboGate=lboFeasibilityGate(co);
  const methods=[{name:'Trading comps',value:compsRes.blend,conf:irm.conf.comps},{name:'Verified precedent transactions',value:precPx,conf:irm.conf.precedent},{name:bankVal?'Bank equity (P/B · DDM)':'DCF',value:basePx,conf:irm.conf.dcf}];
  const cwRes=confidenceWeightedVal(methods),riskRows=irm.riskRows,rIndex=riskIndex(co,riskRows);
  // One claims definition everywhere: the DCF bridge, the rating triggers and the
  // precedent bridge all use netClaims (debt + preferred + minorities + pension +
  // leases − non-operating assets), so triangulation compares the same capital structure.
  const claims=netClaims(co);
  const interest=co.ltm?.basis==='LTM'?co.ltm.interest:co.hist?.[4]?.interest,ebitda=co.ltm?.ebitda,netDebt=claims;
  const coverage=Number.isFinite(interest)&&interest>0&&Number.isFinite(ebitda)?ebitda/interest:interest===0?99:null;
  const ndEbitda=ebitda>0&&claims!=null?claims/ebitda:null;
  // Earnings volatility from reported history feeds the erReq hurdle disclosure (§14.1).
  const niHist=(co.hist||[]).map(h=>h?.netIncome).filter(Number.isFinite),gSig=[];
  for(let i=1;i<niHist.length;i++)if(niHist[i-1]>0)gSig.push(niHist[i]/niHist[i-1]-1);
  const sigmaEps=gSig.length>=2?clamp(Math.sqrt(gSig.reduce((s,g)=>s+g*g,0)/gSig.length-Math.pow(gSig.reduce((a,b)=>a+b,0)/gSig.length,2)),0.02,0.5):null;
  const decision=ratingDecision({P:co.price,V_base:basePx,V_bear:bearPx,V_PW:ledgerRes.v_pw,V_CW:cwRes.v_cw,R_idx:rIndex.r_idx,D,coverage,ndEbitda,tvPct,B:irm.B,L:irm.L,Re:discount.re,horizonYears:irm.horizonYears,dividendYield:co.divYield??0,sigmaEps});
  const review=reviewStatus(co,base,valid?scen:raw,dossier,{version:'VANTAGE 2.0',irm,comps:compsRes,exclusions:[...S.excl]});
  const calibration=calibrationStatus(dossier,co,base);
  if(!review.approved){decision.modelRating=decision.dualRating||decision.rating;decision.rating=co.prov==='DEMO'?'DEMO — NO INVESTMENT RATING':'REVIEW REQUIRED';decision.dualRating=null;decision.rationale='Investment action is withheld until evidence, financial checks and independent review are complete.';}
  const outcomes=scen.map(s=>({p:s.prob,r:Number.isFinite(s.price)&&co.price>0?Math.max(-1,s.price/co.price-1):NaN}));
  // Kelly consumes the Monte Carlo sample when one has been run (a real return
  // distribution), falling back to the three-point scenario ledger otherwise.
  const mcPx=S.mc?.res?.px;
  const sizing=positionSizing({outcomes,sample:Array.isArray(mcPx)&&mcPx.length>=100&&co.price>0?mcPx.map(p=>Math.max(-1,p/co.price-1)):null,bMax:irm.bMax,lMax:1,lambda:irm.lambda,sigmaTarget:irm.sigmaTarget,beta:co.beta,adv:co.adv??0,nav:irm.nav,buffer:irm.buffer});
  sizing.modelSize=sizing.s;sizing.s=0;
  sizing.releaseBlocked='IRM outcome validation and independently authenticated authorization are not implemented. Model sizing is diagnostic only.';
  decision.modelRating=decision.modelRating||decision.dualRating||decision.rating;
  decision.rating=!calibration.documented?'NO RATING — generic defaults; company-calibrated underwriting required':'NO RATING — independent review and outcome validation required';decision.dualRating=null;
  decision.rationale=calibration.reason+' No investment rating or position allocation is released.';
  decision.modelRating=null; // Uncalibrated taxonomy is not a company recommendation, including in JSON exports.
  review.warnings.push(sizing.releaseBlocked);
  const gov=governancePack(co,decision,sizing,tieOutsRes);
  return{co,base,irm,dcfRes,compsRes,scen,scenarioPrices,ledgerRes,precPx,basePx,bearPx,bullPx,tieOutsRes,route,indPrior,viability,gateRes,D,tvPct,lboGate,methods,cwRes,riskRows,rIndex,interest,ebitda,netDebt,coverage,ndEbitda,decision,sizing,gov,review,dossier,bankVal,discount,sigmaEps,calibration};
}
export function verifiedTransactions(co){return(co.transactions||[]).filter(t=>t.verified===true&&/^https?:\/\//.test(t.source||'')&&t.currency===co.cur&&Number.isFinite(t.ev)&&t.ebitda>0&&t.date&&t.target&&t.acquirer).map(t=>({...t,t:t.target,a:t.acquirer,d:t.date,m:t.ev/t.ebitda,pr:t.premium??null,k:t.type||'UNSPECIFIED'}));}
export function precedentValue(co){const tx=verifiedTransactions(co);if(!tx.length||!(co.ltm?.ebitda>0)||!(co.sharesDil>0))return null;const claims=netClaims(co);if(claims==null)return null;const ms=tx.map(t=>t.m).sort((a,b)=>a-b),mid=(ms.length-1)/2,m=(ms[Math.floor(mid)]+ms[Math.ceil(mid)])/2;return Math.max(0,m*co.ltm.ebitda-claims)/co.sharesDil;}
export function datedRecoveryCashFlows(rows,valuationDate){
  const anchor=Date.parse(valuationDate);
  if(!Number.isFinite(anchor)||!Array.isArray(rows))return null;
  const start=new Date(anchor),year=start.getUTCFullYear()+2,month=start.getUTCMonth(),day=Math.min(start.getUTCDate(),new Date(Date.UTC(year,month+1,0)).getUTCDate());
  const horizon=Date.UTC(year,month,day),path=[];let previous=anchor;
  for(const [i,r] of rows.entries()){
    const end=Date.parse(r.endDate);
    if(!Number.isFinite(end)||end<=previous)return null;
    previous=end;
    if(end<=horizon){
      let fcf=[r.cfo,r.cfi].every(Number.isFinite)?r.cfo+r.cfi:null,fcfBasis='PERIOD';
      if(end===horizon){
        const four=rows.slice(Math.max(0,i-3),i+1),startOfFour=i>=4?Date.parse(rows[i-4].endDate):anchor,days=(end-startOfFour)/86400000;
        fcf=four.length===4&&days>=330&&days<=400&&four.every(q=>[q.cfo,q.cfi].every(Number.isFinite))?four.reduce((n,q)=>n+q.cfo+q.cfi,0):null;
        fcfBasis='TRAILING_FOUR_QUARTERS';
      }
      path.push({month:end===horizon?24:24*(end-anchor)/(horizon-anchor),endDate:r.endDate,fcf,fcfBasis,cash:r.cash});
    }
  }
  // No interpolation or invented terminal cash balance: without a forecast exactly
  // at 24 calendar months, solvencyGate correctly leaves recovery INCOMPLETE.
  return path;
}
function clamp(x,a,b){return Math.min(b,Math.max(a,x));}
