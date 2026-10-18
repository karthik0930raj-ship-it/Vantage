// Annual cash-free/debt-free acquisition model. All currency amounts use one unit.
import { capitalPlanErrors, capitalPlanBuyout, capitalPlanBid } from './sponsor-capital.js';
const sum = values => values.reduce((a, b) => a + b, 0);
const finite = Number.isFinite;
const between = (x, lo, hi) => finite(x) && x >= lo && x <= hi;
export function validateBuyout(a) {
  const errors = [];
  if (!a || typeof a !== 'object') return ['An underwriting case is required.'];
  if (!(finite(a.entryEv) && a.entryEv > 0 && finite(a.revenue) && a.revenue > 0 && finite(a.entryEbitda) && a.entryEbitda > 0)) errors.push('Entry EV, revenue and normalized entry EBITDA must be positive.');
  for (const k of ['feesPct','exitFeesPct','tax','sweep','managementPct']) if (!between(a[k],0,['tax','managementPct'].includes(k)?.99:1)) errors.push(`Invalid ${k}.`);
  for (const k of ['minCash','revolverLimit','revolverRate']) if (!finite(a[k]) || a[k]<0) errors.push(`Invalid ${k}.`);
  if (!between(a.hurdle,0,1) || !finite(a.exitMultiple) || a.exitMultiple<=0 || !finite(a.maxLeverage) || a.maxLeverage<=0 || !finite(a.minCoverage) || a.minCoverage<=0) errors.push('Valid return hurdle, exit multiple and covenants required.');
  if (!Array.isArray(a.years) || !a.years.length || a.years.length>10) errors.push('Supply 1–10 annual forecasts.');
  else a.years.forEach((y,i)=>{
    if(!y || !between(y.growth,-.99,2) || !between(y.margin,-1,1) || !between(y.daPct,0,1) || !between(y.capexPct,0,1) || !between(y.nwcPct,-1,1) || !finite(y.initiativeEbitda) || !finite(y.costToAchieve) || y.costToAchieve<0) errors.push(`Invalid operating forecast in year ${i+1}.`);
  });
  if(!between(a.openingNwcPct,-1,1)) errors.push('Opening working capital ratio required.');
  if(!Array.isArray(a.tranches)) errors.push('Supply a debt tranche array (empty for an all-equity deal).');
  else {
    const names = new Set();
    a.tranches.forEach(t=>{
      if(!t || !t.name || names.has(t.name) || !finite(t.amount) || t.amount<0 || !between(t.cashRate,0,1) || !between(t.pikRate,0,1) || !between(t.amort,0,1) || !between(t.oid,0,.99) || !Number.isInteger(t.maturity) || t.maturity<1) errors.push('Each debt tranche needs a unique name, amount, rates, OID, amortization and maturity.');
      if(t) names.add(t.name);
    });
  }
  if(a.capitalPlan&&errors.length===0)errors.push(...capitalPlanErrors(a));
  return errors;
}

