// Optional, explicit sponsor capital plan. No lender commitments or tax rules inferred.
const finite=Number.isFinite,sum=xs=>xs.reduce((a,b)=>a+b,0),fraction=x=>finite(x)&&x>=0&&x<=1;
export function capitalPlanErrors(a){
 const p=a.capitalPlan,e=[];if(!p||typeof p!=='object')return ['A capitalPlan object is required.'];
 if(!finite(p.rolloverEquity)||p.rolloverEquity<0||!fraction(p.optionPoolPct)||p.optionPoolPct+a.managementPct>1)e.push('Supply nonnegative rollover equity and an explicit option gain pool; management plus option participation cannot exceed 100%.');
 if(!p.preferred||!finite(p.preferred.amount)||p.preferred.amount<0||!fraction(p.preferred.annualAccrualRate))e.push('Supply preferred amount and annual accrual rate (zero amount for no preferred).');
 if(!p.tax||!finite(p.tax.openingNol)||p.tax.openingNol<0||!fraction(p.tax.maxNolUsePct)||!fraction(p.tax.interestDeductionPct)||typeof p.tax.pikDeductible!=='boolean')e.push('Supply opening NOL, taxable-income utilization limit, interest deduction fraction and explicit PIK deductibility.');
 if(!Array.isArray(p.refinancings))e.push('Supply a refinancing array; empty means no refinancing.');
 else {const used=new Set();for(const r of p.refinancings){const key=r?.year+':'+r?.tranche;if(!r||!Number.isInteger(r.year)||r.year<1||r.year>a.years.length||!a.tranches.some(t=>t.name===r.tranche)||used.has(key)||!finite(r.face)||r.face<=0||!fraction(r.cashRate)||!fraction(r.pikRate)||!fraction(r.amort)||!fraction(r.oid)||r.oid>=1||!fraction(r.feesPct)||!Number.isInteger(r.maturity)||r.maturity<r.year||!a.sources?.some(s=>s.id===r.sourceId))e.push('Every refinancing needs a unique year/tranche, positive face, complete rates/OID/fees/maturity and registered source.');used.add(key);}}
 if(a.years.some(y=>!fraction(y.distributionPct)))e.push('Supply an annual distributionPct for each capital-plan year (zero means none).');
 return e;
}
function irr(flows){if(flows.slice(1).every(x=>x===0))return -1;const npv=r=>flows.reduce((s,v,i)=>s+v/(1+r)**i,0);let lo=-.999999,hi=1;while(npv(hi)>0&&hi<1e6)hi*=2;if(npv(hi)>0)return null;for(let i=0;i<200;i++){const m=(lo+hi)/2;if(npv(m)>0)lo=m;else hi=m;}return(lo+hi)/2;}
export function capitalPlanBuyout(a){
 const errors=capitalPlanErrors(a);if(errors.length)return{errors};
 const p=a.capitalPlan,debt=a.tranches.map(t=>({...t,balance:t.amount})),face=sum(debt.map(t=>t.amount)),proceeds=sum(debt.map(t=>t.amount*(1-t.oid)));
 const fees=a.entryEv*a.feesPct,totalUses=a.entryEv+fees+a.minCash,totalCommon=totalUses-proceeds-p.preferred.amount,equity=totalCommon-p.rolloverEquity;
 if(!(equity>0&&totalCommon>0))return{errors:['Sponsor common equity must be positive after rollover and preferred funding.']};
 const sponsorOwnership=equity/totalCommon,rolloverOwnership=p.rolloverEquity/totalCommon;
 const sourcesUses={purchaseEv:a.entryEv,fees,openingCash:a.minCash,debtFace:face,oid:face-proceeds,debtProceeds:proceeds,preferredEquity:p.preferred.amount,rolloverEquity:p.rolloverEquity,sponsorEquity:equity,totalUses,totalSources:proceeds+p.preferred.amount+p.rolloverEquity+equity};
 let revenue=a.revenue,nwc=revenue*a.openingNwcPct,cash=a.minCash,revolver=0,nol=p.tax.openingNol,preferredClaim=p.preferred.amount,commonUnreturned=totalCommon;
 let sponsorDistributions=0,rolloverDistributions=0,preferredDistributions=0,optionDistributions=0,managementDistributions=0,totalDistributions=0,defaulted=false;
 const waterfall=amount=>{const preferred=Math.min(amount,preferredClaim);preferredClaim-=preferred;const common=amount-preferred,capitalReturned=Math.min(common,commonUnreturned);commonUnreturned-=capitalReturned;const gains=common-capitalReturned,option=gains*p.optionPoolPct,management=gains*a.managementPct,commonNet=common-option-management;return{preferred,option,management,sponsor:commonNet*sponsorOwnership,rollover:commonNet*rolloverOwnership,total:amount};};
 const rows=[];
 for(const[index,y]of a.years.entries()){
  const year=index+1,openingCash=cash,openingRevolver=revolver,openingNol=nol,openingDebt=sum(debt.map(t=>t.balance)),preferredOpening=preferredClaim;
  preferredClaim*=1+p.preferred.annualAccrualRate;
  let refiProceeds=0,refiRepayment=0,refiFees=0;const refinancings=[];
  for(const r of p.refinancings.filter(r=>r.year===year)){const t=debt.find(t=>t.name===r.tranche),repaid=t.balance,netProceeds=r.face*(1-r.oid),fee=r.face*r.feesPct;Object.assign(t,{amount:r.face,balance:r.face,cashRate:r.cashRate,pikRate:r.pikRate,amort:r.amort,oid:r.oid,maturity:r.maturity});refiProceeds+=netProceeds;refiRepayment+=repaid;refiFees+=fee;refinancings.push({tranche:r.tranche,repaid,face:r.face,netProceeds,fee,sourceId:r.sourceId});}
  revenue*=1+y.growth;const organicEbitda=revenue*y.margin,ebitda=organicEbitda+y.initiativeEbitda,da=revenue*y.daPct,capex=revenue*y.capexPct,deltaNwc=revenue*y.nwcPct-nwc;nwc=revenue*y.nwcPct;
  const schedules=debt.map(t=>({name:t.name,opening:t.balance,cashInterest:t.balance*t.cashRate,pik:t.balance*t.pikRate,mandatory:0,sweep:0})),interest=sum(schedules.map(t=>t.cashInterest))+openingRevolver*a.revolverRate,pik=sum(schedules.map(t=>t.pik));
  const taxableBeforeNol=ebitda-y.costToAchieve-da-(interest+(p.tax.pikDeductible?pik:0))*p.tax.interestDeductionPct;
  const nolUsed=Math.min(nol,Math.max(0,taxableBeforeNol)*p.tax.maxNolUsePct);nol=nol-nolUsed+Math.max(0,-taxableBeforeNol);
  const taxes=Math.max(0,taxableBeforeNol-nolUsed)*a.tax,fcf=ebitda-y.costToAchieve-interest-taxes-capex-deltaNwc;
  debt.forEach((t,i)=>{t.balance+=schedules[i].pik;});const dues=debt.map(t=>year>=t.maturity?t.balance:Math.min(t.balance,t.amount*t.amort)),mandatoryDue=sum(dues);
  let available=cash+fcf+refiProceeds-refiRepayment-refiFees;
  const draw=Math.min(Math.max(0,a.minCash+mandatoryDue-available),Math.max(0,a.revolverLimit-revolver));revolver+=draw;available+=draw;
  const shortfall=Math.max(0,a.minCash+mandatoryDue-available);
  debt.forEach((t,i)=>{const paid=Math.min(dues[i],Math.max(0,available-a.minCash));t.balance-=paid;available-=paid;schedules[i].mandatory=paid;});
  const revolverPay=Math.min(revolver,Math.max(0,available-a.minCash));revolver-=revolverPay;available-=revolverPay;let sweepBudget=Math.max(0,available-a.minCash)*a.sweep;
  debt.forEach((t,i)=>{const paid=Math.min(t.balance,sweepBudget);t.balance-=paid;sweepBudget-=paid;available-=paid;schedules[i].sweep=paid;schedules[i].ending=t.balance;});
  const totalDebt=sum(debt.map(t=>t.balance))+revolver,leverage=ebitda>0?totalDebt/ebitda:null,coverage=interest>0?ebitda/interest:null,leverageHeadroom=ebitda*a.maxLeverage-totalDebt,coverageHeadroom=ebitda-interest*a.minCoverage;
  const breach=shortfall>1e-7||leverageHeadroom< -1e-7||(interest>0&&coverageHeadroom< -1e-7);
  defaulted=defaulted||breach;
  const distribution=defaulted?0:Math.max(0,available-a.minCash)*y.distributionPct,w=waterfall(distribution);available-=distribution;cash=available;
  sponsorDistributions+=w.sponsor;rolloverDistributions+=w.rollover;preferredDistributions+=w.preferred;optionDistributions+=w.option;managementDistributions+=w.management;totalDistributions+=distribution;
  const cashCheck=cash-(openingCash+fcf+refiProceeds-refiRepayment-refiFees+draw-sum(schedules.map(t=>t.mandatory+t.sweep))-revolverPay-distribution);
  const debtCheck=totalDebt-(openingDebt+refinancings.reduce((s,r)=>s+r.face-r.repaid,0)+pik-sum(schedules.map(t=>t.mandatory+t.sweep))+openingRevolver+draw-revolverPay);
  rows.push({year,revenue,organicEbitda,ebitda,initiativeEbitda:y.initiativeEbitda,costToAchieve:y.costToAchieve,da,capex,deltaNwc,interest,pik,taxableBeforeNol,openingNol,nolUsed,nolClosing:nol,taxes,fcf,refinancings,refiProceeds,refiRepayment,refiFees,draw,revolverPay,revolver,cash,totalDebt,leverage,coverage,leverageHeadroom,coverageHeadroom,shortfall,breach,cashCheck,debtCheck,tranches:schedules,distribution,waterfall:w,preferredOpening,preferredClosing:preferredClaim});
 }
 const last=rows.at(-1),exitEv=Math.max(0,last.ebitda*a.exitMultiple),exitFees=exitEv*a.exitFeesPct,rawExitEquity=exitEv-exitFees-last.totalDebt+cash,exitEquity=Math.max(0,rawExitEquity),exitWaterfall=waterfall(exitEquity),sponsorExit=exitWaterfall.sponsor,management=managementDistributions+exitWaterfall.management,breached=rows.some(r=>r.breach);
 const sponsorCashFlows=[-equity,...rows.map(r=>r.waterfall.sponsor)];sponsorCashFlows[sponsorCashFlows.length-1]+=sponsorExit;
 const mechanicalMoic=(sponsorExit+sponsorDistributions)/equity,mechanicalIrr=irr(sponsorCashFlows),entryMultiple=a.entryEv/a.entryEbitda;
 const attribution={organicEarnings:(last.organicEbitda-a.entryEbitda)*entryMultiple,initiatives:last.initiativeEbitda*entryMultiple,multipleChange:last.ebitda*(a.exitMultiple-entryMultiple),enterpriseFloor:Math.max(0,-last.ebitda*a.exitMultiple),debtReduction:face-last.totalDebt,cashBuild:cash-a.minCash,entryFees:-fees,oid:-(face-proceeds),exitFees:-exitFees,distributions:totalDistributions,management:-management,options:-(optionDistributions+exitWaterfall.option),preferredGain:-(preferredDistributions+exitWaterfall.preferred-p.preferred.amount),rolloverGain:-(rolloverDistributions+exitWaterfall.rollover-p.rolloverEquity),equityFloor:Math.max(0,-rawExitEquity)};
 return{errors:[],sourcesUses,rows,equity,totalCommon,sponsorOwnership,rolloverOwnership,entryMultiple,exitEv,exitFees,exitEquity,management,sponsorExit,sponsorDistributions,sponsorCashFlows,totalDistributions,exitWaterfall,breached,mechanicalMoic,mechanicalIrr,moic:breached?null:mechanicalMoic,irr:breached?null:mechanicalIrr,attribution,attributionCheck:sum(Object.values(attribution))-(sponsorExit+sponsorDistributions-equity),convention:'Annual periods; all refinancing occurs at year start using explicit sourced terms. Preferred is external, nonparticipating and accrues annually; distributions repay its accrued claim before common capital, then common gains incur option/management participation and split pro rata with rollover. NOL and interest deductions use supplied fractions without jurisdictional certification. No interim equity injections or automatic refinancing.'};
}
export function capitalPlanBid(a,run){
 const faceProceeds=sum(a.tranches.map(t=>t.amount*(1-t.oid))),fixed=a.capitalPlan.rolloverEquity+a.capitalPlan.preferred.amount;
 let lo=Math.max(1e-6,(faceProceeds+fixed-a.minCash)/(1+a.feesPct)+1e-6),hi=Math.max(a.entryEv,lo*2);
 const feasible=price=>{const r=run({...a,entryEv:price});return!r.errors.length&&!r.breached&&finite(r.irr)&&r.irr>=a.hurdle;};
 if(!feasible(lo))return{value:null,reason:'No feasible positive-equity starting price under the supplied capital plan.'};
 let n=0;while(feasible(hi)&&n++<80)hi*=2;if(feasible(hi))return{value:null,reason:'No maximum established within the price search.'};
 for(let i=0;i<80;i++){const mid=(lo+hi)/2;if(feasible(mid))lo=mid;else hi=mid;}
 const r=run({...a,entryEv:lo});return{value:lo,impliedMultiple:lo/a.entryEbitda,irr:r.irr,reason:'Fixed explicit debt/refinancing terms, rollover/preferred amounts and annual sponsor distributions; annual cash-flow IRR is re-solved at every price. No financing commitment implied.'};
}
