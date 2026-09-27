import { analysisFor } from '../analysis.js';
import { reviewSummary, statementTable } from './tabs-review.js';
import { escapeHTML as esc } from '../utils.js';
import { S, baseFor, scenFor, irmFor } from '../state.js';
import { byTicker } from '../data.js';
import { dcf, compsAnalysis, audit, runScen, h4 } from '../engines.js';
import { fN, fM, fP, fX, mulberry, hsh, sum, safeDiv, cagr } from '../utils.js';
import { precPrice } from './tabs-valuation.js';
import { ratingDecision, positionSizing, riskIndex, computeDispersion } from '../irm.js';
import { panel, render } from './shell.js';
import { fetchFilings, FILINGS_CACHE, fetchNews, NEWS_CACHE } from '../loader.js';
import { qoeSchedule, processTracker, dataExceptions } from '../diligence.js';
import { execSummary, statusStrip } from './briefing.js';

export function tNews(){
  const co = byTicker(S.t);
  const newsProv = window.__providers?.find(p => p.id === 'newsapi');

  // Check if live NewsAPI is configured
  if (newsProv?.configured) {
    const cached = NEWS_CACHE.get(co.ticker);
    if (cached) {
      if (cached.articles && cached.articles.length > 0) {
        return panel(`NEWS TERMINAL <span class="prov p-rep">REPORTED</span>`, `<table class="dt">
          <tr><th>Headline</th><th>Topic</th><th>Sentiment</th><th>Time</th></tr>
          ${cached.articles.map(a => {
            const sentCls = a.sentiment === 'POSITIVE' ? 'pos' : (a.sentiment === 'NEGATIVE' ? 'neg' : 'faint');
            return `<tr>
              <td style="text-align:left">
                <a href="${a.url}" target="_blank" rel="noopener" style="color:var(--text);text-decoration:none;font-weight:500;display:inline-block;margin-bottom:2px" onmouseover="this.style.color='var(--amber)'" onmouseout="this.style.color='var(--text)'">${a.headline} ↗</a>
                <div class="faint" style="font-size:10px">${a.source} · <span class="prov p-rep">REPORTED</span></div>
              </td>
              <td><span class="badge b-demo" style="font-size:9px;letter-spacing:0.5px;padding:2px 6px">${a.topic}</span></td>
              <td class="${sentCls}" style="font-weight:600;font-size:11px">${a.sentiment}</td>
              <td class="faint mono" style="font-size:11px">${a.timeAgo || a.publishedAt.slice(11,16)}</td>
            </tr>`;
          }).join('')}
        </table>
        <div class="note">Live articles from NewsAPI with deterministic sentiment scoring and topic classification. Links open external sources. ${cached.stale ? '<b>(STALE CACHE SERVED)</b>' : ''}</div>`);
      } else {
        return panel(`NEWS TERMINAL <span class="prov p-rep">REPORTED</span>`, `<table class="dt">
          <tr><th>Headline</th><th>Topic</th><th>Sentiment</th><th>Time</th></tr>
          <tr><td colspan="4" style="text-align:center;padding:28px 16px;color:var(--faint)">No recent NewsAPI articles found for ${co.ticker}.</td></tr>
        </table><div class="note">Queried NewsAPI for "${co.name}" and ticker ${co.ticker}.</div>`);
      }
    }

    // Not cached yet: fetch in background and show progressive render
    fetchNews(co.ticker, co.name).then(() => {
      if (S.tab === 'news' && S.t === co.ticker) render();
    });

    return panel(`NEWS TERMINAL <span class="faint" style="font-size:10px">loading live news…</span>`, `<table class="dt">
      <tr><th>Headline</th><th>Topic</th><th>Sentiment</th><th>Time</th></tr>
      <tr><td colspan="4" style="text-align:center;padding:28px 16px;color:var(--amber)">
        <span class="pulse">●</span> Fetching live news articles from NewsAPI for ${co.name}...
      </td></tr>
    </table><div class="note">Live mode queries NewsAPI with deterministic sentiment & topic rules.</div>`);
  }

  // Fallback demo news
  const r = mulberry(hsh(co.ticker + 'news'));
  const topics = ['EARNINGS','M&A','REGULATION','MANAGEMENT','CAPITAL ALLOCATION','PRODUCT','LITIGATION','MACRO'];
  const heads = [
    `${co.name} reports quarterly results ${r() > .5 ? 'ahead of' : 'below'} consensus (demo)`,
    `Analysts revise ${co.ticker} estimates; ${r() > .5 ? 'upward' : 'downward'} drift in consensus (demo)`,
    `${co.name} addresses capital structure questions at investor meet (demo)`,
    `Sector regulator consults on pricing framework — potential read-across to ${co.ticker} (demo)`,
    `Peer consolidation speculation lifts ${co.sector} names including ${co.ticker} (demo)`
  ];
  return panel('NEWS TERMINAL <span class="prov p-demo">DEMO</span>', `<table class="dt">
    <tr><th>Headline</th><th>Topic</th><th>Sentiment</th><th>Time</th></tr>
    ${heads.map((h2, i) => `<tr><td style="text-align:left">${h2}</td><td>${topics[Math.floor(r() * topics.length)]}</td>
      <td class="${r() > .5 ? 'pos' : 'neg'}">${r() > .5 ? 'POSITIVE' : 'NEGATIVE'}</td><td class="faint">${String(Math.floor(r() * 23)).padStart(2, '0')}:${String(Math.floor(r() * 59)).padStart(2, '0')}</td></tr>`).join('')}
  </table><div class="note">Live mode wires licensed news APIs (sentiment + topic tags). Configure news provider in .env to enable live journalism.</div>`);
}

