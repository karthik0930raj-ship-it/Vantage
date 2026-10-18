import { $, fP, fX, fM, fN, fS, cagr, safeDiv, provTag } from './utils.js';
import { S, baseFor, selStat } from './state.js';
import { byTicker } from './data.js';
import { dcf, compsAnalysis, h4 } from './engines.js';
import { analysisFor } from './analysis.js';

export function toastMsg(m,cls){
  const toastContainer = $('#toast');
  if(!toastContainer) return;
  const t=document.createElement('div');
  t.className='tst '+(cls||'');
  t.textContent=m;
  toastContainer.append(t);
  setTimeout(()=>t.remove(),3800);
}

export function showModal(title,html){
  $('#mtitle').textContent=title;
  $('#mbody').innerHTML=html;
  $('#modal').style.display='block';
  $('#ovl').style.display='block';
}

export function closeModal(){
  $('#modal').style.display='none';
  $('#pal').style.display='none';
  $('#ovl').style.display='none';
}

export function settingsHTML(){
  const provs = window.__providers || [];
  const fmpP = provs.find(p => p.id === 'fmp');
  const finnP = provs.find(p => p.id === 'finnhub');
  const avP = provs.find(p => p.id === 'alphavantage');
  const polyP = provs.find(p => p.id === 'polygon');
  const tiingoP = provs.find(p => p.id === 'tiingo');
  const newsP = provs.find(p => p.id === 'newsapi');

  let fmpStatus = 'NOT CONFIGURED';
  if (fmpP?.configured || window.__fmp?.configured) {
    const reqs = fmpP?.requestsToday ?? (window.__fmp?.requestsToday || 0);
    fmpStatus = `CONNECTED · PRIMARY (${reqs}/250 req today)`;
  }

  let finnStatus = 'NOT CONFIGURED';
  if (finnP?.configured) {
    finnStatus = finnP.rateLimited
      ? `RATE LIMITED (60/min limit)`
      : `CONNECTED · FALLBACK 1 (${finnP.requestsToday || 0} req today · 60/min)`;
  }

  let avStatus = 'NOT CONFIGURED';
  if (avP?.configured) {
    avStatus = avP.rateLimited
      ? `BUDGET EXHAUSTED (${avP.requestsToday || 0}/25)`
      : `CONNECTED · FALLBACK 2 (${avP.requestsToday || 0}/25 req today)`;
  }

  let polyStatus = 'NOT CONFIGURED';
  if (polyP?.configured) {
    polyStatus = polyP.rateLimited
      ? `RATE LIMITED (5/min limit)`
      : `CONNECTED · FALLBACK 3 (${polyP.requestsToday || 0} req today · 5/min)`;
  }

  let tiingoStatus = 'NOT CONFIGURED';
  if (tiingoP?.configured) {
    tiingoStatus = tiingoP.rateLimited
      ? `BUDGET EXHAUSTED (${tiingoP.requestsToday || 0}/1000)`
      : `CONNECTED · FALLBACK 4 (${tiingoP.requestsToday || 0}/1000 req today)`;
  }

  let newsStatus = 'NOT CONFIGURED';
  if (newsP?.configured) {
    newsStatus = newsP.rateLimited
      ? `BUDGET EXHAUSTED (${newsP.requestsToday || 0}/100)`
      : `CONNECTED (${newsP.requestsToday || 0}/100 req today)`;
  }

  let fredStatus = 'NOT CONFIGURED';
  let fredNotes = 'risk-free rates by valuation currency';
  if (window.__fred?.configured) {
    const okCount = window.__fred.seriesOk?.length || 0;
    const timeStr = window.__fred.lastFetch ? new Date(window.__fred.lastFetch).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
    const statusBase = okCount === 5 ? 'CONNECTED · 5 series' : (okCount > 0 ? `CONNECTED · ${okCount}/5 series (partial)` : 'CONNECTED · FRED');
    fredStatus = `${statusBase}${timeStr ? ' (' + timeStr + ')' : ''}`;
    fredNotes = `risk-free rates by currency <button class="abtn" data-act="refreshrates" style="padding:1px 6px;margin-left:6px;font-size:10px;cursor:pointer">↻ Refresh rates</button>`;
  }

  let edgarStatus = 'NOT CONFIGURED';
  let edgarNotes = 'US filings via SEC_USER_AGENT';
  if (window.__edgar?.configured && window.__edgar?.userAgentOk) {
    edgarStatus = `CONNECTED · ${window.__edgar.requestsToday || 0} req today`;
    edgarNotes = 'real-time 10-K, 10-Q, 8-K regulatory filings';
  } else if (window.__edgar && !window.__edgar.userAgentOk && window.__edgar.requestsToday != null) {
    // If user-agent check detected an invalid or example email
    edgarStatus = 'INVALID USER_AGENT (set a real contact email)';
    edgarNotes = 'generic email rejected by SEC fair-access policy';
  }

  return`<div style="margin-bottom:10px;padding:6px 10px;background:rgba(255,255,255,0.03);border:1px solid var(--border);border-radius:3px;font-size:11px;font-family:var(--mono);">
    <span class="faint">MARKET DATA CHAIN:</span> cache (60s) → FMP (primary) → Finnhub (fallback 1) → Alpha Vantage (fallback 2) → Polygon.io (fallback 3) → Tiingo (fallback 4) → stale cache → DEMO
  </div>
  <table class="dt"><tr><th>Provider</th><th>Category</th><th>Status</th><th>Notes</th></tr>
  ${[['Financial Modeling Prep','market · financials', fmpStatus, 'primary market & financial statements'],
     ['Finnhub','market · quotes', finnStatus, 'fallback 1 quotes & profile (60 req/min free)'],
     ['Alpha Vantage','market · financials', avStatus, 'fallback 2 statements & quotes (25 req/day budget)'],
     ['Polygon.io','market · quotes', polyStatus, 'fallback 3 prev-day aggs & ticker details (5 req/min)'],
     ['Tiingo','market · quotes', tiingoStatus, 'fallback 4 EOD prices & company metadata (1,000 req/day)'],
     ['FRED / RBI','economic', fredStatus, fredNotes],
     ['SEC EDGAR','filings', edgarStatus, edgarNotes],
     ['NewsAPI','news', newsStatus, 'business & ticker journalism (localhost-only · 24h delay on dev tier)'],
     ['LLM analyst','narrative', window.__llmStatus || 'CONFIGURED · NVIDIA NIM','structured-data-grounded; never invents numbers']]
   .map(([a,b,c,d])=>{
     const isPos = c && (c.includes('CONFIGURED') && !c.includes('NOT') || c.includes('CONNECTED'));
     const isNeg = c && (c.includes('ERROR') || c.includes('OFFLINE') || c.includes('EXHAUSTED') || c.includes('LIMITED') || c.includes('INVALID'));
     const cls = isPos ? 'pos' : (isNeg ? 'neg' : 'faint');
     return`<tr><td>${a}</td><td class="faint">${b}</td><td class="${cls}">${c}</td><td class="faint" style="text-align:left;font-family:var(--sans);font-size:11px">${d}</td></tr>`;
   }).join('')}</table>
  <div class="note b">API keys are configured server-side via environment variables (.env / system env) — never entered or exposed in the browser. When at least one provider is configured the terminal switches from NO PROVIDER to LIVE DATA MODE automatically; unconfigured datasets render as N/A with an explanation, never as fabricated values.</div>`;
}

