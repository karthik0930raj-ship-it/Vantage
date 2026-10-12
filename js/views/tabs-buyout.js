import { S } from '../state.js';
import { byTicker } from '../data.js';
import { buyout, maximumBid, capacityBid, debtCapacity, sponsorCases, buyoutReadiness } from '../buyout.js';
import { escapeHTML as esc, fN, fP, fX } from '../utils.js';
import { panel } from './shell.js';

export const sponsorDrafts={};
export function sponsorDraft(){
  if(sponsorDrafts[S.t])return sponsorDrafts[S.t];
  const co=byTicker(S.t),rev=co.ltm?.revenue,ebitda=co.ltm?.ebitda;
  const ev=co.price*co.sharesDil+co.debt-co.cash;
  // Every financing/forecast default is explicitly a screening assumption, not a lender quote.
  return sponsorDrafts[S.t]={name:co.name,currency:co.cur,provenance:co.prov==='DEMO'?'DEMO':'PROVIDER — UNVERIFIED',analyst:'',entryEv:Number.isFinite(ev)?ev:null,revenue:rev??null,entryEbitda:ebitda??null,feesPct:.02,exitFeesPct:.01,tax:co.tax??null,minCash:rev*.02,openingNwcPct:.1,revolverLimit:rev*.03,revolverRate:.1,sweep:1,managementPct:.1,hurdle:.2,exitMultiple:8,maxLeverage:6,minCoverage:1.5,
    tranches:[{name:'Senior term loan',amount:ebitda*3,cashRate:.08,pikRate:0,amort:.05,oid:.02,maturity:7},{name:'Junior debt',amount:ebitda,cashRate:.04,pikRate:.04,amort:0,oid:.02,maturity:8}],
    years:Array.from({length:5},()=>({growth:.04,margin:ebitda/rev,daPct:co.daPct??null,capexPct:co.capexPct??null,nwcPct:.1,initiativeEbitda:0,costToAchieve:0})),
    sources:[],evidence:{},memo:{thesis:'',ownership:'',valueCreation:'',downside:'',exit:'',recommendation:''},
    diligence:[{question:'Reconcile normalized EBITDA and recurring cash conversion',owner:'',killCriterion:'Unverified addbacks or cash conversion inconsistent with debt service',status:'OPEN',sourceId:''},{question:'Confirm ownership availability and lender terms',owner:'',killCriterion:'No executable control path or insufficient committed financing',status:'OPEN',sourceId:''}]};
}
export function tBuyout(){
  const co=byTicker(S.t);
  if(/bank|financial|insurance/i.test(co.sector))return panel('Sponsor underwriting unavailable','Financial institutions require a dedicated regulatory-capital acquisition model.');
  const a=sponsorDraft(),r=buyout(a),issues=buyoutReadiness(a),bid=r.errors.length?{value:null}:maximumBid(a);
  const money=v=>fN(v);
  const table=(headers,rows)=>`<table class="dt"><tr>${headers.map(h=>`<th>${esc(h)}</th>`).join('')}</tr>${rows.map(row=>`<tr>${row.map(v=>`<td>${v}</td>`).join('')}</tr>`).join('')}</table>`;
  const editor=panel('Underwriting inputs and investment judgment',`<p class="note b">Screening defaults are assumptions. Amounts use the stated unit: ${esc(a.currency)}. Change the entry price, annual plan, debt terms, source register and investment notes below. Debt amounts remain fixed when solving the maximum bid. Changes stay in this session; export the case to retain them.</p><details><summary>Edit full underwriting case</summary><label for="sponsor-json">Annual plan, financing and diligence</label><textarea id="sponsor-json" rows="20" style="width:100%;margin:12px 0">${esc(JSON.stringify(a,null,2))}</textarea><button class="abtn pri" data-act="applysponsor">Apply and recalculate</button></details><div class="mcbar"><button class="abtn" data-act="loadsponsor">Load synthetic training case</button><button class="abtn" data-act="exportsponsormemo">Export IC memo</button><button class="abtn" data-act="exportsponsorcase">Export underwriting case</button></div>`);
  const gate=panel('Investment committee readiness',`<p class="note ${issues.length?'r':'b'}">${issues.length?`${issues.length} evidence or judgment exceptions. Calculated returns are not an investment approval.`:'Prepared for independent review. Reviewer identity and source authenticity require external verification.'}</p><ul style="padding-left:20px">${issues.map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`);
  if(r.errors.length)return editor+panel('Model inputs require correction',r.errors.map(esc).join('<br>'))+gate;
  const scenarios=sponsorCases(a);
  const capacity=a.financingPolicy?debtCapacity(a,a.financingPolicy):null;
  const sized=a.financingPolicy?capacityBid(a,a.financingPolicy):null;
  const capacityPanel=panel('Debt capacity and repriced financing',capacity?
    table(['Measure','Value'],[['Maximum modeled debt at entry',money(capacity.value)],['Binding constraint',esc(capacity.binding||'Unavailable')],['Debt-resized policy price',money(sized.value)],['Debt at policy price',money(sized.capacity?.value)],['IRR at policy price',fP(sized.irr)]])+`<p class="note">${esc(capacity.errors.join(' '))} ${esc(sized.reason)} These supplied limits are hypothetical. They hold the tranche mix and terms fixed; maximum debt does not necessarily maximize sponsor returns. Stress-test the resulting financing separately.</p>`:
    '<p class="note">Add a financingPolicy object in the case editor with maxDebtEbitda, maxDebtToEv, minEquityPct and maxPrice to re-size debt at each tested price. Limits require underwriting evidence. Load the synthetic case for an example.</p>');
  return `<p class="note b">${esc(a.name)} · Sponsor underwriting · ${esc(a.provenance)} · Cash-free/debt-free acquisition. Confirm control availability, regulatory restrictions, QoE and financing before pursuing a transaction.</p>`+
    `<div class="grid2">${panel('Sources and uses',table(['Uses / sources',a.currency],[['Purchase enterprise value',money(a.entryEv)],['Transaction fees',money(r.sourcesUses.fees)],['Minimum cash funded',money(a.minCash)],['Total uses',money(r.sourcesUses.totalUses)],['Debt face amount',money(r.sourcesUses.debtFace)],['Less original issue discount',money(-r.sourcesUses.oid)],['Net debt proceeds',money(r.sourcesUses.debtProceeds)],['Sponsor equity',money(r.equity)],['Sources less uses',money(r.sourcesUses.totalSources-r.sourcesUses.totalUses)]]))}
    ${panel('Entry price discipline',table(['Measure','Value'],[['Base IRR',fP(r.irr)],['Base MOIC',fX(r.moic)],['Target IRR',fP(a.hurdle)],['Maximum enterprise value',money(bid.value)],['Maximum entry EBITDA multiple',fX(bid.impliedMultiple)],['Management participation in gains',money(r.management)],['Sponsor exit proceeds',money(r.sponsorExit)]] )+`<p class="note">${esc(bid.reason||'')} Maximum bid is a mathematical ceiling under the stated case, not an offer recommendation.</p>`)}</div>`+
    panel('Downside survival',table(['Case','IRR','MOIC','Lowest leverage headroom','Financing status'],scenarios.map(c=>[esc(c.name),fP(c.result.irr),fX(c.result.moic),money(c.result.rows?Math.min(...c.result.rows.map(y=>y.leverageHeadroom)):null),c.result.errors.length?'INVALID':c.result.breached?'BREACH — RETURNS WITHHELD':'No modeled breach']))+`<p class="note">Downside: growth −5 percentage points, margin −3 points, exit multiple −2x, no initiatives. Severe: growth −10 points, margin −5 points, exit −3x, cash interest +2 points, capex +1 point, no initiatives. These are illustrative stresses, not assigned probabilities.</p>`)+
    panel('Operating cash flow and covenant headroom',table(['Year','Revenue','EBITDA','Interest','Cash tax','Capex','Δ NWC','Free cash flow','Cash','Debt','Leverage headroom','Coverage headroom','Funding gap'],r.rows.map(y=>[y.year,...[y.revenue,y.ebitda,y.interest,y.taxes,y.capex,y.deltaNwc,y.fcf,y.cash,y.totalDebt,y.leverageHeadroom,y.coverageHeadroom,y.shortfall].map(money)])))+
    panel('Debt tranches and repayment priority',table(['Year','Tranche','Opening','Cash interest','PIK','Mandatory paid','Sweep','Ending'],r.rows.flatMap(y=>y.tranches.map(t=>[y.year,esc(t.name),...[t.opening,t.cashInterest,t.pik,t.mandatory,t.sweep,t.ending].map(money)])))+`<p class="note">Beginning-balance interest. Bullet maturity requires repayment; refinancing is never assumed. Revolver repaid first; tranche order sets sweep priority. Cash taxes omit NOL and PIK tax benefits.</p>`)+
    panel('Equity gain attribution',table(['Driver','Sponsor equity gain'],Object.entries(r.attribution).map(([k,v])=>[esc(k),money(v)]).concat([['Attribution reconciliation',money(r.attributionCheck)]])))+capacityPanel+gate+editor;
}
