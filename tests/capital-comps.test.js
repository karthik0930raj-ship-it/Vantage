import './browser-stub.js';
import assert from 'node:assert/strict';
import {capitalStructure,applyCapitalStructure,resolvedNetClaims} from '../js/capital-structure.js';
import {approvedForwardComps,forwardMultiples} from '../js/forward-comps.js';
import {UNIVERSE} from '../js/data.js';
import {S,baseFor} from '../js/state.js';
import {analysisFor} from '../js/analysis.js';
import {blankDossier} from '../js/research.js';
import {datedRecoveryCashFlows} from '../js/analysis.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`),asOf='2026-10-18',stamp=asOf+'T00:00:00Z',copy=structuredClone;
// Offline synthetic unit inputs. These are not issuer observations or research cases.
const source={id:'s',url:'https://example.invalid/fictional-test',period:'Fictional test inputs',accessedAt:asOf};
const amount=value=>({value,sourceId:'s',rationale:'Explicit fictional amount for arithmetic verification.'});
const dossier=()=>({valuationDate:asOf,sources:[source],capitalStructure:{asOf,currency:'USD',commonShares:amount(100),instrumentUniverse:{sourceId:'s',rationale:'Explicit fictional complete instrument list.'},instruments:[{id:'options',type:'OPTION',units:10,exercisePrice:50,sourceId:'s',rationale:'Fictional option terms.'},{id:'warrants',type:'WARRANT',units:10,exercisePrice:200,sourceId:'s',rationale:'Fictional out-of-money warrants.'},{id:'rsu',type:'RSU',units:5,sourceId:'s',rationale:'Fictional vested/unvested awards selected for valuation.'},{id:'convert',type:'CONVERTIBLE',face:100,conversionPrice:50,treatment:'IF_CONVERTED',sourceId:'s',rationale:'Fictional mandatory share-settled in-money conversion.'}],claims:Object.fromEntries(Object.entries({debt:300,cash:100,restrictedCash:10,preferred:20,minorityInterest:5,pensionDeficit:3,leaseAdjustment:2,nonOperatingAssets:10}).map(([k,v])=>[k,amount(v)]))}});
const company=(ticker,price=100)=>({ticker,name:'Fictional offline '+ticker,prov:'LIVE',sector:'Software',cur:'USD',price,shares:99,sharesDil:101,debt:300,cash:100,retrievedAt:stamp,quoteAsOf:stamp});
const raw=company('SUBJECT'),d=dossier(),capital=capitalStructure(raw,d);
assert.equal(capital.supported,true);near(capital.basicShares,100);near(capital.dilutedShares,112);near(capital.convertedDebt,100);near(capital.valuationDebt,200);near(capital.netClaims,130);
near(capital.rows.find(r=>r.id==='warrants').incrementalShares,0);near(resolvedNetClaims(applyCapitalStructure(raw,d)),130);
assert.equal(resolvedNetClaims(raw),null);assert.equal(applyCapitalStructure(raw,{}).sharesDil,null);
let bad=copy(d);delete bad.capitalStructure.claims.preferred;assert.equal(capitalStructure(raw,bad).supported,false);
bad=copy(d);delete bad.capitalStructure.instrumentUniverse;assert.equal(capitalStructure(raw,bad).supported,false);
for(const [field,status]of [['commonShares','UNAVAILABLE'],['commonShares','UNAVAILABLE — source missing'],['instrumentUniverse','INCOMPLETE']]){bad=copy(d);bad.capitalStructure[field].status=status;assert.equal(capitalStructure(raw,bad).supported,false,`${field}: stale values cannot override an explicit ${status} status.`);}
bad=copy(d);bad.capitalStructure.instruments[0].status='UNKNOWN';assert.equal(capitalStructure(raw,bad).supported,false);
for(const patch of [{cur:null},{cur:'GBp'},{sector:null},{sector:'UNAVAILABLE'},{ltm:{currency:'EUR'}},{hist:[{currency:'EUR'}]},{currencyMismatch:true}])assert.equal(capitalStructure({...raw,...patch},d).supported,false,'Unknown classifications/currency and known statement-currency mismatches block capital application.');
assert.equal(capitalStructure({...raw,ltm:{currency:null},hist:[{currency:null}]},d).supported,true,'Unknown statement-currency evidence is not invented; supplied quote currency and capital header remain explicit.');
bad=copy(d);bad.capitalStructure.instruments.push(copy(bad.capitalStructure.instruments[0]));assert.equal(capitalStructure(raw,bad).supported,false);
bad=copy(d);bad.capitalStructure.instruments[3].conversionPrice=200;assert.equal(capitalStructure(raw,bad).supported,false);
bad=copy(d);bad.capitalStructure.claims.cash.value=90;assert.equal(capitalStructure(raw,bad).supported,false);
bad=copy(d);bad.capitalStructure.asOf='2026-10-17';assert.equal(capitalStructure(raw,bad).supported,false);
bad=copy(d);bad.capitalStructure.claims.leaseAdjustment={status:'IMMATERIAL',upperBound:.1,sourceId:'s',rationale:'Bounded fictional exception.'};bad.capitalStructure.materialityPolicy={maxAmount:1,sourceId:'s',rationale:'Fictional aggregate amount limit.'};
const exception=capitalStructure(raw,bad);assert.equal(exception.supported,true);near(exception.netClaims,128);near(exception.netClaimsRange[1],128.1);assert.match(exception.claimRows.find(r=>r.key==='leaseAdjustment').status,/assumed zero/);
bad.capitalStructure.claims.leaseAdjustment.upperBound=2;assert.equal(capitalStructure(raw,bad).supported,false);
bad=copy(d);bad.capitalStructure.claims.preferred.value=0;assert.equal(capitalStructure(raw,bad).claimRows.find(r=>r.key==='preferred').status,'SOURCED ZERO');
bad.capitalStructure.claims.preferred.status='UNAVAILABLE';assert.equal(capitalStructure(raw,bad).supported,false,'Unknown cannot be relabeled sourced zero by supplying value:0.');
console.log('PASS sourced capital bridge: TSM options/warrants, RSUs, if-converted principal removed once, unknown claims, bounded exceptions and source/date gates.');

