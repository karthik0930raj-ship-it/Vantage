import { S } from '../state.js';
import { analysisFor } from '../analysis.js';
import { blankDossier, reviewSections } from '../research.js';
import { escapeHTML as esc, fM, fN } from '../utils.js';
import { panel } from './shell.js';

const labels={thesis:'Investment thesis',variantView:'Variant view vs market expectations',valuationRationale:'Valuation range and method selection',downside:'Downside and thesis-breaking evidence',catalysts:'Catalysts, dates and measurable milestones',alternatives:'Strategic alternatives and trade-offs',recommendation:'Recommendation and price discipline',nextSteps:'Next steps, owners and timing'};
export function dossierFor(ticker){return S.review[ticker]??(S.review[ticker]=blankDossier());}
export function reviewSummary(a){
  const d=a.dossier;
  return `<div class="note ${a.review.blockers.length?'r':'b'}"><b>${a.review.status}</b> · ${esc(d.analyst||'Analyst unassigned')} · Valuation date ${esc(d.valuationDate||'unassigned')} · ${esc(a.co.prov)} inputs<br>Review records are local attestations, not authenticated institutional approvals.</div>
  <table class="dt review-summary"><tr><th>Decision question</th><th>Analyst assessment</th></tr>${reviewSections.map(k=>`<tr><td>${labels[k]}</td><td style="text-align:left;white-space:pre-wrap">${esc(d.notes?.[k]||'NOT DOCUMENTED')}</td></tr>`).join('')}</table>`;
}
export function tReview(){
  dossierFor(S.t);const a=analysisFor(S.t),d=a.dossier;
  return `${panel('REVIEW WORKBENCH',`<p>Document a source-backed recommendation, resolve diligence questions, and record independent review of this exact model state.</p>${reviewSummary(a)}
    <div class="grid2" style="margin-top:16px"><label>Analyst<input aria-label="Analyst" data-review="analyst" value="${esc(d.analyst)}"></label><label>Valuation date<input type="date" aria-label="Valuation date" data-review="valuationDate" value="${esc(d.valuationDate)}"></label></div>
    <!-- Guided research-note workflow: four steps, each with a prompt and a completion state,
         replacing the flat wall of text boxes. The underlying dossier sections are unchanged. -->
    ${[['BUSINESS & THESIS',['thesis','variantView'],'What must be true for this to work? State the variant view — what you believe the market misprices, and the evidence for it.'],
       ['VALUATION EVIDENCE',['valuationRationale'],'Which methods anchor fair value and why? Reconcile disagreements between the DCF, comps and precedents; cite the source register.'],
       ['RISK, DOWNSIDE & CATALYSTS',['downside','catalysts'],'What breaks the thesis, and what catalysts resolve the gap? Quantify the bear case and date the catalysts.'],
       ['DECISION & NEXT STEPS',['alternatives','recommendation','nextSteps'],'State the action, the alternatives considered and rejected, and the next dated step.']]
      .map(([title,keys,prompt],i)=>{const done=keys.every(k=>(d.notes?.[k]||'').trim());
        return `<div style="border:1px solid var(--border);border-radius:4px;padding:10px 12px;margin-top:12px">
          <div style="display:flex;justify-content:space-between;align-items:center"><b style="font-size:12px">STEP ${i+1} — ${title}</b><span class="badge ${done?'b-live':'b-demo'}">${done?'COMPLETE':'OPEN'}</span></div>
          <div class="note" style="font-size:11px">${prompt}</div>
          ${keys.map(k=>`<label>${labels[k]}<textarea aria-label="${labels[k]}" data-review-note="${k}" rows="3">${esc(d.notes?.[k])}</textarea></label>`).join('')}
        </div>`}).join('')}
    <label style="display:block;margin-top:12px">Fair-value realization horizon (years)<input type="number" min="1" max="10" value="${a.irm.horizonYears}" data-irm="horizonYears"></label><button class="abtn" data-act="savereview">Save research notes</button>`)}
    ${panel('OUTSTANDING REQUIREMENTS',`<ul>${a.review.blockers.map(b=>`<li>${esc(b)}</li>`).join('')||'<li>No automated blockers. Independent review is still required.</li>'}</ul><div class="note">${a.review.warnings.map(esc).join('<br>')}</div>`)}
    ${panel('SOURCE REGISTER, EARNINGS ADJUSTMENTS & DILIGENCE',`<p>Advanced: the structured dossier below holds sources, adjustments, diligence and the linked model. The guided steps above are the everyday path — edit this JSON only for structured entries, earnings adjustments, sourced diligence resolutions, debt-maturity evidence and a three-statement forecast. Amounts are absolute ${esc(a.co.cur)} units. Adjustments are shown separately; they never silently overwrite reported earnings.</p>
    <textarea id="dossier-json" aria-label="Structured research dossier JSON" rows="14" spellcheck="false">${esc(JSON.stringify({...d,approval:null},null,2))}</textarea>
    <div class="mcbar"><button class="abtn" data-act="applydossier">Validate and apply dossier</button><button class="abtn" data-act="exportcase">Export complete review package</button><button class="abtn" data-act="dossiertemplate">Download documented example</button></div>
    <table class="dt"><tr><th>Source</th><th>Period</th><th>Accessed</th></tr>${d.sources.map(s=>`<tr><td><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.id)}</a></td><td>${esc(s.period)}</td><td>${esc(s.accessedAt)}</td></tr>`).join('')||'<tr><td colspan="3">No source documents registered</td></tr>'}</table>
    <table class="dt"><tr><th>Earnings adjustment (not applied to valuation)</th><th>Amount</th><th>Source / rationale</th></tr>${d.adjustments.map(x=>`<tr><td>${esc(x.label)}</td><td>${fM(x.amount,a.co.cur)}</td><td>${esc(x.sourceId)} · ${esc(x.rationale)}</td></tr>`).join('')||'<tr><td colspan="3">No adjustments documented</td></tr>'}</table>
    <table class="dt"><tr><th>Diligence question</th><th>Owner</th><th>Priority / status</th><th>Resolution</th></tr>${d.diligence.map(x=>`<tr><td>${esc(x.question)}</td><td>${esc(x.owner)}</td><td>${esc(x.priority)} / ${esc(x.status)}</td><td>${esc(x.resolution||'OPEN')}</td></tr>`).join('')||'<tr><td colspan="4">No diligence recorded</td></tr>'}</table>`)}
    ${panel('LINKED THREE-STATEMENT FORECAST',statementTable(a))}
    ${panel('INDEPENDENT REVIEW RECORD',`<p>Record the reviewer who inspected the sources and assumptions. Any subsequent change to company data, assumptions, scenarios or dossier invalidates this record. Approval is not granted by the application.</p><label>Reviewer<input id="reviewer-name" aria-label="Independent reviewer name" placeholder="Must differ from analyst"></label><button class="abtn pri" data-act="recordreview" ${a.review.blockers.length?'disabled':''}>Record completed review</button><div class="note">${d.approval?`Last record: ${esc(d.approval.reviewer)} · ${esc(d.approval.date)} · ${a.review.approved?'REVIEW RECORDED — matches this exact model state':'STALE — model changed, review again'}`:'No review record'}</div>`)}
    <style>#content textarea{display:block;width:100%;box-sizing:border-box;background:var(--panel);color:var(--txt);border:1px solid var(--border2);border-radius:3px;padding:10px;font:12px/1.5 var(--sans);margin:6px 0 14px;resize:vertical}#content textarea:focus{border-color:var(--amber);outline:2px solid rgba(17,101,72,.14)}#content label input{display:block;margin-top:6px}#content .panel{margin-bottom:18px}</style>`;
}
export function statementTable(a){const m=a.review.statements;if(!m)return'<div class="note">Supply opening accounts and annual drivers in the dossier. No historical accounts are inferred or plugged. Download the example for the schema.</div>';if(m.error)return`<div class="note r">${esc(m.error)}</div>`;
  return `<div class="note">${esc(m.convention)}</div><div style="overflow:auto"><table class="dt"><tr><th>Line item</th>${m.rows.map(r=>`<th>Year ${r.year}</th>`).join('')}</tr>${[['revenue','Revenue'],['ebitda','EBITDA'],['ebit','EBIT'],['interest','Interest'],['taxes','Cash tax'],['netIncome','Net income'],['deltaNwc','Change in operating NWC'],['cfo','Cash from operations'],['cfi','Investing cash flow'],['cff','Financing cash flow'],['fcff','Unlevered free cash flow'],['cash','Closing cash'],['receivables','Receivables'],['inventory','Inventory'],['ppe','PP&E'],['payables','Payables'],['debt','Closing debt'],['equity','Closing equity'],['balanceCheck','Assets less liabilities and equity'],['cashCheck','Cash-flow reconciliation']].map(([k,l])=>`<tr><td>${l}</td>${m.rows.map(r=>`<td>${fM(r[k],a.co.cur)}</td>`).join('')}</tr>`).join('')}</table></div><div class="note ${m.passed?'g':'r'}">${m.passed?'Balance sheet and cash-flow identities tie; minimum cash is met.':'Review failed: a balance, cash or liquidity check failed.'}</div>`;}