export function tFilings(){
  const co = byTicker(S.t);
  
  // Non-US issuer
  if (co.country !== 'United States') {
    const exchangeName = co.cur === 'INR' ? 'NSE/SEBI' : co.cur === 'GBP' ? 'LSE' : 'local exchange';
    return panel(`FILINGS TERMINAL <span class="prov p-demo">DEMO</span>`, `<table class="dt">
      <tr><th>Date</th><th>Type</th><th>Source</th><th></th></tr>
      <tr><td colspan="4" style="text-align:center;padding:28px 16px;color:var(--faint);font-family:var(--sans);line-height:1.6">
        <b style="color:var(--text)">Non-US issuer (${co.country}) — EDGAR unavailable.</b><br>
        Live mode: exchange/IR feed integration (${exchangeName}) not yet configured.
      </td></tr>
    </table><div class="note">EDGAR covers US-registered securities only. International filings resolve through local statutory repositories.</div>`);
  }

  // US issuer, but EDGAR unconfigured / invalid
  if (!window.__edgar?.configured) {
    const r = mulberry(hsh(co.ticker + 'fil'));
    const types = ['Annual Report', 'Quarterly Results', 'Investor Presentation', 'Regulatory Filing'];
    return panel(`FILINGS TERMINAL <span class="prov p-demo">DEMO</span>`, `<table class="dt">
      <tr><th>Date</th><th>Type</th><th>Source</th><th></th></tr>
      ${Array.from({length:7},(_,i)=>{const y2=2025-Math.floor(i/2);
        return`<tr><td>${y2}-${String(1+(i*3)%12).padStart(2,'0')}-15</td><td>${types[i%4]}</td>
        <td class="faint">SEC EDGAR — configure SEC_USER_AGENT server-side</td>
        <td><button class="abtn" data-act="toast" data-msg="Configure SEC_USER_AGENT in .env to enable live EDGAR retrieval.">OPEN</button></td></tr>`}).join('')}
    </table><div class="note">Live mode integrates SEC EDGAR for US issuers and exchange/IR feeds elsewhere, with per-document lineage.</div>`);
  }

  // US issuer and EDGAR configured
  const cached = FILINGS_CACHE.get(co.ticker);
  if (cached) {
    if (cached.filings && cached.filings.length > 0) {
      return panel(`FILINGS TERMINAL <span class="prov p-rep">REPORTED</span>`, `<table class="dt">
        <tr><th>Date</th><th>Type</th><th>Source</th><th>Action</th></tr>
        ${cached.filings.map(f => `<tr>
          <td class="mono">${f.filed}</td>
          <td style="text-align:left"><b class="amber">${f.form}</b> <span class="faint" style="font-size:11px">· ${f.desc}</span></td>
          <td><span class="prov p-rep">REPORTED</span> <span class="faint" style="font-size:10px">SEC EDGAR ${f.size && f.size !== 'N/A' ? '· ' + f.size : ''}</span></td>
          <td><a class="abtn" href="${f.url}" target="_blank" rel="noopener" style="text-decoration:none;display:inline-block;padding:2px 8px;font-size:10px">OPEN ↗</a></td>
        </tr>`).join('')}
      </table><div class="note">Official regulatory documents filed with the U.S. Securities and Exchange Commission (CIK: ${cached.cik}). Links open directly on sec.gov.</div>`);
    } else {
      return panel(`FILINGS TERMINAL <span class="prov p-rep">REPORTED</span>`, `<table class="dt">
        <tr><th>Date</th><th>Type</th><th>Source</th><th>Action</th></tr>
        <tr><td colspan="4" style="text-align:center;padding:28px 16px;color:var(--faint)">No EDGAR filings found for ${co.ticker}.</td></tr>
      </table><div class="note">Queried SEC EDGAR database directly.</div>`);
    }
  }

  // Not yet cached: trigger async fetch and show loading placeholder
  fetchFilings(co.ticker).then(() => {
    if (S.tab === 'filings' && S.t === co.ticker) render();
  });

  return panel(`FILINGS TERMINAL <span class="faint" style="font-size:10px">loading filings…</span>`, `<table class="dt">
    <tr><th>Date</th><th>Type</th><th>Source</th><th></th></tr>
    <tr><td colspan="4" style="text-align:center;padding:28px 16px;color:var(--amber)">
      <span class="pulse">●</span> Loading real-time regulatory filings from SEC EDGAR...
    </td></tr>
  </table><div class="note">Resolving ticker ${co.ticker} via SEC canonical registry.</div>`);
}