const estimate=(ticker,revenue,ebitda,eps)=>({ticker,currency:'USD',sourceId:'s',lastUpdated:stamp,years:['2026-12-31','2027-12-31'].map(date=>({date,revenue:{avg:revenue},ebitda:{avg:ebitda},eps:{avg:eps}}))});
const approval=ticker=>({ticker,status:'APPROVED',asOf,sourceId:'s',rationale:'Fictional recurring software comparison.',differences:'Fictional customer-size and geography differences.',economics:{revenueMix:'Recurring software mix assessed.',growth:'Growth and duration assessed.',margins:'SBC and margin definitions reconciled.',returns:'ROIC and reinvestment differences assessed.',accounting:'GAAP, leases and SBC assessed.'}});
const subjectDossier=dossier();subjectDossier.peers=[approval('P1'),approval('P2')];
const candidates=[company('P1',50),company('P2',100),company('OUTLIER',1000)],dossiers=Object.fromEntries(candidates.map(p=>[p.ticker,dossier()]));
const estimates={SUBJECT:estimate('SUBJECT',5000,500,4),P1:estimate('P1',10000,1000,10),P2:estimate('P2',20000,2000,20),OUTLIER:estimate('OUTLIER',1,1,.001)};
const context={dossier:subjectDossier,dossiers,estimates,asOf:stamp},result=approvedForwardComps(raw,candidates,context);
assert.equal(result.appliedPeers.length,2);assert.equal(result.rows.length,3);assert.equal(result.rows.find(r=>r.p.ticker==='OUTLIER').applied,false);
near(result.st.evEbitda.median,(5.48+5.665)/2);near(result.evEbitda.ev,((5.48+5.665)/2)*500);near(result.evEbitda.price,(result.evEbitda.ev-130)/112);near(result.blend,result.evEbitda.price);near(result.pe.price,20);
assert.equal(result.evEbitda.basis,'NTM — calendarized sourced consensus');assert.equal(result.evEbitda.peerCount,2);
assert.equal(approvedForwardComps(raw,candidates,{...context,asOf:'2026-10-19T00:00:00Z'}).blend,null,'Current market inputs cannot silently value an older approval/capital date.');
const unapproved=copy(subjectDossier);unapproved.peers[0].status='CANDIDATE';assert.equal(approvedForwardComps(raw,candidates,{...context,dossier:unapproved}).blend,null);
assert.equal(approvedForwardComps(raw,[candidates[0],candidates[0]],context).blend,null,'Repeated copies of one issuer do not create a two-peer set.');
const incompatible=copy(estimates);incompatible.P2.currency='EUR';assert.equal(approvedForwardComps(raw,candidates,{...context,estimates:incompatible}).blend,null);
const incomplete=copy(dossiers);delete incomplete.P2.capitalStructure.claims.preferred;assert.equal(approvedForwardComps(raw,candidates,{...context,dossiers:incomplete}).blend,null);
const stale=candidates.map(p=>p.ticker==='P2'?{...p,retrievedAt:'2026-08-01'}:p);assert.equal(approvedForwardComps(raw,stale,context).blend,null);
for(const quoteAsOf of [null,'invalid','2026-01-01T00:00:00Z','2026-10-19T00:00:00Z']){
 assert.equal(approvedForwardComps({...raw,quoteAsOf},candidates,context).blend,null,'Missing, invalid, stale and future subject trade timestamps withhold application even after a fresh retrieval.');
 assert.equal(approvedForwardComps(raw,candidates.map(p=>p.ticker==='P2'?{...p,quoteAsOf}:p),context).blend,null,'The same actual-trade timestamp gate applies to peers.');
}
const unsupportedSubject=copy(subjectDossier);delete unsupportedSubject.capitalStructure.claims.restrictedCash;assert.equal(approvedForwardComps(raw,candidates,{...context,dossier:unsupportedSubject}).blend,null);
const screen=forwardMultiples(raw,estimates.SUBJECT,stamp);assert.equal(screen.ntm.evEbitda,null);near(screen.ntm.pe,25);assert.match(screen.reason,/EV multiples withheld/);
console.log('PASS approved NTM application: unapproved outlier excluded, subject forward metrics applied, minimum peer count and currency/freshness/capital gates; raw candidate EV withheld.');

