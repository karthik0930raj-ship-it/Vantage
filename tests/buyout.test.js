import assert from 'node:assert/strict';
import {buyout,maximumBid,debtCapacity,capacityBid,sponsorCases,buyoutReadiness} from '../js/buyout.js';
const near=(a,b,tolerance=1e-7)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
const input={entryEv:1000,revenue:1000,entryEbitda:200,feesPct:.02,exitFeesPct:0,tax:.25,minCash:20,openingNwcPct:.1,revolverLimit:0,revolverRate:.1,sweep:1,managementPct:0,hurdle:.2,exitMultiple:5,maxLeverage:10,minCoverage:1,
  tranches:[{name:'Senior',amount:500,cashRate:.1,pikRate:0,amort:.05,oid:.02,maturity:7}],
  years:[{growth:0,margin:.2,daPct:.03,capexPct:.03,nwcPct:.1,initiativeEbitda:0,costToAchieve:0}]};
const r=buyout(input);assert.deepEqual(r.errors,[]);
near(r.equity,550);near(r.rows[0].interest,50);near(r.rows[0].taxes,30);near(r.rows[0].fcf,90);
near(r.rows[0].totalDebt,410);near(r.rows[0].cash,20);near(r.sponsorExit,610);near(r.irr,610/550-1);near(r.attributionCheck,0);
console.log('PASS hand-derived sponsor equity, OID, cash taxes, waterfall and returns');
const pik=buyout({...input,tranches:[{...input.tranches[0],pikRate:.05}]});near(pik.rows[0].totalDebt,435);near(pik.attributionCheck,0);
const mgmt=buyout({...input,managementPct:.1});near(mgmt.management,6);near(mgmt.sponsorExit,604);near(mgmt.attributionCheck,0);
const bid=maximumBid({...input,managementPct:.1});near(buyout({...input,managementPct:.1,entryEv:bid.value}).irr,.2);
console.log('PASS PIK, management participation and maximum bid backsolve');
const mature=buyout({...input,tranches:[{...input.tranches[0],maturity:1}]});assert.equal(mature.irr,null);near(mature.rows[0].shortfall,410);near(mature.attributionCheck,0);
const funded=buyout({...input,revolverLimit:500,tranches:[{...input.tranches[0],maturity:1}]});near(funded.rows[0].revolver,410);near(funded.rows[0].shortfall,0);near(funded.rows[0].cashCheck,0);near(funded.rows[0].debtCheck,0);
const covenant=buyout({...input,maxLeverage:1});assert.equal(covenant.irr,null);assert.equal(maximumBid({...input,maxLeverage:1}).value,null);
console.log('PASS maturity gaps, capped revolver and covenant suppression');
for(const years of [[{...input.years[0],margin:-.5}],Array(5).fill({...input.years[0],growth:.04})]){
 const x=buyout({...input,years});near(x.attributionCheck,0);x.rows.forEach(y=>{near(y.cashCheck,0);near(y.debtCheck,0)});
}
const multi=buyout({...input,tranches:[...input.tranches,{name:'Junior',amount:100,cashRate:.05,pikRate:.05,amort:0,oid:0,maturity:8}]});
near(multi.rows[0].tranches[1].ending,105);near(multi.attributionCheck,0);
assert.ok(buyout({...input,years:[{...input.years[0],growth:null}]}).errors.length);
assert.ok(buyout({...input,managementPct:1}).errors.length);
assert.equal(sponsorCases(input).length,4);assert.ok(buyoutReadiness({...input,provenance:'DEMO'}).length>0);
console.log('PASS loss case, multi-year ties, tranche priority, invalid inputs and evidence blockers');
const policy={maxDebtEbitda:3,maxDebtToEv:.5,minEquityPct:.4,maxPrice:2000};
const capacity=debtCapacity(input,policy);near(capacity.value,500);assert.equal(capacity.binding,'loanToValue');
near(debtCapacity(input,{...policy,maxDebtToEv:1}).value,600);
near(debtCapacity(input,{...policy,minEquityPct:.8}).value,1040*.2/.98);
const limited=debtCapacity({...input,minCoverage:5},policy);near(limited.value,400,1e-5);
assert.ok(buyout({...limited.inputs,tranches:limited.inputs.tranches.map(t=>({...t,amount:t.amount+1}))}).breached);
const repriced=capacityBid(input,policy);assert.equal(repriced.capped,false);near(repriced.irr,.2);
assert.ok(repriced.capacity.value<capacity.value);near(repriced.capacity.value,repriced.value*.5);
assert.ok(buyout({...repriced.capacity.inputs,entryEv:repriced.value+1}).irr<.2);
assert.equal(capacityBid(input,{...policy,maxPrice:500}).capped,true);
assert.ok(debtCapacity(input,{...policy,maxDebtToEv:2}).errors.length);
assert.ok(debtCapacity({...input,tranches:'invalid'},policy).errors.length);
assert.equal(capacityBid(null,policy).value,null);
assert.ok(debtCapacity({...input,years:[{...input.years[0],margin:-.2}]},policy).errors.length);
console.log('PASS debt capacity entry limits, coverage constraint, repriced debt, search ceiling and infeasibility');
