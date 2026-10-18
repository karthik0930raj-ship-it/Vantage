import { safeDiv, clamp, sum, bisect, fP, fM, fN, fX, SCEN_PRIOR } from './utils.js';

/* =====================================================================
   IRM 2026-01 — Institutional Equity Rating & Valuation Methodology
   Pure functional implementation of Stages 0 through 12.
   Zero DOM access, zero external state mutation.
   ===================================================================== */

/* ---------------------------------------------------------------------
   Stage 0 — Pre-Registration Constants (§5)
   --------------------------------------------------------------------- */
export const IRM = Object.freeze({
  taxonomy: [
    'STRONG BUY',
    'BUY',
    'HOLD',
    'REDUCE',
    'SELL',
    'SPECULATIVE BUY',
    'HOLD / SPECULATIVE BUY',
    'HOLD / AVOID',
    'AVOID / UNDERWEIGHT'
  ],
  bands: {
    strongBuy: 2.0,   // >= 2.0 * Re (or ER_bear >= Re)
    buy: 1.25,        // >= 1.25 * Re
    hold: 0.10,       // within +/- 10%
    reduce: -0.10,    // <= -10%
    sell: -0.25       // <= -25%
  },
  cromwellFloor: 0.10, // institutional form: no probability < 10% if structurally possible, never 0 or 1
  prior: SCEN_PRIOR,   // pre-registered neutral prior (30/50/20) — single source in utils.js
  riskTiers: [
    { max: 0.30, label: 'LOW' },
    { max: 0.45, label: 'MODERATE' },
    { max: 0.60, label: 'HIGH' },
    { max: 1.01, label: 'VERY HIGH' }
  ],
  kellyLambda: {
    specialMin: 1 / 20, // 0.05 (1/20 for uncertain tail)
    specialMax: 1 / 10  // 0.10 (1/10 institutional fractional multiplier)
  },
  sizing: {
    buffer: 0.10,       // 10% safety buffer
    kappa: 0.15,        // volatility allocation coefficient (0.10-0.20)
    sigmaTarget: 0.10,  // 10% portfolio target volatility
    liqDays: 5,         // max 5 days to liquidate
    liqPhi: 0.15,       // max 15% of ADV
    bMaxNav: 0.01,      // 100 bps loss budget default
    lMaxImpair: 1.00    // 100% loss where impairment tail exists
  },
  gate: {
    coverage: 1.5,
    ndEbitda: 5.0,
    tvPct: 0.65
  },
  triggerT: {
    rIdx: 0.60,
    dispersion: 3.0,
    coverage: 1.0,
    ndEbitda: 6.0,
    tvPct: 0.65
  }
});

/* ---------------------------------------------------------------------
   Stage 1 — Data Foundation & Tie-Out QA (§6)
   T1 to T8 mandatory checks. Exceptions are logged and passed to QA.
   --------------------------------------------------------------------- */
export function tieOuts(co, stated = {}) {
  const checks=[];
  const add=(id,label,status,detail)=>checks.push({id,label,status,detail,exception:status==='PASS'?null:detail});
  const compare=(id,label,a,b,tol)=>add(id,label,!Number.isFinite(a)||!Number.isFinite(b)?'UNAVAILABLE':Math.abs(a-b)<=tol?'PASS':'FAIL',`${label}: ${fN(a,2)} vs ${fN(b,2)}`);
  const mc=Number.isFinite(co.price)&&Number.isFinite(co.shares)?co.price*co.shares:null;
  const ev=mc!=null&&Number.isFinite(co.debt)&&Number.isFinite(co.cash)?mc+co.debt-co.cash:null;
  compare('T1','Market capitalization',mc,stated.marketCap??(co.provMap?.statedMarketCap==='REPORTED'?co.statedMarketCap:null),Math.abs(mc||0)*0.01);
  compare('T2','Enterprise value',ev,stated.enterpriseValue??(co.provMap?.statedEV==='REPORTED'?co.statedEV:null),Math.abs(ev||0)*0.01);
  compare('T3','EV / EBITDA',safeDiv(ev,co.ltm?.ebitda),stated.evEbitda??(co.provMap?.statedEvEbitda==='REPORTED'?co.statedEvEbitda:null),0.1);
  const h=co.hist?.[4]||{};
  compare('T4','Balance sheet: assets = liabilities + equity',h.assets,Number.isFinite(h.liab)&&Number.isFinite(h.equity)?h.liab+h.equity:null,Math.max(1,Math.abs(h.assets||0)*1e-6));
  compare('T5','Debt components',Number.isFinite(co.shortDebt)&&Number.isFinite(co.longDebt)?co.shortDebt+co.longDebt:null,co.debt,Math.max(1,Math.abs(co.debt||0)*1e-6));
  add('T6','Historical source periods',co.prov==='LIVE'&&co.hist?.every(h=>h.date&&h.prov!=='UNAVAILABLE')?'PASS':'UNAVAILABLE','Dated source financials required; synthetic observations do not satisfy source review.');
  add('T7','Fully diluted shares',Number.isFinite(co.sharesDil)&&co.sharesDil>0&&co.provMap?.sharesDil==='REPORTED'?'PASS':'UNAVAILABLE','Point-in-time dilution still requires options, warrants and convertible review.');
  add('T8','Unrestricted cash',Number.isFinite(co.restrictedCash)&&Number.isFinite(co.unrestrictedCash)?co.unrestrictedCash>=0&&co.unrestrictedCash<=co.cash?'PASS':'FAIL':'UNAVAILABLE','Restricted cash must be explicitly identified from source documents.');
  return{checks,passed:checks.every(c=>c.status==='PASS'),exceptions:checks.filter(c=>c.status!=='PASS').map(c=>`${c.id}: ${c.label} — ${c.status}`)};
}

