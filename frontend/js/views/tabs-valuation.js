import { S, baseFor, scenFor, selStat } from '../state.js';
import { byTicker } from '../data.js';
import { compsAnalysis, dcf, runScen, sensGrid, reverse, capm } from '../engines.js';
import { fM, fX, fP, fN, fS, provTag, sum, mulberry, hsh, stats6, safeDiv } from '../utils.js';
import { whyBtn, panel } from './shell.js';

export function tComps(){
  const co=byTicker(S.t),C=compsAnalysis(co,S.excl);
  const statBtn=k=>`<button class="abtn ${selStat===k?'on':''}" data-stat="${k}">${k.toUpperCase()}</button>`;
  return`<div class="grid2" style="grid-template-columns:1.5fr 1fr">
   ${panel('TRADING COMPARABLES — LTM multiples',`<div style="overflow:auto;max-height:420px"><table class="dt" id="comptbl">
    <tr><th>Company</th><th>Mkt cap</th><th>EV</th><th>EV/Rev</th><th>EV/EBITDA</th><th>P/E</th><th>Net debt/EBITDA</th></tr>
    ${C.rows.map(r=>`<tr><td>${r.p.name}</td><td>${fM(r.mc,r.p.cur)}</td><td>${fM(r.ev,r.p.cur)}</td>
      <td>${fX(r.evRev)}</td><td>${fX(r.evEbitda)}</td><td>${fX(r.pe)}</td>
      <td>${fX(safeDiv(r.p.debt-r.p.cash,r.p.ltm.ebitda))}</td></tr>`).join('')}
    <tr class="statsrow"><td>Median</td><td></td><td></td><td>${fX(C.st.evRev?.median)}</td><td>${fX(C.st.evEbitda?.median)}</td><td>${fX(C.st.pe?.median)}</td><td></td></tr>
   </table></div>
   <div class="mcbar" style="margin-top:10px"><span class="faint" style="font-size:10px">STATISTIC:</span>${['min','p25','median','mean','p75','max'].map(statBtn).join('')}</div>
   <div class="note">Multiples computed calendarized-LTM. ${co.sector==='Banking'?'<b class="warn">Accounting treatment may reduce comparability — banking EBITDA is not meaningful; weight P/B in live mode.</b>':''}</div>`)}
   ${panel(`IMPLIED VALUATION FROM COMPS <span class="prov p-calc">CALC</span>`,compsImpliedHTML(co,C)+whyBtn('comps',{stat:selStat}))}
  </div>
  <div style="margin-top:16px">${panel('PRECEDENT TRANSACTIONS — control transactions (demo provider; live mode sources a licensed deals database)',`
   <table class="dt"><tr><th>Target</th><th>Acquirer</th><th>Announced</th><th>EV</th><th>EV/EBITDA</th><th>Premium</th><th>Type</th></tr>
   ${precedents(co).map(t=>`<tr><td>${t.t}</td><td>${t.a}</td><td>${t.d}</td><td>${fM(t.ev,co.cur)}</td><td>${fX(t.m)}</td><td>${fP(t.pr,0)}</td><td>${t.k}</td></tr>`).join('')}
   <tr class="statsrow"><td>Median</td><td></td><td></td><td></td><td>${fX(stats6(precedents(co).map(t=>t.m))?.median)}</td><td>${fP(stats6(precedents(co).map(t=>t.pr))?.median,0)}</td><td></td></tr></table>
   ${whyBtn('precedent',{})}`)}</div>`;
}

export function precedents(co){
  const r=mulberry(hsh(co.sector+'tx'));
  const names={ 'Telecommunications':['Cable & Wireless','Jio/airtel-style strategic','Iliad','KKR Infra'],
    'IT Services':['Capgemini-style strategic','Accenture-style strategic','Bain Capital','Apollo'],
    'Software':['Silver Lake','Thoma Bravo','Vista','Permira'],
    'Banking':['DBS','Emirates NBD','Warburg Pincus','MUFG'],
    'Consumer / Retail':['Walmart-style strategic','Amazon-style strategic','Advent','KKR']}[co.sector]||['Strategic A','Strategic B','Fund C','Fund D'];
  return[0,1,2,3].map(i=>{const m=8.5+r()*4.5;return{t:['Comparable Target '+(i+1)][0],a:names[i],
    d:`${2020+Math.floor(r()*5)}-${String(1+Math.floor(r()*12)).padStart(2,'0')}-${String(1+Math.floor(r()*28)).padStart(2,'0')}`,
    ev:co.ltm.ebitda*m*(0.6+r()),m,pr:0.15+r()*0.25,k:i<2?'STRATEGIC':'FINANCIAL'}});
}

