import './browser-stub.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { RAW, UNIVERSE, genCo } from '../js/data.js';
import { S, baseFor } from '../js/state.js';
import { analysisFor } from '../js/analysis.js';
import { threeStatement, linkedForecast, validateDossier } from '../js/research.js';
import { forwardMultiples, businessComparability, consensusEvidence } from '../js/forward-comps.js';
import { applyCapitalStructure, CLAIM_FIELDS } from '../js/capital-structure.js';
import { purchaseAccounting, creditAnalysis, sotpValuation } from '../js/transaction-analysis.js';
import { buyout } from '../js/buyout.js';
import { tNews, tFilings } from '../js/views/tabs-info.js';
import { footballField } from '../js/views/football-field.js';
const require=createRequire(import.meta.url),near=(a,b,t=1e-7)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`),copy=structuredClone;
for(const [tk] of RAW){assert.equal(UNIVERSE[tk].prov,'UNAVAILABLE');assert.equal(genCo(tk).price,null);assert.ok(UNIVERSE[tk].hist.every(h=>h.revenue===null));}
assert.equal(genCo('NEW-REAL-ISSUER').price,null);assert.match(genCo('TRAIN-MSFT').name,/Fictional/);
S.t='MSFT';assert.ok(!tFilings().includes('>OPEN'));assert.ok(!tNews().includes('reports quarterly results'));assert.match(tNews(),/UNAVAILABLE/);
console.log('PASS unseeded production universe and unknown real issuers have no fabricated financials, news or filings');

const dossier=JSON.parse(fs.readFileSync('examples/quarterly-dossier.json'));
validateDossier(dossier);const linked=linkedForecast(dossier);assert.equal(linked.error,undefined);assert.equal(linked.rows.length,5);assert.equal(linked.quarterRows.length,20);assert.equal(linked.passed,true);
for(let i=0;i<5;i++){const qs=linked.quarterRows.slice(i*4,i*4+4);near(linked.rows[i].fcff,qs.reduce((n,q)=>n+q.fcff,0));near(linked.rows[i].revenue,qs.reduce((n,q)=>n+q.revenue,0));near(linked.rows[i].debt,qs[3].debt);near(linked.rows[i].cash,qs[3].cash);}
near(linked.quarterRows[0].interest,dossier.quarterlyStatement.opening.debt*.06*90/365);
const co={...genCo('TRAIN-MSFT'),ticker:'QTEST'};UNIVERSE.QTEST=co;S.review.QTEST=dossier;
assert.equal(baseFor('QTEST').forecastRows.length,5);near(analysisFor('QTEST').dcfRes.rows[0].fcf,linked.rows[0].fcff);
assert.ok(analysisFor('QTEST').scen.every(s=>Number.isFinite(s.price)));
const shock=linkedForecast(dossier,{gD:.01,mD:-.02});near(shock.quarterRows[0].revenue,linked.quarterRows[0].revenue*1.01);
const bad=copy(dossier);bad.quarterlyStatement.quarters[1].endDate=bad.quarterlyStatement.quarters[0].endDate;assert.ok(linkedForecast(bad).error);
bad.quarterlyStatement.quarters.pop();assert.ok(linkedForecast(bad).error);
assert.ok(threeStatement({opening:dossier.quarterlyStatement.opening,years:[]}).error);
console.log('PASS quarterly operating drivers, actual-day interest, flow sums, closing stocks, scenarios and linked DCF');

const asOf='2026-09-30T00:00:00Z',rawLive={...co,ticker:'TEST',prov:'LIVE',retrievedAt:asOf,quoteAsOf:asOf,cur:'USD',price:100,shares:10,debt:100,cash:50};
const capAmount=value=>({value,sourceId:'capital-test',rationale:'Explicit fictional offline regression amount.'});
const live=applyCapitalStructure(rawLive,{valuationDate:'2026-09-30',sources:[{id:'capital-test',url:'https://example.invalid/capital',period:'Fictional regression',accessedAt:'2026-09-30'}],capitalStructure:{asOf:'2026-09-30',currency:'USD',commonShares:capAmount(10),instrumentUniverse:{sourceId:'capital-test',rationale:'Explicit fictional absence of dilutive instruments.'},instruments:[],claims:Object.fromEntries(CLAIM_FIELDS.map(k=>[k,capAmount(k==='debt'?100:k==='cash'?50:0)]))}});
const est={ticker:'TEST',lastUpdated:asOf,currency:'USD',years:[{date:'2027-12-31',revenue:{avg:1200},ebitda:{avg:240},eps:{avg:12}},{date:'2026-12-31',revenue:{avg:1000},ebitda:{avg:200},eps:{avg:10}}]};
const f=forwardMultiples(live,est,asOf);near(f.ntm.weight,92/365);near(f.ntm.evEbitda,1050/(200*92/365+240*(1-92/365)));near(f.years[0].pe,10);
assert.equal(forwardMultiples(live,{...est,currency:null},asOf).ntm,null);assert.equal(forwardMultiples({...live,stale:true},est,asOf).ntm,null);assert.equal(forwardMultiples(live,{...est,years:[est.years[0]]},asOf).ntm,null);assert.equal(forwardMultiples(live,{...est,lastUpdated:'2026-08-01'},asOf).ntm,null);
const confirmed=consensusEvidence(live,{...est,currency:null},{sources:[{id:'s'}],consensusCurrency:{value:'USD',sourceId:'s',asOf:'2026-09-30'}});assert.equal(confirmed.currency,'USD');
const profile={taxonomy:'revenue-v1',sourceId:'s',asOf:'2026-06-30',segments:[{name:'software',share:.8},{name:'hardware',share:.2}]};
near(businessComparability(profile,profile),100);near(businessComparability(profile,{...profile,segments:[{name:'retail',share:1}]}),0);assert.equal(businessComparability(profile,{...profile,sourceId:null}),null);assert.equal(businessComparability(profile,{...profile,segments:[{name:'software',share:.5}]}),null);
console.log('PASS independently calculated calendarized forward multiples, missing/stale/currency gates and business mix overlap');

const samples=JSON.parse(fs.readFileSync('examples/transaction-workbenches.json'));
for(const [key,model,field] of [['purchaseAccounting',purchaseAccounting,'stepUps'],['credit',creditAnalysis,'debt'],['sotp',sotpValuation,'segments']]){assert.ok(model({...samples[key],sources:[null]}).error);assert.ok(model({...samples[key],[field]:[null]}).error);assert.throws(()=>validateDossier({...dossier,[key]:{...samples[key],sources:[null]}}));}
const p=purchaseAccounting(samples.purchaseAccounting);near(p.goodwill,245);near(p.dtl,45);near(p.combined.cash,138);near(p.balanceCheck,0);near(p.incrementalAnnualAmortization,18);
assert.ok(purchaseAccounting({...samples.purchaseAccounting,newDebt:null}).error);assert.ok(purchaseAccounting({...samples.purchaseAccounting,sourceId:'missing'}).error);
const credit=creditAnalysis(samples.credit);near(credit.instruments[0].spreadBps,350);near(credit.rows[1].headroom,-23);assert.ok(credit.rows.every((r,i)=>!i||r.headroom<credit.rows[i-1].headroom));assert.ok(creditAnalysis({...samples.credit,coverageBands:{...samples.credit.coverageBands,sourceId:'missing'}}).error);
const sotp=sotpValuation(samples.sotp);near(sotp.price,30.39);near(sotp.reconciliation,0);assert.ok(sotpValuation({...samples.sotp,consolidatedRevenue:1400}).error);
const base=analysisFor('QTEST'),ff=footballField(base);assert.ok(ff.includes('DCF assumption grid'));assert.ok(!ff.includes('<canvas'));assert.ok(!ff.includes('NaN'));
console.log('PASS hand-reconciled PPA, closing balance sheet, debt spreads/refinancing stress, SOTP and shared football field');

const {createObservationRecorder}=require('../lib/observation-recorder.cjs');let writes=0;
const record=createObservationRecorder('.',(_,payload)=>{writes++;assert.equal(payload.company,live);return{sha256:'test',capturedAt:asOf}});
assert.equal(record(live).status,'CAPTURED');record(live);assert.equal(writes,1);assert.equal(record({...live,stale:true}).status,'NOT_CAPTURED');assert.equal(record({...live,prov:'DEMO'}).status,'NOT_CAPTURED');
assert.equal(createObservationRecorder('.',()=>{throw Error('disk');})(live).status,'CAPTURE_FAILED');
console.log('PASS live-only prospective capture, cache deduplication, stale rejection and visible disk-failure status');

// Seeded property tests sample a range of inputs; they are not a proof over all inputs.
let seed=947117;const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
for(let i=0;i<1000;i++){
  const q=copy(dossier);for(const r of q.quarterlyStatement.quarters){r.revenue*=.8+.4*random();r.ebitdaMargin=.1+.3*random();r.debtDraw=random()*3;r.capex*=random()*2;}
  const model=linkedForecast(q);assert.equal(model.error,undefined);for(const r of model.quarterRows){near(r.balanceCheck,0,1e-5);near(r.cashCheck,0,1e-5);} // Liquidity may fail; balances may not.
  const x=copy(samples.purchaseAccounting);x.equityPurchasePrice=100+random()*1200;x.newDebt=random()*800;x.newEquity=random()*500;x.stepUps[0].amount=random()*300;x.stepUps[0].taxBasisStepUp=x.stepUps[0].amount*random();const pp=purchaseAccounting(x);assert.equal(pp.error,undefined);near(pp.balanceCheck,0,1e-5);
  const claim=random()*1000;near(sotpValuation({...samples.sotp,otherClaims:samples.sotp.otherClaims+claim}).equity,sotp.equity-claim);
  const l=buyout({entryEv:1000,revenue:1000,entryEbitda:200,feesPct:.02,exitFeesPct:0,tax:.25,minCash:20,openingNwcPct:.1,revolverLimit:500,revolverRate:.1,sweep:random(),managementPct:random()*.15,hurdle:.2,exitMultiple:3+random()*8,maxLeverage:10,minCoverage:1,tranches:[{name:'Senior',amount:300+random()*350,cashRate:.02+random()*.13,pikRate:random()*.03,amort:random()*.08,oid:random()*.03,maturity:7}],years:Array.from({length:5},()=>({growth:random()*.2-.08,margin:.08+random()*.3,daPct:.03,capexPct:.03+random()*.02,nwcPct:.1,initiativeEbitda:0,costToAchieve:0}))});
  assert.deepEqual(l.errors,[]);near(l.attributionCheck,0,1e-5);for(const r of l.rows){near(r.cashCheck,0,1e-5);near(r.debtCheck,0,1e-5);}
}
console.log('PASS 1,000 seeded property cases: quarterly identities, PPA balances, SOTP claims and multi-tranche cash/debt/return attribution');