/* ---------------------------------------------------------------------
   Stage 2 — Sector Routing (§7)
   Deterministic Q1-Q5 tree per §7.2. primaryMethods lists only methods this
   application implements — a routing label never advertises a model that
   does not exist (see docs/IRM_METHODOLOGY.md for implementation status).
   --------------------------------------------------------------------- */
// Rule of 40 for growth companies: revenue growth % + FCF margin %, from reported history.
export function ruleOf40(co){
  const h=co?.hist||[],hs=h.map(x=>x?.revenue).filter(Number.isFinite);
  const growth=hs.length>=2&&hs[hs.length-2]>0?hs[hs.length-1]/hs[hs.length-2]-1:null;
  const last=h[h.length-1]||{},rev=last.revenue;
  const fcfMargin=Number.isFinite(last.cfo)&&Number.isFinite(last.capex)&&rev>0?(last.cfo-last.capex)/rev:null;
  if(!Number.isFinite(growth)||!Number.isFinite(fcfMargin))return null;
  return growth+fcfMargin;
}
export function sectorRoute(co) {
  const sector = (co?.sector || '').toLowerCase();
  const hist = co?.hist || [];
  const latestHist = hist[hist.length - 1] || {};
  const fcf = (latestHist.cfo || 0) - (latestHist.capex || 0);

  // Q1: Financial institution?
  if (sector.includes('bank') || sector.includes('financial') || sector.includes('insurance')) {
    return {
      track: 'FINANCIALS',
      title: 'Financials Track',
      primaryMethods: ['Justified P/B — (ROE−g)/(Re−g)', 'Gordon DDM', 'Trading P/B & P/E comps'],
      solvencyGateMetric: 'CET1 Ratio, Liquidity Coverage (LCR)',
      gateMetricName: 'Capital Adequacy (CET1)',
      why: 'Debt is a raw material of the balance sheet, not leverage over enterprise value. Valuation driven by ROE / P/TBV and capital adequacy; FCFF DCF and LBO remain blocked for this track.'
    };
  }

  // Q2: Cash flows dominated by cycles?
  if (sector.includes('energy') || sector.includes('oil') || sector.includes('material') || sector.includes('mining') || sector.includes('commodity')) {
    return {
      track: 'CYCLICALS',
      title: 'Cyclicals Track',
      primaryMethods: ['FCFF DCF (margins must be set to mid-cycle)', 'Trading comps', 'Verified precedent transactions'],
      solvencyGateMetric: 'Through-cycle coverage, Reserve life',
      gateMetricName: 'Through-Cycle Coverage',
      why: 'Commodity and cyclical cash flows require mid-cycle normalization and decked prices to avoid peak-multiple traps. The DCF engine is generic: the analyst owns the mid-cycle margin input.'
    };
  }

  // Q3: Value primarily in assets?
  if (sector.includes('utilit') || sector.includes('infra') || sector.includes('real estate') || sector.includes('reit')) {
    return {
      track: 'ASSET',
      title: 'Asset Track',
      primaryMethods: ['FCFF DCF with full claims bridge', 'Trading comps', 'Verified precedent transactions'],
      solvencyGateMetric: 'Asset coverage of debt, Allowed ROE - WACC spread',
      gateMetricName: 'Asset Coverage of Debt',
      why: 'Value sits predominantly in physical or regulated assets. A dedicated RAB/NAV model is not implemented; the claims bridge (preferred, minorities, pensions, leases) carries the asset-coverage review.'
    };
  }

  // Q4: Growth front-loaded, current FCF negative?
  if ((sector.includes('software') || sector.includes('tech') || sector.includes('internet')) && fcf < 0) {
    const r40 = ruleOf40(co);
    return {
      track: 'GROWTH',
      title: 'Growth / SaaS Track',
      primaryMethods: ['EV/Revenue comps', 'Rule-of-40 screen', 'Probability-weighted scenarios', 'FCFF DCF (positive-FCF path required)'],
      solvencyGateMetric: 'Cash runway, FCF breakeven driver growth (Γ_FCF)',
      gateMetricName: 'Cash Runway & FCF Breakeven',
      why: `Front-loaded growth with negative near-term free cash flow. Reported Rule-of-40 = ${r40 != null ? fP(r40, 0) : 'N/A'} (growth + FCF margin). Burn multiple and NRR require company-supplied KPIs and are not inferred.`
    };
  }

  // Q5: Otherwise -> Standard Track
  return {
    track: 'STANDARD',
    title: 'Standard Track',
    primaryMethods: ['EV/EBITDA comps', 'Unlevered FCFF DCF', 'Verified precedent transactions', 'Probability-weighted scenarios'],
    solvencyGateMetric: 'Interest coverage, Net Debt / EBITDA',
    gateMetricName: 'Interest Coverage & Leverage',
    why: 'Standard enterprise value geometry. Solvency gate monitors interest coverage and net leverage.'
  };
}

/* ---------------------------------------------------------------------
   Stage 3 — Industry Structure & Qualitative Prior (§8)
   Derived deterministically from peer structure and revenue dynamics.
   --------------------------------------------------------------------- */
