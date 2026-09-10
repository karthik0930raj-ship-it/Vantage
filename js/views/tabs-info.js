import { S, baseFor, scenFor, irmFor } from '../state.js';
import { byTicker } from '../data.js';
import { dcf, compsAnalysis, audit, runScen, h4 } from '../engines.js';
import { fN, fM, fP, fX, mulberry, hsh, sum, safeDiv, cagr } from '../utils.js';
import { precPrice } from './tabs-valuation.js';
import { ratingDecision, positionSizing, riskIndex, computeDispersion } from '../irm.js';
import { panel, render } from './shell.js';
import { fetchFilings, FILINGS_CACHE, fetchNews, NEWS_CACHE } from '../loader.js';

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
   ['Implied equity',fM(C.evEbitda?.eq,co.cur),'EV − net debt'],
   ['Implied share price',fN(C.evEbitda?.price,2),'÷ diluted shares'],
   ['Blended comps value',fN(C.blend,2),'mean of implied prices'],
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
  const co=byTicker(S.t),b=baseFor(S.t),d=dcf(b),C=compsAnalysis(co,S.excl);
  const scen=runScen(co,b,scenFor(S.t)),wv=sum(scen.map(s=>s.price*s.prob));
  const prec=precPrice(co),mcr=S.mc.res;
  const px=co.price,up=wv/px-1;
  const lev=safeDiv(co.debt-co.cash,co.ltm.ebitda),ic=safeDiv(h4(co).ebitda,h4(co).interest);

  // IRM 2026-01 Pipeline Integration
  const irm = irmFor(S.t);
  const D = computeDispersion(scen[2].price, scen[0].price);
  const tvPct = d.tvShare || 0.60;
  const riskRows = [
    { p: co.debt > co.cash * 3 ? 3 : 2, i: 3 },
    { p: lev > 5 ? 3 : 2, i: ic < 1.5 ? 3 : 2 },
    { p: 2, i: 2 },
    { p: 2, i: 2 },
    { p: co.sector === 'Telecommunications' || co.sector === 'Banking' ? 3 : 2, i: 3 },
    { p: 2, i: 2 },
    { p: co.debt > co.cash * 4 ? 3 : 1, i: 2 }
  ];
  const rIdxRes = riskIndex(co, riskRows);
  const irmDecision = ratingDecision({
    P: px,
    V_base: d.price,
    V_bear: scen[0].price,
    V_PW: wv,
    V_CW: C.blend || d.price,
    R_idx: rIdxRes.r_idx,
    D: D,
    coverage: ic || 99,
    ndEbitda: lev || 0,
    tvPct: tvPct,
    B: irm.B,
    L: irm.L,
    Re: b.wacc ? b.wacc * 1.15 : 0.125
  });
  const rec = irmDecision.dualRating || irmDecision.rating;
  const recCls = rec.includes('SPEC') ? 'rec-spec' : rec.includes('BUY') ? 'rec-buy' : rec.includes('SELL') ? 'rec-sell' : 'rec-hold';

  const adv = co.adv || (co.vol ? co.vol * px : 5000000);
  const irmSizing = positionSizing({
    outcomes: [
      { p: 0.10, r: -1.0 },
      { p: 0.20, r: scen[0].price / px - 1 },
      { p: 0.50, r: d.price / px - 1 },
      { p: 0.20, r: scen[2].price / px - 1 }
    ],
    bMax: irm.bMax,
    lMax: 1.0,
    lambda: irm.lambda,
    adv: adv,
    nav: irm.nav,
    buffer: irm.buffer
  });

  const vals=[C.blend,prec,d.price,wv].filter(v=>v!=null&&isFinite(v));
  const lo=Math.min(...vals),hi=Math.max(...vals);
  return`<div id="printable">
  ${panel('VANTAGE VALUATION — INVESTMENT COMMITTEE SUMMARY',`
    <div style="display:flex;gap:24px;flex-wrap:wrap;align-items:center;padding:6px 0 14px">
     <div><div class="faint" style="font-size:10px;letter-spacing:1px">COMPANY</div><b style="font-size:16px">${co.name}</b><br><span class="tk mono amber">${co.ticker} · ${co.exch}</span></div>
     <div><div class="faint" style="font-size:10px">CURRENT PRICE</div><b class="num" style="font-size:16px">${fN(px,2)}</b></div>
     <div><div class="faint" style="font-size:10px">PROB-WEIGHTED FAIR VALUE</div><b class="num amber" style="font-size:16px">${fN(wv,2)}</b></div>
     <div><div class="faint" style="font-size:10px">UPSIDE / DOWNSIDE</div><b class="num ${up>=0?'pos':'neg'}" style="font-size:16px">${fP(up,1)}</b></div>
     <div><div class="faint" style="font-size:10px">FAIR VALUE RANGE</div><b class="num" style="font-size:16px">${fN(lo,2)} — ${fN(hi,2)}</b></div>
     <div style="margin-left:auto;text-align:right"><div class="faint" style="font-size:10px">IRM 2026-01 RATING · RISK · SIZE CAP</div>
       <span class="rec ${recCls}">${rec}</span>
       <div style="margin-top:4px">
         <span class="badge ${rIdxRes.tier==='VERY HIGH'?'b-demo':'b-live'}" style="vertical-align:2px">${rIdxRes.tier} RISK</span>
         <span class="badge b-live" style="vertical-align:2px;margin-left:4px">SIZE CAP: ≤ ${fP(irmSizing.s, 1)}</span>
       </div>
     </div>
    </div>`)}
  <div class="grid2" style="margin-top:16px">
   ${panel('VALUATION SUMMARY',`<table class="dt">
     ${[['Trading comps (blend)',C.blend],['Precedent transactions',prec],['DCF (base case)',d.price],['Scenario — bear (30%·editable)',scen[0].price],['Scenario — base',scen[1].price],['Scenario — bull',scen[2].price],['Probability-weighted',wv]]
      .map(([l,v])=>`<tr><td>${l}</td><td>${fN(v,2)}</td><td class="${(v/px-1)>=0?'pos':'neg'}">${fP(v/px-1,0)}</td></tr>`).join('')}
     <tr class="hl"><td>Current price</td><td>${fN(px,2)}</td><td>—</td></tr></table>`)}
   ${panel('KEY CREDIT & OPERATING METRICS',`<table class="dt">
     ${[['Net debt / EBITDA',fX(lev)],['Interest coverage',fX(ic)],['EBITDA margin (FY)',fP(h4(co).ebitda/h4(co).revenue)],
        ['Revenue CAGR (4Y)',fP(cagr(co.hist[0].revenue,h4(co).revenue,4))],['LTM revenue',fM(co.ltm.revenue,co.cur)],['LTM EBITDA',fM(co.ltm.ebitda,co.cur)],
        ['WACC (CAPM build)',fP(b.wacc,2)],['Terminal growth',fP(b.tgr,1)]]
      .map(([l,v])=>`<tr><td>${l}</td><td class="amber">${v}</td></tr>`).join('')}</table>`)}
  </div>
  <div style="margin-top:16px">${panel('INVESTMENT THESIS — generated from engine outputs',`
    <div class="grid2"><div>
     <b class="pos">POSITIVE DRIVERS</b><ul style="margin:8px 0 0 18px;line-height:1.9;font-size:12px">
      <li>DCF base case of <b>${fN(d.price,2)}</b> implies ${fP(d.price/px-1,0)} ${d.price>px?'upside':'downside'} on current price under your assumptions.</li>
      <li>Peer-median EV/EBITDA of ${fX(C.st.evEbitda?.median)} applied to LTM EBITDA of ${fM(co.ltm.ebitda,co.cur)} supports ${fN(C.evEbitda?.price,2)}/sh before leverage adjustments.</li>
      <li>Probability-weighted value ${fN(wv,2)} embeds a ${fP(scen[2].prob,0)} bull case at ${fN(scen[2].price,2)}.</li>
      ${mcr?`<li>Monte Carlo (${mcr.runs.toLocaleString()} runs): ${fP(mcr.px.filter(p=>p>px).length/mcr.runs,0)} of the distribution sits above the market price.</li>`:''}
     </ul></div><div>
     <b class="neg">KEY RISKS</b><ul style="margin:8px 0 0 18px;line-height:1.9;font-size:12px">
      <li>Leverage at ${fX(lev)} net debt/EBITDA ${lev>4?'— equity value is highly sensitive to EV assumptions':''}.</li>
      ${ic&&ic<1.5?`<li>Interest coverage of ${fX(ic)} ${ic<1?'— EBITDA does not cover interest; structurally dependent on external funding.':''}</li>`:''}
      <li>${d.tvShare>0.65?`Terminal value is ${fP(d.tvShare,0)} of EV — valuation hinges on WACC (${fP(b.wacc)}) and terminal growth (${fP(b.tgr)}).`:''}</li>
      <li>Comps blend of ${fN(C.blend,2)} ${C.blend<px?'sits below market — the market is pricing execution beyond relative-value metrics.':'anchors valuation near market levels.'}</li>
     </ul></div></div>
    <div class="note b">CATALYSTS: earnings prints vs consensus (ESTIMATES tab); leverage trajectory vs the ${fX(lev)} starting point; scenario probabilities re-anchored each quarter; peer multiple re-rating.</div>`)}
  </div>
  <div style="margin-top:16px">${panel('ASSUMPTIONS, DATA SOURCES & DISCLAIMER',`
   <div class="grid2"><div><b>Key assumptions (editable on DCF tab)</b>
    <table class="dt" style="margin-top:8px">${[['Valuation currency',co.cur],['Forecast horizon','5 years'],['Revenue growth Y1–3',fP(b.growth[0])],['EBITDA margin',fP(b.margin[0])],['Tax rate',fP(b.tax,0)],['WACC',fP(b.wacc,2)],['Terminal method',b.tvMethod==='GORDON'?'Gordon growth':'Exit multiple'],['Terminal growth',fP(b.tgr,1)]]
     .map(([a,c])=>`<tr><td>${a}</td><td class="amber">${c}</td></tr>`).join('')}</table></div>
   <div><b>Data sources</b><div class="note" style="margin-top:8px">Company financials & prices: VANTAGE demo provider (deterministic sample data — <b>not real market data</b>). Risk-free rate & ERP: modeling assumptions shown on the DCF tab. In LIVE mode: FMP / Finnhub / Polygon / Tiingo (market & financials), FRED & RBI (rates), SEC EDGAR & exchange feeds (filings), licensed M&A databases (transactions). Every number is traceable via the MODEL tab lineage viewer.<br><br><b>Disclaimer:</b> initial-stage screening valuation, not a fairness opinion. Demo data must not be used for any investment decision. Not investment advice.</div></div></div>`)}
  </div>
  <div class="mcbar" style="margin-top:14px;justify-content:flex-end">
    <button class="abtn pri" data-act="print">⎙ PRINT / EXPORT PDF</button>
    <button class="abtn" data-act="exportcsv">⬇ EXPORT CSV (valuation summary)</button></div>
  </div>`;
}