export function compsImpliedHTML(co,C){
  const row=(l,r)=>r?`<tr><td>${l}</td><td>${fX(r.mult)}</td><td>${fM(r.ev,co.cur)}</td><td>${fM(r.eq,co.cur)}</td><td class="amber">${fN(r.price,2)}</td></tr>`
   :`<tr><td>${l}</td><td colspan="4" class="faint">N/A — metric non-positive or insufficient peers</td></tr>`;
  return`<table class="dt"><tr><th>Method</th><th>Multiple (${selStat})</th><th>Implied EV</th><th>Equity</th><th>/Share</th></tr>
   ${row('EV / EBITDA × LTM EBITDA '+provTag('CALC'),C.evEbitda)}
   ${row('EV / Revenue × LTM Revenue '+provTag('CALC'),C.evRev)}
   ${row('P/E × Net income '+provTag('CALC'),C.pe)}
   <tr class="hl"><td>BLENDED</td><td colspan="3"></td><td>${C.blend?fN(C.blend,2):'N/A'}</td></tr></table>
   <div class="note">Implied EV = subject metric × peer ${selStat} multiple · Equity = EV − debt + cash · Price = equity ÷ diluted shares. Negative implied equity is displayed as a negative price (economically: zero floor for equity, option value only).</div>`;
}

export function tValuation(){
  const co=byTicker(S.t),b=baseFor(S.t),scen=runScen(co,b,scenFor(S.t));
  const wv=sum(scen.map(s=>s.price*s.prob));
  const C=compsAnalysis(co,S.excl);
  const st={...b,wacc:b.wacc};
  const rev={g:reverse(st,'growth',co.price),m:reverse(st,'margin',co.price),t:reverse(st,'tgr',co.price)};
  return`
  <div class="grid2" style="grid-template-columns:1.35fr 1fr">
   ${panel('VALUATION FOOTBALL FIELD',`<canvas id="ff" height="360"></canvas>
     <div class="note b">Fair value range vs current price. Bars: min→max by methodology. Amber dashed line = current market price.</div>`)}
   ${panel('VALUATION SUMMARY',`<table class="dt">
     ${[['Trading comps (blend)',C.blend],['Precedent transactions',precPrice(co)],['DCF (base case)',dcf(st).price],
        ['Scenario — bear',scen[0].price],['Scenario — base',scen[1].price],['Scenario — bull',scen[2].price],
        ['Probability-weighted',wv]]
      .map(([l,v])=>`<tr><td>${l}</td><td class="${v&&co.price?((v/co.price-1)>=0?'pos':'neg'):''}">${fN(v,2)}${v?` <span class="faint" style="font-size:10px">(${fP(v/co.price-1,0)})</span>`:''}</td></tr>`).join('')}
     <tr class="hl"><td>Current price</td><td>${fN(co.price,2)}</td></tr></table>
     <div style="margin-top:12px"><button class="abtn pri" data-act="openreport">→ INVESTMENT COMMITTEE REPORT</button></div>`)}
  </div>
  <div class="grid2" style="margin-top:16px">
   ${panel('REVERSE DCF — what does today’s price imply? '+provTag('CALC'),`
     <table class="dt"><tr><th>Market-implied</th><th>Implied value</th><th>Your base case</th></tr>
      <tr><td>Revenue growth (Y1–3)</td><td class="amber">${isFinite(rev.g)?fP(rev.g):'no solution in range'}</td><td>${fP(b.growth[0])}</td></tr>
      <tr><td>EBITDA margin (all years)</td><td class="amber">${isFinite(rev.m)?fP(rev.m):'no solution in range'}</td><td>${fP(b.margin[0])}</td></tr>
      <tr><td>Terminal growth</td><td class="amber">${isFinite(rev.t)?fP(rev.t):'no solution in range'}</td><td>${fP(b.tgr)}</td></tr></table>
     ${whyBtn('reverse',{})}
     <div class="note b">Bisection solver: finds the assumption set at which the DCF reproduces the market price. If the market-implied growth exceeds your base case, the market is pricing in more execution than you are.`)}
   ${panel('SCENARIO ENGINE — probabilities must total 100%',scenarioHTML(scen,b)+whyBtn('scenario',{}))}
  </div>
  <div style="margin-top:16px">${panel('MONTE CARLO VALUATION',mcHTML(co,b))}</div>`;
}

export function precPrice(co){
  const m=stats6(precedents(co).map(t=>t.m)).median;
  const ev=co.ltm.ebitda*m,eq=ev-co.debt+co.cash;return eq/co.sharesDil;
}