export function industryPrior(co, peers = []) {
  // Peer fundamentals are recorded as context, not evidence: the pre-registered
  // neutral prior (IRM.prior — same constant the scenario engine uses) seeds the
  // ledger until market shares and pricing power are documented (§8). Row 1 is the
  // uncalibrated default and is analyst-selectable in the pre-registered menu.
  const margins=peers.map(p=>p?.ltm?.ebitda>0&&p?.ltm?.revenue>0?p.ltm.ebitda/p.ltm.revenue:null).filter(Number.isFinite);
  const medianMargin=margins.length?[...margins].sort((a,b)=>a-b)[Math.floor(margins.length/2)]:null;
  return {prior:{...IRM.prior},row:1,rowLabel:'Uncalibrated starting probabilities — analyst assumption',peerCount:peers.length,avgMargin:medianMargin,
    why:`Peer context recorded: ${peers.length} tracked peers${medianMargin!=null?`, median LTM EBITDA margin ${fP(medianMargin)}`:''}. Tracked peer count is not evidence of market concentration — document shares and pricing power before moving off the ${fP(IRM.prior.base,0)} base prior.`};
}

/* ---------------------------------------------------------------------
   Stage 4 — Driver Model & Viability Solve (Theorem 2, §9)
   X*_cov = C / (m * Q)
   X*_FCF = (C + K) / (m * Q)
   --------------------------------------------------------------------- */
export function viabilitySolve({ Q, X0, m, C, K, T = 3 }) {
  if (!(Q > 0) || !(X0 > 0) || !(m > 0)) {
    return {
      X_cov: null,
      X_fcf: null,
      gamma_cov: null,
      gamma_fcf: null,
      g_cov: null,
      g_fcf: null,
      status: 'UNAVAILABLE',
      why: 'Invalid driver parameters: Q, X0, and margin m must be positive.'
    };
  }

  const denom = m * Q;
  const X_cov = C / denom;
  const X_fcf = (C + K) / denom;
  const gamma_cov = X_cov / X0 - 1;
  const gamma_fcf = X_fcf / X0 - 1;

  const g_cov = X_cov > 0 && X0 > 0 && T > 0 ? Math.pow(X_cov / X0, 1 / T) - 1 : null;
  const g_fcf = X_fcf > 0 && X0 > 0 && T > 0 ? Math.pow(X_fcf / X0, 1 / T) - 1 : null;

  let status = 'VIABLE';
  let routingNote = 'Base case viable on current trajectory (Γ_FCF ≤ 15%).';
  if (gamma_fcf > 0.40) {
    status = 'RESTRUCTURING_CONDITIONED';
    routingNote = 'True FCF viability only under restructuring (Γ_FCF > 40%). Bull scenario must be conditioned on debt restructuring; base case weight cannot exceed ~50%.';
  } else if (gamma_fcf > 0.15) {
    status = 'CATALYST_REQUIRED';
    routingNote = 'Base case requires an identified operational or price catalyst (15% < Γ_FCF ≤ 40%).';
  }

  return {
    Q,
    X0,
    m,
    C,
    K,
    T,
    X_cov,
    X_fcf,
    gamma_cov,
    gamma_fcf,
    g_cov,
    g_fcf,
    status,
    routingNote,
    why: `Coverage breakeven X*_cov = ${fN(X_cov, 1)} (requires +${fP(gamma_cov)} driver growth, ${fP(g_cov)} CAGR over ${T}y). FCF breakeven X*_FCF = ${fN(X_fcf, 1)} (requires +${fP(gamma_fcf)} driver growth, ${fP(g_fcf)} CAGR over ${T}y). ${routingNote}`
  };
}

/**
 * Universal driver inputs decomposition (§9.3)
 * m, C and K derive from reported financials. Q and X0 are NEVER fabricated: the
 * quantity/price decomposition (subscribers, stores, customers, ASKs) must come from
 * company disclosures. Until the analyst supplies them, viability returns UNAVAILABLE.
 */
export function driverInputs(co) {
  const rev = co?.ltm?.revenue ?? co?.hist?.[4]?.revenue ?? null;
  const ebitda = co?.ltm?.ebitda ?? co?.hist?.[4]?.ebitda ?? null;
  const m = rev > 0 && Number.isFinite(ebitda) ? ebitda / rev : null;

  const interest = co?.hist?.[4]?.interest ?? null;
  const capex = co?.hist?.[4]?.capex ?? null;

  const sector = (co?.sector || '').toLowerCase();
  let qLabel, xLabel, qUnits, xUnits, qHint;

  if (sector.includes('telecom')) {
    qLabel = 'Subscribers (annualized user-months)'; xLabel = 'ARPU';
    qUnits = 'user-months'; xUnits = `${co?.cur || '₹'}/mo`;
    qHint = 'Reported subscriber base × 12; ARPU from the filings.';
  } else if (sector.includes('retail')) {
    qLabel = 'Store count'; xLabel = 'Sales per store';
    qUnits = 'stores'; xUnits = co?.cur || '$';
    qHint = 'Reported store count; sales per store derived.';
  } else if (sector.includes('software') || sector.includes('tech')) {
    qLabel = 'Customers'; xLabel = 'Annual Contract Value (ACV)';
    qUnits = 'clients'; xUnits = `${co?.cur || '$'}/yr`;
    qHint = 'Reported customer count; ACV = revenue ÷ customers.';
  } else if (sector.includes('airline')) {
    qLabel = 'Available Seat Kilometers (ASKs)'; xLabel = 'Revenue per ASK (RASK)';
    qUnits = 'ASKs (M)'; xUnits = `${co?.cur || '$'}/ASK`;
    qHint = 'Reported ASKs; RASK = revenue ÷ ASKs.';
  } else {
    qLabel = 'Volume driver'; xLabel = 'Realized unit price';
    qUnits = 'units'; xUnits = `${co?.cur || '$'}/unit`;
    qHint = 'Reported unit volume; realized price = revenue ÷ volume.';
  }

  return {
    Q: null, X0: null, // analyst-supplied; no synthetic defaults enter the live path
    m, C: interest, K: capex,
    qLabel, xLabel, qUnits, xUnits, qHint,
    T: 3
  };
}

