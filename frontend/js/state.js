import { byTicker, UNIVERSE } from './data.js';
import { dcfDefaults, riskFree, capm, scenarios, equityBeta, sizePremiumFor } from './engines.js';
import { driverInputs } from './irm.js';
import { clamp } from './utils.js';
import { render } from './views/shell.js';
import { fetchCompanyData, loadCompsPeers, LIVE_RATES } from './loader.js';
import { threeStatement } from './research.js';

/* =====================================================================
   STATE + ROUTER
   ===================================================================== */
export const S={view:'home',t:null,tab:'overview',excl:new Set(),dcf:{},scen:{},mc:{},lbo:{},ma:{acq:'BHARTIARTL',prem:0.25,stock:0.35,syn:90,synMult:10,rate:0.08,cashYield:0.02,ppaAmort:0,integrationCost:0},irm:{},review:{},changes:{},sel:{}};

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
    // Terminal growth anchored to nominal growth (risk-free − 1.5pp), capped at 3%:
    // a data-anchored default set once at init, analyst-editable afterwards.
    S.dcf[tk].tgr = clamp((rfFallback.rf ?? 0.045) - 0.015, 0.015, 0.03);
    S.dcf[tk].midYear = false; // end-year by default; reviewer opts into mid-year per assignment
  }
  const b=S.dcf[tk];
  const model=S.review[tk]?.threeStatement;
  const linked=model?threeStatement(model):null;
  b.forecastRows=linked?.passed&&linked.rows.length===5?linked.rows:null;
  if(b.forecastRows){
    b.baseRevenue=model.opening.revenue;
    b.growth=model.years.map(y=>y.growth);b.margin=model.years.map(y=>y.ebitdaMargin);
    b.daPct=0;b.capexPct=0;b.nwcPct=0;b.tax=model.years[0].tax;
  }
  {
    const co=byTicker(tk);
    // Bottom-up beta (peer median relevered via Hamada) with an explicit size premium;
    // both carry provenance so the CAPM breakdown discloses their basis.
    if(!Number.isFinite(b.beta)){
      const betaRes=equityBeta(co,Object.values(UNIVERSE).filter(c=>c.sector===co.sector&&c.ticker!==co.ticker));
      b.beta=betaRes.beta;b.betaProv=betaRes.prov;
    }
    b.sizePremium=sizePremiumFor(co.price*co.shares);
    // Market-value debt approximation: interest expense ÷ pre-tax cost of debt (par when
    // the modeled cost equals the realized rate). Terminal growth anchored to nominal
    // growth (rf − 1.5pp), capped at 3% — data-anchored defaults, both analyst-editable.
    b.debtMarket=Number.isFinite(co.hist?.[4]?.interest)&&co.hist[4].interest>0?co.hist[4].interest/b.preTaxDebt:null;
    b.wacc=capm({rf:b.rf,beta:b.beta,erp:b.erp,preTaxDebt:b.preTaxDebt,tax:b.tax,mktCap:co.price*co.shares,debt:co.debt,debtMarket:b.debtMarket,sizePremium:b.sizePremium,betaProv:b.betaProv}).wacc;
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
    // Shared irm.js decomposition: m/C/K from reported financials; Q/X0 stay null until
    // the analyst supplies reported subscribers/stores/customers — nothing is fabricated.
    const d=driverInputs(co);
    S.irm[tk] = {
      Q: d.Q, X0: d.X0, m: d.m, C: d.C, K: d.K, T: d.T,
      qLabel: d.qLabel, xLabel: d.xLabel, qUnits: d.qUnits, xUnits: d.xUnits, qHint: d.qHint,
      horizonYears: 3,
      adjustments: [],
      riskRows: [
        { p: co.debt > co.cash * 3 ? 3 : 2, i: 3, label: 'Capital Structure & Leverage' },
        { p: (co.hist?.[4]?.ebitda || 0) < (d.C ?? 0) * 1.5 ? 3 : 2, i: (co.hist?.[4]?.ebitda || 0) < (d.C ?? 0) * 1.5 ? 3 : 2, label: 'Interest Coverage & Solvency' },
        { p: 2, i: 2, label: 'Operating Margin Flow-through' },
        { p: 2, i: 2, label: 'Competitive Intensity & Churn' },
        { p: co.sector === 'Telecommunications' || co.sector === 'Banking' ? 3 : 2, i: 3, label: 'Regulatory & Licensing' },
        { p: 2, i: 2, label: 'Capex Reinvestment Execution' },
        { p: co.debt > co.cash * 4 ? 3 : 1, i: 2, label: 'Equity Dilution Overhang' }
      ],
      conf: { comps: 'LOW', precedent: 'LOW', dcf: 'LOW' },
      bankWDDM: 0, // DDM weight in the bank blend — P/B-primary until a reviewer weights the DDM in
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
  if(S.t!==ticker){S.mc.res=null;S.mc.running=false;}
  S.t=ticker;
  S.tab=tab||'overview';
  S.view='co';

  const co = byTicker(ticker);
  if (window.__providers?.some(p=>p.configured) && co.prov !== 'LIVE') {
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
  if (t === 'comps' && window.__providers?.some(p=>p.configured) && S.t) {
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
