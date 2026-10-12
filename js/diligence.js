/* =====================================================================
   DILIGENCE — quantified commercial diligence, QoE, sector forecast
   templates, quarterly granularity and deal-process mechanics.
   Every computation is pure and every disclosure line is designed to carry
   a source ID: written workflows become auditable numbers.
   ===================================================================== */

/* ---- Quality of earnings: reported → normalized EBITDA bridge -------
   adjustments: [{label, amount, type, sourceId}] where type is
   'one-time' (added back), 'run-rate' (recurring re-basing) or
   'pro-forma' (annualization). Unsourced lines are flagged, not silently
   blended. */
export function qoeSchedule(reportedEbitda, adjustments = []) {
  const lines = adjustments.map(a => ({
    ...a,
    type: ['one-time', 'run-rate', 'pro-forma'].includes(a.type) ? a.type : 'UNCLASSIFIED',
    sourced: Boolean(a.sourceId),
  }));
  const byType = t => lines.filter(l => l.type === t).reduce((s, l) => s + (l.amount || 0), 0);
  const normalized = (reportedEbitda || 0) + lines.reduce((s, l) => s + (l.amount || 0), 0);
  return {
    reportedEbitda: reportedEbitda ?? null,
    lines,
    oneTime: byType('one-time'),
    runRate: byType('run-rate'),
    proForma: byType('pro-forma'),
    unsourced: lines.filter(l => !l.sourced).map(l => l.label),
    normalizedEbitda: lines.length || reportedEbitda != null ? normalized : null,
    why: `Reported EBITDA ${reportedEbitda ?? 'N/A'} + one-time ${byType('one-time')} + run-rate ${byType('run-rate')} + pro-forma ${byType('pro-forma')} = normalized ${normalized}. ${lines.filter(l => !l.sourced).length} line(s) lack a source ID and cannot enter a reviewed QoE.`,
  };
}

/* ---- Commercial diligence: quantified revenue build ------------------
   price/volume/churn/expansion replace narrative market commentary. */
export function revenueBuild({ volume0, price0, churnPct = 0, newVolume = 0, priceEscalation = 0, years = 5, expansionPct = 0 }) {
  if (![volume0, price0].every(Number.isFinite) || volume0 <= 0 || price0 <= 0 || years < 1) return { error: 'Positive opening volume and price are required.' };
  let vol = volume0, price = price0;
  const rows = [];
  for (let y = 1; y <= years; y++) {
    const churned = vol * churnPct, expansion = vol * expansionPct;
    vol = vol - churned + expansion + newVolume;
    price = price * (1 + priceEscalation);
    rows.push({ y, volume: vol, price, revenue: vol * price, churned, expansion, newVolume });
  }
  return { rows, baseRevenue: volume0 * price0,
    why: `Revenue build: opening volume ${volume0} × price ${price0}, churn ${churnPct * 100}%/yr, expansion ${expansionPct * 100}%/yr, gross new ${newVolume}/yr, price escalation ${priceEscalation * 100}%/yr. Market size and win-rate assumptions must be sourced to enter the dossier.` };
}

/* ---- Sector forecast templates ---------------------------------------
   A software company, bank, industrial, insurer and infrastructure asset
   do not share one driver architecture. Each template names the driver
   lines a linked forecast for that sector must carry. */
export const SECTOR_TEMPLATES = {
  Software: { drivers: ['customers', 'acv', 'grossChurnPct', 'expansionPct', 'grossMarginPct', 'researchPct'], unitEconomics: true,
    why: 'Revenue = customers × ACV with churn/expansion; margin architecture runs through gross margin and R&D intensity, not EBITDA-margin points.' },
  Banking: { drivers: ['loans', 'netInterestMarginPct', 'costOfRiskPct', 'feeIncomePct', 'cet1Pct'], unitEconomics: false,
    why: 'Balance-sheet P&L: loans × NIM with credit costs; value on P/B vs ROE — no FCFF.' },
  Industrial: { drivers: ['volumeUnits', 'pricePerUnit', 'materialCostPct', 'laborCostPct', 'maintenanceCapexPct'], unitEconomics: false,
    why: 'Volume × price with input-cost ratios; cycle position matters more than terminal margin.' },
  Insurance: { drivers: ['grossWrittenPremium', 'lossRatioPct', 'expenseRatioPct', 'combinedRatioPct', 'investmentYieldPct'], unitEconomics: false,
    why: 'Underwriting cycle and float returns; combined ratio is the margin architecture.' },
  Infrastructure: { drivers: ['capacity', 'tariffPerUnit', 'availabilityPct', 'indexationPct', 'opexPerUnit'], unitEconomics: false,
    why: 'Regulated/contracted assets: capacity × tariff × availability with indexation; value on RAB/NAV rather than exit multiples.' },
};
export function templateFor(sector) {
  const s=(sector||'').toLowerCase();
  const routes=[['software','Software'],['it services','Software'],['saas','Software'],['tech','Software'],
    ['bank','Banking'],['financ','Banking'],
    ['industrial','Industrial'],['manufactur','Industrial'],['conglomerate','Industrial'],
    ['insur','Insurance'],
    ['infra','Infrastructure'],['utilit','Infrastructure'],['real estate','Infrastructure'],['reit','Infrastructure'],['telecom','Infrastructure']];
  const hit=routes.find(([k])=>s.includes(k));
  return hit?{sector:hit[1],...SECTOR_TEMPLATES[hit[1]]}:null;
}
export function validateForecastDrivers(sector, years) {
  const t = templateFor(sector);
  if (!t) return { status: 'GENERIC', why: 'No sector template — generic architecture applies; document sector-specific drivers manually.' };
  const missing = [...new Set(years.flatMap(y => t.drivers.filter(d => !Number.isFinite(y[d]))))];
  return { status: missing.length ? 'INCOMPLETE' : 'COMPLETE', template: t.sector,
    why: missing.length ? `${t.sector} template requires ${t.drivers.join(', ')} — missing: ${missing.join(', ')}.` : `${t.sector} template satisfied: all ${t.drivers.length} sector drivers supplied per year.` };
}