/* ---------------------------------------------------------------------
   Stage 5 — Solvency Gate & Distress Routing (Lemma 1, §10)
   Fires on ANY of 6 conditions.
   --------------------------------------------------------------------- */
export function solvencyGate(co, viability = null, cashFlowPath = null) {
  const h = co?.hist?.[4] || {};
  const ebitda = co?.ltm?.ebitda ?? h.ebitda ?? null;
  const interest = co.ltm?.basis==='LTM'?co.ltm.interest:h.interest;
  const debt = co?.debt, cash = co?.cash;
  const netDebt = [debt,cash].every(Number.isFinite)?debt-cash:null;
  const equity = h.equity ?? null;

  const coverage = Number.isFinite(interest)&&interest>0 ? safeDiv(ebitda,interest) : interest===0?99:null;
  const ndEbitda = netDebt==null||!Number.isFinite(ebitda)?null:ebitda > 0 ? safeDiv(netDebt, ebitda) : (netDebt > 0 ? 99 : 0);

  const fcf = [h.cfo,h.capex].every(Number.isFinite)?h.cfo-h.capex:null;
  const path=Array.isArray(cashFlowPath)?cashFlowPath:[];
  const recoveryKnown=path.length>0&&path.every((r,i)=>Number.isFinite(r.month)&&r.month>0&&r.month<=24&&(!i||r.month>path[i-1].month)&&[r.fcf,r.cash].every(Number.isFinite))&&path.at(-1).month===24;
  const recovered=recoveryKnown&&path.every(r=>r.cash>=0)&&path.at(-1).fcf>=0;
  const fcfNegNoPath = fcf!=null&&fcf<0&&recoveryKnown&&!recovered;

  const flags = [
    {
      id: 'G1',
      name: 'Interest Coverage < 1.5x',
      threshold: '< 1.5x',
      val: coverage != null ? `${fX(coverage)}` : 'N/A',
      fired: coverage != null && coverage < IRM.gate.coverage,
      prov: coverage==null?'UNAVAILABLE':'CALC'
    },
    {
      id: 'G2',
      name: 'Net Debt / EBITDA > 5.0x',
      threshold: '> 5.0x',
      val: ndEbitda != null ? `${fX(ndEbitda)}` : 'N/A',
      fired: ndEbitda != null && ndEbitda > IRM.gate.ndEbitda,
      prov: ndEbitda==null?'UNAVAILABLE':'CALC'
    },
    {
      id: 'G3',
      name: 'FCF < 0 with no 24-month path',
      threshold: 'Negative FCF; funded positive cash-flow path required within 24 months',
      val: fcf != null ? `${fM(fcf, co?.cur)}` : 'N/A',
      fired: Boolean(fcfNegNoPath),
      prov: fcf==null||fcf<0&&!recoveryKnown?'UNAVAILABLE':'CALC'
    },
    {
      id: 'G4',
      name: 'Refinancing wall > EBITDA within 18 months',
      threshold: 'Maturities > EBITDA',
      val: Number.isFinite(co.debtMaturities18m)?fM(co.debtMaturities18m,co.cur):'UNAVAILABLE',
      fired: Number.isFinite(co.debtMaturities18m)&&Number.isFinite(ebitda)&&co.debtMaturities18m>ebitda,
      prov: Number.isFinite(co.debtMaturities18m)&&Number.isFinite(ebitda)?'CALC':'UNAVAILABLE'
    },
    {
      id: 'G5',
      name: 'Negative book equity',
      threshold: 'Equity < 0',
      val: equity != null ? `${fM(equity, co?.cur)}` : 'N/A',
      fired: equity != null && equity < 0,
      prov: Number.isFinite(equity)?'CALC':'UNAVAILABLE'
    },
    {
      id: 'G6',
      name: 'Substantial doubt audit language',
      threshold: 'Going-concern warning',
      val: typeof co.goingConcern==='boolean'?(co.goingConcern?'YES':'NO'):'UNAVAILABLE',
      fired: co.goingConcern===true,
      prov: typeof co.goingConcern==='boolean'?'REPORTED':'UNAVAILABLE'
    }
  ];

  const incomplete=flags.some(f=>f.prov==='UNAVAILABLE')||!Number.isFinite(interest)||!Number.isFinite(h.cfo)||!Number.isFinite(h.capex);
  const firedCount = flags.filter(f => f.fired).length;
  const fired = firedCount > 0;

  return {
    fired,
    incomplete,
    flags,
    firedCount,
    recoveryKnown,
    recoveryStatus:fcf==null?'UNAVAILABLE':fcf>=0?'CURRENT FCF NONNEGATIVE':!recoveryKnown?'UNAVAILABLE — complete 24-month cash forecast required':recovered?'MODELED RECOVERY — subject to forecast evidence and within-period liquidity review':'NO FUNDED RECOVERY WITHIN 24 MONTHS',
    overlay: fired,
    why: fired
      ? `Solvency gate FIRED on ${firedCount} condition(s). Special-situations track activated per Lemma 1: scenario-weighted valuation replaces point estimates; buy-side ratings require speculative overlay.`
      : incomplete?'Solvency review INCOMPLETE: essential maturity, audit or cash-flow evidence is missing.':'Available solvency tests cleared; independent review required.'
  };
}