// Full reported debt PV must not override remaining debt after if-conversion.
UNIVERSE.SUBJECT={...raw,beta:1,tax:.25,daPct:.03,capexPct:.03,ltm:{basis:'FY',revenue:1000,ebitda:200,netIncome:100,interest:15},hist:Array.from({length:5},()=>({revenue:1000,ebitda:200,netIncome:100,equity:400,cfo:130,capex:30}))};
S.review.SUBJECT={...blankDossier(),...d,debtSchedule:{asOf,currency:'USD',instruments:[{id:'all-debt',sourceId:'s',face:300,yield:.05,cashflows:[{years:1,interest:15,principal:300}]}]}};
const convertedBase=baseFor('SUBJECT');assert.equal(convertedBase.debtMarket,null);assert.match(convertedBase.debtMarketBasis,/If-converted/);near(analysisFor('SUBJECT').discount.debtUsed,200);
console.log('PASS WACC excludes converted principal from a full-debt market-value override.');
const recoveryRows=['2026-03-31','2026-06-30','2026-09-30','2026-12-31','2027-03-31','2027-06-30','2027-09-30','2027-12-31'].map(endDate=>({endDate,cfo:20,cfi:-10,cash:30}));
const stubPath=datedRecoveryCashFlows(recoveryRows,'2026-01-15');assert.ok(stubPath.at(-1).month<24);assert.equal(stubPath.at(-1).endDate,'2027-12-31');
const exactRows=Array.from({length:8},(_,i)=>({endDate:new Date(Date.UTC(2026,3+i*3,15)).toISOString().slice(0,10),cfo:20,cfi:-10,cash:30}));
const endpointPath=datedRecoveryCashFlows(exactRows,'2026-01-15');assert.equal(endpointPath.at(-1).month,24);near(endpointPath.at(-1).fcf,40);
const seasonal=copy(exactRows);for(let i=4;i<7;i++)seasonal[i].cfo=-10;near(datedRecoveryCashFlows(seasonal,'2026-01-15').at(-1).fcf,-50);
console.log('PASS stub-quarter recovery uses actual dates and complete trailing-four-quarter cash flow; no invented 24-month endpoint or seasonal-quarter recovery.');