/* ---- Quarterly granularity: seasonality + stub periods ---------------
   Expands annual flow lines into quarters with weights normalized to 1;
   balance-sheet lines interpolate linearly across the year. */
export function quarterlyExpand(annual, seasonality = [0.25, 0.25, 0.25, 0.25]) {
  const w = seasonality.map(x => Number.isFinite(x) ? x : 0);
  const total = w.reduce((s, x) => s + x, 0);
  if (w.length !== 4 || Math.abs(total - 1) > 1e-9 || w.some(x => x < 0)) return { error: 'Seasonality weights must be nonnegative and sum to 1.' };
  const flowKeys = ['revenue', 'ebitda', 'ebit', 'taxes', 'netIncome', 'cfo', 'cfi', 'cff', 'fcff', 'da', 'capex'];
  const stockKeys = ['cash', 'receivables', 'inventory', 'payables', 'ppe', 'debt', 'equity'];
  const rows = [];
  (annual.rows || []).forEach((r, yi) => {
    const start = stockKeys.reduce((acc, k) => ({ ...acc, [k]: yi === 0 ? r[k] : rows[rows.length - 1][k] }), {});
    for (let q = 1; q <= 4; q++) {
      const row = { year: r.year, quarter: q };
      flowKeys.forEach(k => { if (Number.isFinite(r[k])) row[k] = r[k] * w[q - 1]; });
      stockKeys.forEach(k => {
        if (Number.isFinite(r[k])) row[k] = start[k] + (r[k] - start[k]) * q / 4; // linear path, no plugs
      });
      rows.push(row);
    }
  });
  return { rows, period: 'annual-allocation-only', isQuarterlyModel:false, why: `Annual flows expanded with seasonality [${w.map(x => (x * 100).toFixed(0) + '%').join(', ')}]; balance-sheet items interpolate without plugs. Illustrative allocation only: not a quarterly three-statement model, seasonality forecast or supported stub-period model.` };
}

/* ---- Calendarization: peer fiscal ends vs the subject ----------------
   Comps comparability requires aligned reference periods: a peer FY ends
   within `windowDays` of the subject's LTM reference date. */
export function calendarize(peers, subjectAsOf, windowDays = 100) {
  if (!subjectAsOf) return { aligned: [], excluded: peers.map(p => p.ticker || p), why: 'Subject reference date unavailable — calendarization impossible.' };
  const t = Date.parse(subjectAsOf);
  const aligned = [], excluded = [];
  (peers || []).forEach(p => {
    const end = p.ltm?.asOf || p.asOf || p.fiscalEnd;
    if (!end || !Number.isFinite(t) || Math.abs(Date.parse(end) - t) > windowDays * 86400000) excluded.push(p.ticker || p);
    else aligned.push(p.ticker || p);
  });
  return { aligned, excluded, subjectAsOf, windowDays,
    why: `${aligned.length} peer(s) within ${windowDays} days of ${subjectAsOf}; excluded: ${excluded.join(', ') || 'none'}. Aligned periods are a screen, not proof of comparability.` };
}

/* ---- Transaction process mechanics -----------------------------------
   A dated stage log: where the process stands, who, and what is next. */
export const PROCESS_STAGES = ['TEASER', 'NDA', 'IOI', 'MGMT PRESENTATION', 'LOI', 'DUE DILIGENCE', 'SPA', 'SIGNING', 'CLOSING'];
export function processTracker(entries = []) {
  const bad = entries.filter(e => !PROCESS_STAGES.includes(e.stage) || !/^\d{4}-\d{2}-\d{2}$/.test(e.date || ''));
  const sorted = [...entries].sort((a, b) => a.date < b.date ? -1 : 1);
  const current = sorted.length ? sorted[sorted.length - 1] : null;
  const next = current ? PROCESS_STAGES[Math.min(PROCESS_STAGES.indexOf(current.stage) + 1, PROCESS_STAGES.length - 1)] : PROCESS_STAGES[0];
  return { entries: sorted, invalid: bad.map(e => `${e.date || 'undated'}/${e.stage || 'unknown stage'}`), currentStage: current?.stage || null, nextStage: next,
    why: current ? `Process at ${current.stage} (${current.date}); next stage ${next}.` : 'No process entries — record dated stage milestones for an auditable transaction track.' };
}