/* ---------------------------------------------------------------------
   Stage 6 — Valuation Triangulation & Dispersion (§11)
   --------------------------------------------------------------------- */
export function computeDispersion(vBull, vBear) {
  if (vBear == null || vBear <= 0) return 99; // infinite dispersion where impairment tail exists
  return vBull / vBear;
}

export function lboFeasibilityGate(co, premium = 0.25, lMaxMult = 5.5, hurdleIrr = 0.20) {
  const ebitda=co.ltm?.ebitda,shares=co.sharesDil,offerEq=co.price*shares*(1+premium);
  const totalFundingNeeded=offerEq+co.debt-(co.unrestrictedCash??co.cash),maxDebtCapacity=ebitda>0?lMaxMult*ebitda:null;
  const leverageDeficit=Number.isFinite(totalFundingNeeded)&&Number.isFinite(maxDebtCapacity)?Math.max(0,totalFundingNeeded-maxDebtCapacity):null;
  return{isViable:null,maxDebtCapacity,totalFundingNeeded,leverageDeficit,requiredSponsorEquity:leverageDeficit,lMaxMult,hurdleIrr,
    why:`Indicative sponsor equity before fees: ${fM(leverageDeficit,co.cur)}. Debt need not fund the entire purchase. Feasibility requires a funded LBO schedule, covenant checks and sponsor returns.`};
}

/* ---------------------------------------------------------------------
   Stage 7 — Probability Ledger & Expectancy (§12)
   Enforces Cromwell floor (>= 10%), sensitivity band, and V_CW.
   --------------------------------------------------------------------- */
export function evalLedger(prior, adjustments = [], prices = { bear: 0, base: 0, bull: 0 }) {
  let bear = (prior?.bear ?? 0.30) * 100;
  let base = (prior?.base ?? 0.50) * 100;
  let bull = (prior?.bull ?? 0.20) * 100;

  adjustments.forEach(adj => {
    bear += (adj.bear || 0);
    base += (adj.base || 0);
    bull += (adj.bull || 0);
  });

  const rawSum = bear + base + bull;
  const sumValid = Math.abs(rawSum - 100) < 0.1;

  let cromwellWarning = null;
  const floor = IRM.cromwellFloor * 100; // 10%
  if (bear < floor || base < floor || bull < floor) {
    cromwellWarning = `Cromwell Rule applied: no scenario probability may fall below ${floor}% or equal 0%/100%. Clamped at floor.`;
  }

  const project=values=>{
    const raw=values.map(v=>Number.isFinite(v)?Math.max(0,v):0),total=sum(raw);
    const normalized=raw.map(v=>total?v/total:1/3);
    let weights=[...normalized],active=[0,1,2],remaining=1;
    while(active.length){
      const mass=sum(active.map(i=>normalized[i]));
      const low=active.filter(i=>(mass?normalized[i]/mass*remaining:remaining/active.length)<IRM.cromwellFloor);
      if(!low.length){active.forEach(i=>weights[i]=mass?normalized[i]/mass*remaining:remaining/active.length);break;}
      low.forEach(i=>{weights[i]=IRM.cromwellFloor;remaining-=IRM.cromwellFloor;});active=active.filter(i=>!low.includes(i));
    }
    return weights;
  };
  const [pBear,pBase,pBull]=project([bear,base,bull]);
  const weights={bear:pBear,base:pBase,bull:pBull};

  const v_pw = weights.bear * prices.bear + weights.base * prices.base + weights.bull * prices.bull;

  // Weight sensitivity: recompute V_PW at +/- 10pt shifts on each weight (§12.3)
  const sensVals = [v_pw];
  const delta = 0.10;
  const perts = [
    { bear: weights.bear + delta, base: weights.base - delta, bull: weights.bull },
    { bear: weights.bear - delta, base: weights.base + delta, bull: weights.bull },
    { bear: weights.bear, base: weights.base - delta, bull: weights.bull + delta },
    { bear: weights.bear, base: weights.base + delta, bull: weights.bull - delta },
    { bear: weights.bear - delta, base: weights.base, bull: weights.bull + delta },
    { bear: weights.bear + delta, base: weights.base, bull: weights.bull - delta },
    { bear: weights.bear + delta, base: weights.base - delta / 2, bull: weights.bull - delta / 2 },
    { bear: weights.bear - delta, base: weights.base + delta / 2, bull: weights.bull + delta / 2 },

  ];

  perts.forEach(p => {
    const [w1,w2,w3] = project([p.bear,p.base,p.bull]);
    const s = w1 + w2 + w3;
    sensVals.push((w1 / s) * prices.bear + (w2 / s) * prices.base + (w3 / s) * prices.bull);
  });

  const band = [Math.min(...sensVals), Math.max(...sensVals)];

  return {
    rawWeights: { bear: bear / 100, base: base / 100, bull: bull / 100 },
    weights,
    sumValid,
    cromwellWarning,
    v_pw,
    band,
    why: `V_PW = ${fP(weights.bear, 0)}×${fN(prices.bear, 2)} + ${fP(weights.base, 0)}×${fN(prices.base, 2)} + ${fP(weights.bull, 0)}×${fN(prices.bull, 2)} = ${fN(v_pw, 2)}. Sensitivity band: ${fN(band[0], 2)} – ${fN(band[1], 2)}.`
  };
}

