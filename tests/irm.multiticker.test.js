import './browser-stub.js';
import assert from 'node:assert/strict';
import { S } from '../js/state.js';
import { UNIVERSE, byTicker } from '../js/data.js';
import { analysisFor } from '../js/analysis.js';
import { tIrm } from '../js/views/tabs-irm.js';
import { tReport, tModel } from '../js/views/tabs-info.js';
import { tDcf, tComps, tValuation } from '../js/views/tabs-valuation.js';
import { tLbo, tMa } from '../js/views/tabs-deals.js';
import { tReview } from '../js/views/tabs-review.js';
import { tOverview, tFinancials } from '../js/views/tabs-core.js';
const tickers=['IDEA','NVDA','AAPL','RELIANCE','HDFCBANK','BHARTIARTL','MSFT'];
const views={tIrm,tReport,tModel,tDcf,tComps,tValuation,tLbo,tMa,tReview,tOverview,tFinancials};
let checks=0;
for(const ticker of tickers){
  S.t=ticker;const a=analysisFor(ticker);
  assert.equal(a.review.status,'BLOCKED');assert.equal(a.sizing.s,0);assert.equal(a.gov.qaCertificate.signedOff,false);
  if(ticker==='HDFCBANK')assert.ok(a.dcfRes.error);
  for(const [name,fn] of Object.entries(views)){
    const html=fn();assert.ok(typeof html==='string'&&html.length>60,`${ticker} ${name}`);
    assert.ok(!html.includes('NaN'),`${ticker} ${name} displays NaN`);checks++;
  }
  console.log(`PASS ${ticker}: 11 views, blocked demo decision, no automatic certification`);
}
UNIVERSE.MISSING={...byTicker('MSFT'),ticker:'MISSING',prov:'LIVE',hist:Array.from({length:5},()=>({date:null,revenue:null,ebitda:null,interest:null,netIncome:null,capex:null,cfo:null})),ltm:{basis:'FY',revenue:null,ebitda:null,netIncome:null},sharesDil:null,debt:null,cash:null};
S.t='MISSING';
for(const [name,fn] of Object.entries(views)){const html=fn();assert.ok(html.length>60,name);assert.ok(!html.includes('NaN'),name+' missing data');checks++;}
console.log(`${checks} view smoke checks passed, including missing-data and unsupported-sector cases.`);
