import { S, baseFor } from '../state.js';
import { byTicker, UNIVERSE } from '../data.js';
import { lboRun, maRun, h4 } from '../engines.js';
import { fM, fS, fP, fX, fN, provTag, safeDiv, stats6, cagr } from '../utils.js';
import { precedents } from './tabs-valuation.js';
import { whyBtn, panel } from './shell.js';
import { tIntegratedMerger } from './tabs-workbenches.js';
import { activisionView } from './activision.js';

export function tLbo(){
  const co=byTicker(S.t),b=baseFor(S.t);
  if(/bank|financial|insurance/i.test(co.sector))return panel('LBO NOT APPLICABLE','Financial institutions require a dedicated capital and regulatory model.');
  if(![co.price,co.shares,co.debt,co.cash,co.ltm?.revenue,co.ltm?.ebitda,co.daPct,co.capexPct].every(Number.isFinite))return panel('LBO INPUTS UNAVAILABLE','Complete price, capital structure, reference financials and reinvestment data are required.');
  if(!S.lbo[S.t])S.lbo[S.t]={debtPct:0.6,rate:0.10,amort:0.05,sweep:0.5,years:5,exitMult:9,growth:b.growth[0],margin:b.margin[0],daPct:co.daPct,nwcPct:0.03,minCash:0,revolverLimit:0,maxLeverage:6,minCoverage:1.5};
  const L=S.lbo[S.t];
  const i={entryEv:co.price*co.shares+co.debt-co.cash,rev0:co.ltm.revenue,tax:co.tax,capexPct:co.capexPct,
    ...L,feesPct:0.02};
  const r=lboRun(i);
  if(r.error)return panel('LBO INPUT ERROR',r.error);
  const inp=(l,k,v,step,unit)=>`<div class="inrow"><label>${l}</label><span><input type="number" step="${step}" value="${v}" data-lbo="${k}"><span class="u">${unit||''}</span></span></div>`;
  const exM=[7,8,9,10,11,12],enM=[7,8,9,10,11,12],gr=[0.02,0.04,0.06,0.08,0.1];
  // build real grids
  const g1=exM.map(em=>({v1:em,row:enM.map(evm=>lboRun({...i,exitMult:em,entryEv:i.entryEv*(evm/ (i.entryEv/co.ltm.ebitda))}).irr)}));
  const g2=exM.map(em=>({v1:em,row:gr.map(g=>lboRun({...i,exitMult:em,growth:g}).moic)}));
  return`<div class="note"><b>SINGLE-TRANCHE LBO SCREEN.</b> Use SPONSOR IC for multiple debt tranches, debt capacity, maturity and covenant checks. This screen is not a credit agreement.</div><div class="grid3">
   ${panel('LBO ASSUMPTIONS',`
     ${inp('Entry debt % of EV','debtPct',(L.debtPct*100).toFixed(0),5,'%',null)}
     ${inp('Debt interest rate %','rate',(L.rate*100).toFixed(1),0.5,'%',null)}
     ${inp('Mandatory amort %','amort',(L.amort*100).toFixed(1),0.5,'%',null)}
     ${inp('Cash sweep %','sweep',(L.sweep*100).toFixed(0),5,'%',null)}
     ${inp('Annual distribution % of excess cash','distributionPct',((L.distributionPct??0)*100).toFixed(0),5,'%',null)}
     ${inp('Hold period (years)','years',L.years,1,'y',null)}
     ${inp('Exit EV/EBITDA ×','exitMult',L.exitMult,0.5,'x',null)}
     ${inp('Revenue growth %','growth',(L.growth*100).toFixed(1),0.5,'%',null)}
     ${inp('EBITDA margin %','margin',(L.margin*100).toFixed(1),0.5,'%',null)}
     ${inp('D&A / revenue %','daPct',L.daPct*100,0.5,'%')}
     ${inp('Operating NWC / revenue %','nwcPct',L.nwcPct*100,0.5,'%')}
     ${inp('Minimum cash (absolute currency)','minCash',L.minCash,1000000,co.cur)}
     ${inp('Revolver capacity (absolute currency)','revolverLimit',L.revolverLimit,1000000,co.cur)}
     ${inp('Maximum total debt / EBITDA','maxLeverage',L.maxLeverage,0.25,'x')}
     ${inp('Minimum interest coverage','minCoverage',L.minCoverage,0.25,'x')}
     <div class="note">Entry EV = market EV ${fM(i.entryEv,co.cur)} (incl. 2% fees in sponsor equity). D&A, working capital and covenant limits are explicit assumptions. Interest uses beginning debt. Amortization is a percentage of original term debt. No tax benefit is assumed for losses.</div>`)}
   ${panel('DEBT SCHEDULE & RETURNS '+provTag('CALC'),`<table class="dt">
     <tr><th>Yr</th><th>Revenue</th><th>EBITDA</th><th>Interest</th><th>CF avail</th><th>Paydown</th><th>Distributed</th><th>End debt</th><th>Cash</th><th>Funding gap / covenant</th></tr>
     ${r.rows.map(x=>`<tr><td>${x.y}</td><td>${fM(x.rev,co.cur)}</td><td>${fM(x.ebitda,co.cur)}</td><td>${fM(x.interest,co.cur)}</td><td>${fM(x.cfd,co.cur)}</td><td>${fM(x.mand+x.sweep,co.cur)}</td><td>${fM(x.dist??0,co.cur)}</td><td>${fM(x.endDebt,co.cur)}</td><td>${fM(x.cash,co.cur)}</td><td>${x.shortfall>0?fM(x.shortfall,co.cur):x.covenantBreach?'BREACH':'OK'}</td></tr>`).join('')}
    </table>
    <div class="statgrid" style="margin-top:12px">
      <div class="stat"><div class="l">Sponsor equity</div><div class="v">${fM(r.eq0,co.cur)}</div></div>
      <div class="stat"><div class="l">Exit equity</div><div class="v">${fM(r.exitEq,co.cur)}</div></div>
      <div class="stat"><div class="l">MOIC</div><div class="v ${r.moic>=2?'pos':r.moic>=1.5?'warn':'neg'}">${fX(r.moic,2)}</div></div>
      <div class="stat"><div class="l">IRR</div><div class="v ${r.irr>=0.2?'pos':r.irr>=0.12?'warn':'neg'}">${fP(r.irr)}</div></div></div>
     ${r.warning?`<div class="note r">${r.warning}</div>`:''}${whyBtn('lbo',{})}`)}
   ${panel('FEASIBILITY ASSESSMENT',lboFeas(co,r))}
  </div>
  <div class="grid2" style="margin-top:16px">
   ${panel('IRR SENSITIVITY — exit multiple × entry EBITDA multiple',matrixHTML(g1,exM,'Exit ↓ / Entry →',enM,v=>fP(v,0),v=>v>=0.2?'pos':v>=0.12?'warn':'neg'))}
   ${panel('MOIC SENSITIVITY — exit multiple × revenue growth',matrixHTML(g2,exM,'Exit ↓ / Growth →',gr.map(g=>fP(g,0)),v=>fX(v,2),v=>v>=2?'pos':v>=1.5?'warn':'neg'))}
  </div>`;
}