/**
 * Confidence-Weighted Value (§12.4)
 * High = 3, Medium = 2, Low = 1.
 * Excludes V_PW to prevent double counting.
 */
export function confidenceWeightedVal(methods = []) {
  const confScores = { HIGH: 3, MEDIUM: 2, LOW: 1 };
  let weightedSum = 0;
  let weightSum = 0;

  methods.forEach(m => {
    if (m.value != null && isFinite(m.value) && m.value >= 0) {
      const w = confScores[m.conf?.toUpperCase()] || 2;
      weightedSum += m.value * w;
      weightSum += w;
    }
  });

  const v_cw = weightSum > 0 ? weightedSum / weightSum : null;
  return {
    v_cw,
    weightSum,
    methods,
    why: v_cw != null
      ? `V_CW (conservative aggregate) = Σ(w·V) ÷ Σw = ${fN(v_cw, 2)} across ${methods.length} methods.`
      : 'Confidence-weighted value unavailable.'
  };
}

/* ---------------------------------------------------------------------
   Stage 8 — Risk Quantification (§13)
   R_idx = Σ(P_i * I_i) / (9 * N)
   --------------------------------------------------------------------- */
export function riskIndex(co, riskRows = []) {
  if (!riskRows.length) {
    return {
      r_idx: 0.35,
      tier: 'MODERATE',
      structuralFlags: [],
      why: 'No risk register items provided.'
    };
  }

  // Maximum possible score for each item is 3 * 3 = 9.
  // Denominator is 9 * N so R_idx in [1/9, 1.0]. (Reference case: 39/63 = 0.62 for N=7).
  const N = riskRows.length;
  let totalScore = 0;
  riskRows.forEach(r => {
    const p = clamp(r.p || 1, 1, 3);
    const i = clamp(r.i || 1, 1, 3);
    totalScore += p * i;
  });

  const r_idx = totalScore / (9 * N);
  let tier = 'LOW';
  if (r_idx >= 0.60) tier = 'VERY HIGH';
  else if (r_idx >= 0.45) tier = 'HIGH';
  else if (r_idx >= 0.30) tier = 'MODERATE';
  // Tail escalation: an average can hide a single catastrophic exposure. A scored-max
  // item (9) forces VERY HIGH; a near-max item (>= 6) forces at least HIGH.
  const maxItem = Math.max(0,...riskRows.map(r => clamp(r.p || 1, 1, 3) * clamp(r.i || 1, 1, 3)));
  if (maxItem >= 9) tier = 'VERY HIGH';
  else if (maxItem >= 6 && (tier === 'LOW' || tier === 'MODERATE')) tier = 'HIGH';

  return {
    r_idx,
    totalScore,
    maxScore: 9 * N,
    N,
    tier,
    maxItem,
    why: `Composite risk index R_idx = ${totalScore}/${9 * N} = ${r_idx.toFixed(2)} -> ${tier}.${maxItem >= 6 ? ` Worst single item scores ${maxItem}/9 — tail escalation applied.` : ''}`
  };
}

/* ---------------------------------------------------------------------
   Stage 9 — Rating Decision Function (Theorem 3, §14)
   --------------------------------------------------------------------- */
export function erReq(sigma_eps, c = 0.70, Re = 0.175) {
  // One-sided normal quantile: c=0.70 -> 0.52, c=0.80 -> 0.84
  const z_c = c >= 0.79 ? 0.84 : 0.52;
  const z_sig = z_c * sigma_eps;
  if (1 - z_sig <= 0) return 9.99;
  return (Re + z_sig) / (1 - z_sig);
}

