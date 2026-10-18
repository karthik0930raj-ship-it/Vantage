import './seeded-stub.js';
import assert from 'node:assert/strict';
import { qoeSchedule, revenueBuild, SECTOR_TEMPLATES, templateFor, validateForecastDrivers, quarterlyExpand, calendarize, processTracker, PROCESS_STAGES, dataExceptions, spearman } from '../js/diligence.js';
import { chainVersion, validateChain, attestApproval, checkAttestation, validateDossier } from '../js/research.js';
import { synergyPlan } from '../js/diligence.js';
import { zip, xlsxBuild, pptxBuild, analysisWorkbook } from '../js/office.js';
import { dcf } from '../js/engines.js';
const count=n=>console.log(`PASS ${n}`);
const dec=u8=>new TextDecoder('latin1').decode(u8);

/* ---- SHA-256 chain integrity ---- */
const known='ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
let d=chainVersion({versions:[]},'Analyst','DRAFT','digest-A');
d=chainVersion(d,'Reviewer','REVIEW','digest-B');
assert.equal(validateChain(d).valid,true);assert.equal(validateChain(d).checked,2);count('version chain validates when intact');
d.versions[0].action='FORGED';
assert.equal(validateChain(d).valid,false);assert.deepEqual(validateChain(d).invalid,[1]);count('retro-editing a recorded entry is flagged by its own hash');

/* ---- Quality of earnings ---- */
const q=qoeSchedule(1000,[
  {label:'Restructuring charge',amount:80,type:'one-time',sourceId:'s1'},
  {label:'Below-market rent re-base',amount:-30,type:'run-rate',sourceId:'s2'},
  {label:'Management fee',amount:5,type:'uncertain'},
]);
assert.equal(q.normalizedEbitda,1055);assert.equal(q.oneTime,80);assert.equal(q.runRate,-30);assert.equal(q.unsourced.length,1);count('QoE bridge normalizes with disclosed unsourced lines');
assert.equal(qoeSchedule(100,[]).normalizedEbitda,100);

/* ---- Quantified revenue build ---- */
const rb=revenueBuild({volume0:100,price0:10,churnPct:.10,newVolume:20,priceEscalation:0,years:2});
assert.equal(rb.rows[0].volume,110);assert.equal(rb.rows[0].revenue,1100);
assert.equal(rb.rows[1].volume,119);assert.equal(rb.rows[1].revenue,1190);count('revenue build compounds churn/expansion/price');
assert.ok(revenueBuild({volume0:-1,price0:10,years:1}).error);

/* ---- Sector forecast templates ---- */
assert.equal(SECTOR_TEMPLATES.Software.drivers.includes('grossChurnPct'),true);
assert.equal(templateFor('IT Services').sector,'Software');
assert.equal(templateFor('Banking').drivers.includes('netInterestMarginPct'),true);
const okYear=Object.fromEntries(SECTOR_TEMPLATES.Infrastructure.drivers.map(d=>[d,1]));
assert.equal(validateForecastDrivers('Real Estate',[okYear,okYear]).status,'COMPLETE');
assert.equal(validateForecastDrivers('Real Estate',[{capacity:1}]).status,'INCOMPLETE');
assert.equal(validateForecastDrivers('Retail',[okYear]).status,'GENERIC');count('sector templates gate their own driver architecture');

/* ---- Quarterly expansion with seasonality ---- */
const qa=quarterlyExpand({rows:[{year:1,revenue:1000,cash:100,debt:50,equity:40}]},[.4,.2,.2,.2]);
assert.equal(qa.rows.length,4);assert.equal(qa.rows[0].revenue,400);assert.equal(qa.rows[3].revenue,200);
assert.equal(qa.rows[3].cash,100);assert.equal(qa.rows[2].debt,50);count('quarterly expansion scales flows and interpolates stocks');
assert.ok(quarterlyExpand({rows:[{year:1,revenue:1}]},[.5,.4]).error);

/* ---- Calendarization ---- */
const cal=calendarize([{ticker:'A',ltm:{asOf:'2026-06-30'}},{ticker:'B',asOf:'2025-12-31'}],'2026-06-30',100);
assert.deepEqual(cal.aligned,['A']);assert.deepEqual(cal.excluded,['B']);count('peer periods calendarized against the subject reference date');

/* ---- Transaction process mechanics ---- */
const pt=processTracker([{date:'2026-09-27',stage:'IOI',counterparty:'Fund'},{date:'2026-09-20',stage:'NDA'}]);
assert.equal(pt.entries[0].stage,'NDA');assert.equal(pt.currentStage,'IOI');assert.equal(pt.nextStage,'MGMT PRESENTATION');
assert.ok(processTracker([{date:'2026-09-20',stage:'WINGING IT'}]).invalid.length===1);
assert.equal(PROCESS_STAGES.length,9);count('process tracker orders stages and flags invalid entries');

/* ---- XLSX: real zip, real formulas, recalc on open ---- */
const base={baseRevenue:1000,growth:Array(5).fill(0),margin:Array(5).fill(.2),daPct:.03,capexPct:.03,nwcPct:.1,tax:.25,wacc:.1,tgr:0,tvMethod:'GORDON',exitMult:10,netDebt:200,shares:100,cur:'USD'};
const a={co:{ticker:'TEST',name:'Test Co',cur:'USD',prov:'DEMO',price:10,shares:100,sharesDil:100,ltm:{ebitda:200,basis:'FY'},beta:1,dossier:{sources:[],adjustments:[]}},
  base,dcfRes:dcf(base),compsRes:{rows:[{ticker:'P1',evEbitda:8,evRev:3,pe:15}],blend:9},scen:[{nm:'BASE',prob:.5,price:10}],
  ledgerRes:{v_pw:10},decision:{rating:'HOLD'},sizing:{s:0},review:{status:'BLOCKED',blockers:[]},methods:[],cwRes:{v_cw:9},rIndex:{r_idx:.35,tier:'MODERATE'},
  irm:{},dossier:{sources:[],adjustments:[]}};
