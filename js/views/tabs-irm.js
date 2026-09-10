import { $, fN, fP, fM, fS, fX, safeDiv, clamp } from '../utils.js';
import { S, baseFor, scenFor, irmFor } from '../state.js';
import { byTicker } from '../data.js';
import { dcf, compsAnalysis } from '../engines.js';
import { precPrice } from './tabs-valuation.js';
import { panel, whyBtn } from './shell.js';
import {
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
} from '../irm.js';

function footballFieldSVG(co, bars, minP, maxP) {
  const W = 580, H = 190, padL = 145, padR = 25, padT = 20, padB = 25;
  const range = Math.max(0.01, maxP - minP);
  const X = v => Math.round(padL + ((v - minP) / range) * (W - padL - padR));
  const pxX = Math.max(padL, Math.min(W - padR, X(co.price)));

  const ticks = [0, 0.33, 0.66, 1.0].map(frac => {
    const v = minP + frac * (maxP - minP);
    const x = X(v);
    return `<line x1="${x}" y1="${padT}" x2="${x}" y2="${H - padB}" stroke="#212a36" stroke-width="1"/>
            <text x="${x}" y="${H - 8}" fill="#64748b" font-family="IBM Plex Mono" font-size="9" text-anchor="middle">${fN(v, 1)}</text>`;
  }).join('');

  const rowH = 22;
  const barSvg = bars.map((b, i) => {
    const y = padT + i * rowH + 2;
    const x1 = Math.max(padL, X(b.lo));
    const x2 = Math.min(W - padR, X(b.hi));
    const w = Math.max(x2 - x1, 4);
    const fill = b.color || '#2563eb';
    return `
      <g>
        <text x="10" y="${y + 11}" fill="#8494a5" font-family="IBM Plex Sans" font-size="10">${b.name}</text>
        <rect x="${x1}" y="${y}" width="${w}" height="14" rx="3" fill="${fill}" fill-opacity="0.85"/>
        <text x="${Math.max(padL, x1 - 4)}" y="${y + 11}" fill="#94a3b8" font-family="IBM Plex Mono" font-size="9" text-anchor="end">${fN(b.lo, 1)}</text>
        <text x="${Math.min(W - 4, x2 + 4)}" y="${y + 11}" fill="#cbd5e1" font-family="IBM Plex Mono" font-size="9" text-anchor="start">${fN(b.hi, 1)}</text>
      </g>`;
  }).join('');

  return `
    <div style="margin-top:14px">
      <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:4px">TRIANGULATION FOOTBALL FIELD (DISPERSION D = ${fX(bars[3]?.hi / Math.max(0.1, bars[3]?.lo), 1)})</div>
      <svg width="100%" height="${H}" viewBox="0 0 ${W} ${H}" style="display:block;background:var(--bg2);border:1px solid var(--border);border-radius:4px">
        ${ticks}
        ${barSvg}
        <line x1="${pxX}" y1="10" x2="${pxX}" y2="${H - padB}" stroke="#d9a441" stroke-width="1.5" stroke-dasharray="4 3"/>
        <text x="${Math.min(W - 45, pxX + 4)}" y="16" fill="#d9a441" font-family="IBM Plex Mono" font-size="10" font-weight="700">PX ${fN(co.price, 1)}</text>
      </svg>
    </div>`;
}