export function lboFeas(co,r){
  const lev=safeDiv(r.openingDebt,co.ltm.ebitda);
  const ok=Number.isFinite(r.irr)&&r.irr>=0.2&&!r.breached;
  return`<table class="dt">
   ${[['Acquisition debt / reference EBITDA',fX(lev),lev>5?'neg':'warn'],
      ['Modeled IRR',fP(r.irr),r.irr>=0.2?'pos':r.irr>=0.12?'warn':'neg'],
      ['vs 20% sponsor hurdle',r.irr>=0.2?'MET':'BELOW',r.irr>=0.2?'pos':'neg'],
      ['Current FCF (CFO−Capex)',fM(h4(co).cfo-h4(co).capex,co.cur),(h4(co).cfo-h4(co).capex)>0?'pos':'neg']]
    .map(([l,v,c])=>`<tr><td>${l}</td><td class="${c}">${v}</td></tr>`).join('')}</table>
   <div class="note ${ok?'g':'r'}">${ok?'Traditional LBO math clears the hurdle under these assumptions.':'Below the traditional 20–25% sponsor hurdle — high starting leverage and cash-burn constrain debt capacity. Candidates: strategic acquirers or distressed specialists.'}</div>`;
}

export function matrixHTML(grid,c1s,lab,c2s,f,cls){
  return`<div style="overflow:auto"><table class="dt mat"><tr><th>${lab}</th>${c2s.map(c=>`<th>${c}</th>`).join('')}</tr>
  ${grid.map(g=>`<tr><td>${g.v1}x</td>${g.row.map(v=>`<td class="num ${cls(v)}">${f(v)}</td>`).join('')}</tr>`).join('')}</table></div>`;
}

