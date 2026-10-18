import { S } from '../state.js';
import { panel } from './shell.js';
import { escapeHTML as esc, fN } from '../utils.js';
import { workbenchModels, mergerIntegration } from '../transaction-analysis.js';

export function tIntegratedMerger(draft){
  if(!draft?.mergerProjection)return '';
  const r=mergerIntegration(draft),table=(heads,rows)=>`<div style="overflow:auto"><table class="dt"><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr>${rows.map(row=>`<tr>${row.map(v=>`<td>${typeof v==='number'?fN(v,3):esc(v??'Unavailable')}</td>`).join('')}</tr>`).join('')}</table></div>`;
  if(r.error)return panel('Linked merger model requires correction',`<p class="note r">${esc(r.error)}</p>`);
  return panel('PPA → merger earnings and combined statements',`<p class="note ${draft.provenance==='SYNTHETIC'?'r':'b'}">${esc(draft.name)} · ${esc(draft.provenance)} · ${esc(draft.currency)} ${esc(draft.unit||'absolute units')}. ${draft.provenance==='SYNTHETIC'?'FICTIONAL TRAINING — not the issuer in the page header.':'Analyst-supplied forecasts; verify independently.'} All rows below use this PPA; no manually retyped amortization.</p>`+
    table(['Year','Book amort.','Tax amort.','DTL release','Closing DTL','Financing cost','Combined NI','Diluted shares','EPS','Accretion (%)'],r.rows.map(y=>[y.year,y.bookAmortization,y.taxAmortization,y.dtlRelease,y.dtlClosing,y.financingCost,y.netIncome,y.shares,y.eps,y.accretion==null?null:y.accretion*100]))+
    table(['Year','Cash','Other assets','Debt','Other liabilities','Equity','CFO','CFI','CFF','BS check','Cash check'],r.rows.map(y=>[y.year,y.combined.cash,y.combined.otherAssets,y.combined.debt,y.combined.otherLiabilities,y.combined.equity,y.cfo,y.cfi,y.cff,y.balanceCheck,y.cashCheck]))+
    `<p class="note ${r.passed?'g':'r'}">${r.passed?'Accounting identities and liquidity pass.':'UNFUNDED / INVALID combined forecast — review the inputs.'} ${esc(r.convention)}</p>`);
}

export const workbenchLabels={purchaseAccounting:'PURCHASE ACCOUNTING',credit:'CREDIT & REFINANCING',sotp:'SUM OF THE PARTS'};
export function tWorkbench(kind){
  const draft=S.review[S.t]?.[kind],result=draft?workbenchModels[kind](draft):null;
  const table=(heads,rows)=>`<div style="overflow:auto"><table class="dt"><tr>${heads.map(h=>`<th>${esc(h)}</th>`).join('')}</tr>${rows.map(row=>`<tr>${row.map(v=>`<td>${typeof v==='number'?fN(v,2):esc(v??'Unavailable')}</td>`).join('')}</tr>`).join('')}</table></div>`;
  let output='<p>Load a fictional training example to inspect the schema, or supply your sourced inputs. Amounts use one currency and unit throughout.</p>';
  if(result?.error)output=`<p class="note r">${esc(result.error)}</p>`;
  else if(result){
    output=`<p class="note ${draft.provenance==='SYNTHETIC'?'r':'b'}"><b>${esc(draft.name)} · ${esc(draft.provenance)} · ${esc(draft.currency)} · amounts and share counts in ${esc(draft.unit||'absolute units')} · ${esc(draft.asOf)}</b><br>${draft.provenance==='SYNTHETIC'?'FICTIONAL TRAINING — not the issuer shown in the page header.':'Analyst-supplied source links; source authenticity and inputs require independent review.'}</p>`;
    if(kind==='purchaseAccounting')output+=table(['Purchase-price allocation','Amount'],Object.entries({Consideration:draft.equityPurchasePrice,'Identifiable net assets':result.identifiableNetAssets,'Asset step-ups':result.stepUp,'Deferred tax liability':result.dtl,Goodwill:result.goodwill,'Bargain gain (requires reassessment)':result.bargainGain,'Incremental annual amortization':result.incrementalAnnualAmortization,'Balance-sheet residual':result.balanceCheck}))+table(['Combined balance sheet','Amount'],Object.entries(result.combined))+`<p class="note ${result.funded?'g':'r'}">${result.funded?'Closing cash is funded.':'UNFUNDED — financing must be resolved before this can be used.'}</p>`;
    if(kind==='credit')output+=table(['Credit metric','Value'],[['Debt',result.debt],['Annual interest',result.interest],['EBITDA / interest',result.coverage],['Net debt / EBITDA',result.netLeverage],['Coverage-only analyst band',result.indicativeBand||'No sourced rating grid supplied']])+table(['Instrument','Observed yield (%)','Matched risk-free (%)','Spread (bp)','Maturity (years)'],result.instruments.map(d=>[d.name,d.marketYield*100,d.matchedRiskFree*100,d.spreadBps,d.maturityYears]))+table(['Rate shock (bp)','Interest','Unrefinanced principal','Closing cash','Headroom vs minimum','EBITDA / interest'],result.rows.map(r=>[r.shock*10000,r.interest,r.principal,r.cashAfter,r.headroom,r.coverage]));
    if(kind==='sotp')output+=table(['Segment','Method','Metric','Multiple','EV'],result.segments.map(s=>[s.name,s.method,s.method==='EV/EBITDA'?s.ebitda:s.revenue,s.multiple,s.ev]))+table(['Group bridge','Amount'],[['Corporate deduction',-result.corporateDeduction],['Group EV',result.ev],['Net debt',-draft.netDebt],['Minority and other claims',-draft.otherClaims],['Nonoperating assets',draft.nonOperatingAssets],['Common equity',result.equity],['Value / diluted share',result.price],['Revenue reconciliation residual',result.reconciliation]]);
    if(kind==='purchaseAccounting')output+=tIntegratedMerger(draft);
    output+=`<p class="note">${esc(result.convention)}</p>`+table(['Source','Description'],draft.sources.map(s=>[s.id,s.description]));
  }
  return panel(workbenchLabels[kind],output)+panel('INPUTS & EVIDENCE',`<p>Edit the structured inputs and recalculate. Source documents and conventions remain attached on export from REVIEW.</p><label for="workbench-json">${workbenchLabels[kind]} inputs (JSON)</label><textarea id="workbench-json" rows="18" style="width:100%;box-sizing:border-box;background:var(--bg2);color:var(--text);font:12px/1.5 monospace" spellcheck="false">${esc(JSON.stringify(draft||{},null,2))}</textarea><div class="mcbar"><button class="abtn" data-act="loadworkbench" data-kind="${kind}">Load fictional training example</button><button class="abtn pri" data-act="applyworkbench" data-kind="${kind}">Validate and recalculate</button></div>`);
}
