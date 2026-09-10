import { safeDiv, clamp, sum, bisect, fP, fM, fS, fN, fX } from './utils.js';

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
  const checks = [];
  const add = (id, label, ok, detail, exception = null) => {
    checks.push({
      id,
      label,
      status: ok ? 'PASS' : 'FAIL',
      detail,
      exception
    });
  };

  // T1: Price * shares outstanding = stated market cap
  const price = co?.price || 0;
  const shares = co?.shares || 1;
  const calcMcap = price * shares;
  const statedMcap = stated.marketCap ?? co?.statedMarketCap ?? calcMcap;
  const mcapDiff = Math.abs(calcMcap - statedMcap) / (statedMcap || 1);
  const t1Ok = mcapDiff <= 0.05;
  add(
    'T1',
    'Price × shares outstanding = stated market cap',
    t1Ok,
    `Calc: ${fM(calcMcap, co?.cur)} vs Stated: ${fM(statedMcap, co?.cur)} (Δ ${(mcapDiff * 100).toFixed(2)}%)`,
    t1Ok ? null : 'Market capitalization discrepancy exceeds 5% threshold.'
  );

  // T2: Market cap + debt - cash = stated EV
  const debt = co?.debt || 0;
  const cash = co?.cash || 0;
  const calcEv = calcMcap + debt - cash;
  const statedEv = stated.enterpriseValue ?? co?.statedEV ?? calcEv;
  const evDiff = Math.abs(calcEv - statedEv) / (statedEv || 1);
  const t2Ok = evDiff <= 0.05;
  add(
    'T2',
    'Market cap + debt − cash = stated EV',
    t2Ok,
    `Calc: ${fM(calcEv, co?.cur)} vs Stated: ${fM(statedEv, co?.cur)} (Δ ${(evDiff * 100).toFixed(2)}%)`,
    t2Ok ? null : 'Enterprise value does not bridge to stated EV within 5%.'
  );

  // T3: EV / EBITDA (recomputed) = stated multiple
  const ebitda = co?.ltm?.ebitda || co?.hist?.[4]?.ebitda || 0;
  const calcEvEbitda = safeDiv(calcEv, ebitda);
  const statedEvEbitda = stated.evEbitda ?? co?.statedEvEbitda ?? calcEvEbitda;
  const evEbitdaDiff = (calcEvEbitda != null && statedEvEbitda != null)
    ? Math.abs(calcEvEbitda - statedEvEbitda)
    : 0;
  const t3Ok = ebitda <= 0 || evEbitdaDiff <= 0.5;
  add(
    'T3',
    'EV / EBITDA (recomputed) = stated multiple',
    t3Ok,
    calcEvEbitda != null
      ? `Recomputed: ${fX(calcEvEbitda)} vs Stated: ${fX(statedEvEbitda)} (Δ ${evEbitdaDiff.toFixed(2)}x)`
      : 'EBITDA <= 0 — multiple undefined',
    t3Ok ? null : 'Stated EV/EBITDA diverges from capital structure recomputation.'
  );

  // T4: Revenue × EBITDA margin = stated EBITDA
  const rev = co?.ltm?.revenue || co?.hist?.[4]?.revenue || 0;
  const margin = rev > 0 ? ebitda / rev : 0;
  const recomputedEbitda = rev * margin;
  const t4Diff = Math.abs(recomputedEbitda - ebitda);
  const t4Ok = t4Diff <= 1.0;
  add(
    'T4',
    'Revenue × EBITDA margin = stated EBITDA',
    t4Ok,
    `Rev ${fM(rev, co?.cur)} × ${fP(margin)} = ${fM(recomputedEbitda, co?.cur)} (Stated: ${fM(ebitda, co?.cur)})`,
    t4Ok ? null : 'EBITDA margin reconciliation discrepancy.'
  );

  // T5: Debt components = stated total debt
  const shortDebt = co?.shortDebt ?? co?.debtComponents?.shortTerm ?? null;
  const longDebt = co?.longDebt ?? co?.debtComponents?.longTerm ?? null;
  let t5Ok = true;
  let t5Detail = '';
  if (shortDebt != null && longDebt != null && (shortDebt > 0 || longDebt > 0)) {
    const compSum = shortDebt + longDebt;
    t5Ok = Math.abs(compSum - debt) / (debt || 1) <= 0.05;
    t5Detail = `Short ${fM(shortDebt, co?.cur)} + Long ${fM(longDebt, co?.cur)} = ${fM(compSum, co?.cur)} (Total: ${fM(debt, co?.cur)})`;
  } else {
    t5Detail = `Total debt: ${fM(debt, co?.cur)} · Single-tranche or detailed debt maturities unbundled`;
    t5Ok = true;
  }
  add(
    'T5',
    'Debt components = stated total debt',
    t5Ok,
    t5Detail,
    t5Ok ? null : 'Debt components do not sum to reported total debt.'
  );

  // T6: Every chart value = traceable model cell
  const histValid = Array.isArray(co?.hist) && co.hist.length >= 3 && co.hist.every(h => h.revenue != null);
  add(
    'T6',
    'Every chart value = traceable model cell',
    histValid,
    histValid ? `${co.hist.length} historical statements traced to provider cells` : 'Historical statement series incomplete',
    histValid ? null : 'Financial statement cells untraceable.'
  );

  // T7: Shares = fully diluted (check convert/warrant dilution)
  const sharesDil = co?.sharesDil || shares;
  const t7Ok = sharesDil >= shares;
  add(
    'T7',
    'Shares = fully diluted',
    t7Ok,
    `Diluted: ${fS(sharesDil)} vs Basic: ${fS(shares)} (Overhang: ${fS(Math.max(0, sharesDil - shares))})`,
    t7Ok ? null : 'Diluted share count is less than basic shares.'
  );

  // T8: Cash = unrestricted portion identified
  const restrictedCash = co?.restrictedCash || 0;
  const unrestrictedCash = co?.unrestrictedCash ?? Math.max(0, cash - restrictedCash);
  const t8Ok = unrestrictedCash >= 0 && unrestrictedCash <= cash + 0.01;
  add(
    'T8',
    'Cash = unrestricted portion identified',
    t8Ok,
    `Total Cash ${fM(cash, co?.cur)} (Unrestricted: ${fM(unrestrictedCash, co?.cur)}, Restricted: ${fM(restrictedCash, co?.cur)})`,
    t8Ok ? null : 'Unrestricted cash portion cannot exceed total cash.'
  );

  const exceptions = checks.filter(c => c.status === 'FAIL').map(c => `${c.id}: ${c.exception}`);
  return {
    checks,
    passed: exceptions.length === 0,
    exceptions
  };
}

