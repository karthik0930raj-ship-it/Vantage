import { debtPresentValue, discountEvidence } from './underwriting.js';
import { byTicker, UNIVERSE } from './data.js';
import { dcfDefaults, riskFree, capm, scenarios, equityBeta, comparablePeer } from './engines.js';
import { driverInputs } from './irm.js';
import { clamp } from './utils.js';
import { render } from './views/shell.js';
import { fetchCompanyData, loadCompsPeers, LIVE_RATES } from './loader.js';
import { linkedForecast, blankDossier } from './research.js';
import { applyCapitalStructure } from './capital-structure.js';

/* =====================================================================
   STATE + ROUTER
   ===================================================================== */
export const S={view:'home',t:null,tab:'overview',excl:new Set(),dcf:{},scen:{},mc:{},lbo:{},ma:{acq:'BHARTIARTL',prem:0.25,stock:0.35,syn:90,synMult:10,rate:0.08,cashYield:0.02,ppaAmort:0,integrationCost:0,feesPct:.02,phase1:.5,phase2:1,phase3:1},irm:{},review:{},changes:{},sel:{}};
const modelInputs=new Map();

export function invalidateModel(tk){
  delete S.dcf[tk];delete S.scen[tk];
  S.mc={runs:S.mc.runs,res:null,running:false,generation:(S.mc.generation||0)+1};
}

export function baseFor(tk){
  const dossier=S.review[tk]??blankDossier(),input=JSON.stringify({company:byTicker(tk),dossier:{...dossier,approval:null,versions:undefined}});
  if(S.dcf[tk]&&modelInputs.get(tk)!==input)invalidateModel(tk);
  modelInputs.set(tk,input);
  if(!S.dcf[tk]){
    const co=applyCapitalStructure(byTicker(tk),S.review[tk]);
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
    S.dcf[tk].tgr = clamp(S.dcf[tk].rf - 0.015, 0.015, 0.03);
    S.dcf[tk].midYear = false; // end-year by default; reviewer opts into mid-year per assignment
  }
  const b=S.dcf[tk];
  const evidence=discountEvidence(S.review[tk],byTicker(tk).cur);
  // Apply a newly supplied evidence record once; manual sensitivity edits remain visible
  // and calibrationStatus detects when they no longer match the supporting record.
  const key=evidence.supported?JSON.stringify(S.review[tk].discountRate):null;
  if(key&&key!==b.discountEvidenceKey){Object.assign(b,evidence.values);b.discountEvidenceKey=key;b.betaProv='SOURCE-LINKED ANALYST INPUT';b.rfProv='SOURCE-LINKED ANALYST INPUT';b.rfIsLive=false;}
  if(S.review[tk]?.terminalModel){const key=JSON.stringify(S.review[tk].terminalModel);if(key!==b.terminalEvidenceKey){b.terminal={...S.review[tk].terminalModel};b.terminalEvidenceKey=key;}}
  const model=S.review[tk]?.quarterlyStatement||S.review[tk]?.threeStatement;
  const linked=linkedForecast(S.review[tk]);
  b.forecastDossier=model?structuredClone({valuationDate:dossier.valuationDate,sources:dossier.sources,threeStatement:dossier.threeStatement,quarterlyStatement:dossier.quarterlyStatement}):null;
  b.forecastError=model&&(!linked?.passed||!linked.rows.length||linked.rows.length>10)?linked?.error||'Linked forecast is unfunded or outside the 1–10 year horizon. Resolve model checks before valuation.':null;
  b.forecastRows=linked?.passed&&linked.rows.length>=1&&linked.rows.length<=10?linked.rows:null;
  b.valuationDate=linked?.quarterRows?dossier.valuationDate:null;
  b.forecastCashFlows=linked?.passed&&linked.quarterRows?linked.quarterRows.map((r,i)=>({date:r.endDate,fcff:r.fcff,year:1+Math.floor(i/4)})):null;
  if(b.forecastRows){
    b.baseRevenue=model.opening.revenue;
    b.growth=linked.rows.map((r,i)=>r.revenue/(i?linked.rows[i-1].revenue:model.opening.revenue)-1);b.margin=linked.rows.map(r=>r.ebitda/r.revenue);
    b.daPct=0;b.capexPct=0;b.nwcPct=0;b.tax=(model.quarters||model.years)[0].tax;
  }
  {
    const co=applyCapitalStructure(byTicker(tk),S.review[tk]);
    // Bottom-up beta (peer median relevered via Hamada) with an explicit size premium;
    // both carry provenance so the CAPM breakdown discloses their basis.
    if(!Number.isFinite(b.beta)){
      const betaRes=equityBeta(co,Object.values(UNIVERSE).filter(c=>comparablePeer(co,c)));
      b.beta=betaRes.beta;b.betaProv=betaRes.prov;
    }
    const dossier=S.review[tk],premium=dossier?.sizePremium;
    b.sizePremium=premium&&premium.currency===co.cur&&premium.asOf===dossier.valuationDate&&premium.methodology&&dossier.sources.some(s=>s.id===premium.sourceId)&&Number.isFinite(premium.value)&&premium.value>=0?premium.value:0;
    b.sizePremiumBasis=b.sizePremium?'Dated analyst-supplied premium; independently verify methodology':'Omitted: no supported currency/date-specific premium';
    const debt=debtPresentValue(dossier?.debtSchedule,co.cur,dossier?.valuationDate);
    b.debtMarket=!co.capitalBridge?.convertedDebt&&!debt.error&&Math.abs(debt.face-co.debt)<=Math.max(1,co.debt*1e-6)&&dossier.sources&&dossier.debtSchedule.instruments.every(i=>dossier.sources.some(s=>s.id===i.sourceId))?debt.value:null;
    b.debtMarketBasis=co.capitalBridge?.convertedDebt?'If-converted principal excluded from claims; remaining book debt used for WACC until contractual market-value schedule excludes converted instruments.':null;
    b.wacc=capm({rf:b.rf,beta:b.beta,erp:b.erp,preTaxDebt:b.preTaxDebt,tax:b.tax,mktCap:co.price*(co.capitalBridge?.supported?co.sharesDil:co.shares),debt:co.capitalBridge?.valuationDebt??co.debt,debtMarket:b.debtMarket,sizePremium:b.sizePremium,betaProv:b.betaProv}).wacc;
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
  if (window.__providers?.some(p=>p.configured)) {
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