export function tModel(){
  const co=byTicker(S.t),b=baseFor(S.t);
  const r=dcf(b),scen=scenFor(S.t);
  const checks=audit(co,{wacc:b.wacc,tgr:b.tgr,shares:b.shares,evMkt:co.price*co.shares+co.debt-co.cash,
    evDcf:r.evv||1,psum:sum(scen.map(s=>s.prob)),netDebt:co.debt-co.cash,ebitda:co.ltm.ebitda});
  const C=compsAnalysis(co,S.excl);
  const chain=[['Market price',fN(co.price,2),'DEMO · provider'],['Market cap',fM(co.price*co.shares,co.cur),'price × shares'],
   ['Enterprise value',fM(co.price*co.shares+co.debt-co.cash,co.cur),'+ debt − cash'],
   ['Peer median EV/EBITDA',fX(C.st.evEbitda?.median),'peer set → stats engine'],
   ['Implied EV',fM(C.evEbitda?.ev,co.cur),'median × LTM EBITDA'],
   ['Implied equity',fM(C.evEbitda?.eq,co.cur),'EV − net claims'],
   ['Implied share price',fN(C.evEbitda?.price,2),'÷ diluted shares'],
   ['Blended comps value',fN(C.blend,2),'median of EV-method implied prices'],
   ['Probability-weighted value',fN(sum(scen.map(s=>s.price*s.prob)),2),'Σ scenario price × prob']];
  return`<div class="grid2">
   ${panel('MODEL CHECKS',checks.map(c=>`<div class="chk"><span>${c.l}<br><span class="faint" style="font-size:10.5px">${c.d}</span></span>
     <span class="st st-${c.s==='PASS'?'pass':c.s==='WARN'?'warn':'err'}">${c.s==='PASS'?'✓ PASS':c.s==='WARN'?'⚠ WARNING':'✕ ERROR'}</span></div>`).join(''))}
   ${panel('DATA LINEAGE — inspect the chain',`<div class="lchain">
    ${chain.map((n,i)=>`${i?'<div class="arr">↓</div>':''}<div class="lnode"><span class="k">${n[0]}</span><span class="v">${n[1]}</span><span class="faint" style="font-size:10px">${n[2]}</span></div>`).join('')}
   </div>`)}
  </div>
  <div class="grid2" style="margin-top:16px">
   ${panel('DATA QUALITY (this company)',`<table class="dt">
    ${[['Market data',100],['Financial statements',100],['Estimates',62],['Transactions',45],['Filings',0]]
     .map(([l,v])=>`<tr><td>${l}</td><td><div style="background:var(--border);height:8px;border-radius:4px;overflow:auto"><div style="width:${v}%;height:8px;background:${v>70?'var(--green)':v>30?'var(--yellow)':'var(--red)'}"></div></div></td><td class="num">${v}%</td></tr>`).join('')}</table>
    <div class="note">Estimates & transactions are demo proxies; filings require a live connection. Explains every gap shown as N/A elsewhere.</div>`)}
    ${panel('DATA EXCEPTION REPORT',(() => {
      const ex=dataExceptions(co);
      return `<table class="dt"><tr><th>Period</th><th>Exception</th></tr>${ex.exceptions.map(e=>`<tr><td class="mono">${esc(e.period||'—')}</td><td style="text-align:left">${esc(e.flag)}</td></tr>`).join('')||'<tr><td colspan="2" class="faint">No unexplained period-to-period breaks detected in the available history.</td></tr>'}</table><div class="note">${esc(ex.why)}. Corporate actions (splits, discontinued operations) must be confirmed against filings before treating a break as an error.</div>`;
    })())}
    ${panel('ASSUMPTION CHANGE LOG (this session)',`<table class="dt"><tr><th>Field</th><th>Old → New</th><th>Author</th><th>Date</th><th>DCF price impact</th></tr>${(S.changes[S.t]||[]).map(c=>`<tr><td class="mono">${esc(c.field)}</td><td class="mono">${esc(c.old)} → ${esc(c.new)}</td><td>${esc(c.author)}</td><td class="mono">${esc(c.date)}</td><td class="num ${c.impact>=0?'pos':'neg'}">${c.impact>=0?'+':''}${fN(c.impact,2)}</td></tr>`).join('')||'<tr><td colspan="5" class="faint">No assumption changes recorded this session. Every DCF input edit is logged here with old value, new value, author, date and re-solved price impact.</td></tr>'}</table><div class="note">Change records are session-local and re-verified on export; the version chain in REVIEW provides the durable record.</div>`)}
    ${panel('PROVIDER RESOLUTION CHAIN', (() => {
      const providers = window.__providers || [];
      const fmp = providers.find(p => p.id === 'fmp');
      const finnhub = providers.find(p => p.id === 'finnhub');
      const av = providers.find(p => p.id === 'alphavantage');
      const polygon = providers.find(p => p.id === 'polygon');

      const fmpTxt = fmp?.configured ? `fmp — CONNECTED (${fmp.requestsToday || 0} req today)` : 'fmp — NOT CONFIGURED';
      const finnTxt = finnhub?.configured ? `finnhub — CONNECTED (${finnhub.requestsToday || 0} req today)` : 'finnhub — NOT CONFIGURED';
      const avTxt = av?.configured ? `alphavantage — CONNECTED (${av.requestsToday || 0}/25 req today)` : 'alphavantage — NOT CONFIGURED';
      const polyTxt = polygon?.configured ? `polygon — CONNECTED (${polygon.requestsToday || 0} req today)` : 'polygon — NOT CONFIGURED';
      const tiingo = providers.find(p => p.id === 'tiingo');
      const tiingoTxt = tiingo?.configured ? `tiingo — CONNECTED (${tiingo.requestsToday || 0}/1000 req today)` : 'tiingo — NOT CONFIGURED';

      let resultTxt = 'DEMO provider served this session';
      if (co.prov === 'LIVE') {
        const src = co.source ? co.source.toUpperCase() : 'LIVE PROVIDER';
        resultTxt = `LIVE · served by ${src}`;
      } else if (co.stale) {
        resultTxt = `STALE CACHE · (${co.staleAge || 0}s old)`;
      }

      const rows = [
        ['1 · Primary (Financials & Quotes)', fmpTxt],
        ['2 · Fallback 1 (Quotes & Profile)', finnTxt],
        ['3 · Fallback 2 (Financials & Quotes)', avTxt],
        ['4 · Fallback 3 (Quotes & Profile)', polyTxt],
        ['5 · Fallback 4 (Quotes & History)', tiingoTxt],
        ['6 · Memory Cache', 'in-memory (60s TTL)'],
        ['7 · Active Resolution', resultTxt]
      ];

      return `<table class="dt">${rows.map(([a, b2]) => {
        const cls = b2.includes('CONNECTED') || b2.includes('LIVE') ? 'pos' : (b2.includes('NOT') ? 'faint' : 'amber');
        return `<tr><td>${a}</td><td class="${cls}">${b2}</td></tr>`;
      }).join('')}</table>
      <div class="note">The registry tries providers in priority order (cache → FMP → Finnhub → Alpha Vantage → Polygon → Tiingo → stale cache), then returns UNAVAILABLE — it never fabricates statements or values. Keys live server-side only.</div>`;
    })())}
  </div>`;
}