export function scenarioHTML(scen,b){
  const psum=sum(scen.map(s=>s.prob));
  return`<div class="scenrow" style="color:var(--faint);font-size:10px"><span></span><span>Growth Δ</span><span>Margin Δ</span><span>WACC / TGR</span><span>Prob %</span><span>Price</span></div>
  ${scen.map((s,i)=>`<div class="scenrow"><span class="pill ${s.cls}">${s.nm}</span>
    <input type="number" step="0.005" value="${(s.ov.gD*100).toFixed(1)}" data-sc="${i}" data-f="gD">
    <input type="number" step="0.005" value="${(s.ov.mD*100).toFixed(1)}" data-sc="${i}" data-f="mD">
    <span class="num faint">${fP(b.wacc+s.ov.wacc)} / ${fP(s.ov.tgr)}</span>
    <input type="number" step="5" value="${(s.prob*100).toFixed(0)}" data-sc="${i}" data-f="prob">
    <span class="num amber">${fN(s.price,2)}</span></div>`).join('')}
  <div class="inrow" style="border:none"><span class="${Math.abs(psum-1)<1e-9?'pos':'neg'}">Σ probability = ${fP(psum,1)} ${Math.abs(psum-1)<1e-9?'':'— must equal 100%'}</span>
   <b class="num">Weighted value: ${fN(sum(scen.map(s=>s.price*s.prob)),2)}</b></div>`;
}

export function mcHTML(co,b){
  const runs=S.mc.runs||5000;
  const r=S.mc.res;
  const hist=r?histBins(r.px):null;
  return`<div class="mcbar">
    <span class="faint" style="font-size:10px">RUNS:</span>
    ${[1000,5000,10000,25000].map(n=>`<button class="abtn ${runs===n?'on':''}" data-mc="${n}">${n.toLocaleString()}</button>`).join('')}
    <span class="spacer" style="flex:1"></span>
    <button class="abtn pri" data-act="runmc">RUN SIMULATION</button></div>
  ${r?`<div class="grid2" style="margin-top:8px">
    ${panel('DISTRIBUTION OF IMPLIED SHARE PRICE',`<canvas id="mchist" height="230"></canvas>`)}
    ${panel('PERCENTILES & PROBABILITY',`<table class="dt">
     ${[['Mean',r.mean],['Median',r.median],['5th %ile',r.p5],['25th %ile',r.p25],['75th %ile',r.p75],['95th %ile',r.p95]]
      .map(([l,v])=>`<tr><td>${l}</td><td class="amber">${fN(v,2)}</td></tr>`).join('')}
     <tr><td>P(price &gt; market) — undervalued</td><td class="pos">${fP(r.px.filter(p=>p>co.price).length/r.runs,1)}</td></tr>
     <tr><td>P(price &lt; market) — overvalued</td><td class="neg">${fP(r.px.filter(p=>p<=co.price).length/r.runs,1)}</td></tr>
     <tr><td>Invalid draws skipped</td><td class="faint">${r.skip}</td></tr></table>`)}
   </div>
   <div class="note">Distributions: growth σ ${'1.5pp'}, margin σ 2pp, WACC σ 1pp, TGR σ 0.5pp around your base case; invalid draws (WACC ≤ g) skipped and counted. ${whyBtn('mc',{})}</div>`
  :`<div class="note">Press RUN — each draw re-solves the full 5-year DCF with perturbed assumptions.</div>`}
  ${hist?'':''}`;
}

export function histBins(px){const mn=px[0],mx=px[px.length-1];const n=40,bins=new Array(n).fill(0);
  px.forEach(p=>bins[Math.min(n-1,Math.floor((p-mn)/(mx-mn+1e-9)*n))]++);return{bins,mn,mx}}