export function ratingDecision({
  P,
  V_base,
  V_bear,
  V_PW,
  V_CW,
  R_idx,
  D,
  coverage,
  ndEbitda,
  tvPct,
  B = false, // binary regulatory event flag
  L = false, // liquidity distress flag
  Re = 0.175,
  horizonYears = 1,
  dividendYield = 0,
  sigmaEps = null // earnings volatility → volatility-adjusted required return (erReq, §14.1)
}) {
  const triggerArms = [
    { arm: 'R_idx >= 0.60', value: R_idx?.toFixed(2), threshold: '>= 0.60', fired: R_idx >= IRM.triggerT.rIdx },
    { arm: 'D >= 3.0', value: D?.toFixed(2), threshold: '>= 3.0', fired: D >= IRM.triggerT.dispersion },
    { arm: 'Coverage < 1.0x', value: coverage != null ? `${coverage.toFixed(2)}x` : 'N/A', threshold: '< 1.0x', fired: coverage != null && coverage < IRM.triggerT.coverage },
    { arm: 'ND/EBITDA > 6.0x', value: ndEbitda != null ? `${ndEbitda.toFixed(2)}x` : 'N/A', threshold: '> 6.0x', fired: ndEbitda != null && ndEbitda > IRM.triggerT.ndEbitda },
    { arm: 'TV% > 65%', value: tvPct != null ? `${fP(tvPct)}` : 'N/A', threshold: '> 65%', fired: tvPct != null && tvPct > IRM.triggerT.tvPct },
    { arm: 'Binary event B', value: B ? 'TRUE' : 'FALSE', threshold: 'TRUE', fired: Boolean(B) },
    { arm: 'Liquidity distress L', value: L ? 'TRUE' : 'FALSE', threshold: 'TRUE', fired: Boolean(L) }
  ];

  const firedArms = triggerArms.filter(a => a.fired);
  const T = firedArms.length > 0;

  // Total-return annualization: capital growth compounded with reinvested dividends,
  // not an additive dividend term inside the root.
  const annualized=v=>Number.isFinite(v)&&v>=0&&P>0&&horizonYears>0?Math.pow((v/P)*Math.pow(1+dividendYield,horizonYears),1/horizonYears)-1:null;
  const ER_base=annualized(V_base),ER_bear=annualized(V_bear),ER_PW=annualized(V_PW),ER_CW=annualized(V_CW);
  const ER_req=Number.isFinite(sigmaEps)&&sigmaEps>0?erReq(sigmaEps,0.70,Re):null;

  const hurdleBuy = 1.25 * Re;
  const hurdleStrongBuy = 2.0 * Re;

  let track = 'STANDARD';
  let rating = 'HOLD';
  let dualRating = null;
  let rationale = '';

  if (![P,V_base,V_bear,V_PW,Re,horizonYears].every(Number.isFinite)||P<=0||horizonYears<=0) {rating='UNAVAILABLE';rationale='Valid valuations, price, cost of equity and realization horizon required.';} else if (!T) {
    track = 'STANDARD';
    if (ER_bear >= Re && ER_base >= hurdleStrongBuy) {
      rating = 'STRONG BUY';
      rationale = `Bear-case return ${fP(ER_bear)} exceeds cost of equity Re (${fP(Re)}). Highest conviction rating.`;
    } else if (ER_base >= hurdleBuy) {
      rating = 'BUY';
      rationale = `Base-case expected return ${fP(ER_base)} exceeds 1.25×Re hurdle (${fP(hurdleBuy)}).`;
    } else if (ER_base >= -0.10) {
      rating = 'HOLD';
      rationale = `Base-case return ${fP(ER_base)} is below the buy hurdle and above the reduce threshold.`;
    } else if (ER_base >= -0.25) {
      rating = 'REDUCE';
      rationale = `Base-case return ${fP(ER_base)} implies 10% to 25% downside.`;
    } else {
      rating = 'SELL';
      rationale = `Base-case return ${fP(ER_base)} implies >25% downside.`;
    }
  } else {
    track = 'SPECIAL_SITUATIONS';
    if (ER_PW >= hurdleBuy) {
      rating = 'SPECULATIVE BUY';
      dualRating = 'HOLD / SPECULATIVE BUY';
      rationale = `Trigger set T fired on ${firedArms.length} count(s). Probability-weighted return ${fP(ER_PW)} exceeds 1.25×Re hurdle (${fP(hurdleBuy)}). Dual-rated HOLD for risk-constrained / confidence-weighted mandates (ER_CW: ${fP(ER_CW)}) and SPECULATIVE BUY for risk-tolerant sleeves.`;
    } else if (ER_PW >= -0.10) {
      rating = 'HOLD / AVOID';
      dualRating = 'HOLD / AVOID';
      rationale = `Trigger set T fired. ER_PW ${fP(ER_PW)} >= -10%, but below hurdle. No new risk capital permitted.`;
    } else {
      rating = 'AVOID / UNDERWEIGHT';
      dualRating = 'AVOID / UNDERWEIGHT';
      rationale = `Trigger set T fired and probability-weighted expectancy is negative (${fP(ER_PW)}). Mandate action is AVOID.`;
    }
  }

  if(ER_req!=null)rationale+=` Volatility-adjusted required return (erReq, c=70%, σ_EPS ${fP(sigmaEps)}): ${fP(ER_req)} — base case ${ER_base!=null&&ER_base>=ER_req?'clears':'does not clear'} the earnings-risk hurdle.`;

  // Pre-registered price-dynamics re-rating map (§14.3)
  const reratingMap = {
    upgrade: {
      condition: 'Trigger set T flags clear AND market price < V_base',
      priceThreshold: V_base,
      targetRating: 'BUY'
    },
    downgrade: {
      condition: 'Market price reaches V_PW OR bear-case triggers fire',
      priceThreshold: V_PW,
      targetRating: 'HOLD / REDUCE'
    }
  };

  return {
    track,
    T,
    triggerArms,
    firedArms,
    P,
    V_base,
    V_bear,
    V_PW,
    V_CW,
    ER_base,
    ER_bear,
    ER_PW,
    ER_CW,
    ER_req,
    sigmaEps,
    Re,
    hurdleBuy,
    hurdleStrongBuy,
    rating,
    dualRating,
    rationale,
    reratingMap
  };
}

/* ---------------------------------------------------------------------
   Stage 10 — Position Sizing (Theorem 4, §15)
   Four engines: s = (1 - buffer) * min(s1, s2, s3, s4)
   --------------------------------------------------------------------- */
export function kellySolve(outcomes = []) {
  if(!outcomes.length||outcomes.some(o=>!Number.isFinite(o.p)||o.p<0||!Number.isFinite(o.r)||o.r< -1)||Math.abs(sum(outcomes.map(o=>o.p))-1)>1e-8)return 0;
  const foc=f=>sum(outcomes.filter(o=>o.p>0).map(o=>o.p*o.r/(1+f*o.r)));
  if(foc(0)<=0)return 0;
  const rMin=Math.min(...outcomes.filter(o=>o.p>0).map(o=>o.r)),hi=Math.min(1,rMin<0?(-1/rMin)*(1-1e-10):1);
  return foc(hi)>=0?hi:bisect(foc,0,hi);
}