export function tReport(){
  const a=analysisFor(S.t),{co,base:b,dcfRes:d,compsRes:C,scen,ledgerRes,decision,sizing,review}=a;
  const qoe=qoeSchedule(co.ltm?.ebitda??0,a.dossier.adjustments||[]),proc=processTracker(a.dossier.process||[]);
  const metric=(label,value)=>`<tr><td>${label}</td><td>${fN(value,2)}</td><td>${Number.isFinite(value)&&co.price>0?fP(value/co.price-1):'N/A'}</td></tr>`;
  return `<div id="printable">
    ${execSummary(a)}${statusStrip(a)}
    ${panel('VALUATION & DECISION REVIEW',`<h2>${esc(co.name)} · ${esc(co.ticker)}</h2>${reviewSummary(a)}<div class="note">${esc(decision.rating)} · Investment sizing withheld until review is complete. Model version: VANTAGE 2.0 · ${esc(co.cur)} · ${esc(co.ltm?.basis||'UNAVAILABLE')} reference period ending ${esc(co.ltm?.asOf||'unavailable')}.</div>`)}
    ${panel('VALUATION RANGE & DOWNSIDE',`<table class="dt"><tr><th>Method</th><th>Value / share</th><th>Upside to current price</th></tr>${metric('Current price',co.price)}${metric('DCF base',d.price)}${metric('Trading comps',C.blend)}${metric('Verified precedents',a.precPx)}${scen.map(s=>metric(`${s.nm} (${fP(s.prob,1)})`,s.price)).join('')}${metric('Probability-weighted',ledgerRes.v_pw)}</table><div class="note">${d.error?esc(d.error):`Terminal value ${fP(d.tvShare)} of EV. WACC ${fP(b.wacc)}. CAPM cost of equity ${fP(decision.Re)}. Annualized return illustration uses ${a.irm.horizonYears} years to fair-value realization; this is an explicit assumption, not a forecast price target.`}</div>`)}
    ${panel('REVIEW FINDINGS',`<ul>${review.blockers.map(x=>`<li>${esc(x)}</li>`).join('')||'<li>No automated blockers; inspect the independent review record.</li>'}</ul><div class="note">${review.warnings.map(esc).join('<br>')}</div>`)}
    ${panel('OPERATING FORECAST & CASH RECONCILIATION',statementTable(a))}
    ${panel('SOURCE DOCUMENTS',`<table class="dt"><tr><th>Source</th><th>Period</th><th>Accessed</th></tr>${a.dossier.sources.map(s=>`<tr><td><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.id)}</a></td><td>${esc(s.period)}</td><td>${esc(s.accessedAt)}</td></tr>`).join('')||'<tr><td colspan="3">No source register. Provider data alone does not establish source reconciliation.</td></tr>'}</table><div class="note">${esc(co.prov)} data · ${esc(co.source||'synthetic demo')} · retrieved ${esc(co.retrievedAt||'not recorded')}. Valuation outputs are calculated from reported, assumed or synthetic inputs as disclosed; calculated provenance does not make inputs verified.</div>`)}
    ${panel('QUALITY OF EARNINGS — NORMALIZED EBITDA BRIDGE',`<table class="dt"><tr><th>QoE line</th><th>Type</th><th>Amount</th><th>Source</th></tr><tr class="hl"><td>Reported LTM EBITDA</td><td>—</td><td class="mono">${fM(qoe.reportedEbitda,co.cur)}</td><td class="faint">${esc(co.ltm?.basis||'')}</td></tr>${qoe.lines.map(l=>`<tr><td>${esc(l.label||'unlabeled adjustment')}</td><td>${esc(l.type)}</td><td class="mono">${fM(l.amount,co.cur)}</td><td>${l.sourced?`<a href="#" class="faint">${esc(l.sourceId)}</a>`:'<span class="st st-err">UNSOURCEDED</span>'}</td></tr>`).join('')}<tr class="hl"><td><b>Normalized EBITDA</b></td><td>—</td><td class="mono"><b>${fM(qoe.normalizedEbitda,co.cur)}</b></td><td class="faint">${esc(qoe.unsourced.length?qoe.unsourced.length+' unsourced line(s)':'all sourced')}</td></tr></table><div class="note">${esc(qoe.why)}</div>`)}
    ${panel('TRANSACTION PROCESS TRACK',`<table class="dt"><tr><th>Date</th><th>Stage</th><th>Counterparty</th><th>Note</th></tr>${proc.entries.map(p=>`<tr><td class="mono">${esc(p.date)}</td><td>${esc(p.stage)}</td><td>${esc(p.counterparty||'—')}</td><td>${esc(p.note||'')}</td></tr>`).join('')||'<tr><td colspan="4" class="faint">No dated process milestones recorded.</td></tr>'}</table><div class="note">${esc(proc.why)}</div>`)}
    <div class="mcbar"><button class="abtn" data-tab="review">Open review workbench</button><button class="abtn" data-act="print">Print / export PDF</button><button class="abtn" data-act="exportxlsx">Excel model (live formulas)</button><button class="abtn" data-act="exportpptx">IC deck (PPTX)</button><button class="abtn" data-act="exportcsv">Export valuation CSV</button><button class="abtn" data-act="exportcase">Export review package</button></div>
  </div>`;
}
