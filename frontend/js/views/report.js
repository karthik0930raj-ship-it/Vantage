import { S, scenFor } from '../state.js';
import { analysisFor } from '../analysis.js';
import { toastMsg } from '../settings.js';
export function download(name,content,type){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function valuationCSV(a){
  const {co,base,dcfRes:d,compsRes:C,scen,ledgerRes,review}=a;
  const lines=[['VANTAGE 2.0 valuation export',co.name,co.ticker],['Generated',new Date().toISOString()],['Mode',co.prov],['Provider',co.source||'synthetic demo'],['Reference basis',co.ltm?.basis],['Financial as of',co.ltm?.asOf],['Currency',co.cur],['Units','absolute currency and shares'],['Review',review.status],['Rating',a.decision.rating],[],['Metric','Value'],['Current price',co.price],['Trading comps',C.blend],['Verified precedents',a.precPx],['DCF',d.price],['Probability weighted',ledgerRes.v_pw],['WACC',base.wacc],['Cost of equity',a.decision.Re],['Horizon years',a.irm.horizonYears],[],['Scenario','Probability','Value'],...scen.map(s=>[s.nm,s.prob,s.price]),[],['Year','Revenue','EBITDA','D&A','Capex','Change NWC','FCFF','Discount factor','PV FCFF'],...(d.rows||[]).map(r=>[r.y,r.rev,r.ebitda,r.da,r.capex,r.dn,r.fcf,r.df,r.pv]),[],['Review blockers'],...review.blockers.map(b=>[b])];
  const cell=v=>{let t=v==null||typeof v==='number'&&!Number.isFinite(v)?'UNAVAILABLE':String(v);if(typeof v==='string'&&/^[=+@-]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"';};
  return lines.map(row=>row.map(cell).join(',')).join('\r\n');
}
export function exportCSV(){const a=analysisFor(S.t);download(`vantage_${a.co.ticker}_valuation.csv`,valuationCSV(a),'text/csv');toastMsg('Valuation and review status exported. CSV contains values; the JSON package preserves model inputs.','ok');}
export function exportCase(){const a=analysisFor(S.t);const packet={version:'VANTAGE 2.0',generatedAt:new Date().toISOString(),company:a.co,assumptions:a.base,scenarios:scenFor(S.t),ratingAssumptions:a.irm,research:a.dossier,outputs:{dcf:a.dcfRes,scenarios:a.scen,decision:a.decision,review:{status:a.review.status,blockers:a.review.blockers,warnings:a.review.warnings}}};download(`vantage_${S.t}_review.json`,JSON.stringify(packet,null,2),'application/json');}