export function tDcf(){
  const co=byTicker(S.t),b=baseFor(S.t);
  const w=capm({rf:b.rf,beta:co.beta,erp:b.erp,preTaxDebt:b.preTaxDebt,tax:co.tax,mktCap:co.price*co.shares,debt:co.debt});
  b.wacc=w.wacc;
  const r=dcf(b);
  const inp=(l,k,v,step,unit,fmt)=>`<div class="inrow"><label>${l}</label><span><input type="number" step="${step}" value="${fmt!=null?fmt:v}" data-dcf="${k}"><span class="u">${unit||''}</span></span></div>`;
  const waccs=[.10,.105,.11,.115,.12,.125,.13,.135,.14,.145,.15],tgrs=[.01,.015,.02,.025,.03,.035,.04];
  const grid=r.error?[]:sensGrid(b,waccs,tgrs);
  return`<div class="grid3">
   ${panel('ASSUMPTIONS '+provTag('AS'),r.error?`<div class="note r">✕ ${r.error} — fix below.</div>`:'')+
    (r.error?'':`<table class="dt">${r.rows.map(x=>`<tr><td>Year ${x.y}</td>
      <td>${fM(x.rev,b.cur)}</td><td>${fP(x.g)}</td><td>${fM(x.ebitda,b.cur)}</td><td>${fP(x.m)}</td>
      <td>${fM(x.fcf,b.cur)}</td><td>${x.df.toFixed(3)}</td><td>${fM(x.pv,b.cur)}</td></tr>`).join('')}
     <tr class="hl"><td>Σ PV FCFF</td><td colspan="7">${fM(r.pvF,b.cur)}</td></tr>
     <tr class="hl"><td>PV terminal value</td><td colspan="5">${fM(r.pvTv,b.cur)} <span class="faint">(${fP(r.tvShare,0)} of EV)</span></td><td colspan="2" class="${r.tvShare>0.8?'warn':''}">${r.warn?'⚠ '+r.warn.split('—')[0]:''}</td></tr>
     <tr class="hl"><td>Enterprise → equity → price</td><td colspan="7">${fM(r.evv,b.cur)} − ${fM(b.netDebt,b.cur)} ND = ${fM(r.eq,b.cur)} ÷ ${fS(b.shares)} = <span class="amber">${fN(r.price,2)}</span></td></tr>
    </table>${whyBtn('dcf',{})}`)}
   </div>
   <div class="grid3" style="margin-top:16px">
   ${panel('OPERATING ASSUMPTIONS',!r.error?`
     ${inp('Revenue growth Y1–3 %','g13',(b.growth[0]*100).toFixed(1),0.5,'%',null)}
     ${inp('Revenue growth Y4–5 %','g45',(b.growth[3]*100).toFixed(1),0.5,'%',null)}
     ${inp('EBITDA margin %','m',(b.margin[0]*100).toFixed(1),0.5,'%',null)}
     ${inp('D&A % revenue','da',(b.daPct*100).toFixed(1),0.5,'%',null)}
     ${inp('Capex % revenue','cx',(b.capexPct*100).toFixed(1),0.5,'%',null)}
     ${inp('ΔNWC % revenue','nwc',(b.nwcPct*100).toFixed(1),0.5,'%',null)}
     ${inp('Tax rate %','tax',(b.tax*100).toFixed(0),1,'%',null)}`:`<div class="note r">Resolve model error to edit.</div>`)}
   ${panel('DISCOUNTING & TERMINAL VALUE',`
     ${inp('Risk-free %','rf',(b.rf*100).toFixed(2),0.05,'%',null)}
     ${inp('ERP %','erp',(b.erp*100).toFixed(2),0.05,'%',null)}
     ${inp('Beta','beta',co.beta.toFixed(2),0.05,'',null)}
     ${inp('Pre-tax cost of debt %','kd',(b.preTaxDebt*100).toFixed(2),0.25,'%',null)}
     <div class="inrow"><label>Terminal method</label><select data-dcf="tvm"><option value="GORDON" ${b.tvMethod==='GORDON'?'selected':''}>Gordon growth</option><option value="EXIT" ${b.tvMethod==='EXIT'?'selected':''}>Exit multiple</option></select></div>
     ${inp('Terminal growth %','tgr',(b.tgr*100).toFixed(2),0.25,'%',null)}
     ${inp('Exit EV/EBITDA ×','xmult',b.exitMult,0.5,'x',null)}
     <div class="note g" style="margin:8px 0 0">WACC (computed): <b class="num amber">${fP(w.wacc,2)}</b> · Re ${fP(w.re)} · Rd(1−t) ${fP(w.rd)} · E/V ${fP(w.we,0)} · D/V ${fP(w.wd,0)} ${whyBtn('wacc',{})}</div>`)}
   ${panel('CAPITAL ITEMS',`
     ${inp('Net debt ('+co.cur+')','nd',Math.round(b.netDebt/1e7)*1e7,1e8,'',null)}
     ${inp('Diluted shares','sh',Math.round(b.shares/1e7)*1e7,1e8,'',null)}
     <div class="note">Defaults: net debt = gross debt − cash from provider balance sheet; shares = diluted. Override for scenario stress (e.g. dilution from a capital raise).</div>`)}
  </div>
  ${!r.error?`<div style="margin-top:16px">${panel(`DCF SENSITIVITY — implied price: WACC × terminal growth`,`
    <div style="overflow:auto"><table class="dt mat"><tr><th>WACC \\ TGR</th>${tgrs.map(t=>`<th>${fP(t,1)}</th>`).join('')}</tr>
    ${grid.map(g=>`<tr><td>${fP(g.w,1)}</td>${g.row.map((p,j)=>`<td class="num ${Math.abs(g.w-b.wacc)<.003&&Math.abs(tgrs[j]-b.tgr)<.003?'amber':p>co.price?'pos':'neg'}">${fN(p,2)}</td>`).join('')}</tr>`).join('')}</table></div>`)}</div>`
  :''}`;
}