export function buyout(a) {
  const errors=validateBuyout(a);
  if(errors.length)return {errors};
  if(a.capitalPlan)return capitalPlanBuyout(a);
  const debt=a.tranches.map(t=>({...t,balance:t.amount}));
  const face=sum(debt.map(t=>t.amount)),proceeds=sum(debt.map(t=>t.amount*(1-t.oid)));
  const fees=a.entryEv*a.feesPct,equity=a.entryEv+fees+a.minCash-proceeds;
  if(equity<=0)return {errors:['Sponsor equity must be positive; reduce acquisition debt.']};
  const sourcesUses={purchaseEv:a.entryEv,fees,openingCash:a.minCash,debtFace:face,oid:face-proceeds,debtProceeds:proceeds,sponsorEquity:equity,totalUses:a.entryEv+fees+a.minCash,totalSources:proceeds+equity};
  let revenue=a.revenue,nwc=revenue*a.openingNwcPct,cash=a.minCash,revolver=0;
  const rows=[];
  for(const [index,y] of a.years.entries()){
    const year=index+1,openingCash=cash,openingRevolver=revolver;
    revenue*=1+y.growth;
    const organicEbitda=revenue*y.margin,ebitda=organicEbitda+y.initiativeEbitda;
    const da=revenue*y.daPct,capex=revenue*y.capexPct,deltaNwc=revenue*y.nwcPct-nwc;
    nwc=revenue*y.nwcPct;
    const schedules=debt.map(t=>({name:t.name,opening:t.balance,cashInterest:t.balance*t.cashRate,pik:t.balance*t.pikRate,mandatory:0,sweep:0}));
    const interest=sum(schedules.map(t=>t.cashInterest))+openingRevolver*a.revolverRate;
    // Conservative cash taxes: no NOL benefit, PIK deduction or fee amortization shield.
    const taxes=Math.max(0,ebitda-y.costToAchieve-da-interest)*a.tax;
    const fcf=ebitda-y.costToAchieve-interest-taxes-capex-deltaNwc;
    debt.forEach((t,i)=>{t.balance+=schedules[i].pik;});
    const dues=debt.map(t=>year>=t.maturity?t.balance:Math.min(t.balance,t.amount*t.amort));
    const mandatoryDue=sum(dues);
    let available=cash+fcf;
    const draw=Math.min(Math.max(0,a.minCash+mandatoryDue-available),Math.max(0,a.revolverLimit-revolver));
    revolver+=draw;available+=draw;
    const shortfall=Math.max(0,a.minCash+mandatoryDue-available);
    debt.forEach((t,i)=>{
      const paid=Math.min(dues[i],Math.max(0,available-a.minCash));
      t.balance-=paid;available-=paid;schedules[i].mandatory=paid;
    });
    const revolverPay=Math.min(revolver,Math.max(0,available-a.minCash));
    revolver-=revolverPay;available-=revolverPay;
    let sweepBudget=Math.max(0,available-a.minCash)*a.sweep;
    // Tranche ordering defines contractual cash-sweep priority.
    debt.forEach((t,i)=>{
      const paid=Math.min(t.balance,sweepBudget);t.balance-=paid;sweepBudget-=paid;available-=paid;
      schedules[i].sweep=paid;schedules[i].ending=t.balance;
    });
    cash=available;
    const totalDebt=sum(debt.map(t=>t.balance))+revolver;
    const leverage=ebitda>0?totalDebt/ebitda:null,coverage=interest>0?ebitda/interest:null;
    const leverageHeadroom=ebitda*a.maxLeverage-totalDebt;
    const coverageHeadroom=ebitda-interest*a.minCoverage;
    const breach=shortfall>1e-7 || leverageHeadroom< -1e-7 || (interest>0&&coverageHeadroom< -1e-7);
    const cashCheck=cash-(openingCash+fcf+draw-sum(schedules.map(t=>t.mandatory+t.sweep))-revolverPay);
    const debtCheck=totalDebt-(sum(schedules.map(t=>t.opening+t.pik-t.mandatory-t.sweep))+openingRevolver+draw-revolverPay);
    rows.push({year,revenue,organicEbitda,ebitda,initiativeEbitda:y.initiativeEbitda,costToAchieve:y.costToAchieve,da,capex,deltaNwc,taxes,interest,fcf,draw,revolverPay,revolver,cash,totalDebt,leverage,coverage,leverageHeadroom,coverageHeadroom,shortfall,breach,cashCheck,debtCheck,tranches:schedules});
  }
  const last=rows.at(-1),exitEv=Math.max(0,last.ebitda*a.exitMultiple),exitFees=exitEv*a.exitFeesPct;
  const rawExitEquity=exitEv-exitFees-last.totalDebt+cash;
  const exitEquity=Math.max(0,rawExitEquity),management= Math.max(0,exitEquity-equity)*a.managementPct;
  const sponsorExit=exitEquity-management,breached=rows.some(r=>r.breach);
  const mechanicalMoic=sponsorExit/equity,mechanicalIrr=mechanicalMoic**(1/rows.length)-1;
  const entryMultiple=a.entryEv/a.entryEbitda;
  const attribution={organicEarnings:(last.organicEbitda-a.entryEbitda)*entryMultiple,initiatives:last.initiativeEbitda*entryMultiple,multipleChange:last.ebitda*(a.exitMultiple-entryMultiple),enterpriseFloor:Math.max(0,-last.ebitda*a.exitMultiple),debtReduction:face-last.totalDebt,cashBuild:cash-a.minCash,entryFees:-fees,oid:-(face-proceeds),exitFees:-exitFees,management:-management,equityFloor:Math.max(0,-rawExitEquity)};
  const attributionCheck=sum(Object.values(attribution))-(sponsorExit-equity);
  return {errors:[],sourcesUses,rows,equity,entryMultiple,exitEv,exitFees,exitEquity,management,sponsorExit,breached,mechanicalMoic,mechanicalIrr,moic:breached?null:mechanicalMoic,irr:breached?null:mechanicalIrr,attribution,attributionCheck};
}