export function tMa(){
  if(S.t==='MSFT')return panel('Microsoft × Activision Blizzard · Accretion / dilution',activisionView())+
    '<details><summary>Separate workspace merger assumptions</summary>'+workspaceMerger()+'</details>';
  return workspaceMerger();
}
function workspaceMerger(){
  const integrated=tIntegratedMerger(S.review[S.t]?.purchaseAccounting);
  if(integrated)return integrated+panel('Edit the linked purchase accounting',`<p>The acquisition consideration, financing, asset lives, tax basis and annual operating forecasts share one input record in <button class="abtn" data-tab="purchaseAccounting">PPA workbench</button>. Changes there recalculate this merger EPS and combined statements.</p>`);
  const co=byTicker(S.t);
  const acqs=Object.values(UNIVERSE).filter(c=>c.sector===co.sector&&c.ticker!==co.ticker&&c.cur===co.cur&&c.prov===co.prov);
  if(!acqs.length)return panel('ACQUISITION MODEL UNAVAILABLE','No comparable acquirer with matching currency and data provenance. Load a suitable acquirer first.');
  if(!acqs.find(a=>a.ticker===S.ma.acq))S.ma.acq=acqs[0]?.ticker;
  const acq=byTicker(S.ma.acq);
  const r=maRun(co,acq,S.ma.prem,S.ma.stock,S.ma.syn*1e6,S.ma.synMult,{rate:S.ma.rate,cashYield:S.ma.cashYield,ppaAmort:S.ma.ppaAmort*1e6,integrationCost:S.ma.integrationCost*1e6,feesPct:S.ma.feesPct,synergyPhases:[S.ma.phase1,S.ma.phase2,S.ma.phase3]});
  if(r.error)return panel('ACQUISITION MODEL INPUT ERROR',r.error);
  const inp=(l,k,v,step,unit)=>`<div class="inrow"><label>${l}</label><span><input type="number" step="${step}" value="${v}" data-ma="${k}"><span class="u">${unit||''}</span></span></div>`;
  return`<div class="note">Build and reconcile the purchase-price allocation in <button class="abtn" data-tab="purchaseAccounting">PPA workbench</button>. This EPS screen takes annual step-up amortization as an explicit input; it does not automatically import PPA outputs or currency units.</div><div class="grid3">
   ${panel('TRANSACTION ASSUMPTIONS',`
     <div class="inrow"><label>Acquirer (same sector)</label><select data-ma="acq">${acqs.map(a=>`<option value="${a.ticker}" ${a.ticker===S.ma.acq?'selected':''}>${a.name}</option>`).join('')}</select></div>
     ${inp('Offer premium %','prem',(S.ma.prem*100).toFixed(0),5,'%',null)}
     ${inp('Transaction fees %','feesPct',S.ma.feesPct*100,.25,'%')}
     ${[1,2,3].map(y=>inp('Y'+y+' synergy realization %','phase'+y,S.ma['phase'+y]*100,5,'%')).join('')}
     ${inp('Stock financing %','stock',(S.ma.stock*100).toFixed(0),5,'%',null)}
     ${inp('Annual synergies ('+co.cur+'M)','syn',S.ma.syn,5,'M',null)}
     ${inp('Synergy value multiple ×','synMult',S.ma.synMult,0.5,'x',null)}
     ${inp('New debt rate %','rate',S.ma.rate*100,0.25,'%')}
     ${inp('Cash yield foregone %','cashYield',S.ma.cashYield*100,0.25,'%')}
     ${inp('Annual incremental PPA amortization','ppaAmort',S.ma.ppaAmort,1,co.cur+'M')}
     ${inp('Year 1 integration costs','integrationCost',S.ma.integrationCost,1,co.cur+'M')}
     <div class="note">Offer ${fN(r.offer,2)}/sh × ${fS(co.sharesDil)} diluted shares. Remainder of financing: 40% acquirer cash / 60% new debt (after stock share).</div>`)}
   ${panel('SOURCES & USES '+provTag('CALC'),`<table class="dt">
     <tr><th>Uses</th><th></th><th>Sources</th><th></th></tr>
     ${[['Purchase of equity',r.eqP,'Acquirer cash',r.cash],['Refinance target debt',co.debt,'New debt',r.nd],
        ['Transaction fees ('+fP(r.feesPct)+')',r.fees,'Acquirer stock',r.stock]]
      .map(([u1,v1,s1,v2])=>`<tr><td>${u1}</td><td>${fM(v1,co.cur)}</td><td>${s1}</td><td>${fM(v2,co.cur)}</td></tr>`).join('')}
     <tr class="hl"><td>Total uses</td><td>${fM(r.uses,co.cur)}</td><td>Total sources</td><td>${fM(r.cash+r.nd+r.stock,co.cur)}</td></tr>
    </table>
    <div class="note ${r.bal?'g':'r'}" style="margin-bottom:0">${r.bal?'✓ Sources = Uses — balanced.':'✕ Sources ≠ Uses — rebalance financing mix.'}</div>`)}
   ${panel('ACCRETION / DILUTION '+provTag('CALC'),`<table class="dt">
     <tr><th>Year</th><th>Synergies</th><th>Pro-forma EPS</th><th>Accretion</th></tr>
     ${r.years.map(y=>`<tr><td>Y${y.y}</td><td>${fM(y.syn,co.cur)}</td><td>${fN(y.eps,3)}</td>
       <td class="${y.acc>=0?'pos':'neg'}">${fP(y.acc)}</td></tr>`).join('')}
     <tr><td>Standalone EPS</td><td></td><td>${fN(r.eps0,3)}</td><td></td></tr>
     <tr class="hl"><td>Break-even annual run-rate synergies (${fP(r.synergyPhases[0],0)} in Y1)</td><td colspan="3">${fM(r.be,co.cur)} annually</td></tr>
    </table>
    <div class="note">Synergy value creation: ${fM(r.synV,co.cur)} (${fX(S.ma.synMult)} × run-rate) — compare with equity premium ${fM(r.eqP-co.price*co.sharesDil,co.cur)} and integration costs. Assumed synergy realization: ${r.synergyPhases.map(v=>fP(v,0)).join(" / ")} over Y1–3. Zero Y1 realization means no Y1 synergy break-even can be solved. ${whyBtn('ma',{})}</div>`)}
  </div>
  <div class="note b" style="margin-top:14px">Screening model: accretion is not value creation. Review purchase accounting, cash availability, financing commitments, tax structure, integration and antitrust before recommending a price. Target debt is refinanced and existing target interest is added back. ${r.warning||''}</div>`;
}

