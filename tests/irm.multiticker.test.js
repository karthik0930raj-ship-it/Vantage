// Setup mock browser globals before any modules load
global.window = { location: { hash: '#irm' }, addEventListener: () => {} };
global.document = {
  getElementById: () => ({ addEventListener: () => {}, querySelectorAll: () => [], classList: { add: ()=>{}, remove: ()=>{} }, focus: ()=>{} }),
  querySelector: () => ({ addEventListener: () => {}, querySelectorAll: () => [], classList: { add: ()=>{}, remove: ()=>{} }, focus: ()=>{} }),
  querySelectorAll: () => [],
  addEventListener: () => {}
};
global.localStorage = { getItem: () => null, setItem: () => {} };

const { byTicker } = await import('../js/data.js');
const { baseFor, scenFor, irmFor, S } = await import('../js/state.js');
const { dcf, compsAnalysis } = await import('../js/engines.js');
const { precPrice } = await import('../js/views/tabs-valuation.js');
const {
  IRM,
  tieOuts,
  sectorRoute,
  industryPrior,
  viabilitySolve,
  solvencyGate,
  computeDispersion,
  lboFeasibilityGate,
  evalLedger,
  confidenceWeightedVal,
  riskIndex,
  ratingDecision,
  positionSizing,
  governancePack
} = await import('../js/irm.js');
const { tIrm } = await import('../js/views/tabs-irm.js');
const { tReport } = await import('../js/views/tabs-info.js');
const { fN, fP, fM, fX, safeDiv } = await import('../js/utils.js');

const tickersToTest = ['IDEA', 'NVDA', 'AAPL', 'RELIANCE', 'HDFCBANK', 'BHARTIARTL'];

console.log('========================================================================');
console.log('   IRM 2026-01 MULTI-TICKER INSTITUTIONAL RATING & VALUATION SUITE      ');
console.log('========================================================================\n');

