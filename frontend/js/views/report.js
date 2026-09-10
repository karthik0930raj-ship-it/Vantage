import { S, baseFor, scenFor } from '../state.js';
import { byTicker } from '../data.js';
import { dcf, compsAnalysis, runScen } from '../engines.js';
import { sum } from '../utils.js';
import { precPrice } from './tabs-valuation.js';
import { toastMsg } from '../settings.js';

export function exportCSV(){
  const co=byTicker(S.t),b=baseFor(S.t),d=dcf(b),C=compsAnalysis(co,S.excl),scen=runScen(co,b,scenFor(S.t)),wv=sum(scen.map(s=>s.price*s.prob));
  const lines=[['VANTAGE valuation export',co.name,co.ticker],['Generated',new Date().toISOString()],['Mode','DEMO SAMPLE DATA — not real'],[],
   ['Metric','Value'],['Current price',co.price.toFixed(4)],['Trading comps blend',C.blend?.toFixed(4)],['Precedent implied',precPrice(co).toFixed(4)],
   ['DCF base',d.price.toFixed(4)],['Probability weighted',wv.toFixed(4)],[],['Scenario','Prob','Price'],
   ...scen.map(s=>[s.nm,s.prob.toFixed(2),s.price.toFixed(4)]),[],['Year','Revenue','EBITDA','FCFF','PV'],
   ...d.rows.map(r2=>[r2.y,r2.rev.toFixed(0),r2.ebitda.toFixed(0),r2.fcf.toFixed(0),r2.pv.toFixed(0)])];
  const blob=new Blob([lines.map(l=>l.join(',')).join('\n')],{type:'text/csv'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`vantage_${co.ticker}_valuation.csv`;a.click();
  toastMsg('Valuation summary exported (CSV). Excel-with-formulas export ships with the server-side report worker.','ok');
}