/* why? audit popovers */
export const WHY={
 metrics:()=>{const co=byTicker(S.t),h=co.hist,last=h4(co),nd=[co.debt,co.cash].every(Number.isFinite)?co.debt-co.cash:null;showModal('AUDIT — historical metrics',
  `<table class="dt">${[['Revenue CAGR (4Y)',fP(cagr(h[0].revenue,h[4].revenue,4)),'(Rev₅/Rev₁)^(1/4) − 1'],
   ['EBITDA margin',fP(safeDiv(last.ebitda,last.revenue)),'EBITDA ÷ Revenue'],
   ['Net debt / EBITDA',fX(safeDiv(nd,last.ebitda)),'(Gross debt − cash) ÷ EBITDA'],
   ['Interest coverage',fX(safeDiv(last.ebitda,last.interest)),'EBITDA ÷ Interest expense'],
   ['ROE',fP(safeDiv(last.netIncome,last.equity)),'Net income ÷ book equity']]
   .map(([a,b,c])=>`<tr><td>${a}</td><td class="amber">${b}</td><td class="faint" style="text-align:left;font-family:var(--mono);font-size:10px">${c}</td></tr>`).join('')}</table>
  <div class="note">Latest annual inputs: ${co.prov||'UNAVAILABLE'} ending ${last.date||'unknown'}. Missing operands and zero denominators remain unavailable.</div>`)},
 ltm:()=>{const co=byTicker(S.t);showModal('AUDIT — LTM construction',
  `<table class="dt"><tr><th></th><th>FY0</th><th>YTD (if supplied)</th><th>prior YTD (if supplied)</th><th>Canonical ${co.ltm?.basis||'UNAVAILABLE'}</th></tr>
   <tr><td>Revenue</td><td>${fM(co.hist[4].revenue,co.cur)}</td><td>${fM(co.ytd,co.cur)}</td><td>${fM(co.priorYtd,co.cur)}</td><td class="amber">${fM(co.ltm.revenue,co.cur)}</td></tr>
   <tr><td>EBITDA</td><td>${fM(co.hist[4].ebitda,co.cur)}</td><td>${fM(co.ebitdaYtd,co.cur)}</td><td>${fM(co.ebitdaPriorYtd,co.cur)}</td><td class="amber">${fM(co.ltm.ebitda,co.cur)}</td></tr></table>
  <div class="note">Reference basis: ${co.ltm?.basis||'UNAVAILABLE'} ending ${co.ltm?.asOf||'unknown'}. LTM uses four matched quarters when available; otherwise annual financials remain labeled FY.</div>`)},
 wacc:()=>{const a=analysisFor(S.t),co=a.co,b=a.base,w=a.discount;
  let rfNote;
  if (b.rfProv === 'ASSUM (user)') {
    rfNote = `${provTag('AS')} user override`;
  } else if (b.rfIsLive) {
    rfNote = `${provTag('REPORTED')} FRED ${b.rfSeries} · as of ${b.rfAsOf}`;
  } else {
    const fallbackLabel = co.cur==='INR'?'10Y India G-Sec (assumption — live: RBI/FRED)':'10Y UST (assumption — live: FRED)';
    rfNote = `${provTag('AS')} ${fallbackLabel}`;
  }
  showModal('AUDIT — WACC build (CAPM)',
  `<table class="dt">${[['Risk-free rate',fP(b.rf),rfNote],
   ['Equity risk premium',fP(b.erp),provTag('AS')+' model assumption'],['Beta (levered)',fN(b.beta,2),b.betaProv||'UNAVAILABLE'],
   ['Cost of equity',fP(w.re),'Shared CAPM including any explicit risk premiums'],['Pre-tax cost of debt',fP(b.preTaxDebt),'model input'],
   ['After-tax cost of debt',fP(w.rd),'× (1 − tax '+fP(b.tax,0)+')'],['Equity weight E/V',fP(w.we,0),'market values'],
   ['Debt weight D/V',fP(w.wd,0),Number.isFinite(b.debtMarket)?'supplied contractual debt present value':'reported debt proxy — review fair value'],['WACC',fP(w.wacc),'Shared analysisFor discount result']]
   .map(([a,b2,c])=>`<tr><td>${a}</td><td class="amber">${b2}</td><td class="faint" style="text-align:left;font-family:var(--mono);font-size:10px">${c}</td></tr>`).join('')}</table><div class="note">${w.error||w.why||'Discount-rate inputs unavailable.'}</div>`)},
 dcf:()=>{const b=baseFor(S.t),r=dcf(b);if(r.error)return toastMsg(r.error,'err');
  showModal('AUDIT — DCF bridge',`<table class="dt">${r.why.steps.map(([a,b2])=>`<tr><td>${a}</td><td class="amber">${b2}</td></tr>`).join('')}</table>
   <div class="note">${r.why.formula}</div>`)},
 comps:()=>{const co=byTicker(S.t),C=compsAnalysis(co,S.excl);
  showModal('AUDIT — comps implied valuation',`<p style="font-size:12px;line-height:1.8">Peer set: ${C.peers.map(p=>p.ticker).join(', ')||'(none)'}<br>
   Statistic: ${selStat} of peer multiples.<br>Enterprise multiples: EV = subject metric × multiple; Equity = EV − net claims. P/E × net income gives equity directly; Price = equity ÷ diluted shares (${fS(co.sharesDil)}).<br>
   Blend = mean of available implied prices.</p>
   <div class="note">Change the statistic or exclude peers on the PEERS tab — every figure here recomputes.</div>`)},
 precedent:()=>showModal('AUDIT — precedent transactions','<div class="note">Only explicitly verified transaction records with source URLs and matching currency enter valuation. Their median EV/EBITDA is applied to the subject reference EBITDA, then bridged through net claims to equity. No synthetic deal set or licensed transaction feed is supplied; missing records remain unavailable.</div>'),
 reverse:()=>showModal('AUDIT — reverse DCF','<div class="note">Bisection solver (80 iterations) finds the assumption value at which the DCF equals the current market price, holding all other base-case assumptions fixed. Ranges: growth −15%…35%, margin 2%…70%, TGR 0…(WACC−0.5pp). "No solution" means the market price is unreachable within the searched range — often the most informative result.</div>'),
 scenario:()=>showModal('AUDIT — scenario engine','<div class="note">Each scenario overrides growth, margin, WACC and terminal growth, re-runs the full DCF, then weights by user probabilities. The auditor rejects probability sums ≠ 100%. Weighted value = Σ priceᵢ × pᵢ.</div>'),
 mc:()=>showModal('AUDIT — Monte Carlo','<div class="note">Box–Muller normal draws perturb growth (σ 1.5pp), margin (σ 2pp), WACC (σ 1pp) and TGR (σ 0.5pp) around the base case; each draw re-solves the full DCF. Draws violating WACC > g are skipped and counted. Percentiles from the empirical distribution.</div>'),
 lbo:()=>showModal('AUDIT — LBO engine','<div class="note">Debt schedule: interest on beginning balance, mandatory amortization then cash sweep from available cash flow (NOPAT + D&A − capex − ΔNWC − interest). Exit equity = max(0, exit EBITDA × exit multiple − ending term debt − revolver + retained cash). IRR = MOIC^(1/years) − 1 for a single entry and exit; unfunded cases withhold returns; MOIC = exit equity ÷ initial sponsor equity (entry EV funded at your debt %, plus 2% fees).</div>'),
 ma:()=>showModal('AUDIT — merger model','<div class="note">Uses = equity purchase + target debt refinanced + 2% fees. Sources = acquirer cash / new debt (post-stock split 40/60) / stock at acquirer price. Pro-forma NI includes target-interest addback after refinancing, phased synergies, PPA amortization, integration costs and after-tax financing costs; new shares = stock consideration ÷ acquirer price. Break-even synergies solve pro-forma EPS = standalone EPS.</div>'),
 irmPreReg:()=>showModal('AUDIT — IRM Pre-Registration Sheet (§5)','<div class="note"><b>Axiom A5 (Pre-Registration):</b> Rating taxonomy, return bands (BUY ≥ 1.25×Re, STRONG BUY ≥ 2.0×Re, HOLD within ±10%), risk tiers, Kelly multipliers (λ = 1/20…1/10), and trigger set T rules are fixed prior to valuation to prevent narrative reverse-engineering.</div>'),
 irmTieOuts:()=>showModal('AUDIT — Mandatory Tie-Outs T1–T8 (§6)','<div class="note"><b>Mandatory Quality Assurance:</b> Eight mathematical reconciliation tests must verify price×shares=market cap, EV bridging, margin consistency, debt components, diluted share counts, and unrestricted cash. Per §6.3, open exceptions discount DCF confidence to Low.</div>'),
 irmRouting:()=>showModal('AUDIT — Sector Routing Tree Q1–Q5 (§7)','<div class="note"><b>Value Geometry Routing:</b> Financials, Cyclicals, Asset-heavy, and Growth/SaaS businesses are routed to bespoke primary methods and gate metrics (e.g. CET1 capital adequacy, through-cycle coverage, or burn runway) rather than generic trailing multiples.</div>'),
 irmPrior:()=>showModal('AUDIT — Industry Qualitative Prior (§8)','<div class="note"><b>Objective Starting Vector:</b> Industry concentration, pricing power evidence, and peer margin dispersion must be researched before changing the assumed probabilities; tracked peer count does not establish a Bayesian prior (Bear/Base/Bull) that seeds the scenario ledger before company-specific adjustments.</div>'),
 irmViability:()=>showModal('AUDIT — Driver Model & Viability Solve (Theorem 2, §9)','<div class="note"><b>Theorem 2:</b> Solves the minimum price driver required for interest coverage (X*_cov = C / m·Q) and free-cash-flow breakeven (X*_FCF = (C+K) / m·Q). If distance Γ_FCF > 40%, viability is conditioned on debt restructuring.</div>'),
 irmSolvency:()=>showModal('AUDIT — Solvency Gate & Distress Routing (Lemma 1, §10)','<div class="note"><b>Lemma 1 (Option-like equity):</b> When coverage &lt; 1.5x, ND/EBITDA &gt; 5x, FCF &lt; 0, or book equity is negative, equity becomes option-like near the insolvency boundary. Point estimates fail, activating the Special-Situations scenario-weighted overlay.</div>'),
 irmTriangulation:()=>showModal('AUDIT — Valuation Triangulation & Dispersion (§11)','<div class="note"><b>Football Field & Dispersion D:</b> Multi-method triangulation computes dispersion D = V_bull / V_bear. When D ≥ 3.0 or Terminal Value &gt; 65% of EV, the experimental screen flags estimation risk; these cutoffs are not universal investment rules.</div>'),
 irmLedger:()=>showModal('AUDIT — Probability Ledger & Cromwell Rule (§12)','<div class="note"><b>Probability Ledger:</b> Each adjustment to scenario probabilities must be linked to documented balance-sheet or operational evidence. The Cromwell Rule strictly enforces no scenario probability below 10%, prohibiting dogmatic point estimates.</div>'),
 irmRisk:()=>showModal('AUDIT — Risk Quantification & Composite Index (§13)','<div class="note"><b>Institutional Risk Tiers:</b> R_idx = Σ(P_i × I_i) / (9 × N) measures composite operational and financial risk across probability-impact matrices, routing into Low (&lt;0.30), Moderate, High, or Very High (≥0.60) tiers.</div>'),
 irmDecision:()=>showModal('AUDIT — Rating Decision Function (Theorem 3, §14)','<div class="note"><b>Theorem 1 & 3:</b> If Trigger Set T fires, the pipeline evaluates the Special-Situations track. If probability-weighted return ER_PW ≥ 1.25×Re, it derives a dual rating (e.g. HOLD / SPECULATIVE BUY) to satisfy both risk-constrained and risk-tolerant mandates.</div>'),
 irmSizing:()=>showModal('AUDIT — Kelly Position Sizing (Theorem 4, §15)','<div class="note"><b>Four-Engine Convergence:</b> Sizing solves the growth-optimal Kelly fraction f*, bounded by Loss Budget (B_max/L_max), Fractional Kelly (λ·f*), Volatility Budget (κ·σ_target/σ_name), and Liquidity (ADV cap), with a safety buffer.</div>'),
 irmSegmentation:()=>showModal('AUDIT — Mandate Segmentation Matrix (§16)','<div class="note"><b>Mandate Segmentation:</b> Different investor archetypes (Conservative Long-Only, Aggressive Sleeve, Strategic Acquirer, PE/LBO, Distressed) apply distinct constraint tests to the identical valuation distribution.</div>')};