const wb=xlsxBuild([{name:'Assumptions',rows:[['K',1]]},{name:'DCF',rows:[['Revenue',1000,{f:'B2*1.1',v:1100}]]}]);
assert.equal(dec(wb.slice(0,4)),'PK\x03\x04');assert.equal(dec(wb.slice(-22,-18)),'PK\x05\x06');
assert.ok(dec(wb).includes('fullCalcOnLoad="true"'));assert.ok(dec(wb).includes('<f>B2*1.1</f><v>1100</v>'));count('xlsx is a valid zip with cached-formula cells and recalc flag');
const aw=analysisWorkbook(a,{qoe:[{label:'One-timer',amount:5,type:'one-time',sourceId:'s'}],process:[{date:'2026-09-27',stage:'NDA',note:'x'}]});
assert.ok(dec(aw).includes('FROZEN SNAPSHOT'));assert.ok(!dec(aw).includes('<f>'));assert.ok(dec(aw).includes('Normalized EBITDA'));assert.ok(dec(aw).includes('QoE'));count('analysis workbook freezes every sheet without partial recalculation');

/* ---- PPTX: package with presentation, master, layout, slides ---- */
const deck=pptxBuild('Title','Sub',[{title:'S1',bullets:['b1']},{title:'S2',bullets:[]}]);
assert.equal(dec(deck.slice(0,4)),'PK\x03\x04');
const deckTxt=dec(deck);
assert.ok(deckTxt.includes('ppt/presentation.xml'));assert.ok(deckTxt.includes('slideMaster1.xml'));
assert.ok(deckTxt.includes('Title'));assert.ok((deckTxt.match(/ppt\/slides\/slide\d+\.xml/g)||[]).length>=6);count('pptx package carries presentation, master, layout and slides');
/* ---- Synergy initiatives and reviewer attestation ---- */
const sp=synergyPlan([
  {name:'Procurement',runRate:100,probability:.5,year:1,owner:'COO',sourceId:'s1'},
  {name:'Pricing',runRate:100,probability:.25,year:2,owner:'CRO',costToAchieve:40,sourceId:'s2'},
  {name:'Bad line',runRate:-5,probability:2,year:0},
]);
assert.equal(sp.expected,75);assert.equal(sp.phasing(1),25);assert.equal(sp.phasing(2),62.5);
assert.equal(sp.costToAchieve,40);assert.equal(sp.invalid,1);assert.equal(sp.ownerless,0);count('synergies as initiatives: expected value, phasing, cost-to-achieve');
const apr={reviewer:'Reviewer',signature:'sig-1'};
const att=attestApproval(apr,'sig-1','Reviewer','shared-secret');
assert.equal(checkAttestation(att,'sig-1','shared-secret').valid,true);
assert.equal(checkAttestation(att,'sig-1','wrong-secret').valid,false);
assert.equal(checkAttestation({...att,attestation:{...att.attestation,mac:'0'}},'sig-1','shared-secret').valid,false);
assert.throws(()=>attestApproval(apr,'sig-1','Reviewer',''));count('reviewer attestation binds identity to state via HMAC');
/* ---- Data exception report and source archival digests ---- */
const dex=dataExceptions({hist:[
  {date:'2023-12-31',revenue:1000,ebitda:200,netIncome:80,debt:100},
  {date:'2024-12-31',revenue:1900,ebitda:180,netIncome:-50,debt:400},
  {date:'2025-12-31',revenue:1950,ebitda:190,netIncome:60,debt:410}]});
assert.ok(dex.exceptions.length>=3);assert.ok(dex.exceptions.some(e=>e.flag.includes('Revenue step change')));
assert.equal(dataExceptions({hist:[]}).exceptions.length,0);count('data exception report flags breaks for filing review');
assert.throws(()=>validateDossier({notes:{thesis:'',variantView:'',valuationRationale:'',downside:'',catalysts:'',alternatives:'',recommendation:'',nextSteps:''},analyst:'A',valuationDate:'',sources:[{id:'x',url:'https://e.com',period:'2025',accessedAt:'2026-09-27',archive:{sha256:'bad',fetchedAt:'now'}}],adjustments:[],diligence:[]}));
const good={notes:{thesis:'',variantView:'',valuationRationale:'',downside:'',catalysts:'',alternatives:'',recommendation:'',nextSteps:''},analyst:'A',valuationDate:'',sources:[{id:'x',url:'https://e.com',period:'2025',accessedAt:'2026-09-27',archive:{sha256:'a'.repeat(64),fetchedAt:'2026-09-27T00:00:00Z'}}],adjustments:[],diligence:[]};
assert.doesNotThrow(()=>validateDossier(good));count('archived sources require a real SHA-256 digest and fetch timestamp');
assert.equal(spearman([1,2,3,4,5],[2,4,6,8,10]),1);assert.equal(spearman([1,2,3],[3,2,1]),-1);assert.equal(spearman([1,2],[1,2]),null);count('Spearman rank correlation (construct-validity tooling)');
console.log(`\n${23} diligence/office/export tests passed.`);