export function tRisks(){
  const co=byTicker(S.t),h=h4(co);
  const lev=safeDiv(co.debt-co.cash,h.ebitda),ic=safeDiv(h.ebitda,h.interest);
  const g=cagr(co.hist[0].revenue,h.revenue,4);
  const rows=[
   ['Leverage',lev>5?3:lev>3?2:1,lev>3?3:2,`Net debt/EBITDA ${fX(lev)}`,'Deleveraging; asset monetization'],
   ['Interest coverage',ic&&ic<1.2?3:ic&&ic<2?2:1,ic&&ic<1.2?3:2,`Coverage ${fX(ic)} ${ic<1?'— EBITDA does not cover interest':''}`,'Refinancing; rate hedging'],
   ['Liquidity',(co.cash/h.interest)<1.5?2:1,(h.cfo-h.capex)<0?3:2,`Cash covers ${fX(safeDiv(co.cash,h.interest))} of annual interest`,'Capital raise; gov/stakeholder support'],
   ['Competition',g<0.02?3:2,2,`Revenue CAGR ${fP(g)} vs sector`,'Differentiation; cost discipline'],
   ['Regulatory',2,co.sector==='Telecommunications'||co.sector==='Banking'?3:2,'Sector-specific licensing / pricing oversight','Government engagement; compliance'],
   ['Technology',co.sector==='Telecommunications'||co.sector==='Software'?2:1,2,'Capex intensity vs better-capitalized peers','Phased rollout; partnerships'],
   ['Equity dilution',lev>4?2:1,lev>4?3:2,'Future capital raises likely if levered','Rights issue at fair value'],
   ['Governance',1,1,'Standard listed-company governance','Board independence']];
  const L=['LOW','MED','HIGH'],map=[[1,1,2],[1,2,2],[2,2,3]];
  const getSev=(p,i)=>(map[p-1]?.[i-1] ?? map[p]?.[i] ?? 1);
  return`<div class="grid2" style="grid-template-columns:1.4fr 1fr">
  ${panel('RISK REGISTER — severity computed from model outputs '+provTag('CALC'),`<table class="dt">
   <tr><th>Risk</th><th>Probability</th><th>Impact</th><th>Evidence (from model)</th><th>Mitigation</th></tr>
   ${rows.map(([n,p,i,ev,mit])=>{const sev=getSev(p,i);return`<tr><td>${n}</td>
     <td class="${p===3?'neg':p===2?'warn':''}">${L[p-1]}</td><td class="${i===3?'neg':i===2?'warn':''}">${L[i-1]}</td>
     <td style="text-align:left;font-family:var(--sans);font-size:11px">${ev}</td><td style="text-align:left;font-family:var(--sans);font-size:11px">${mit}</td></tr>`}).join('')}
  </table>`)}
  ${panel('PROBABILITY × IMPACT HEAT MAP',`<div style="display:grid;grid-template-columns:50px repeat(3,1fr);gap:4px;font-size:10px;color:var(--faint)">
    <div></div>${L.map(l=>`<div style="text-align:center">${l}</div>`).join('')}
    ${[3,2,1].map(p=>`<div style="display:flex;align-items:center">${L[p-1]}</div>${[1,2,3].map(i=>{
      const hit=rows.filter(r=>r[1]===p&&r[2]===i);const sev=getSev(p,i);
      return`<div class="heatcell h-${sev===1?'low':sev===2?'med':sev===3?'high':'vh'}" title="${hit.map(h2=>h2[0]).join(', ')}">${hit.length?hit.map(h2=>h2[0]).join(', '):''}</div>`}).join('')}`).join('')}
  </div>
  <div class="note">"Model-derived risk indicators — not credit-agency ratings." Severity thresholds are deterministic functions of leverage, coverage, liquidity and growth computed above.</div>`)}
  </div>`;
}
