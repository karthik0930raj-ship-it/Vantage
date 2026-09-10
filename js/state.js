import { byTicker } from './data.js';
import { dcfDefaults, riskFree, capm, scenarios } from './engines.js';
import { render } from './views/shell.js';
import { fetchCompanyData, loadCompsPeers, LIVE_RATES } from './loader.js';

/* =====================================================================
   STATE + ROUTER
   ===================================================================== */
export const S={view:'home',t:null,tab:'overview',excl:new Set(),dcf:{},scen:{},mc:{},lbo:{},ma:{acq:'BHARTIARTL',prem:0.25,stock:0.35,syn:90,synMult:10},irm:{},sel:{}};

export function baseFor(tk){
  if(!S.dcf[tk]){
    const co=byTicker(tk);
    S.dcf[tk]=dcfDefaults(co);
    const rfFallback=riskFree(co.cur);
    const live = LIVE_RATES && LIVE_RATES[co.cur];
    if (live && typeof live.rate === 'number' && live.rate > 0) {
      S.dcf[tk].rf = live.rate;
      S.dcf[tk].rfProv = `REPORTED · FRED ${live.series} · as of ${live.asOf}`;
      S.dcf[tk].rfSeries = live.series;
      S.dcf[tk].rfAsOf = live.asOf;
      S.dcf[tk].rfIsLive = true;
    } else {
      S.dcf[tk].rf = rfFallback.rf;
      S.dcf[tk].rfProv = 'ASSUM';
      S.dcf[tk].rfSrc = rfFallback.src;
      S.dcf[tk].rfIsLive = false;
    }
    S.dcf[tk].erp = rfFallback.erp;
    S.dcf[tk].preTaxDebt = co.cur==='INR'?0.085:0.055;
  }
  const b=S.dcf[tk];
  if(b.wacc==null){
    const co=byTicker(tk);
    b.wacc=capm({rf:b.rf,beta:co.beta,erp:b.erp,preTaxDebt:b.preTaxDebt,tax:co.tax,mktCap:co.price*co.shares,debt:co.debt}).wacc;
  }
  return S.dcf[tk];
}

export function scenFor(tk){
  if(!S.scen[tk])S.scen[tk]=scenarios(byTicker(tk),baseFor(tk));
  return S.scen[tk];
}

export function irmFor(tk){
  if(!S.irm[tk]){
    const co=byTicker(tk);
    const rev=co.ltm?.revenue || co.hist?.[4]?.revenue || 1000;
    const ebitda=co.ltm?.ebitda || co.hist?.[4]?.ebitda || (rev * 0.25);
    const m=Math.min(0.85, Math.max(0.05, ebitda/rev));
    const interest=co.hist?.[4]?.interest || (co.debt ? co.debt * 0.08 : rev * 0.05);
    const capex=co.hist?.[4]?.capex || (rev * (co.capexPct || 0.06));

    const sector=(co.sector||'').toLowerCase();
    let Q, X0, qLabel='Quantity Driver', xLabel='Price/Mix Driver', qUnits='units', xUnits=co.cur||'$';
    if(sector.includes('telecom')){
      qLabel='Subscribers (annualized)'; xLabel='ARPU'; qUnits='user-months'; xUnits=`${co.cur||'₹'}/mo`;
      X0 = co.cur==='INR'?175:45; Q = rev / X0;
    } else if(sector.includes('retail')){
      qLabel='Store Count'; xLabel='Sales / Store'; qUnits='stores'; xUnits=co.cur||'$';
      Q = 1200; X0 = rev / Q;
    } else if(sector.includes('software')||sector.includes('tech')){
      qLabel='Customers'; xLabel='Annual Contract Value (ACV)'; qUnits='clients'; xUnits=`${co.cur||'$'}/yr`;
      Q = 10000; X0 = rev / Q;
    } else {
      qLabel='Units Sold'; xLabel='Realized Unit Price'; qUnits='units'; xUnits=`${co.cur||'$'}/unit`;
      Q = 1000000; X0 = rev / Q;
    }

    S.irm[tk] = {
      Q, X0, m, C: interest, K: capex, T: 3,
      qLabel, xLabel, qUnits, xUnits,
      adjustments: [
        { id: 'a1', name: 'Solvency & coverage adjustment', bear: 10, base: -5, bull: -5 },
        { id: 'a2', name: 'Stakeholder / institutional support', bear: -5, base: 2.5, bull: 2.5 },
        { id: 'a3', name: 'Competitive position & churn trend', bear: 5, base: -2.5, bull: -2.5 }
      ],
      riskRows: [
        { p: co.debt > co.cash * 3 ? 3 : 2, i: 3, label: 'Capital Structure & Leverage' },
        { p: (co.hist?.[4]?.ebitda || 0) < interest * 1.5 ? 3 : 2, i: (co.hist?.[4]?.ebitda || 0) < interest * 1.5 ? 3 : 2, label: 'Interest Coverage & Solvency' },
        { p: 2, i: 2, label: 'Operating Margin Flow-through' },
        { p: 2, i: 2, label: 'Competitive Intensity & Churn' },
        { p: co.sector === 'Telecommunications' || co.sector === 'Banking' ? 3 : 2, i: 3, label: 'Regulatory & Licensing' },
        { p: 2, i: 2, label: 'Capex Reinvestment Execution' },
        { p: co.debt > co.cash * 4 ? 3 : 1, i: 2, label: 'Equity Dilution Overhang' }
      ],
      conf: { comps: 'HIGH', precedent: 'MEDIUM', dcf: 'MEDIUM' },
      bMax: 0.01,
      sigmaTarget: 0.10,
      nav: 100000000,
      buffer: 0.10,
      lambda: 0.05,
      B: false,
      L: false
    };
  }
  return S.irm[tk];
}

export function fmtCur(){
  return S.t?byTicker(S.t).cur:'INR';
}

export function nav(view,t){
  S.view=view;
  if(t)S.t=t;
  render();
  window.scrollTo(0,0);
}

export function openCo(tk,tab){
  const ticker = tk.toUpperCase();
  S.t=ticker;
  S.tab=tab||'overview';
  S.view='co';

  const co = byTicker(ticker);
  if (window.__fmp?.configured && co.prov !== 'LIVE') {
    co.isLoadingLive = true;
    render();
    window.scrollTo(0,0);
    fetchCompanyData(ticker).then(liveCo => {
      if (co) co.isLoadingLive = false;
      if (liveCo) liveCo.isLoadingLive = false;
      if (S.t === ticker && S.view === 'co') {
        render();
      }
    }).catch(() => {
      if (co) co.isLoadingLive = false;
      if (S.t === ticker && S.view === 'co') {
        render();
      }
    });
    return;
  }

  render();
  window.scrollTo(0,0);
}

export function setTab(t){
  S.tab=t;
  render();
  if (t === 'comps' && window.__fmp?.configured && S.t) {
    const co = byTicker(S.t);
    loadCompsPeers(co).then(updated => {
      if (updated && S.tab === 'comps' && S.t === co.ticker) {
        render();
      }
    });
  }
}

export let selStat='median';
export function setSelStat(v){ selStat = v; }
export const customMult={};