// Fixed face debt and operating plan: entry price only changes fees and sponsor equity.
export function maximumBid(a){
  const r=buyout(a);if(r.errors.length||r.breached)return {value:null,reason:'Resolve invalid inputs, liquidity or covenant failures before solving a bid.'};
  if(a.capitalPlan)return capitalPlanBid(a,buyout);
  const growth=(1+a.hurdle)**a.years.length;
  const equityBudget=r.exitEquity*(1-a.managementPct)/(growth-a.managementPct);
  const value=(equityBudget+r.sourcesUses.debtProceeds-a.minCash)/(1+a.feesPct);
  if(!(value>0))return {value:null,reason:'No positive price meets the hurdle.'};
  const check=buyout({...a,entryEv:value});
  return {value,impliedMultiple:value/a.entryEbitda,irr:check.irr,reason:'Fixed debt face amounts; no interim distributions; management participates only in equity gains.'};
}

// Optional policy solve. The analyst supplies limits; these are not lender commitments.
// Tranche proportions, rates, OID and maturities stay fixed as total debt is resized.
export function debtCapacity(a,policy){
  const errors=validateBuyout(a);
  if(a?.capitalPlan)errors.push('Automatic debt-capacity sizing is unavailable for the optional capital plan; underwrite explicit financing and use the fixed-terms cash-flow bid solve.');
  if(!policy||!finite(policy.maxDebtEbitda)||policy.maxDebtEbitda<=0||!between(policy.maxDebtToEv,0,1)||!between(policy.minEquityPct,0,1))errors.push('Supply maximum debt/EBITDA, debt/EV and minimum equity fractions.');
  const face=sum((Array.isArray(a?.tranches)?a.tranches:[]).map(t=>t?.amount||0));
  if(!(face>0))errors.push('Positive tranche amounts are required to define the financing mix.');
  if(errors.length)return{value:null,errors};
  const netFactor=sum(a.tranches.map(t=>t.amount*(1-t.oid)))/face;
  const uses=a.entryEv*(1+a.feesPct)+a.minCash;
  const caps={entryLeverage:policy.maxDebtEbitda*a.entryEbitda,loanToValue:policy.maxDebtToEv*a.entryEv,equityFloor:uses*(1-policy.minEquityPct)/netFactor};
  const upper=Math.min(...Object.values(caps));
  const at=amount=>buyout({...a,tranches:a.tranches.map(t=>({...t,amount:t.amount/face*amount}))});
  const zero=at(0);
  if(zero.errors.length||zero.breached)return{value:null,errors:['Operating plan fails liquidity/covenants even without term debt.'],caps};
  let low=0,high=upper;
  const ceiling=at(high);
  if(!ceiling.errors.length&&!ceiling.breached)low=high;
  else for(let i=0;i<70;i++){const mid=(low+high)/2,r=at(mid);if(!r.errors.length&&!r.breached)low=mid;else high=mid;}
  const result=at(low),inputs={...a,tranches:a.tranches.map(t=>({...t,amount:t.amount/face*low}))};
  return{value:low,errors:[],caps,inputs,result,binding:low<upper-1e-5?'Forecast liquidity / covenants':Object.keys(caps).find(k=>Math.abs(caps[k]-upper)<1e-5),convention:'Maximum modeled debt under supplied entry limits and base-case annual constraints, with fixed tranche mix. No financing commitment or downside underwriting implied.'};
}

