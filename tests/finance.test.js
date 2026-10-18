import './seeded-stub.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { capm, dcf, dcfDefaults, lboRun, maRun, compsAnalysis, monteCarlo } from '../js/engines.js';
import { bisect, stats6 } from '../js/utils.js';
import { evalLedger, kellySolve, lboFeasibilityGate, tieOuts, solvencyGate } from '../js/irm.js';
import { UNIVERSE, byTicker } from '../js/data.js';
import { S, baseFor, scenFor } from '../js/state.js';
import { analysisFor, precedentValue } from '../js/analysis.js';
import { threeStatement, blankDossier, validateDossier, reviewStatus } from '../js/research.js';
import { valuationCSV } from '../js/views/report.js';
import { CLAIM_FIELDS } from '../js/capital-structure.js';
const require=createRequire(import.meta.url),{padHistory,matchPeriod,trailingFour,stampCompany}=require('../lib/data-quality.cjs');
let count=0;
function test(name,fn){fn();count++;console.log('PASS '+name);}
const near=(actual,expected,tolerance=1e-8)=>assert.ok(Number.isFinite(actual)&&Math.abs(actual-expected)<=tolerance,`${actual} != ${expected}`);
const base={baseRevenue:1000,growth:Array(5).fill(0),margin:Array(5).fill(.2),daPct:.03,capexPct:.03,nwcPct:.1,tax:.25,wacc:.1,tgr:0,tvMethod:'GORDON',exitMult:10,netDebt:200,shares:100,cur:'USD'};
test('DCF equals a hand-calculated level perpetuity',()=>{const r=dcf(base);near(r.rows[0].fcf,127.5);near(r.evv,1275);near(r.price,10.75);});
test('DCF floors common equity and records claim shortfall',()=>{const r=dcf({...base,netDebt:2000});near(r.price,0);near(r.equityShortfall,725);});
test('DCF rejects invalid inputs and financial institutions',()=>{for(const b of [{wacc:.02,tgr:.03},{tax:null},{shares:0},{growth:[.1]},{sector:'Banking'},{margin:Array(5).fill(-.1)}])assert.ok(dcf({...base,...b}).error);});
test('DCF models losses without flooring EBITDA margins',()=>{const r=dcf({...base,margin:[-.1,.1,.2,.2,.2]});assert.ok(r.rows[0].fcf<0);near(r.rows[0].tax,0);});
test('CAPM arithmetic and invalid capital structure',()=>{const r=capm({rf:.04,beta:1.2,erp:.05,preTaxDebt:.06,tax:.25,mktCap:800,debt:200});near(r.re,.10);near(r.wacc,.089);assert.ok(capm({}).error);});
test('Median interpolates even-sized samples',()=>near(stats6([8,10,12,14]).median,11));
test('Solver rejects unbracketed and nonfinite objectives',()=>{assert.ok(Number.isNaN(bisect(()=>NaN,-1,4)));assert.ok(Number.isNaN(bisect(x=>x*x+1,-1,1)));near(bisect(x=>x-2,0,4),2);});
const lbo={entryEv:1000,debtPct:.6,feesPct:.02,rev0:1000,tax:.25,capexPct:.03,rate:.1,amort:.05,sweep:1,years:1,exitMult:5,growth:0,margin:.2,daPct:.03,nwcPct:.1,minCash:0,revolverLimit:0};
test('LBO sponsor equity, debt and return tie independently',()=>{const r=lboRun(lbo);near(r.eq0,420);near(r.rows[0].interest,60);near(r.rows[0].ni,82.5);near(r.rows[0].cfd,82.5);near(r.exitDebt,517.5);near(r.exitEq,482.5);near(r.moic,482.5/420);near(r.irr,482.5/420-1);near(Object.values(r.attribution).reduce((a,b)=>a+b,0),r.exitEq-r.eq0);});
test('LBO retained cash appears in exit equity',()=>{const r=lboRun({...lbo,sweep:0});near(r.exitCash,52.5);near(r.exitDebt,570);near(r.exitEq,482.5);});
test('LBO preserves losses, detects shortfalls and withholds returns',()=>{const r=lboRun({...lbo,margin:0});near(r.rows[0].ni,-90);assert.ok(r.rows[0].shortfall>0);assert.equal(r.irr,null);assert.equal(r.moic,null);});
test('LBO uses explicit revolver capacity to fund a shortfall',()=>{const r=lboRun({...lbo,margin:0,revolverLimit:200});near(r.rows[0].draw,120);near(r.rows[0].shortfall,0);near(r.rows[0].cash,0);});
test('LBO amortization uses original principal',()=>{const r=lboRun({...lbo,years:2,sweep:0});near(r.rows[0].mandDue,30);near(r.rows[1].mandDue,30);});
test('LBO covenant failures block apparently attractive returns',()=>{const r=lboRun({...lbo,maxLeverage:1});assert.equal(r.breached,true);assert.equal(r.irr,null);});
test('LBO missing inputs produce an explicit error, never 400% IRR',()=>assert.ok(lboRun({...lbo,daPct:undefined}).error));
test('LBO gate identifies sponsor equity instead of rejecting partial debt funding',()=>{const r=lboFeasibilityGate({price:10,sharesDil:100,debt:0,cash:0,ltm:{ebitda:100},cur:'USD'},0);near(r.requiredSponsorEquity,450);assert.equal(r.isViable,null);});
const hist=Array.from({length:5},()=>({revenue:1000,ebitda:200,netIncome:100,interest:20,equity:500,cfo:130,capex:30,assets:1000,liab:500}));
const target={ticker:'TEST-T',price:10,shares:100,sharesDil:100,debt:200,cash:50,cur:'USD',tax:.25,hist,ltm:{revenue:1000,ebitda:200,netIncome:100,basis:'DEMO',asOf:'2025-12-31'},sector:'Test',prov:'DEMO'};
const acquirer={...target,ticker:'TEST-A',price:20,cash:1000,debt:0,hist:hist.map(h=>({...h,netIncome:200,interest:0})),ltm:{...target.ltm,netIncome:200}};
test('P/E gives equity value directly; EV methods deduct net debt once',()=>{UNIVERSE[target.ticker]=target;UNIVERSE[acquirer.ticker]=acquirer;const r=compsAnalysis(target,new Set());near(r.pe.eq,1000);near(r.pe.price,10);near(r.evEbitda.eq,850);});
test('Comps exclude mixed provenance',()=>{UNIVERSE[acquirer.ticker]={...acquirer,prov:'LIVE'};assert.equal(compsAnalysis(target,new Set()).rows.length,0);UNIVERSE[acquirer.ticker]=acquirer;});
test('M&A refinancing adds back target interest; sources equal uses',()=>{const r=maRun(target,acquirer,0,1,0,10);near(r.uses,1220);near(r.shIssued,61);near(r.years[0].ni,315);near(r.years[0].eps,315/161);assert.equal(r.bal,true);});
test('M&A synergy phasing, integration costs and PPA amortization',()=>{const r=maRun(target,acquirer,0,1,100,10,{ppaAmort:10,integrationCost:20});near(r.years[0].ni,330);near(r.years[1].ni,382.5);near(r.years[2].ni,382.5);});
test('M&A break-even run-rate solves Y1 EPS neutrality',()=>{const r=maRun(target,acquirer,0,1,0,10,{ppaAmort:10,integrationCost:20});const solved=maRun(target,acquirer,0,1,r.be,10,{ppaAmort:10,integrationCost:20});near(solved.years[0].acc,0);});
test('M&A rejects cross-currency and missing interest',()=>{assert.ok(maRun(target,{...acquirer,cur:'INR'},0,1,0,10).error);assert.ok(maRun({...target,hist:hist.map(h=>({...h,interest:null}))},acquirer,0,1,0,10).error);});
test('Scenario probability floor holds after normalization',()=>{const r=evalLedger({bear:.01,base:.79,bull:.2});near(r.weights.bear,.1);near(Object.values(r.weights).reduce((a,b)=>a+b,0),1);});
test('Kelly respects the feasible domain and rejects invalid probabilities',()=>{near(kellySolve([{p:.5,r:1},{p:.5,r:-.5}]),.5);near(kellySolve([{p:1,r:1}]),1);near(kellySolve([{p:.8,r:1},{p:.8,r:-.5}]),0);});
test('Solvency cannot clear missing maturity and audit data',()=>assert.equal(solvencyGate({...target,hist:hist.map(h=>({...h,interest:null}))}).incomplete,true));
test('Tie-outs do not verify values against themselves',()=>{const r=tieOuts(target);assert.equal(r.passed,false);assert.equal(r.checks[0].status,'UNAVAILABLE');});
test('Precedents require documented real transactions',()=>assert.equal(precedentValue(target),null));
test('Monte Carlo is repeatable with a seed',()=>{const assumptions={waccSd:.01,gMean:.02,gSd:.005,growthSd:.015,mSd:.02,seed:42};assert.deepEqual(monteCarlo(base,assumptions,50).px,monteCarlo(base,assumptions,50).px);});
const example=JSON.parse(fs.readFileSync(new URL('../examples/research-dossier.json',import.meta.url)));
test('Three statements reconcile without plugs',()=>{const r=threeStatement(example.threeStatement);assert.equal(r.passed,true);for(const row of r.rows){near(row.balanceCheck,0);near(row.cashCheck,0);}near(r.rows[0].revenue,1050);near(r.rows[0].netIncome,117);});
test('Linked forecast drives DCF cash flows and tax presentation',()=>{const model=threeStatement(example.threeStatement),r=dcf({...base,forecastRows:model.rows});model.rows.forEach((row,i)=>{near(r.rows[i].fcf,row.fcff);near(r.rows[i].nopat,row.ebit*.75);near(r.rows[i].tax,row.ebit*.25);});near(r.pvF,model.rows.reduce((total,row,i)=>total+row.fcff/1.1**(i+1),0));});
test('Three-statement model rejects unbalanced history',()=>assert.ok(threeStatement({...example.threeStatement,opening:{...example.threeStatement.opening,equity:399}}).error));
test('Three-statement model flags liquidity without fabricating funding',()=>{const r=threeStatement({...example.threeStatement,years:[{...example.threeStatement.years[0],capex:1000}]});assert.equal(r.passed,false);assert.ok(r.rows[0].cash<0);});
test('Dossier rejects unsupported source URLs and unsourced adjustments',()=>{assert.throws(()=>validateDossier({...blankDossier(),sources:[{id:'x',url:'javascript:alert(1)',period:'2025',accessedAt:'2026-09-26'}]}));assert.throws(()=>validateDossier({...blankDossier(),adjustments:[{amount:10,rationale:'test',sourceId:'missing'}]}));});
test('Historical padding creates missing slots, not invented values',()=>{const r=padHistory([{date:'2025-12-31',revenue:100}]);assert.equal(r[0].revenue,null);near(r[4].revenue,100);});
test('Financial statements align by period rather than array position',()=>assert.equal(matchPeriod([{date:'2024-12-31',debt:1},{date:'2025-12-31',debt:2}],{date:'2025-12-31'}).debt,2));
test('LTM requires four consecutive distinct quarters in one currency',()=>{const qs=['2026-06-30','2026-03-31','2025-12-31','2025-09-30'].map(date=>({date,revenue:100,ebitda:20,netIncome:10,reportedCurrency:'USD'}));near(trailingFour(qs,'USD').revenue,400);assert.equal(trailingFour(qs.slice(0,3),'USD'),null);assert.equal(trailingFour(qs,'INR'),null);assert.equal(trailingFour([qs[0],qs[0],...qs.slice(2)],'USD'),null);});
test('Annual data is labeled FY and missing financials stay unavailable',()=>{const r=stampCompany({hist:[{date:'2025-12-31',revenue:100,ebitda:20,netIncome:10}],ltm:{revenue:100,ebitda:20}});assert.equal(r.ltm.basis,'FY');assert.ok(r.dataIssues.length);const q=stampCompany({hist:[],debt:0,cash:0});assert.equal(q.debt,null);});
test('Demo decisions and sizes are blocked; scenarios use the DCF engine',()=>{S.t='IDEA';const a=analysisFor(S.t);assert.match(a.decision.rating,/NO RATING.*generic defaults/);assert.equal(a.co.prov,'DEMO');near(a.sizing.s,0);assert.equal(a.review.status,'BLOCKED');const s=scenFor(S.t)[0],b=baseFor(S.t);near(a.bearPx,dcf({...b,growth:b.growth.map(g=>g+s.ov.gD),margin:b.margin.map(m=>Math.max(-1,Math.min(.8,m+s.ov.mD))),wacc:b.wacc+s.ov.wacc,tgr:s.ov.tgr}).price);});
test('CSV contains matching probabilities, values and data provenance',()=>{const a=analysisFor('IDEA'),csv=valuationCSV(a);assert.ok(csv.includes(String(a.ledgerRes.v_pw)));assert.ok(csv.includes('BLOCKED'));assert.ok(csv.includes('DEMO'));assert.ok(!csv.includes('NaN'));});
test('Review record is invalidated by a change to assumptions',()=>{
  const co={...target,prov:'LIVE',financialsAsOf:'2025-12-31',debtMaturities18m:0,goingConcern:false,ltm:{...target.ltm,interest:20,basis:'LTM',asOf:'2026-06-30'}};
  const d={...example,analyst:'Analyst',sources:[{id:'filing',url:'https://example.com/filing',period:'2025',accessedAt:'2026-09-26'}],diligence:[{question:'Test',owner:'Analyst',priority:'HIGH',status:'RESOLVED',resolution:'Documented',sourceId:'filing'}]};
  // Completeness fixture only; these records do not authenticate external review.
  d.underwriting=Object.fromEntries(['segments','estimates','claims','commercial','assumptions','probabilities','excel'].map(k=>[k,{sourceId:'filing',asOf:d.valuationDate,conclusion:'Test evidence'}]));
  d.peers=['TEST-PEER-1','TEST-PEER-2'].map(ticker=>({ticker,status:'APPROVED',asOf:d.valuationDate,rationale:'Comparable product economics',differences:'Scale and geography assessed',sourceId:'filing',economics:{revenueMix:'Recurring product mix assessed',growth:'Organic growth assessed',margins:'Normalized margins assessed',returns:'Reinvestment returns assessed',accounting:'Lease and SBC policies assessed'}}));
  const claim=value=>({value,sourceId:'filing',rationale:'Explicit fictional source-register amount for the completeness fixture.'});
  d.capitalStructure={asOf:d.valuationDate,currency:co.cur,commonShares:claim(co.shares),instrumentUniverse:{sourceId:'filing',rationale:'Explicit fictional complete register confirms no dilutive instruments.'},instruments:[],claims:Object.fromEntries(CLAIM_FIELDS.map(k=>[k,claim(k==='debt'?co.debt:k==='cash'?co.cash:0)]))};
  d.debtSchedule={currency:co.cur,asOf:d.valuationDate,instruments:[{id:'loan',sourceId:'filing',face:co.debt,yield:.05,cashflows:[{years:2,interest:20,principal:co.debt}]}]};
  Object.assign(d.diligence[0],{testPerformed:'Independent comparison',evidenceExcerpt:'Observed result',reviewedBy:'Reviewer'});
  const reviewedBase={...base,netDebt:co.debt-co.cash,terminal:{roic:.1,ebitMargin:.17,tax:.25,daPct:.03,nwcPct:.1}};
  const scenarios=[{prob:.3,price:8},{prob:.5,price:10},{prob:.2,price:12}],first=reviewStatus(co,reviewedBase,scenarios,d);assert.equal(first.blockers.length,0,first.blockers.join(';'));
  d.approval={signature:first.signature,reviewer:'Reviewer',date:'2026-09-26'};assert.equal(reviewStatus(co,reviewedBase,scenarios,d).approved,true);assert.equal(reviewStatus(co,{...reviewedBase,wacc:.11},scenarios,d).approved,false);
});
/* ---- remediation regression tests: every changed engine behavior ---- */
import { audit, netClaims, bankEquity, equityBeta, sizePremiumFor, scenarios } from '../js/engines.js';
import { ratingDecision, riskIndex, ruleOf40, positionSizing } from '../js/irm.js';
import { SCEN_PRIOR } from '../js/utils.js';
test('CAPM applies the explicit size premium',()=>{const r=capm({rf:.04,beta:1.2,erp:.05,preTaxDebt:.06,tax:.25,mktCap:800,debt:200,sizePremium:.015});near(r.re,.115);near(r.wacc,.101);});
test('EXIT terminal value blocks nonpositive terminal EBITDA like Gordon blocks nonpositive FCFF',()=>{assert.ok(dcf({...base,tvMethod:'EXIT',margin:Array(5).fill(-.1)}).error);assert.ok(Number.isFinite(dcf({...base,tvMethod:'EXIT'}).evv));});
test('Scenarios anchor to company history, not universal shocks',()=>{
  const co={hist:[{revenue:100,ebitda:20},{revenue:110,ebitda:22},{revenue:90,ebitda:17},{revenue:120,ebitda:26},{revenue:130,ebitda:24}],beta:1.2};
  const s=scenarios(co,{tgr:.03,wacc:.09,margin:[.2,.2,.2,.2,.2]});
  near(s[0].ov.wacc,.008,1e-12);near(s[2].ov.wacc,-.0056,1e-12);
  assert.equal(s[0].ov.mD,-0.02);assert.equal(s[2].ov.mD,0.02);
  assert.ok(s[0].ov.gD<=-0.02&&s[0].ov.gD>=-0.15);assert.ok(s[2].ov.gD>=0.01&&s[2].ov.gD<=0.10);
  assert.equal(s[0].ov.tgr,0.02);
  near(Object.values(SCEN_PRIOR).reduce((a,b)=>a+b,0),1);near(s.reduce((a,x)=>a+x.prob,0),1);
});
test('Bottom-up beta unlevers peer median and relevers to the subject (Hamada)',()=>{
  const r=equityBeta({beta:1.5,tax:.25,price:10,shares:100,debt:250},[{beta:1.0,debt:100,price:10,shares:100},{beta:1.2,debt:300,price:10,shares:100}]);
  near(r.beta,((1/1.075+1.2/1.225)/2)*1.1875,1e-9);assert.ok(r.prov.startsWith('BOTTOM-UP'));
  assert.equal(equityBeta({tax:.25,price:0,shares:0,debt:0},[]).beta,null);
});
test('Size premium buckets are explicit and monotone',()=>{assert.equal(sizePremiumFor(20e9),0);assert.equal(sizePremiumFor(5e9),.005);assert.equal(sizePremiumFor(1e9),.015);assert.equal(sizePremiumFor(1e8),.025);});
test('Bank equity: P/B-primary by default, DDM only when the reviewer weights it in',()=>{
  const co={hist:Array.from({length:5},()=>({equity:550,netIncome:110})),ltm:{netIncome:110},sharesDil:100,divYield:.05,price:10};
  const v=bankEquity(co,.175);
  near(v.value,7.5862069,1e-4);near(v.pb,1.3793103,1e-6);assert.ok(v.why.includes('Justified P/B'));
  near(bankEquity(co,.175,{wDDM:1}).value,8,1e-6);
  near(bankEquity(co,.175,{normalizedRoe:.15}).value,4.0243902,1e-4);
  const ex=bankEquity({...co,hist:Array.from({length:5},()=>({equity:550,netIncome:110,assets:5000}))},.175,{requiredEquityPct:.08});
  assert.equal(ex.excess,150);
  // Excess capital returns at book while the franchise is valued on required equity only —
  // so total value falls versus valuing all capital at the franchise multiple.
  near(ex.pbPrice,(1.3793103*400+150)/100,1e-4);assert.ok(ex.why.includes('excess capital'));
  assert.ok(bankEquity({hist:[],ltm:{}},.175).error);
});
test('Risk index escalates on a single catastrophic item',()=>{
  const r=riskIndex(null,[{p:3,i:3},{p:1,i:1},{p:1,i:1}]);
  near(r.r_idx,11/27);assert.equal(r.maxItem,9);assert.equal(r.tier,'VERY HIGH');
});
test('erReq discloses the volatility-adjusted hurdle when earnings sigma is supplied',()=>{
  const withSigma=ratingDecision({P:5.5,V_base:6,V_bear:3,V_PW:7,V_CW:4.26,R_idx:.62,D:4,coverage:.86,ndEbitda:9.9,tvPct:.65,Re:.175,sigmaEps:.07});
  near(withSigma.ER_req,.219,.005);assert.ok(withSigma.rationale.includes('erReq'));
  assert.equal(ratingDecision({P:5.5,V_base:6,V_bear:3,V_PW:7,V_CW:4.26,R_idx:.62,D:4,coverage:.86,ndEbitda:9.9,tvPct:.65,Re:.175}).ER_req,null);
});
test('Horizon return compounds reinvested dividends instead of adding them inside the root',()=>{
  const d=ratingDecision({P:10,V_base:12,V_bear:12,V_PW:12,V_CW:12,R_idx:0,D:0,coverage:10,ndEbitda:1,tvPct:0,Re:.1,horizonYears:2,dividendYield:.05});
  near(d.ER_base,Math.sqrt(1.2*1.05**2)-1);assert.equal(d.rating,'BUY');
});
test('Linked model carries an opening NOL pool against book taxes',()=>{
  const years=[{growth:.1,ebitdaMargin:.05,da:50,capex:60,dso:36.5,dio:36.5,dpo:73,cogsPct:.7,tax:.25,interestRate:.1,debtDraw:0,debtRepay:0,dividends:0,equityRaise:0},{growth:0,ebitdaMargin:.15,da:50,capex:60,dso:36.5,dio:36.5,dpo:73,cogsPct:.7,tax:.25,interestRate:.1,debtDraw:0,debtRepay:0,dividends:0,equityRaise:0}];
  const opening={revenue:1000,cash:100,receivables:100,inventory:100,ppe:500,otherAssets:50,payables:150,debt:200,otherLiabilities:50,equity:450,nol:80};
  const r=threeStatement({opening,years});
  assert.equal(r.passed,true);
  assert.equal(r.rows[0].taxes,0);assert.equal(r.rows[0].nolPool,95);
  assert.equal(r.rows[1].nolUsed,95);assert.equal(r.rows[1].taxes,0);near(r.rows[1].netIncome,95);assert.equal(r.rows[1].nolPool,0);
});
test('LBO retained cash is purchased; sources, uses and economic attribution tie',()=>{
  const r=lboRun({...lbo,targetCash0:100,minCash:50});
  near(r.eq0,520);near(r.exitEq,582.5);near(r.exitCash,50);near(r.moic,582.5/520);near(r.irr,582.5/520-1);near(r.sourcesUses.check,0);
  near(Object.values(r.attribution).reduce((a,b)=>a+b,0),r.exitEq-r.eq0);
});
test('M&A funding mix and target-cash usage are explicit inputs, sources still equal uses',()=>{
  const r=maRun(target,acquirer,0,.5,0,10,{cashShare:.5,targetCashUsed:50});
  near(r.cash,280);near(r.nd,280);near(r.stock,610);assert.equal(r.bal,true);assert.equal(r.targetCashUsed,50);
});
test('Precedent bridge deducts the full claims stack, not just net debt',()=>{
  const co={...target,preferred:20,transactions:[{verified:true,source:'https://example.com/deal',currency:'USD',ev:1000,ebitda:200,date:'2025-01-01',target:'T',acquirer:'A'}]};
  near(precedentValue(co),8.3);
});
test('Rule of 40 from reported growth and FCF margin',()=>near(ruleOf40({hist:[{revenue:100,cfo:20,capex:5},{revenue:130,cfo:30,capex:8}]}),.3+22/130,1e-9));
test('Auditor flags cash conversion and accrual quality from reported cash flow',()=>{
  const c=audit({cur:'USD',hist:Array.from({length:5},()=>({netIncome:100,cfo:60,assets:1000}))},{wacc:.1,tgr:.03,shares:100,evMkt:1000,evDcf:1200,psum:1,netDebt:100,ebitda:200});
  assert.equal(c.find(x=>x.l.startsWith('Cash conversion')).s,'ERROR');
  assert.equal(c.find(x=>x.l.startsWith('Accrual ratio')).s,'PASS');
});
test('Kelly sizing consumes a Monte Carlo sample when supplied',()=>{
  const r=positionSizing({outcomes:[],sample:Array(100).fill(1),bMax:.01,lMax:1,lambda:.05,kappa:.15,sigmaTarget:.1,beta:1,sigmaMarket:.2,adv:20e6,nav:1e8,buffer:.1});
  near(r.s2,.05);assert.ok(r.engines[1].detail.includes('Monte Carlo'));
});
test('Beta un-levers each peer at its own tax and leverage before the median',()=>{
  const r=equityBeta({beta:1.5,tax:.25,price:10,shares:100,debt:250},[{beta:1.0,debt:100,price:10,shares:100,tax:.25},{beta:1.2,debt:300,price:10,shares:100,tax:.20}]);
  near(r.beta,((1/1.075+1.2/1.24)/2)*1.1875,1e-9);assert.ok(r.prov.includes('asset betas'));
});
test('CAPM can weight debt at an approximated market value',()=>{
  const r=capm({rf:.04,beta:1.2,erp:.05,preTaxDebt:.06,tax:.25,mktCap:800,debt:200,debtMarket:400});
  near(r.re,.10);near(r.wacc,2/3*.10+1/3*.045,1e-9);assert.ok(r.why.includes('market value'));
});
test('Mid-year convention discounts FCFF at t−0.5 and the Gordon TV at 4.5',()=>{
  const mid=dcf({...base,midYear:true}),end=dcf(base);
  near(mid.rows[0].df,1/Math.sqrt(1.1),1e-9);
  assert.ok(mid.price>end.price);
  near(mid.pvTv,mid.tv/Math.pow(1.1,4.5),1e-6);
  near(dcf({...base,midYear:true,tvMethod:'EXIT'}).pvTv,dcf({...base,tvMethod:'EXIT'}).pvTv,1e-9);
});
test('Comps blend is a median of EV-method prices; P/E stands alone and needs no claims bridge',()=>{
  UNIVERSE[target.ticker]=target;
  const r=compsAnalysis(target,new Set());
  near(r.evEbitda.price,8.5);near(r.evRev.price,8.5);near(r.blend,8.5);
  assert.ok(r.blendBasis.includes('EV-method'));
  const noClaims={...target,debt:null,cash:null};
  UNIVERSE[noClaims.ticker]=noClaims;
  const r2=compsAnalysis(noClaims,new Set());
  near(r2.pe.price,10);assert.equal(r2.evEbitda,null);
  UNIVERSE[target.ticker]=target;
  assert.equal(compsAnalysis(target,new Set()).rows[0].comparability,null);
  assert.ok(Number.isFinite(compsAnalysis(target,new Set()).rows[0].sizeProximity));
});
test('LBO distribution schedule: dated cash flows drive the IRR',()=>{
  const r=lboRun({...lbo,years:2,sweep:0,distributionPct:1});
  near(r.distTotal,107.25);near(r.moicTotal,(460+107.25)/420);near(r.exitEq,460);
  const npv=-420+52.5/(1+r.irr)+514.75/Math.pow(1+r.irr,2);
  assert.ok(Math.abs(npv)<1e-6);assert.ok(r.irr>0.17&&r.irr<0.172);
  const flat=lboRun({...lbo,years:2,sweep:0});
  near(flat.irr,(flat.exitEq/flat.eq0)**0.5-1);
});
console.log(`\n${count} financial and data-control tests passed.`);