export function positionSizing({
  outcomes = [],
  sample = null, // optional Monte Carlo return sample — a real distribution instead of 3 points
  bMax = IRM.sizing.bMaxNav,
  lMax = IRM.sizing.lMaxImpair,
  lambda = IRM.kellyLambda.specialMin,
  kappa = IRM.sizing.kappa,
  sigmaTarget = IRM.sizing.sigmaTarget,
  beta = 1.0,
  sigmaMarket = 0.20,
  adv = 1000000,
  nav = 10000000,
  buffer = IRM.sizing.buffer
}) {
  // Engine 1: Loss budget
  const s1 = lMax>0?bMax/lMax:0;

  // Engine 2: Fractional Kelly — from the Monte Carlo sample when supplied, else the
  // three-point scenario ledger (which is maximally sensitive to probability estimates).
  const usedSample=Array.isArray(sample)&&sample.length>=100&&sample.every(Number.isFinite);
  const fStar = usedSample ? kellySolve(sample.map(r=>({p:1/sample.length,r}))) : kellySolve(outcomes);
  const s2 = lambda * fStar;

  // Engine 3: Volatility budget
  const sigmaName = Math.max(0.05, beta * sigmaMarket);
  const s3 = (kappa * sigmaTarget) / sigmaName;

  // Engine 4: Liquidity cap
  const s4 = Number.isFinite(adv)&&adv>=0&&nav>0 ? IRM.sizing.liqDays*IRM.sizing.liqPhi*adv/nav : 0;

  const engines = [
    { name: 'Loss budget (s₁)', val: s1, formula: 'B_max / L_max', detail: `${fP(bMax)} / ${fP(lMax)}` },
    { name: 'Fractional Kelly (s₂)', val: s2, formula: 'λ · f*', detail: `${lambda.toFixed(2)} × ${fStar.toFixed(2)}${usedSample?' · Monte Carlo sample':outcomes.length?' · 3-point scenario ledger':''}` },
    { name: 'Volatility budget (s₃)', val: s3, formula: 'κ · σ_target / σ_name', detail: `(${kappa} × ${fP(sigmaTarget)}) / ${fP(sigmaName)}` },
    { name: 'Liquidity cap (s₄)', val: s4, formula: '(n_days × φ × ADV) / NAV', detail: `(5 × 15% × ADV) / NAV` }
  ];

  const minEngine = engines.reduce((prev, curr) => (curr.val < prev.val ? curr : prev), engines[0]);
  const sRaw = minEngine.val;
  const s = Math.max(0, (1 - buffer) * sRaw);

  return {
    fStar,
    s1,
    s2,
    s3,
    s4,
    sRaw,
    s,
    bindingConstraint: minEngine.name,
    engines,
    buffer,
    why: `Position cap s = ${fP(s, 2)} derived from min(${engines.map(e => `${e.name}: ${fP(e.val, 2)}`).join(', ')}) with ${fP(buffer, 0)} safety buffer. Binding constraint: ${minEngine.name}.`
  };
}

/* ---------------------------------------------------------------------
   Stages 11-12 — Horizon, Catalysts, Segmentation & Governance (§16)
   --------------------------------------------------------------------- */
export function governancePack(co, decision, sizing, tieOutsRes = null) {
  const segmentation = [
    {
      archetype: 'Conservative Long-Only',
      constraint: 'Risk tier > mandate ceiling (Moderate max)',
      action: decision.track === 'SPECIAL_SITUATIONS' ? 'HOLD (no add)' : decision.rating,
      rationale: decision.track === 'SPECIAL_SITUATIONS'
        ? 'Ineligible for new risk capital due to distress overlay.'
        : 'Eligible within tracking error limits.'
    },
    {
      archetype: 'Aggressive / Special-Situations Sleeve',
      constraint: 'Sleeve exists; ER_PW >= 1.25×Re',
      action: decision.rating.includes('BUY') ? `SPECULATIVE BUY ≤ ${fP(sizing.s, 1)}` : 'AVOID',
      rationale: 'Positive risk-adjusted expectancy over outcome distribution.'
    },
    {
      archetype: 'Strategic Acquirer',
      constraint: 'Synergy value >= acquisition premium',
      action: 'PROCEED IF SYNERGIES DOCUMENTED',
      rationale: 'Conditional on gating liabilities and operational control.'
    },
    {
      archetype: 'Private Equity / LBO',
      constraint: 'LBO gate leverage deficit <= 0',
      action: 'MONITOR OR REJECT',
      rationale: 'Subject to debt capacity and 20%+ target sponsor IRR.'
    },
    {
      archetype: 'Corporate Development / Distressed',
      constraint: 'Entry triggers & restructuring milestones',
      action: 'MONITOR',
      rationale: 'Track capital-structure inflection and maturity dates.'
    }
  ];

  if(decision.rating.startsWith('DEMO')||decision.rating.includes('REVIEW')||decision.rating==='UNAVAILABLE')segmentation.forEach(s=>{s.action='REVIEW REQUIRED';s.rationale='No investment or transaction action is authorized by an incomplete model review.';});
  const qaCertificate = {
    tieOutsPassed: tieOutsRes ? tieOutsRes.passed : false,
    exceptions: tieOutsRes ? tieOutsRes.exceptions : [],
    version: 'IRM 2026-01 v1.0',
    reproducibleAssertion: 'Automated checks are not independent review or source verification. See REVIEW for documented findings and review record.',
    signedOff: false
  };

  return {
    segmentation,
    qaCertificate
  };
}