export function capacityBid(a,policy){
  const errors=validateBuyout(a);if(errors.length)return{value:null,reason:errors.join(' ')};
  if(!finite(policy?.maxPrice)||policy.maxPrice<=0)return{value:null,reason:'Supply a positive maximum search price.'};
  const at=price=>debtCapacity({...a,entryEv:price},policy);
  const floor=Math.max(a.entryEbitda*1e-6,1e-6),first=at(floor);
  if(first.errors.length)return{value:null,reason:first.errors.join(' ')};
  const feasible=r=>!r.errors.length&&finite(r.result.irr)&&r.result.irr>=a.hurdle;
  if(!feasible(first))return{value:null,reason:'No feasible low-price starting point; review the operating case.'};
  let low=floor,high=policy.maxPrice;
  if(high<=floor)return{value:null,reason:'Search ceiling must exceed the minimum positive price.'};
  const ceiling=at(high);
  if(feasible(ceiling))return{value:high,irr:ceiling.result.irr,capacity:ceiling,capped:true,reason:'Search ceiling remains feasible; no maximum price has been established. Increase maxPrice.'};
  for(let i=0;i<70;i++){const mid=(low+high)/2;if(feasible(at(mid)))low=mid;else high=mid;}
  const capacity=at(low);
  return{value:low,irr:capacity.result.irr,impliedMultiple:low/a.entryEbitda,capacity,capped:false,reason:'Debt re-sized at every price under supplied entry limits and base-case cash/covenant constraints. Fixed tranche mix; annual model; financing and downside diligence still required.'};
}

export function sponsorCases(a){
  return [
    ['Base',a],
    ['Downside',{...a,exitMultiple:Math.max(.1,a.exitMultiple-2),years:a.years.map(y=>({...y,growth:Math.max(-.99,y.growth-.05),margin:y.margin-.03,initiativeEbitda:0}))}],
    ['Severe',{...a,...(a.capitalPlan?{capitalPlan:{...a.capitalPlan,refinancings:a.capitalPlan.refinancings.map(r=>({...r,cashRate:r.cashRate+.02}))}}:{}),exitMultiple:Math.max(.1,a.exitMultiple-3),tranches:a.tranches.map(t=>({...t,cashRate:t.cashRate+.02})),revolverRate:a.revolverRate+.02,years:a.years.map(y=>({...y,growth:Math.max(-.99,y.growth-.1),margin:y.margin-.05,initiativeEbitda:0,capexPct:Math.min(1,y.capexPct+.01)}))}],
    ['No multiple expansion',{...a,exitMultiple:Math.min(a.exitMultiple,a.entryEv/a.entryEbitda)}]
  ].map(([name,inputs])=>({name,inputs,result:buyout(inputs)}));
}

export function buyoutReadiness(a){
  const issues=[];
  if(a.provenance!=='VERIFIED')issues.push('Financial inputs are not independently verified.');
  const sources=new Map((a.sources||[]).map(s=>[s.id,s]));
  for(const k of ['financials','qoe','financing','ownership','exit']){
    const source=sources.get(a.evidence?.[k]);
    if(!source || !source.location || !source.asOf)issues.push(`Dated ${k} evidence is missing.`);
  }
  if(!a.analyst?.trim())issues.push('Name the underwriting analyst.');
  for(const k of ['thesis','ownership','valueCreation','downside','exit','recommendation'])if(!a.memo?.[k]?.trim())issues.push(`Complete the ${k} investment note.`);
  if(!a.diligence?.length)issues.push('Diligence register is empty.');
  for(const d of a.diligence||[])if(!d.owner || !d.question || !d.killCriterion || d.status!=='RESOLVED' || !sources.has(d.sourceId))issues.push(`Open or unsupported diligence: ${d.question||'unnamed item'}.`);
  return issues;
}