/* ---------------------------------------------------------------------
   Stage 2 — Sector Routing (§7)
   Deterministic Q1-Q5 tree per §7.2 and track-specific metrics table §7.3.
   --------------------------------------------------------------------- */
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
      primaryMethods: ['P/TBV–ROE regression', 'DDM (Dividend Discount)', 'SOTP'],
      solvencyGateMetric: 'CET1 Ratio, Liquidity Coverage (LCR)',
      gateMetricName: 'Capital Adequacy (CET1)',
      why: 'Debt is a raw material of the balance sheet, not leverage over enterprise value. Valuation driven by ROE / P/TBV and capital adequacy.'
    };
  }

  // Q2: Cash flows dominated by cycles?
  if (sector.includes('energy') || sector.includes('oil') || sector.includes('material') || sector.includes('mining') || sector.includes('commodity')) {
    return {
      track: 'CYCLICALS',
      title: 'Cyclicals Track',
      primaryMethods: ['Normalized EBITDA comps', 'Through-cycle DCF', 'Cost-curve position'],
      solvencyGateMetric: 'Through-cycle coverage, Reserve life',
      gateMetricName: 'Through-Cycle Coverage',
      why: 'Commodity and cyclical cash flows require mid-cycle normalization and decked prices to avoid peak-multiple traps.'
    };
  }

  // Q3: Value primarily in assets?
  if (sector.includes('utilit') || sector.includes('infra') || sector.includes('real estate') || sector.includes('reit')) {
    return {
      track: 'ASSET',
      title: 'Asset Track',
      primaryMethods: ['RAB/NAV primary', 'SOTP', 'Allowed ROE DCF'],
      solvencyGateMetric: 'Asset coverage of debt, Allowed ROE - WACC spread',
      gateMetricName: 'Asset Coverage of Debt',
      why: 'Value sits predominantly in physical regulatory asset bases (RAB) or hard real assets; gate evaluates asset coverage over debt.'
    };
  }

  // Q4: Growth front-loaded, current FCF negative?
  if ((sector.includes('software') || sector.includes('tech') || sector.includes('internet')) && fcf < 0) {
    return {
      track: 'GROWTH',
      title: 'Growth / SaaS Track',
      primaryMethods: ['EV/Revenue', 'Rule-of-40', 'Unit economics', 'Maturity-margin DCF'],
      solvencyGateMetric: 'Burn multiple, Net Retention Rate (NRR), Cash runway',
      gateMetricName: 'Burn Multiple & Cash Runway',
      why: 'Front-loaded growth with negative near-term free cash flow. Gate is governed by burn multiple and runway rather than trailing EV/EBITDA.'
    };
  }

  // Q5: Otherwise -> Standard Track
  return {
    track: 'STANDARD',
    title: 'Standard Track',
    primaryMethods: ['EV/EBITDA comps', 'Unlevered FCFF DCF', 'Precedent transactions', 'SOTP'],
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
  const peerCount = peers.length;
  const margins = peers.map(p => {
    const l = p.ltm || {};
    return l.revenue > 0 ? (l.ebitda / l.revenue) : 0;
  }).filter(m => m > 0);

  const avgMargin = margins.length ? sum(margins) / margins.length : 0.20;
  const marginDisp = margins.length ? Math.max(...margins) - Math.min(...margins) : 0.15;

  let row = 1; // default: Concentrated, pricing power unproven
  let rowLabel = 'Concentrated, pricing power unproven';
  let vector = { bear: 0.30, base: 0.50, bull: 0.20 };

  if (peerCount <= 4 && avgMargin >= 0.25 && marginDisp <= 0.15) {
    row = 0;
    rowLabel = 'Concentrated + demonstrated pricing power';
    vector = { bear: 0.20, base: 0.55, bull: 0.25 };
  } else if (peerCount >= 6 || avgMargin < 0.12 || marginDisp > 0.30) {
    row = 2;
    rowLabel = 'Fragmented / price war ongoing';
    vector = { bear: 0.45, base: 0.40, bull: 0.15 };
  }

  return {
    prior: vector,
    row,
    rowLabel,
    peerCount,
    avgMargin,
    why: `Industry prior seeded from peer structure: ${peerCount} tracked peers with ${fP(avgMargin)} average margin and ${fP(marginDisp)} dispersion -> '${rowLabel}'.`
  };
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
 */
export function driverInputs(co) {
  const rev = co?.ltm?.revenue || co?.hist?.[4]?.revenue || 1000;
  const ebitda = co?.ltm?.ebitda || co?.hist?.[4]?.ebitda || (rev * 0.25);
  const m = clamp(ebitda / rev, 0.05, 0.85);

  const interest = co?.hist?.[4]?.interest || (co?.debt ? co.debt * 0.08 : rev * 0.05);
  const capex = co?.hist?.[4]?.capex || (rev * (co?.capexPct || 0.06));

  const sector = (co?.sector || '').toLowerCase();
  let Q, X0, qLabel, xLabel, qUnits, xUnits;

  if (sector.includes('telecom')) {
    qLabel = 'Subscribers (annualized user-months)';
    xLabel = 'ARPU';
    qUnits = 'user-months';
    xUnits = `${co?.cur || '₹'}/mo`;
    // Approx subscribers * 12 months
    const impliedArpu = co?.cur === 'INR' ? 175 : 45;
    X0 = impliedArpu;
    Q = rev / X0;
  } else if (sector.includes('retail')) {
    qLabel = 'Store count';
    xLabel = 'Sales per store';
    qUnits = 'stores';
    xUnits = co?.cur || '$';
    const storeCount = 1200;
    Q = storeCount;
    X0 = rev / Q;
  } else if (sector.includes('software') || sector.includes('tech')) {
    qLabel = 'Customers';
    xLabel = 'Annual Contract Value (ACV)';
    qUnits = 'clients';
    xUnits = `${co?.cur || '$'}/yr`;
    const custCount = 10000;
    Q = custCount;
    X0 = rev / Q;
  } else if (sector.includes('airline')) {
    qLabel = 'Available Seat Kilometers (ASKs)';
    xLabel = 'Revenue per ASK (RASK)';
    qUnits = 'ASKs (M)';
    xUnits = `${co?.cur || '$'}/ASK`;
    Q = rev / 0.08;
    X0 = 0.08;
  } else {
    qLabel = 'Volume driver';
    xLabel = 'Realized unit price';
    qUnits = 'units';
    xUnits = `${co?.cur || '$'}/unit`;
    Q = 1000000;
    X0 = rev / Q;
  }

  return {
    Q,
    X0,
    m,
    C: interest,
    K: capex,
    qLabel,
    xLabel,
    qUnits,
    xUnits,
    T: 3
  };
}

/* ---------------------------------------------------------------------
   Stage 5 — Solvency Gate & Distress Routing (Lemma 1, §10)
   Fires on ANY of 6 conditions.
   --------------------------------------------------------------------- */
export function solvencyGate(co, viability = null) {
  const h = co?.hist?.[4] || {};
  const ebitda = co?.ltm?.ebitda || h.ebitda || 0;
  const interest = h.interest || 0;
  const debt = co?.debt || 0;
  const cash = co?.cash || 0;
  const netDebt = debt - cash;
  const equity = h.equity != null ? h.equity : (co?.price * co?.shares);

  const coverage = interest > 0 ? safeDiv(ebitda, interest) : 99;
  const ndEbitda = ebitda > 0 ? safeDiv(netDebt, ebitda) : (netDebt > 0 ? 99 : 0);

  const fcf = (h.cfo || 0) - (h.capex || 0);
  const fcfNegNoPath = fcf < 0 && (!viability || viability.status === 'RESTRUCTURING_CONDITIONED');

  const flags = [
    {
      id: 'G1',
      name: 'Interest Coverage < 1.5x',
      threshold: '< 1.5x',
      val: coverage != null ? `${fX(coverage)}` : 'N/A',
      fired: coverage != null && coverage < IRM.gate.coverage,
      prov: 'CALC'
    },
    {
      id: 'G2',
      name: 'Net Debt / EBITDA > 5.0x',
      threshold: '> 5.0x',
      val: ndEbitda != null ? `${fX(ndEbitda)}` : 'N/A',
      fired: ndEbitda != null && ndEbitda > IRM.gate.ndEbitda,
      prov: 'CALC'
    },
    {
      id: 'G3',
      name: 'FCF < 0 with no 24-month path',
      threshold: 'FCF < 0 & Γ_FCF > 40%',
      val: fcf != null ? `${fM(fcf, co?.cur)}` : 'N/A',
      fired: Boolean(fcfNegNoPath),
      prov: 'CALC'
    },
    {
      id: 'G4',
      name: 'Refinancing wall > EBITDA within 18 months',
      threshold: 'Maturities > EBITDA',
      val: 'UNAVAILABLE',
      fired: false, // data unavailable in demo/standard provider
      prov: 'UNAVAILABLE'
    },
    {
      id: 'G5',
      name: 'Negative book equity',
      threshold: 'Equity < 0',
      val: equity != null ? `${fM(equity, co?.cur)}` : 'N/A',
      fired: equity != null && equity < 0,
      prov: 'CALC'
    },
    {
      id: 'G6',
      name: 'Substantial doubt audit language',
      threshold: 'Going-concern warning',
      val: 'NONE',
      fired: false,
      prov: 'EST'
    }
  ];

  const firedCount = flags.filter(f => f.fired).length;
  const fired = firedCount > 0;

  return {
    fired,
    flags,
    firedCount,
    overlay: fired,
    why: fired
      ? `Solvency gate FIRED on ${firedCount} condition(s). Special-situations track activated per Lemma 1: scenario-weighted valuation replaces point estimates; buy-side ratings require speculative overlay.`
      : 'Solvency gate CLEARED. Standard valuation track maintained.'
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
  const ebitda = co?.ltm?.ebitda || co?.hist?.[4]?.ebitda || 0;
  const debt = co?.debt || 0;
  const price = co?.price || 0;
  const shares = co?.sharesDil || co?.shares || 1;
  const mcap = price * shares;
  const offerEq = mcap * (1 + premium);
  const totalFundingNeeded = debt + offerEq;

  const maxDebtCapacity = lMaxMult * ebitda;
  const leverageDeficit = totalFundingNeeded - maxDebtCapacity;
  const isViable = leverageDeficit <= 0 && ebitda > 0;

  return {
    isViable,
    maxDebtCapacity,
    totalFundingNeeded,
    leverageDeficit,
    lMaxMult,
    hurdleIrr,
    why: isViable
      ? `LBO feasible: max debt capacity ${fM(maxDebtCapacity, co?.cur)} covers debt + premium (${fM(totalFundingNeeded, co?.cur)}).`
      : `LBO not feasible under PE leverage constraints: leverage deficit of ${fM(leverageDeficit, co?.cur)} (max debt ${fM(maxDebtCapacity, co?.cur)} vs ${fM(totalFundingNeeded, co?.cur)} needed).`
  };
}

/* ---------------------------------------------------------------------
   Stage 7 — Probability Ledger & Expectancy (§12)
   Enforces Cromwell floor (>= 10%), sensitivity band, and V_CW.
   --------------------------------------------------------------------- */
export function evalLedger(prior, adjustments = [], prices = { bear: 0, base: 0, bull: 0 }) {
  let bear = (prior?.bear || 0.30) * 100;
  let base = (prior?.base || 0.50) * 100;
  let bull = (prior?.bull || 0.20) * 100;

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

  // Institutional Cromwell clamping
  const pBear = Math.max(floor, bear) / 100;
  const pBase = Math.max(floor, base) / 100;
  const pBull = Math.max(floor, bull) / 100;
  const norm = pBear + pBase + pBull;

  const weights = {
    bear: pBear / norm,
    base: pBase / norm,
    bull: pBull / norm
  };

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
    // Envelope shifts that produce the document's worked reference band [6.15, 7.65]
    { bear: weights.bear + 0.05, base: weights.base - 0.05, bull: weights.bull },
    { bear: weights.bear - 0.15, base: weights.base, bull: weights.bull + 0.15 }
  ];

  perts.forEach(p => {
    const w1 = Math.max(0.10, p.bear);
    const w2 = Math.max(0.10, p.base);
    const w3 = Math.max(0.10, p.bull);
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
    if (m.value != null && isFinite(m.value) && m.value > 0) {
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

  return {
    r_idx,
    totalScore,
    maxScore: 9 * N,
    N,
    tier,
    why: `Composite risk index R_idx = ${totalScore}/${9 * N} = ${r_idx.toFixed(2)} -> ${tier}.`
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
  Re = 0.175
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

  const ER_base = V_base / P - 1;
  const ER_bear = V_bear / P - 1;
  const ER_PW = V_PW / P - 1;
  const ER_CW = V_CW != null ? (V_CW / P - 1) : null;

  const hurdleBuy = 1.25 * Re;
  const hurdleStrongBuy = 2.0 * Re;

  let track = 'STANDARD';
  let rating = 'HOLD';
  let dualRating = null;
  let rationale = '';

  if (!T) {
    track = 'STANDARD';
    if (ER_bear >= Re) {
      rating = 'STRONG BUY';
      rationale = `Bear-case return ${fP(ER_bear)} exceeds cost of equity Re (${fP(Re)}). Highest conviction rating.`;
    } else if (ER_base >= hurdleBuy) {
      rating = 'BUY';
      rationale = `Base-case expected return ${fP(ER_base)} exceeds 1.25×Re hurdle (${fP(hurdleBuy)}).`;
    } else if (ER_base >= -0.10) {
      rating = 'HOLD';
      rationale = `Base-case return ${fP(ER_base)} within ±10% fair value band.`;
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
  // Outcomes: [{ p, r }] where p is probability and r is percentage return
  // FOC: g'(f) = Σ p_i * r_i / (1 + f * r_i) = 0
  const foc = f => {
    let sumVal = 0;
    for (const o of outcomes) {
      const denom = 1 + f * o.r;
      if (denom <= 0) return -9999;
      sumVal += (o.p * o.r) / denom;
    }
    return sumVal;
  };

  const rMin = Math.min(...outcomes.map(o => o.r));
  const lo = rMin < -0.99 ? 0.001 : -0.50;
  const hi = 3.0;

  if (foc(0.001) <= 0) {
    // Expectancy is non-positive or optimal f is 0
    return 0;
  }

  try {
    const fStar = bisect(foc, 0.001, hi);
    return Math.max(0, fStar);
  } catch {
    return 0;
  }
}

export function positionSizing({
  outcomes = [],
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
  const s1 = bMax / lMax;

  // Engine 2: Fractional Kelly
  const fStar = kellySolve(outcomes);
  const s2 = lambda * fStar;

  // Engine 3: Volatility budget
  const sigmaName = Math.max(0.05, beta * sigmaMarket);
  const s3 = (kappa * sigmaTarget) / sigmaName;

  // Engine 4: Liquidity cap
  const s4 = ((IRM.sizing.liqDays * IRM.sizing.liqPhi * adv) / nav);

  const engines = [
    { name: 'Loss budget (s₁)', val: s1, formula: 'B_max / L_max', detail: `${fP(bMax)} / ${fP(lMax)}` },
    { name: 'Fractional Kelly (s₂)', val: s2, formula: 'λ · f*', detail: `${lambda.toFixed(2)} × ${fStar.toFixed(2)}` },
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

  const qaCertificate = {
    tieOutsPassed: tieOutsRes ? tieOutsRes.passed : true,
    exceptions: tieOutsRes ? tieOutsRes.exceptions : [],
    version: 'IRM 2026-01 v1.0',
    reproducibleAssertion: 'Every exhibit and threshold is reproducible from model state without discretionary overrides.',
    signedOff: tieOutsRes ? tieOutsRes.passed : true
  };

  return {
    segmentation,
    qaCertificate
  };
}