/* ---- Construct validity: Spearman rank correlation -------------------
   Step one of validating the IRM: do its scores move with independent risk
   proxies? (Outcome backtesting additionally requires point-in-time data —
   see docs/IRM_METHODOLOGY.md §16.3.) Plain rank correlation without
   tie-correction; adequate for small scored samples, disclosed as such. */
export function spearman(xs, ys) {
  const n = Array.isArray(xs) ? xs.length : 0;
  if (!n || n !== ys.length || n < 3) return null;
  const rank = a => { const idx = a.map((v, i) => [v, i]).sort((p, q) => p[0] - q[0]); const r = new Array(a.length); idx.forEach(([v, i], k) => r[i] = k + 1); return r; };
  const rx = rank(xs), ry = rank(ys);
  const d2 = rx.reduce((s, x, i) => s + (x - ry[i]) ** 2, 0);
  return 1 - 6 * d2 / (n * (n * n - 1));
}

/* ---- Data exception report -------------------------------------------
   Flags unexplained period-to-period breaks in the available history —
   step changes that usually mean a restatement, corporate action or a
   provider definition change. Confirms nothing by itself; it tells the
   analyst what to check against the filings. */
export function dataExceptions(co) {
  const out = [];
  const hs = co?.hist || [];
  for (let i = 1; i < hs.length; i++) {
    const a = hs[i - 1], b = hs[i];
    const period = b?.date || `year ${i + 1}`;
    if (Number.isFinite(a?.revenue) && Number.isFinite(b?.revenue) && a.revenue > 0) {
      const g = b.revenue / a.revenue - 1;
      if (Math.abs(g) > 0.5) out.push({ period, flag: `Revenue step change ${(g * 100).toFixed(0)}% — check restatement, corporate action or provider definition change` });
    }
    if (Number.isFinite(a?.ebitda) && Number.isFinite(b?.ebitda) && a?.revenue > 0 && b?.revenue > 0) {
      const dm = b.ebitda / b.revenue - a.ebitda / a.revenue;
      if (Math.abs(dm) > 0.10) out.push({ period, flag: `EBITDA margin swing ${(dm * 100).toFixed(0)}pp — verify one-off items and accounting changes` });
    }
    if (Number.isFinite(a?.netIncome) && Number.isFinite(b?.netIncome) && a.netIncome !== 0 && ((a.netIncome > 0) !== (b.netIncome > 0))) {
      out.push({ period, flag: 'Net income sign flip — inspect exceptional items and discontinued operations' });
    }
    if (Number.isFinite(a?.debt) && Number.isFinite(b?.debt) && a.debt > 0 && (b.debt / a.debt > 3 || b.debt / a.debt < 1 / 3)) {
      out.push({ period, flag: 'Debt more than tripled or collapsed — financing event or definition change?' });
    }
  }
  return { exceptions: out,
    why: out.length ? `${out.length} data exception(s) require review before this history supports a valuation` : 'No unexplained period-to-period breaks detected in the available history' };
}

/* ---- Synergies as operating initiatives, not a single number ---------
   Each initiative carries an owner, a realization year, a probability and a
   cost-to-achieve. Expected run-rate = Σ run-rate × probability; phase-in
   ramps over two years from the initiative's realization year. */
export function synergyPlan(items = []) {
  const valid = items.filter(i => Number.isFinite(i.runRate) && i.runRate >= 0 && Number.isFinite(i.probability) && i.probability > 0 && i.probability <= 1 && Number.isFinite(i.year) && i.year >= 1);
  const invalid = items.length - valid.length;
  const expected = valid.reduce((s, i) => s + i.runRate * i.probability, 0);
  const phasing = y => valid.reduce((s, i) => s + (y >= i.year ? i.runRate * i.probability * Math.min(1, (y - i.year + 1) / 2) : 0), 0);
  const costToAchieve = valid.reduce((s, i) => s + (Number.isFinite(i.costToAchieve) ? i.costToAchieve : 0), 0);
  const ownerless = valid.filter(i => !i.owner).length;
  const unsourced = valid.filter(i => !i.sourceId).length;
  return { items: valid, invalid, expected, phasing, costToAchieve, ownerless, unsourced,
    why: `Expected run-rate synergies ${expected} from ${valid.length} initiative(s) at stated probabilities; cost-to-achieve ${costToAchieve}. ${invalid ? invalid + ' invalid entr(ies) excluded. ' : ''}${ownerless ? ownerless + ' initiative(s) lack an owner. ' : ''}${unsourced ? unsourced + ' lack a source ID.' : 'All sourced.'}` };
}
