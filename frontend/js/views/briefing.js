import { provTag, fN, fP, fM } from '../utils.js';
import { escapeHTML as esc } from '../utils.js';

/* Every material output opens with the same basis line: valuation date,
   currency, units, source period, data mode and review status. */
export function statusStrip(a){
  const {co,review,dossier}=a;
  const today=new Date().toISOString().slice(0,10);
  return `<div class="note" style="font-size:10px;letter-spacing:.2px"><b>OUTPUT BASIS</b> · Valuation date ${esc(dossier.valuationDate||today)} · Currency ${esc(co.cur)} · Units: absolute ${esc(co.cur)} and shares · Source period: ${esc(co.ltm?.basis||'—')} as of ${esc(co.ltm?.asOf||'—')} · Data mode ${esc(co.prov)} · Review status: ${esc(review.status)}</div>`;
}

/* One-page executive summary — the page a reviewer (or recruiter) reads first:
   recommendation, valuation range, key drivers, catalysts, downside, decision
   required. Modeled on the recommendation box of a sell-side first page; every
   line carries a basis tag (FACT / CALC / ASSUM / GUIDANCE / CONSENSUS). */
export function execSummary(a){
  const {co,dcfRes:d,compsRes:C,scen,ledgerRes,decision,review,base:b,dossier,precPx}=a;
  const prices=[d.price,C.blend,precPx,...scen.map(s=>s.price)].filter(Number.isFinite);
  const lo=prices.length?Math.min(...prices):null,hi=prices.length?Math.max(...prices):null;
  const central=Number.isFinite(ledgerRes.v_pw)?ledgerRes.v_pw:d.price??null;
  const upside=Number.isFinite(central)&&co.price>0?central/co.price-1:null;
  const rec=esc(decision.dualRating||decision.rating);
  const recCls=rec.includes('SPEC')||rec.includes('BUY')?'rec-buy':rec.includes('SELL')||rec.includes('REDUCE')||rec.includes('AVOID')?'rec-sell':'rec-hold';
  const drivers=[
    ['Revenue path',`${fP(b.growth?.[0])} → ${fP(b.growth?.[4])} (y1→y5)`,'AS'],
    ['EBITDA margin',fP(b.margin?.[0]),'AS'],
    ['WACC (assumption-dependent)',fP(b.wacc),'CALC'],
    ['Terminal growth',fP(b.tgr),'AS']];
  const decisionReq=review.blockers.length
    ?`Resolve ${review.blockers.length} open requirement(s), then obtain an independent review. Outcome validation remains a separate unmet requirement; ratings and sizing stay withheld.`
    :'Obtain an independent review of this state. A local review record cannot authorize ratings or sizing without independent outcome validation.';
  const li=(label,value,tag)=>`<tr><td>${label} ${provTag(tag)}</td><td class="mono">${value}</td></tr>`;
  return `<div class="panel exec"><div class="hd">EXECUTIVE SUMMARY — ${esc(co.name)} (${esc(co.ticker)})</div><div style="padding:14px 16px">
    <div style="display:flex;justify-content:space-between;gap:18px;flex-wrap:wrap;border-bottom:1px solid var(--border);padding-bottom:12px;margin-bottom:12px">
      <div style="max-width:100%;min-width:0">
        <div style="font-size:10px;color:var(--faint);letter-spacing:1px">RECOMMENDATION ${provTag('CALC')}</div>
        <span class="rec ${recCls}" style="font-size:18px;padding:4px 14px;display:inline-block;margin-top:4px;white-space:normal;max-width:100%">${rec}</span>
        <div class="note r">${esc(decision.rationale)} Independent review: ${esc(review.independentReview)}. ${d.tvTrigger?`TERMINAL CONCENTRATION: ${fP(d.tvShare)} of EV exceeds the 65% Stage-6 trigger.`:''}</div>
      </div>
      <table class="dt" style="min-width:330px">
        ${li('Current market price',fN(co.price,2),'REPORTED')}
        ${li('Illustrative scenario value (V_PW)',fN(central,2),'CALC')}
        ${li('Valuation range (low–high across methods)',Number.isFinite(lo)?`${fN(lo,1)} – ${fN(hi,1)}`:'N/A','CALC')}
        ${li('Implied upside / (downside)',Number.isFinite(upside)?fP(upside):'N/A','CALC')}
        ${li('Review status',esc(review.status),'REPORTED')}
      </table>
    </div>
    <div class="grid2">
      <div>
        <div style="font-size:10px;color:var(--faint);letter-spacing:1px;margin-bottom:6px">KEY DRIVERS</div>
        <table class="dt">${drivers.map(x=>li(x[0],x[1],x[2])).join('')}</table>
        <div style="font-size:10px;color:var(--faint);letter-spacing:1px;margin:10px 0 6px">CATALYSTS ${provTag('MGMT')}</div>
        <div class="note" style="font-size:11px">${esc((dossier.notes?.catalysts||'Not yet documented in the review dossier — complete the catalysts section.').slice(0,340))}</div>
      </div>
      <div>
        <div style="font-size:10px;color:var(--faint);letter-spacing:1px;margin-bottom:6px">DOWNSIDE CASE</div>
        <div class="note" style="font-size:11px">${esc((dossier.notes?.downside||'Not yet documented in the review dossier — complete the downside section.').slice(0,340))}</div>
        <div style="font-size:10px;color:var(--faint);letter-spacing:1px;margin:10px 0 6px">DECISION REQUIRED</div>
        <div class="note ${review.blockers.length?'r':'g'}" style="font-size:11px">${esc(decisionReq)}</div>
        <div style="font-size:10px;color:var(--faint);margin-top:10px">Basis legend: ${provTag('REPORTED')} fact · ${provTag('CALC')} calculated · ${provTag('AS')} analyst assumption · ${provTag('MGMT')} management guidance · ${provTag('CNS')} consensus</div>
      </div>
    </div>
  </div></div>`;
}