export function buyoutMemo(a){
  const cases=sponsorCases(a),base=cases[0].result,bid=maximumBid(a),issues=buyoutReadiness(a);
  const sized=a.financingPolicy?capacityBid(a,a.financingPolicy):null;
  const fmt=x=>finite(x)?x.toFixed(2):'WITHHELD';
  const headings={thesis:'Investment thesis',ownership:'Ownership and control',valueCreation:'Value creation plan',downside:'Downside and rejection criteria',exit:'Exit underwriting',recommendation:'Recommendation'};
  return `# ${a.name} — investment committee discussion\n\nAll amounts: ${a.currency}. ${a.provenance}. Not independently approved.\n\n`+
    `## Decision in brief\n${a.memo?.recommendation||'Recommendation withheld pending diligence.'}\n\nBase return: ${finite(base.irr)?(base.irr*100).toFixed(2)+'%':'WITHHELD'} against a ${(a.hurdle*100).toFixed(1)}% hurdle. ${issues.length} unresolved readiness exceptions.\n\n`+
    Object.entries(a.memo||{}).filter(([k])=>k!=='recommendation').map(([k,v])=>`## ${headings[k]||k}\n${v||'Incomplete'}\n`).join('\n')+
    `\n## Returns and price discipline\nEntry EV: ${fmt(a.entryEv)}\nSponsor equity: ${fmt(base.equity)}\nMaximum EV at ${(a.hurdle*100).toFixed(1)}% hurdle: ${fmt(bid.value)}\n${bid.reason}\n\n`+
    (sized?`Debt-resized policy price: ${fmt(sized.value)}${sized.capped?' (search ceiling; maximum not established)':''}. ${sized.reason}\n\n`:'')+
    '| Case | IRR | MOIC | Financing breach |\n|---|---:|---:|---|\n'+cases.map(c=>`| ${c.name} | ${finite(c.result.irr)?(c.result.irr*100).toFixed(2)+'%':'WITHHELD'} | ${fmt(c.result.moic)} | ${Boolean(c.result.breached)} |`).join('\n')+
    '\n\n## Readiness exceptions\n'+(issues.length?issues.map(i=>'- '+i).join('\n'):'Ready for independent review; this is not approval.')+
    '\n\n## Diligence\n'+(a.diligence||[]).map(d=>`- ${d.question} | Owner: ${d.owner} | Kill criterion: ${d.killCriterion} | ${d.status}`).join('\n')+
    '\n\n## Sources\n'+(a.sources||[]).map(s=>`- ${s.id}: ${s.location} (${s.asOf})`).join('\n')+
    (a.capitalPlan?'\n\n## Explicit capital plan\n'+base.convention+'\n\n| Year | Sponsor distributions | Rollover distributions | Preferred distributions | NOL closing |\n|---|---:|---:|---:|---:|\n'+base.rows.map(y=>`| ${y.year} | ${fmt(y.waterfall.sponsor)} | ${fmt(y.waterfall.rollover)} | ${fmt(y.waterfall.preferred)} | ${fmt(y.nolClosing)} |`).join('\n')+'\n':'')+
    '\n\n## Conventions\nCash-free/debt-free entry. Debt proceeds net of OID. Beginning-balance cash interest and PIK. Original-principal amortization; bullet maturity. Revolver repaid before ordered term-debt sweep. '+(a.capitalPlan?'Optional capital-plan terms above control refinancing, distributions, preferred claims, rollover and supplied tax rules.':'No automatic refinancing, tax shield from PIK/NOLs, or interim distributions.')+' Management participates in positive equity gains. Exit fees deducted. Returns withheld on financing or covenant failure. Scenario shocks are illustrative, not probability forecasts.\n';
}
