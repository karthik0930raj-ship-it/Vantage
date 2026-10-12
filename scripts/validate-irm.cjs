#!/usr/bin/env node
/* IRM validation — Exploratory diagnostics on live real-company data.
   Runs the full IRM decision pipeline (risk index, dispersion, solvency gate,
   rating decision) on every fetchable ticker and tests whether the framework's
   scores correlate with INDEPENDENT risk proxies (leverage, earnings volatility,
   beta). This is not outcome backtesting — that requires point-in-time
   financials which no free source provides; the report says so explicitly.
   Output: reports/IRM-VALIDATION.md
   Run: node scripts/validate-irm.cjs */
const fs = require('fs'), path = require('path');
const {diagnosticInputs}=require('../lib/diagnostic-inputs.cjs');
const root = path.join(__dirname, '..');
const env = {}; for (const line of fs.readFileSync(path.join(root, '.env'), 'utf8').split('\n')) { const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*)\s*$/); if (m) env[m[1]] = m[2].trim(); }
const FMP = process.env.FMP_API_KEY || env.FMP_API_KEY || '';
if (!FMP) { console.error('FMP_API_KEY required — validation must run on real data.'); process.exit(1); }
const fmp = (ep, tk) => fetch(`https://financialmodelingprep.com/stable/${ep}?symbol=${tk}&limit=5&apikey=${FMP}`).then(r => r.ok ? r.json() : null).catch(() => null);
(async () => {
  await import('../tests/browser-stub.js'); // DOM shim so the pure engine modules load in node
  const { riskIndex, solvencyGate, ratingDecision, computeDispersion, evalLedger } = await import('../js/irm.js');
  const { capm, dcf, dcfDefaults, riskFree, scenarios, runScen } = await import('../js/engines.js');
  const { spearman } = await import('../js/diligence.js');
  const TICKERS = ['MSFT', 'AAPL', 'NVDA', 'GOOGL', 'META', 'INTC', 'AMD'];
  const rows = [],exclusions=[];
  for (const tk of TICKERS) {
    try {
      const is = await fmp('income-statement', tk), bs = await fmp('balance-sheet-statement', tk), cf = await fmp('cash-flow-statement', tk);
      const prof = await fetch(`https://financialmodelingprep.com/stable/profile?symbol=${tk}&apikey=${FMP}`).then(r => r.json()).then(p => Array.isArray(p) ? p[0] : p).catch(() => null);
      if (!is?.[4] || !bs?.[0] || !prof?.price) throw new Error('Insufficient source data');
      const {hist,cur,divYield}=diagnosticInputs(is,bs[0],cf,prof);
      const co = { ticker: tk, name: tk, sector: prof.sector||'Unclassified', cur, prov: 'LIVE', price: prof.price, shares: prof.marketCap && prof.price ? prof.marketCap / prof.price : null, sharesDil: prof.marketCap && prof.price ? prof.marketCap / prof.price : null, beta: prof.beta ?? null, divYield, debt: bs[0].totalDebt, cash: bs[0].cashAndCashEquivalents, tax: is[0].incomeBeforeTax>0?+(is[0].incomeTaxExpense / is[0].incomeBeforeTax).toFixed(4):null, daPct: 0.05, capexPct: 0.06, hist, ltm: { basis: 'FY', asOf: is[0].date, revenue: is[0].revenue, ebitda: is[0].ebitda, netIncome: is[0].netIncome } };
      const rf = riskFree(cur), mktCap = co.price * co.shares;
      const disc = capm({ rf: rf.rf, beta: co.beta, erp: rf.erp, preTaxDebt: 0.055, tax: co.tax, mktCap, debt: co.debt, debtMarket: null, sizePremium: 0, betaProv: 'REPORTED · provider' });
      const base = dcfDefaults(co); base.rf = rf.rf; base.erp = rf.erp; base.preTaxDebt = 0.055;
      base.wacc = disc.wacc; base.midYear = false;
      const d = dcf(base); if (d.error) throw new Error(`DCF: ${d.error}`);
      const sc = runScen(co, base, scenarios(co, base));
      const niG = []; for (let i = 1; i < hist.length; i++) if (hist[i - 1].netIncome > 0 && hist[i].netIncome > 0) niG.push(hist[i].netIncome / hist[i - 1].netIncome - 1);
      const mean = niG.reduce((a, b) => a + b, 0) / Math.max(1, niG.length);
      const eVol = niG.length >= 2 ? Math.sqrt(niG.reduce((s, g) => s + (g - mean) ** 2, 0) / niG.length) : null;
      const rr = [
        { p: co.debt > co.cash * 3 ? 3 : 2, i: 3, label: 'leverage' },
        { p: (hist[4].ebitda || 0) < hist[4].interest * 1.5 ? 3 : 2, i: 2, label: 'coverage' },
        { p: 2, i: 2, label: 'margin' }, { p: 2, i: 2, label: 'competition' },
        { p: 2, i: 3, label: 'regulatory' }, { p: 2, i: 2, label: 'capex' },
        { p: co.debt > co.cash * 4 ? 3 : 1, i: 2, label: 'dilution' }];
      const rIdx = riskIndex(co, rr), gate = solvencyGate(co);
      const D = computeDispersion(sc[2].price, sc[0].price);
      const interest = hist[4].interest, ebitda = co.ltm.ebitda;
      const coverage = interest > 0 ? ebitda / interest : 99;
      const ndEbitda = ebitda > 0 ? (co.debt - co.cash) / ebitda : null;
      const sigmaEps = eVol != null ? Math.min(0.5, Math.max(0.02, eVol)) : null;
      const led = evalLedger({ bear: sc[0].prob, base: sc[1].prob, bull: sc[2].prob }, [], { bear: sc[0].price, base: sc[1].price, bull: sc[2].price });
      const dec = ratingDecision({ P: co.price, V_base: d.price, V_bear: sc[0].price, V_PW: led.v_pw, V_CW: null, R_idx: rIdx.r_idx, D, coverage, ndEbitda, tvPct: d.tvShare ?? null, Re: disc.re, horizonYears: 3, dividendYield: co.divYield ?? 0, sigmaEps });
      rows.push({ ticker: tk, rIdx: rIdx.r_idx, D, erBase: dec.ER_base, erReq: dec.ER_req, rating: dec.rating, triggers: dec.firedArms.length,
        leverage: ebitda > 0 ? +(ndEbitda).toFixed(2) : null, beta: co.beta, eVol: eVol != null ? +eVol.toFixed(3) : null,
        fcfMargin: (Number.isFinite(hist[4].cfo) && Number.isFinite(hist[4].capex) && hist[4].revenue > 0) ? +((hist[4].cfo - hist[4].capex) / hist[4].revenue).toFixed(3) : null,
        gate: gate.fired ? 'FIRED' : 'clear', wacc: +disc.wacc.toFixed(4), vPw: led.v_pw, note: `triggers: ${dec.firedArms.map(a => a.arm).join('; ') || 'none'}` });
      console.log(`${tk}: R_idx ${rIdx.r_idx.toFixed(2)} · ER_base ${(dec.ER_base * 100).toFixed(1)}% · NO RATING — generic defaults`);
    } catch (e) { exclusions.push({ticker:tk,reason:e.message});console.error(`${tk}: ${e.message}`); }
  }
  if (rows.length < 4) { console.error('Fewer than four usable companies — diagnostic sample unavailable.'); process.exit(1); }
  const col = k => rows.map(r => r[k]);
  const corr = (k, filter) => { const pairs = rows.filter(filter || (() => true)); const s = spearman(pairs.map(r => r[k]), pairs.map(r => r.leverage)); return s; };
  const s_leverage = spearman(col('rIdx'), col('leverage'));
  const s_beta = spearman(col('rIdx'), col('beta'));
  const s_evol = spearman(col('rIdx'), col('eVol'));
  const s_er_leverage = spearman(col('erBase'), col('leverage'));
  const s_er_evol = spearman(col('erBase'), col('eVol'));
  const L = [];
  L.push(`# IRM exploratory diagnostics — uncalibrated (${new Date().toISOString().slice(0, 10)})`, '');
  L.push(`**Scope.** The full IRM decision pipeline ran on ${rows.length} live real-company datasets (period-aligned FMP statements; not independently filing-reconciled). Author-run exploratory diagnostics only; several proxies also enter the risk score. No construct validity is established. This is not an outcome backtest. See docs/OUTCOME-STUDY-PROTOCOL.md for the prospective collection and independent evaluation requirements.`, '');
  L.push('| Ticker | R_idx | D | ER_base | ER_req | Heuristic label (not a recommendation) | Triggers | Net debt/EBITDA | Beta | NI vol | FCF margin | Gate |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) L.push(`| ${r.ticker} | ${r.rIdx.toFixed(2)} | ${r.D?.toFixed(2) ?? '—'} | ${(r.erBase * 100).toFixed(1)}% | ${r.erReq != null ? (r.erReq * 100).toFixed(1) + '%' : '—'} | NO RATING — generic defaults | ${r.triggers}/7 | ${r.leverage ?? '—'} | ${r.beta ?? '—'} | ${r.eVol ?? '—'} | ${r.fcfMargin ?? '—'} | ${r.gate} |`);
  L.push('', '## Rank correlations (Spearman, small sample; descriptive only)');
  L.push('', `| Relationship | ρ | Reading |`, '|---|---|---|',
    `| R_idx vs leverage (ND/EBITDA) | ${s_leverage?.toFixed(2) ?? 'n/a'} | ${s_leverage > 0.3 ? 'scores rise with leverage as designed' : s_leverage < -0.3 ? 'inverted — review the risk-row heuristics' : 'weak — expected in a low-leverage sample'} |`,
    `| R_idx vs beta | ${s_beta?.toFixed(2) ?? 'n/a'} | Descriptive association only; a negative coefficient is not absence of association |`,
    `| R_idx vs earnings volatility | ${s_evol?.toFixed(2) ?? 'n/a'} | Descriptive association only; no calibration or significance claim |`,
    `| ER_base vs leverage | ${s_er_leverage?.toFixed(2) ?? 'n/a'} | ${s_er_leverage < -0.2 ? 'expected: levered names show lower DCF expected returns at market prices' : 'weak'} |`,
    `| ER_base vs earnings volatility | ${s_er_evol?.toFixed(2) ?? 'n/a'} | ${s_er_evol < -0.2 ? 'expected: volatile earnings compress DCF values' : 'weak'} |`);
  L.push('', '## Exclusions', '', ...exclusions.map(x=>`- ${x.ticker}: ${x.reason}`));
  L.push('', '## Input conventions and limitations', '', 'Provider cash flows are matched to each fiscal date. Dividend yield is dividends per share divided by price. Quote and statement currencies must agree. Debt uses book value; no interest/yield shortcut or unsourced size premium is used. D&A (5% of revenue), capex (6%), borrowing cost (5.5%), static risk-free/ERP fallbacks and generic forecast paths remain uncalibrated diagnostic assumptions. Correlations with leverage are partly circular because leverage enters the risk score. No statistical significance or rating validity is established.', '', '## Verdict', '', 'A small cross-sectional sample cannot calibrate rating bands, Kelly sizing or investment usefulness. These are historical diagnostic outputs, not current recommendations. Required next work: point-in-time snapshots, subsequent-return and drawdown labels, an untouched holdout sample, benchmark comparisons and calibration stability across sectors and regimes.');
  fs.mkdirSync(path.join(root, 'reports'), { recursive: true });
  const output=`IRM-EXPLORATORY-${new Date().toISOString().replace(/[:.]/g,'-')}.md`;
  fs.writeFileSync(path.join(root, 'reports', output), L.join('\n') + '\n',{flag:'wx'});
  console.log(`\nreports/${output} written — author-run diagnostic only; validation-status record unchanged.`);
})().catch(e => { console.error('VALIDATION UNAVAILABLE: ' + e.message); process.exit(1); });