export function tIrm() {
  const co = byTicker(S.t);
  const base = baseFor(S.t);
  const irm = irmFor(S.t);

  // 1. Run core models
  const dcfRes = dcf(base);
  const compsRes = compsAnalysis(co, S.excl);
  const precPx = precPrice(co) || (co.price * 0.95);
  const peers = compsRes.peers || [];

  // Scenarios
  const sc = scenFor(S.t);
  const basePx = dcfRes.price || co.price;
  const bearPx = Math.max(0.1, basePx * (1 + (sc[0]?.ov?.mD || -0.04) * 3));
  const bullPx = basePx * (1 + (sc[2]?.ov?.mD || 0.05) * 4);
  const scenarioPrices = {
    bear: bearPx,
    base: basePx,
    bull: bullPx
  };

  // Stage 1: Tie-outs
  const tieOutsRes = tieOuts(co);

  // Stage 2: Sector routing
  const route = sectorRoute(co);

  // Stage 3: Industry prior
  const indPrior = industryPrior(co, peers);

  // Stage 4: Viability solve
  const viability = viabilitySolve({
    Q: irm.Q,
    X0: irm.X0,
    m: irm.m,
    C: irm.C,
    K: irm.K,
    T: irm.T
  });

  // Stage 5: Solvency gate
  const gateRes = solvencyGate(co, viability);

  // Stage 6: Triangulation & Dispersion
  const D = computeDispersion(bullPx, bearPx);
  const tvPct = dcfRes.tvShare || 0.60;
  const lboGate = lboFeasibilityGate(co);

  // Stage 7: Probability ledger & V_CW
  const ledgerRes = evalLedger(indPrior.prior, irm.adjustments, scenarioPrices);

  const methods = [
    { name: 'Trading Comps (Blend)', value: compsRes.blend || basePx, conf: irm.conf.comps },
    { name: 'Precedent Deals', value: precPx, conf: irm.conf.precedent },
    { name: 'DCF (Base Case)', value: basePx, conf: irm.conf.dcf }
  ];
  const cwRes = confidenceWeightedVal(methods);

  // Stage 8: Risk quantification
  const riskRows = [
    { p: co.debt > co.cash * 3 ? 3 : 2, i: 3, label: 'Capital Structure & Leverage' },
    { p: gateRes.fired ? 3 : 2, i: gateRes.fired ? 3 : 2, label: 'Interest Coverage & Solvency' },
    { p: 2, i: 2, label: 'Operating Margin Flow-through' },
    { p: 2, i: 2, label: 'Competitive Intensity & Churn' },
    { p: co.sector === 'Telecommunications' || co.sector === 'Banking' ? 3 : 2, i: 3, label: 'Regulatory & Licensing' },
    { p: 2, i: 2, label: 'Capex Reinvestment Execution' },
    { p: co.debt > co.cash * 4 ? 3 : 1, i: 2, label: 'Equity Dilution Overhang' }
  ];
  const rIndex = riskIndex(co, riskRows);

  // Stage 9: Rating Decision
  const interest = co.hist?.[4]?.interest || 1;
  const ebitda = co.ltm?.ebitda || co.hist?.[4]?.ebitda || 1;
  const coverage = interest > 0 ? safeDiv(ebitda, interest) : 99;
  const netDebt = co.debt - co.cash;
  const ndEbitda = ebitda > 0 ? safeDiv(netDebt, ebitda) : 0;

  const decision = ratingDecision({
    P: co.price,
    V_base: basePx,
    V_bear: bearPx,
    V_PW: ledgerRes.v_pw,
    V_CW: cwRes.v_cw,
    R_idx: rIndex.r_idx,
    D: D,
    coverage: coverage,
    ndEbitda: ndEbitda,
    tvPct: tvPct,
    B: irm.B,
    L: irm.L,
    Re: base.wacc ? base.wacc * 1.15 : 0.125
  });

  // Stage 10: Position Sizing
  const adv = co.adv || (co.vol ? co.vol * co.price : 5000000);
  const outcomes = [
    { p: 0.10, r: -1.0 }, // wipeout branch
    { p: Math.max(0.1, ledgerRes.weights.bear - 0.1), r: bearPx / co.price - 1 },
    { p: ledgerRes.weights.base, r: basePx / co.price - 1 },
    { p: ledgerRes.weights.bull, r: bullPx / co.price - 1 }
  ];
  const sizing = positionSizing({
    outcomes,
    bMax: irm.bMax,
    lMax: 1.0,
    lambda: irm.lambda,
    kappa: IRM.sizing.kappa,
    sigmaTarget: irm.sigmaTarget,
    beta: co.beta || 1.0,
    sigmaMarket: 0.20,
    adv: adv,
    nav: irm.nav,
    buffer: irm.buffer
  });

  // Stages 11-12: Governance pack
  const gov = governancePack(co, decision, sizing, tieOutsRes);

  const displayRating = decision.dualRating || decision.rating;
  const recBadgeClass = displayRating.includes('SPEC') ? 'rec-spec'
    : displayRating.includes('BUY') ? 'rec-buy'
    : displayRating.includes('SELL') ? 'rec-sell' : 'rec-hold';

  return `<div id="printable">
    <!-- Top Headline Banner -->
    <div class="panel" style="margin-bottom:16px;background:linear-gradient(180deg, #161b22 0%, #0d1117 100%);border-color:var(--border2)">
      <div class="bd" style="padding:16px 20px">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:16px">
          <div>
            <div style="font-size:11px;font-family:var(--mono);color:var(--amber);letter-spacing:1px;font-weight:600">
              IRM 2026-01 · INSTITUTIONAL VALUATION & RATING PIPELINE
            </div>
            <div style="font-size:20px;font-weight:700;margin-top:4px">
              ${co.name} <span class="tk mono faint" style="font-size:14px">(${co.ticker} · ${co.cur})</span>
            </div>
            <div style="font-size:11px;color:var(--dim);margin-top:2px">
              Mandate-Segmented · Risk-Gated · Kelly-Sized Decision Pipeline
            </div>
          </div>
          <div style="text-align:right">
            <div class="faint" style="font-size:10px;margin-bottom:4px">INSTITUTIONAL RATING</div>
            <span class="rec ${recBadgeClass}" style="font-size:18px;padding:6px 16px">${displayRating}</span>
          </div>
        </div>

        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:12px;margin-top:16px;padding-top:14px;border-top:1px solid var(--border)">
          <div><span class="faint" style="font-size:10px">CURRENT PRICE</span><div class="mono" style="font-size:15px;font-weight:600">${fN(co.price, 2)}</div></div>
          <div><span class="faint" style="font-size:10px">PROB-WEIGHTED (V_PW)</span><div class="mono amber" style="font-size:15px;font-weight:600">${fN(ledgerRes.v_pw, 2)}</div></div>
          <div><span class="faint" style="font-size:10px">CONF-WEIGHTED (V_CW)</span><div class="mono" style="font-size:15px;font-weight:600">${cwRes.v_cw ? fN(cwRes.v_cw, 2) : 'N/A'}</div></div>
          <div><span class="faint" style="font-size:10px">EXPECTED RETURN (ER_PW)</span><div class="mono ${decision.ER_PW >= 0 ? 'pos' : 'neg'}" style="font-size:15px;font-weight:600">${fP(decision.ER_PW)}</div></div>
          <div><span class="faint" style="font-size:10px">COMPOSITE RISK (R_idx)</span><div class="mono" style="font-size:15px;font-weight:600">${rIndex.r_idx.toFixed(2)} <span class="badge ${rIndex.tier === 'VERY HIGH' ? 'b-demo' : 'b-live'}" style="font-size:9px">${rIndex.tier}</span></div></div>
          <div><span class="faint" style="font-size:10px">MAX POSITION SIZE (s)</span><div class="mono amber" style="font-size:15px;font-weight:600">≤ ${fP(sizing.s, 2)}</div></div>
        </div>
      </div>
    </div>

    <!-- STAGE 0: Pre-Registration Sheet -->
    ${panel('STAGE 0 — PRE-REGISTRATION SHEET (§5) ' + whyBtn('irmPreReg', {}, 'Pre-Registration Sheet'), `
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <div>
          <table class="dt">
            <tr><th>Pre-Registered Rule</th><th>Fixed Specification</th></tr>
            <tr><td>Rating Taxonomy</td><td class="amber">${IRM.taxonomy.join(', ')}</td></tr>
            <tr><td>Buy Bands vs Re</td><td class="mono">BUY ≥ 1.25×Re (${fP(decision.hurdleBuy)}) · STRONG BUY ≥ 2.0×Re</td></tr>
            <tr><td>Hold / Sell Bands</td><td class="mono">HOLD within ±10% · REDUCE ≤ −10% · SELL ≤ −25%</td></tr>
            <tr><td>Cromwell Floor Rule</td><td class="mono">p_i ≥ ${fP(IRM.cromwellFloor, 0)} (strictly prohibited: 0% or 100%)</td></tr>
          </table>
        </div>
        <div>
          <table class="dt">
            <tr><th>Risk & Sizing Parameters</th><th>Pre-Registered Thresholds</th></tr>
            <tr><td>Speculative Trigger Set T</td><td class="mono">R_idx ≥ 0.60 ∨ D ≥ 3.0 ∨ Cov &lt; 1.0x ∨ ND/EBITDA &gt; 6x ∨ TV &gt; 65%</td></tr>
            <tr><td>Solvency Gate Thresholds</td><td class="mono">Cov &lt; 1.5x ∨ ND/EBITDA &gt; 5x ∨ FCF &lt; 0 ∨ Negative Equity</td></tr>
            <tr><td>Kelly Multipliers (λ)</td><td class="mono">λ = 1/20 (uncertain tail) to 1/10 (special situations)</td></tr>
            <tr><td>Safety Haircut Buffer</td><td class="mono">${fP(IRM.sizing.buffer, 0)} haircut applied to minimum sizing engine</td></tr>
          </table>
        </div>
      </div>
      <div class="note">Axiom A5 (Pre-Registration): Decision rules, thresholds, and sizing equations are frozen prior to company evaluation to eliminate narrative-fitting.</div>
    `)}

    <!-- STAGE 1: Data Foundation & Tie-Out QA -->
    <div style="margin-top:16px">
      ${panel(`STAGE 1 — DATA FOUNDATION & TIE-OUT QA (§6) <span class="badge ${tieOutsRes.passed ? 'b-live' : 'b-demo'}">${tieOutsRes.passed ? '✓ TIE-OUTS VERIFIED' : '⚠ EXCEPTIONS DETECTED'}</span> ` + whyBtn('irmTieOuts', {}, 'Tie-Out QA'), `
        <table class="dt">
          <tr><th>ID</th><th>Audit Check (§6.2)</th><th>Reconciliation Details</th><th>Result</th></tr>
          ${tieOutsRes.checks.map(c => `<tr>
            <td class="mono amber"><b>${c.id}</b></td>
            <td>${c.label}</td>
            <td style="text-align:left;font-family:var(--sans);font-size:11px">${c.detail}</td>
            <td><span class="st st-${c.status === 'PASS' ? 'pass' : 'err'}">${c.status}</span></td>
          </tr>`).join('')}
        </table>
        ${tieOutsRes.exceptions.length ? `
          <div class="note r" style="margin-top:10px">
            <b>Open Exceptions Log (§6.3):</b><br>
            ${tieOutsRes.exceptions.map(e => `• ${e}`).join('<br>')}
            <br><i>Per §6.3 & Part D governance: open exceptions discount DCF confidence weight to Low in Stage 7 and are logged for Investment Committee QA review.</i>
          </div>
        ` : `<div class="note g" style="margin-top:10px">Clean dataset: all mandatory balance sheet, share count, and enterprise value tie-outs verified. Zero open exceptions.</div>`}
      `)}
    </div>

    <!-- STAGE 2 & 3: Sector Routing & Qualitative Prior -->
    <div class="grid2" style="margin-top:16px">
      ${panel('STAGE 2 — SECTOR ROUTING (§7) ' + whyBtn('irmRouting', {}, 'Sector Routing Tree'), `
        <table class="dt">
          <tr><td>Company Sector</td><td class="amber">${co.sector || 'General'}</td></tr>
          <tr><td>Assigned Track</td><td><b>${route.title}</b></td></tr>
          <tr><td>Solvency Metric</td><td class="mono">${route.solvencyGateMetric}</td></tr>
          <tr><td>Primary Methods</td><td class="faint">${route.primaryMethods.join(' · ')}</td></tr>
        </table>
        <div class="note">${route.why}</div>
      `)}

      ${panel('STAGE 3 — QUALITATIVE PRIOR (§8) ' + whyBtn('irmPrior', {}, 'Industry Structure Prior'), `
        <table class="dt">
          <tr><th>Industry Evidence Row</th><th>Bear</th><th>Base</th><th>Bull</th></tr>
          <tr class="${indPrior.row === 0 ? 'hl' : ''}"><td>Concentrated + demonstrated pricing</td><td class="mono">20%</td><td class="mono">55%</td><td class="mono">25%</td></tr>
          <tr class="${indPrior.row === 1 ? 'hl' : ''}"><td>Concentrated, pricing unproven</td><td class="mono">30%</td><td class="mono">50%</td><td class="mono">20%</td></tr>
          <tr class="${indPrior.row === 2 ? 'hl' : ''}"><td>Fragmented / price war ongoing</td><td class="mono">45%</td><td class="mono">40%</td><td class="mono">15%</td></tr>
        </table>
        <div class="note"><b>Active Prior:</b> ${indPrior.rowLabel} (${fP(indPrior.prior.bear, 0)} / ${fP(indPrior.prior.base, 0)} / ${fP(indPrior.prior.bull, 0)}). Seeds the probability ledger in Stage 7.</div>
      `)}
    </div>

    <!-- STAGE 4: Driver Model & Viability Solve -->
    <div style="margin-top:16px">
      ${panel('STAGE 4 — DRIVER MODEL & VIABILITY SOLVE (THEOREM 2, §9) ' + whyBtn('irmViability', {}, 'Viability Solve'), `
        <div class="grid2">
          <div>
            <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:8px">DRIVER DECOMPOSITION (EDITABLE)</div>
            <div class="inrow"><label>${irm.qLabel || 'Quantity Driver (Q)'}</label><input type="number" step="any" value="${fN(irm.Q, 1).replace(/,/g, '')}" data-irm="Q"><span class="u">${irm.qUnits}</span></div>
            <div class="inrow"><label>${irm.xLabel || 'Price/Mix Driver (X0)'}</label><input type="number" step="any" value="${fN(irm.X0, 1).replace(/,/g, '')}" data-irm="X0"><span class="u">${irm.xUnits}</span></div>
            <div class="inrow"><label>Flow-through Margin (m)</label><input type="number" step="1" value="${(irm.m * 100).toFixed(1)}" data-irm="m"><span class="u">%</span></div>
            <div class="inrow"><label>Fixed Cash Obligations (C)</label><input type="number" step="any" value="${fN(irm.C, 1).replace(/,/g, '')}" data-irm="C"><span class="u">${co.cur}</span></div>
            <div class="inrow"><label>Maintenance Reinvestment (K)</label><input type="number" step="any" value="${fN(irm.K, 1).replace(/,/g, '')}" data-irm="K"><span class="u">${co.cur}</span></div>
          </div>
          <div>
            <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:8px">THEOREM 2 SOLVE & ROUTING DIAGNOSTICS</div>
            <table class="dt">
              <tr><td>Coverage Breakeven Price (X*_cov)</td><td class="mono amber"><b>${fN(viability.X_cov, 2)}</b></td><td class="faint">${fP(viability.gamma_cov)} distance</td></tr>
              <tr><td>Free Cash Flow Breakeven (X*_FCF)</td><td class="mono amber"><b>${fN(viability.X_fcf, 2)}</b></td><td class="faint">${fP(viability.gamma_fcf)} distance</td></tr>
              <tr><td>Required CAGR over ${irm.T}y (g*_FCF)</td><td class="mono">${viability.g_fcf != null ? fP(viability.g_fcf) : 'N/A'}</td><td class="faint">compounded</td></tr>
              <tr><td>Viability Status Classification</td><td colspan="2"><span class="badge ${viability.status === 'VIABLE' ? 'b-live' : 'b-demo'}">${viability.status}</span></td></tr>
            </table>
            <div class="note ${viability.gamma_fcf > 0.4 ? 'r' : 'b'}">${viability.routingNote}</div>
          </div>
        </div>
      `)}
    </div>

    <!-- STAGE 5: Solvency Gate & Distress Routing -->
    <div style="margin-top:16px">
      ${panel(`STAGE 5 — SOLVENCY GATE & DISTRESS ROUTING (LEMMA 1, §10) <span class="badge ${gateRes.fired ? 'b-demo' : 'b-live'}">${gateRes.fired ? 'OVERLAY ACTIVE · SPECIAL SITUATIONS' : 'CLEARED · STANDARD TRACK'}</span> ` + whyBtn('irmSolvency', {}, 'Solvency Gate'), `
        <table class="dt">
          <tr><th>Trigger ID</th><th>Condition (§10.2)</th><th>Threshold</th><th>Current Model Value</th><th>Status</th></tr>
          ${gateRes.flags.map(f => `<tr>
            <td class="mono amber">${f.id}</td>
            <td>${f.name}</td>
            <td class="mono faint">${f.threshold}</td>
            <td class="mono">${f.val}</td>
            <td><span class="st st-${f.fired ? 'err' : 'pass'}">${f.fired ? 'FIRED' : 'CLEAR'}</span></td>
          </tr>`).join('')}
        </table>
        <div class="note ${gateRes.fired ? 'r' : 'g'}">${gateRes.why}</div>
      `)}
    </div>

    <!-- STAGE 6: Valuation Triangulation & Dispersion -->
    <div style="margin-top:16px">
      ${panel('STAGE 6 — VALUATION TRIANGULATION & DISPERSION (§11) ' + whyBtn('irmTriangulation', {}, 'Valuation Triangulation'), `
        <div class="grid2">
          <div>
            <table class="dt">
              <tr><th>Methodology</th><th>Implied Price</th><th>Spread to Market</th></tr>
              <tr><td>Trading Comps (Peer Blend)</td><td class="mono">${compsRes.blend ? fN(compsRes.blend, 2) : 'N/A'}</td><td class="mono">${compsRes.blend ? fP(compsRes.blend / co.price - 1) : '—'}</td></tr>
              <tr><td>Precedent Transactions</td><td class="mono">${fN(precPx, 2)}</td><td class="mono">${fP(precPx / co.price - 1)}</td></tr>
              <tr><td>DCF — Gordon Growth</td><td class="mono">${fN(dcfRes.price, 2)}</td><td class="mono">${fP(dcfRes.price / co.price - 1)}</td></tr>
              <tr><td>Scenario — Bear Case</td><td class="mono">${fN(bearPx, 2)}</td><td class="mono">${fP(bearPx / co.price - 1)}</td></tr>
              <tr><td>Scenario — Bull Case</td><td class="mono">${fN(bullPx, 2)}</td><td class="mono">${fP(bullPx / co.price - 1)}</td></tr>
            </table>
          </div>
          <div>
            <table class="dt">
              <tr><th>Triangulation Metric</th><th>Value</th><th>Trigger T Condition</th></tr>
              <tr><td>Valuation Dispersion (D = V_bull / V_bear)</td><td class="mono amber"><b>${fX(D, 2)}</b></td><td>${D >= 3.0 ? '<span class="st st-err">D ≥ 3.0 FIRED</span>' : '<span class="st st-pass">&lt; 3.0 PASS</span>'}</td></tr>
              <tr><td>Terminal Value % of Enterprise Value</td><td class="mono">${fP(tvPct)}</td><td>${tvPct > 0.65 ? '<span class="st st-err">&gt; 65% FIRED</span>' : '<span class="st st-pass">≤ 65% PASS</span>'}</td></tr>
              <tr><td>LBO Feasibility Gate (§11.5)</td><td>${lboGate.isViable ? '<span class="st st-pass">LBO VIABLE</span>' : '<span class="st st-warn">LBO INFEASIBLE</span>'}</td><td class="faint">${fM(lboGate.leverageDeficit, co.cur)} deficit</td></tr>
            </table>
            <div class="note">${lboGate.why}</div>
          </div>
        </div>
        ${(() => {
          const ffBars = [
            { name: 'Trading Comps Blend', lo: (compsRes.blend || basePx) * 0.90, hi: (compsRes.blend || basePx) * 1.10, color: '#2563eb' },
            { name: 'Precedent Deals', lo: precPx * 0.85, hi: precPx * 1.15, color: '#3b82f6' },
            { name: 'DCF (Gordon / Exit)', lo: dcfRes.price * 0.90, hi: dcfRes.price * 1.10, color: '#0ea5e9' },
            { name: 'Scenarios (Bear–Bull)', lo: bearPx, hi: bullPx, color: '#6366f1' },
            { name: 'Probability-Weighted', lo: ledgerRes.band[0], hi: ledgerRes.band[1], color: '#d97706' },
            { name: 'Confidence-Weighted', lo: (cwRes.v_cw || basePx) * 0.95, hi: (cwRes.v_cw || basePx) * 1.05, color: '#10b981' }
          ];
          const allFFVals = [co.price, ...ffBars.flatMap(b => [b.lo, b.hi])].filter(v => v != null && isFinite(v) && v > 0);
          const minFF = Math.min(...allFFVals) * 0.85;
          const maxFF = Math.max(...allFFVals) * 1.15;
          return footballFieldSVG(co, ffBars, minFF, maxFF);
        })()}
      `)}
    </div>

    <!-- STAGE 7: Probability Ledger & Confidence-Weighted Value -->
    <div style="margin-top:16px">
      ${panel('STAGE 7 — PROBABILITY LEDGER & EXPECTANCY (§12) ' + whyBtn('irmLedger', {}, 'Probability Ledger'), `
        <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:8px">EVIDENCE-LINKED ADJUSTMENT LEDGER (EDITABLE)</div>
        <table class="dt">
          <tr><th>Evidence Adjustment Line</th><th>Bear Δ</th><th>Base Δ</th><th>Bull Δ</th><th>Audit Trail</th></tr>
          <tr class="hl"><td>Qualitative Prior (${indPrior.rowLabel})</td><td class="mono">${fP(indPrior.prior.bear, 0)}</td><td class="mono">${fP(indPrior.prior.base, 0)}</td><td class="mono">${fP(indPrior.prior.bull, 0)}</td><td class="faint">Stage 3 Anchor</td></tr>
          ${irm.adjustments.map((a, idx) => `<tr>
            <td>${a.name}</td>
            <td><input type="number" step="1" value="${a.bear}" style="width:60px;text-align:right" data-irm="adj_bear_${idx}">%</td>
            <td><input type="number" step="1" value="${a.base}" style="width:60px;text-align:right" data-irm="adj_base_${idx}">%</td>
            <td><input type="number" step="1" value="${a.bull}" style="width:60px;text-align:right" data-irm="adj_bull_${idx}">%</td>
            <td class="faint">Risk Register Link</td>
          </tr>`).join('')}
          <tr class="statsrow">
            <td><b>Final Scenario Weights (Cromwell-Guarded)</b></td>
            <td class="mono amber"><b>${fP(ledgerRes.weights.bear, 1)}</b></td>
            <td class="mono amber"><b>${fP(ledgerRes.weights.base, 1)}</b></td>
            <td class="mono amber"><b>${fP(ledgerRes.weights.bull, 1)}</b></td>
            <td><span class="st ${ledgerRes.sumValid ? 'st-pass' : 'st-err'}">${ledgerRes.sumValid ? '100% BALANCED' : 'ERROR: SUM ≠ 100%'}</span></td>
          </tr>
        </table>

        ${ledgerRes.cromwellWarning ? `<div class="note r">${ledgerRes.cromwellWarning}</div>` : ''}

        <div class="grid2" style="margin-top:14px">
          <div>
            <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:4px">PROBABILITY-WEIGHTED VALUE (V_PW)</div>
            <div class="mono amber" style="font-size:20px;font-weight:700">${fN(ledgerRes.v_pw, 2)}</div>
            <div class="faint" style="font-size:11px;margin-top:2px">Sensitivity Band (±10pt shifts): <b>${fN(ledgerRes.band[0], 2)} – ${fN(ledgerRes.band[1], 2)}</b></div>
            <div class="note">${ledgerRes.why}</div>
          </div>
          <div>
            <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:4px">CONFIDENCE-WEIGHTED VALUE (V_CW) — CONSERVATIVE AGGREGATE</div>
            <div class="mono" style="font-size:20px;font-weight:700">${cwRes.v_cw ? fN(cwRes.v_cw, 2) : 'N/A'}</div>
            <div class="faint" style="font-size:11px;margin-top:2px">Conservative anchor for risk-constrained mandates (excludes V_PW to prevent double-counting).</div>
            <div style="margin-top:8px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
              <span class="faint" style="font-size:10px">CONFIDENCE:</span>
              <label style="font-size:10px">Comps <select data-irm="conf_comps" style="padding:1px 3px;font-size:10px">
                <option value="HIGH" ${irm.conf.comps==='HIGH'?'selected':''}>High</option>
                <option value="MEDIUM" ${irm.conf.comps==='MEDIUM'?'selected':''}>Med</option>
                <option value="LOW" ${irm.conf.comps==='LOW'?'selected':''}>Low</option>
              </select></label>
              <label style="font-size:10px">Precedents <select data-irm="conf_precedent" style="padding:1px 3px;font-size:10px">
                <option value="HIGH" ${irm.conf.precedent==='HIGH'?'selected':''}>High</option>
                <option value="MEDIUM" ${irm.conf.precedent==='MEDIUM'?'selected':''}>Med</option>
                <option value="LOW" ${irm.conf.precedent==='LOW'?'selected':''}>Low</option>
              </select></label>
              <label style="font-size:10px">DCF <select data-irm="conf_dcf" style="padding:1px 3px;font-size:10px">
                <option value="HIGH" ${irm.conf.dcf==='HIGH'?'selected':''}>High</option>
                <option value="MEDIUM" ${irm.conf.dcf==='MEDIUM'?'selected':''}>Med</option>
                <option value="LOW" ${irm.conf.dcf==='LOW'?'selected':''}>Low</option>
              </select></label>
            </div>
            <div class="note" style="margin-top:6px">${cwRes.why}</div>
          </div>
        </div>
      `)}
    </div>

    <!-- STAGE 8: Risk Quantification -->
    <div style="margin-top:16px">
      ${panel('STAGE 8 — RISK QUANTIFICATION & COMPOSITE INDEX (§13) ' + whyBtn('irmRisk', {}, 'Risk Index'), `
        <div class="grid2">
          <div>
            <table class="dt">
              <tr><th>Risk Item</th><th>Probability (1–3)</th><th>Impact (1–3)</th><th>Score (P×I)</th></tr>
              ${riskRows.map((r, idx) => `<tr>
                <td>${r.label}</td>
                <td>
                  <select data-irm="risk_p_${idx}" style="padding:1px 4px;font-family:var(--mono);font-size:11px">
                    <option value="1" ${r.p===1?'selected':''}>1 (Low)</option>
                    <option value="2" ${r.p===2?'selected':''}>2 (Med)</option>
                    <option value="3" ${r.p===3?'selected':''}>3 (High)</option>
                  </select>
                </td>
                <td>
                  <select data-irm="risk_i_${idx}" style="padding:1px 4px;font-family:var(--mono);font-size:11px">
                    <option value="1" ${r.i===1?'selected':''}>1 (Low)</option>
                    <option value="2" ${r.i===2?'selected':''}>2 (Med)</option>
                    <option value="3" ${r.i===3?'selected':''}>3 (High)</option>
                  </select>
                </td>
                <td class="mono amber"><b>${r.p * r.i}</b></td>
              </tr>`).join('')}
              <tr class="statsrow">
                <td colspan="3"><b>Total Risk Points / Max (${9 * riskRows.length})</b></td>
                <td class="mono amber"><b>${rIndex.totalScore} / ${rIndex.maxScore}</b></td>
              </tr>
            </table>
          </div>
          <div>
            <div style="padding:16px;background:var(--bg2);border:1px solid var(--border);border-radius:4px;text-align:center">
              <div class="faint" style="font-size:11px">COMPOSITE RISK INDEX (R_idx)</div>
              <div class="mono" style="font-size:28px;font-weight:700;color:var(--amber);margin:6px 0">${rIndex.r_idx.toFixed(2)}</div>
              <div><span class="badge ${rIndex.tier === 'VERY HIGH' ? 'b-demo' : 'b-live'}" style="font-size:12px;padding:4px 12px">${rIndex.tier} RISK TIER</span></div>
              <div class="faint" style="font-size:11px;margin-top:10px">Bands: &lt; 0.30 Low · 0.30–0.45 Moderate · 0.45–0.60 High · ≥ 0.60 Very High</div>
            </div>
            <div class="note">${rIndex.why}</div>
          </div>
        </div>
      `)}
    </div>

    <!-- STAGE 9: Rating Decision Function -->
    <div style="margin-top:16px">
      ${panel('STAGE 9 — RATING DECISION FUNCTION (THEOREM 3, §14) ' + whyBtn('irmDecision', {}, 'Decision Function'), `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:12px 16px;background:var(--bg2);border-radius:4px;border:1px solid var(--border)">
          <div>
            <div class="faint" style="font-size:10px">DERIVED INSTITUTIONAL RATING</div>
            <div style="margin-top:4px"><span class="rec ${recBadgeClass}">${displayRating}</span></div>
          </div>
          <div>
            <div class="faint" style="font-size:10px">ACTIVE PIPELINE TRACK</div>
            <div class="mono amber" style="font-size:14px;font-weight:700;margin-top:4px">${decision.track}</div>
          </div>
          <div>
            <div class="faint" style="font-size:10px">HURDLE RETURN (1.25×Re)</div>
            <div class="mono" style="font-size:14px;font-weight:700;margin-top:4px">${fP(decision.hurdleBuy)}</div>
          </div>
          <div>
            <div class="faint" style="font-size:10px">EXPECTED RETURN (ER_PW)</div>
            <div class="mono ${decision.ER_PW >= decision.hurdleBuy ? 'pos' : 'neg'}" style="font-size:14px;font-weight:700;margin-top:4px">${fP(decision.ER_PW)}</div>
          </div>
        </div>

        <div style="margin-top:14px">
          <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:6px">SPECULATIVE TRIGGER SET T EVALUATION</div>
          <table class="dt">
            <tr><th>Trigger Arm</th><th>Threshold</th><th>Current Value</th><th>Trigger Fired?</th></tr>
            ${decision.triggerArms.map(t => `<tr>
              <td>${t.arm}</td>
              <td class="mono faint">${t.threshold}</td>
              <td class="mono">${t.value}</td>
              <td><span class="st st-${t.fired ? 'err' : 'pass'}">${t.fired ? 'ARM FIRED' : 'CLEAR'}</span></td>
            </tr>`).join('')}
          </table>
        </div>

        <div style="margin-top:12px;display:flex;gap:20px;flex-wrap:wrap;align-items:center;background:var(--bg2);padding:10px 14px;border-radius:4px;border:1px solid var(--border)">
          <span style="font-size:11px;font-weight:600;color:var(--faint)">DISCRETIONARY STRUCTURAL OVERLAYS (§13.3 & §14.2):</span>
          <label style="font-size:11px;cursor:pointer;display:flex;align-items:center;gap:6px">
            <input type="checkbox" data-irm="flag_B" ${irm.B ? 'checked' : ''}>
            <span><b>Binary Regulatory / Legal Event (Arm B)</b></span>
          </label>
          <label style="font-size:11px;cursor:pointer;display:flex;align-items:center;gap:6px">
            <input type="checkbox" data-irm="flag_L" ${irm.L ? 'checked' : ''}>
            <span><b>Liquidity Distress / Exit Cap Failure (Arm L)</b></span>
          </label>
        </div>

        <div class="grid2" style="margin-top:14px">
          <div>
            <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:6px">PRICE-DYNAMICS RE-RATING MAP (§14.3)</div>
            <table class="dt">
              <tr><th>Action</th><th>Condition</th><th>Target Px</th></tr>
              <tr><td class="pos">UPGRADE</td><td>${decision.reratingMap.upgrade.condition}</td><td class="mono">${fN(decision.reratingMap.upgrade.priceThreshold, 2)}</td></tr>
              <tr><td class="neg">DOWNGRADE</td><td>${decision.reratingMap.downgrade.condition}</td><td class="mono">${fN(decision.reratingMap.downgrade.priceThreshold, 2)}</td></tr>
            </table>
          </div>
          <div>
            <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:6px">MANDATE DUAL-RATING RATIONALE</div>
            <div class="note ${decision.T ? 'b' : 'g'}">${decision.rationale}</div>
          </div>
        </div>
      `)}
    </div>

    <!-- STAGE 10: Position Sizing -->
    <div style="margin-top:16px">
      ${panel('STAGE 10 — POSITION SIZING DERIVATION (THEOREM 4, §15) ' + whyBtn('irmSizing', {}, 'Kelly Sizing'), `
        <div class="grid2">
          <div>
            <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:8px">PORTFOLIO ASSUMPTIONS (EDITABLE)</div>
            <div class="inrow"><label>Loss Budget (B_max)</label><input type="number" step="0.1" value="${(irm.bMax * 100).toFixed(1)}" data-irm="bMax"><span class="u">%</span></div>
            <div class="inrow"><label>Target Portfolio Vol (σ_target)</label><input type="number" step="1" value="${(irm.sigmaTarget * 100).toFixed(0)}" data-irm="sigmaTarget"><span class="u">%</span></div>
            <div class="inrow"><label>Portfolio NAV Notional</label><input type="number" step="any" value="${fN(irm.nav, 0).replace(/,/g, '')}" data-irm="nav"><span class="u">${co.cur}</span></div>
            <div class="inrow"><label>Safety Buffer Haircut</label><input type="number" step="1" value="${(irm.buffer * 100).toFixed(0)}" data-irm="buffer"><span class="u">%</span></div>
            <div class="inrow"><label>Kelly Multiplier (λ)</label><input type="number" step="0.01" value="${irm.lambda.toFixed(2)}" data-irm="lambda"><span class="u">frac</span></div>
          </div>
          <div>
            <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:8px">FOUR-ENGINE CONVERGENCE (§15.2)</div>
            <table class="dt">
              <tr><th>Sizing Engine</th><th>Formula</th><th>Raw Constraint</th><th>Output</th></tr>
              ${sizing.engines.map(e => `<tr class="${e.name === sizing.bindingConstraint ? 'hl' : ''}">
                <td>${e.name}</td>
                <td class="mono faint">${e.formula}</td>
                <td class="faint">${e.detail}</td>
                <td class="mono amber"><b>${fP(e.val, 2)}</b></td>
              </tr>`).join('')}
              <tr class="statsrow">
                <td colspan="3"><b>Buffered Position Cap: (1 − ${fP(sizing.buffer, 0)}) × min(s₁..s₄)</b></td>
                <td class="mono amber" style="font-size:14px"><b>≤ ${fP(sizing.s, 2)}</b></td>
              </tr>
            </table>
            <div class="note b"><b>Binding Constraint:</b> ${sizing.bindingConstraint}. Sizing derived from mathematical convergence of independent risk, Kelly, volatility, and liquidity engines.</div>
          </div>
        </div>
      `)}
    </div>

    <!-- STAGES 11 & 12: Investor Segmentation & QA Certificate -->
    <div style="margin-top:16px">
      ${panel('STAGES 11 & 12 — INVESTOR SEGMENTATION & GOVERNANCE (§16) ' + whyBtn('irmSegmentation', {}, 'Investor Segmentation'), `
        <div style="font-size:11px;font-weight:600;color:var(--faint);margin-bottom:8px">MANDATE-SEGMENTED DECISION MATRIX (§16.2)</div>
        <table class="dt">
          <tr><th>Investor Mandate Archetype</th><th>Constraint Test (§16.2)</th><th>Prescribed Mandate Action</th><th>Institutional Rationale</th></tr>
          ${gov.segmentation.map(s => `<tr>
            <td><b>${s.archetype}</b></td>
            <td class="mono faint">${s.constraint}</td>
            <td class="mono amber"><b>${s.action}</b></td>
            <td style="text-align:left;font-family:var(--sans);font-size:11px">${s.rationale}</td>
          </tr>`).join('')}
        </table>

        <div style="margin-top:16px;padding:12px;background:var(--bg2);border:1px solid var(--border);border-radius:4px">
          <div style="display:flex;justify-content:space-between;align-items:center">
            <span style="font-size:12px;font-weight:600;color:var(--amber)">QA SIGN-OFF & IC DOCUMENTATION CERTIFICATE (§16.3)</span>
            <span class="st ${gov.qaCertificate.signedOff ? 'st-pass' : 'st-err'}">${gov.qaCertificate.signedOff ? '✓ QA SIGN-OFF CERTIFIED' : 'OPEN EXCEPTIONS'}</span>
          </div>
          <div class="faint" style="font-size:11px;margin-top:6px;line-height:1.6">
            Methodology: <b>${gov.qaCertificate.version}</b> · Analyst/IC Separation Verified · Probability Ledger Documented · ${gov.qaCertificate.reproducibleAssertion}
          </div>
        </div>
      `)}
    </div>
  </div>`;
}