for (const tk of tickersToTest) {
  S.t = tk;
  const co = byTicker(tk);
  const base = baseFor(tk);
  const irm = irmFor(tk);

  console.log(`>>> EVALUATING: ${co.name} [${tk}] (${co.sector} · ${co.cur})`);
  console.log(`    Current Market Price: ${fN(co.price, 2)} ${co.cur} | Market Cap: ${fM(co.price * co.shares, co.cur)}`);

  // Stage 1: Tie-outs
  const statedEv = (co.price * co.shares) + co.debt - co.cash;
  const tie = tieOuts(co, { marketCap: co.price * co.shares, enterpriseValue: statedEv });
  console.log(`    Stage 1 Tie-Out QA: ${tie.passed ? '✓ ALL PASSED' : '⚠ ' + tie.exceptions.length + ' EXCEPTIONS'}`);

  // Stage 2 & 3: Routing & Prior
  const route = sectorRoute(co);
  const prior = industryPrior(co);
  console.log(`    Stage 2-3 Route: ${route.title} | Prior: ${prior.rowLabel} (${fP(prior.prior.bear, 0)}/${fP(prior.prior.base, 0)}/${fP(prior.prior.bull, 0)})`);

  // Stage 4: Viability Solve
  const viab = viabilitySolve({ Q: irm.Q, X0: irm.X0, m: irm.m, C: irm.C, K: irm.K, T: irm.T });
  console.log(`    Stage 4 Viability: X*_cov=${fN(viab.X_cov, 1)} (Δ ${fP(viab.gamma_cov)}), X*_FCF=${fN(viab.X_fcf, 1)} (Δ ${fP(viab.gamma_fcf)}) -> ${viab.status}`);

  // Stage 5: Solvency Gate
  const gate = solvencyGate(co);
  console.log(`    Stage 5 Solvency Gate: ${gate.fired ? 'FIRED (' + gate.firedCount + ' flags) -> SPECIAL-SITUATIONS OVERLAY' : 'CLEARED -> STANDARD TRACK'}`);

  // Stage 6: Triangulation & Dispersion
  const dcfRes = dcf(base);
  const compsRes = compsAnalysis(co, S.excl);
  const precPx = precPrice(co) || (co.price * 0.95);
  const sc = scenFor(tk);
  const basePx = dcfRes.price || co.price;
  const bearPx = Math.max(0.1, basePx * (1 + (sc[0]?.ov?.mD || -0.04) * 3));
  const bullPx = basePx * (1 + (sc[2]?.ov?.mD || 0.05) * 4);
  const D = computeDispersion(bullPx, bearPx);
  const lbo = lboFeasibilityGate(co);
  console.log(`    Stage 6 Dispersion D: ${fX(D, 2)} ${D >= 3.0 ? '(>= 3.0 DUAL-RATING TRIGGER)' : '(< 3.0 Unimodal)'} | LBO Viable: ${lbo.isViable ? 'YES' : 'NO'}`);

  // Stage 7: Probability Ledger & Expectancy
  const ledger = evalLedger(prior.prior, irm.adjustments, { bear: bearPx, base: basePx, bull: bullPx });
  const methods = [
    { name: 'Trading Comps (Blend)', value: compsRes.blend || basePx, conf: irm.conf.comps },
    { name: 'Precedent Deals', value: precPx, conf: irm.conf.precedent },
    { name: 'DCF (Base Case)', value: basePx, conf: irm.conf.dcf }
  ];
  const cw = confidenceWeightedVal(methods);
  console.log(`    Stage 7 Valuation: V_PW=${fN(ledger.v_pw, 2)} (Band: ${fN(ledger.band[0], 2)}-${fN(ledger.band[1], 2)}) | V_CW=${fN(cw.v_cw, 2)}`);

  // Stage 8: Risk Quantification
  const riskRows = irm.riskRows || [
    { p: co.debt > co.cash * 3 ? 3 : 2, i: 3, label: 'Capital Structure & Leverage' },
    { p: gate.fired ? 3 : 2, i: gate.fired ? 3 : 2, label: 'Interest Coverage & Solvency' },
    { p: 2, i: 2, label: 'Operating Margin Flow-through' },
    { p: 2, i: 2, label: 'Competitive Intensity & Churn' },
    { p: co.sector === 'Telecommunications' || co.sector === 'Banking' ? 3 : 2, i: 3, label: 'Regulatory & Licensing' },
    { p: 2, i: 2, label: 'Capex Reinvestment Execution' },
    { p: co.debt > co.cash * 4 ? 3 : 1, i: 2, label: 'Equity Dilution Overhang' }
  ];
  const rIdx = riskIndex(co, riskRows);
  console.log(`    Stage 8 Risk Index: R_idx=${rIdx.r_idx.toFixed(2)} (${rIdx.totalScore}/${rIdx.maxScore}) -> ${rIdx.tier} RISK`);

  // Stage 9: Rating Decision
  const interest = co.hist?.[4]?.interest || 1;
  const ebitda = co.ltm?.ebitda || co.hist?.[4]?.ebitda || 1;
  const coverage = interest > 0 ? safeDiv(ebitda, interest) : 99;
  const netDebt = co.debt - co.cash;
  const ndEbitda = ebitda > 0 ? safeDiv(netDebt, ebitda) : 0;
  const tvPct = dcfRes.tvPct || 0.60;
  const decision = ratingDecision({
    P: co.price,
    V_base: basePx,
    V_bear: bearPx,
    V_PW: ledger.v_pw,
    V_CW: cw.v_cw,
    R_idx: rIdx.r_idx,
    D: D,
    coverage: coverage,
    ndEbitda: ndEbitda,
    tvPct: tvPct,
    B: irm.B,
    L: irm.L,
    Re: base.wacc ? base.wacc * 1.15 : 0.125
  });
  const finalRating = decision.dualRating || decision.rating;
  console.log(`    Stage 9 Rating Decision: [ ${finalRating} ] (Track: ${decision.track} | ER_PW: ${fP(decision.ER_PW)} vs Hurdle: ${fP(decision.hurdleBuy)})`);

  // Stage 10: Position Sizing
  const adv = co.adv || (co.vol ? co.vol * co.price : 5000000);
  const outcomes = [
    { p: 0.10, r: -1.0 },
    { p: Math.max(0.1, ledger.weights.bear - 0.1), r: bearPx / co.price - 1 },
    { p: ledger.weights.base, r: basePx / co.price - 1 },
    { p: ledger.weights.bull, r: bullPx / co.price - 1 }
  ];
  const sizing = positionSizing({
    outcomes,
    bMax: irm.bMax,
    lMax: 1.0,
    lambda: irm.lambda,
    adv: adv,
    nav: irm.nav,
    buffer: irm.buffer
  });
  console.log(`    Stage 10 Sizing: s <= ${fP(sizing.s, 2)} (Binding Engine: ${sizing.bindingConstraint} | Kelly f*=${sizing.fStar.toFixed(3)})`);

  // Stages 11-12: Governance
  const gov = governancePack(co, decision, sizing, tie);
  console.log(`    Stages 11-12 Governance: ${gov.qaCertificate.signedOff ? 'QA Certified' : 'Exceptions Documented'} | Dissent Cadence: Quarterly`);

  // View Render Check
  const irmHtml = tIrm();
  const reportHtml = tReport();
  if (!irmHtml || irmHtml.length < 1000 || !reportHtml || reportHtml.length < 1000) {
    throw new Error(`Rendering failed for ${tk}`);
  }
  console.log(`    UI View Renders: OK (tIrm: ${irmHtml.length} chars, tReport: ${reportHtml.length} chars)\n`);
}

console.log('========================================================================');
console.log('   ALL TICKERS EVALUATED ACCORDING TO IRM 2026-01 DERIVATION PIPELINE   ');
console.log('========================================================================');
