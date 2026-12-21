import {importPanel} from '../openbb.js';
import { S, baseFor } from '../state.js';
import { byTicker, UNIVERSE } from '../data.js';
import { cagr, safeDiv, fM, fS, fP, fX, fN, provTag, getProvTag, mulberry, hsh, clamp } from '../utils.js';
import { h4, peerMultiples, netClaims } from '../engines.js';
import { whyBtn, panel } from './shell.js';
import { FILINGS_CACHE, fetchEstimates, fetchRecommendations } from '../loader.js';

const difference=(a,b)=>[a,b].every(Number.isFinite)?a-b:null;
const derivedMoney=(value,currency)=>Number.isFinite(value)?fM(value,currency):'UNAVAILABLE';

export function tOverview(){
  const co=byTicker(S.t),h=co.hist;
  const rC=cagr(h[0].revenue,h[4].revenue,4),eC=cagr(h[0].ebitda,h[4].ebitda,4);
  const nd=[co.debt,co.cash].every(Number.isFinite)?co.debt-co.cash:null,ic=safeDiv(h[4].ebitda,h[4].interest);
  let latest10K = null;
  if (co.country === 'United States' && window.__edgar?.configured) {
    const cachedF = FILINGS_CACHE.get(co.ticker);
    if (cachedF && cachedF.filings) {
      latest10K = cachedF.filings.find(f => f.form === '10-K' || f.form === '10-K/A');
    }
  }
  const stats=[
    ['Market cap',fM(peerMultiples(co).mc,co.cur), getProvTag(co,'marketCap','CALC')],
    ['Enterprise value',fM(peerMultiples(co).ev,co.cur), getProvTag(co,'enterpriseValue','CALC')],
    ['Shares outstanding',fS(co.shares), getProvTag(co,'shares','DEMO')],
    ['EV / Reference EBITDA',fX(safeDiv(peerMultiples(co).ev,co.ltm.ebitda)), getProvTag(co,'evLtmEbitda','CALC')],
    [`Revenue (${co.ltm?.basis||'UNAVAILABLE'})`,derivedMoney(co.ltm.revenue,co.cur), getProvTag(co,'ltmRevenue','CALC')],
    [`EBITDA (${co.ltm?.basis||'UNAVAILABLE'})`,derivedMoney(co.ltm.ebitda,co.cur), getProvTag(co,'ltmEbitda','CALC')],
    ['EBITDA margin (FY)',fP(safeDiv(h[4].ebitda,h[4].revenue)), getProvTag(co,'ebitdaMargin','CALC')],
    ['Net margin (FY)',fP(safeDiv(h[4].netIncome,h[4].revenue)), getProvTag(co,'netMargin','CALC')],
    ['Revenue CAGR 4Y',fP(rC), getProvTag(co,'revCagr','CALC')],
    ['EBITDA CAGR 4Y',fP(eC), getProvTag(co,'ebitdaCagr','CALC')],
    ['Net debt',fM(nd,co.cur), getProvTag(co,'netDebt','CALC')],
    ['Net debt / EBITDA',fX(safeDiv(nd,h[4].ebitda)), getProvTag(co,'netDebtEbitda','CALC')],
    ['Interest coverage',fX(ic), getProvTag(co,'interestCoverage','CALC')],
    ['ROE',fP(safeDiv(h[4].netIncome,h[4].equity)), getProvTag(co,'roe','CALC')],
    ['Dividend yield',fP(co.divYield), getProvTag(co,'divYield','DEMO')],
    ['Avg daily volume',fS(co.vol), getProvTag(co,'vol','DEMO')]
  ];
  return`<div class="grid2">
   ${panel('COMPANY PROFILE',`<div style="font-size:12px;line-height:1.7;color:var(--dim)">${co.description}</div>
     <p class="note">Prospective archive: ${co.observation?.status==='CAPTURED'?`captured ${co.observation.capturedAt} · local SHA-256 ${co.observation.sha256.slice(0,12)}… · not yet eligible for outcome validation`:co.observation?.status==='CAPTURE_FAILED'?'CAPTURE FAILED — provider response is not archived':co.prov==='LIVE'?'No fresh snapshot recorded for this response.':'Awaiting reported provider data.'}</p>
     ${latest10K ? `<div style="margin-top:8px;font-size:11px"><span class="prov p-rep">REPORTED</span> <a href="${latest10K.url}" target="_blank" rel="noopener" style="color:var(--amber);text-decoration:none">Latest 10-K: filed ${latest10K.filed} ↗</a></div>` : ''}
     <div class="statgrid" style="margin-top:12px;border:none;background:none;gap:8px">
      ${[['CEO',co.ceo],['Employees',fS(co.employees)],['Founded',co.founded],['Exchange',co.exch],['Country',co.country],['Accounting basis',co.country==='United States'?'US GAAP (SEC EDGAR)':'Ind AS / IFRS (assumed — flag comparability)']]
       .map(([l,v])=>`<div class="stat" style="background:var(--bg2);border:1px solid var(--border);border-radius:4px"><div class="l">${l}</div><div class="v" style="font-size:12px">${v??'Unavailable'}</div></div>`).join('')}</div>`)}
   ${panel('KEY STATISTICS',`<div class="statgrid">${stats.map(([l,v,pTag])=>`<div class="stat"><div class="l">${l}${pTag}</div><div class="v">${v}</div></div>`).join('')}</div>`)}
  </div>
  <div style="margin-top:16px">${panel('HISTORICAL SUMMARY (FY−4 → FY0)',histTable())}</div>
  <div class="note b">Historical analysis — revenue CAGR ${fP(rC)}, margin trend ${fP(safeDiv(h[0].ebitda,h[0].revenue))} → ${fP(safeDiv(h[4].ebitda,h[4].revenue))}. All figures computed by the metrics engine from the provider series. ${whyBtn('metrics',{})}</div>`;
}

export function histTable(){
  const co=byTicker(S.t),h=co.hist,y=()=>new Date().getFullYear();
  const row=(l,field,f,defP)=>`<tr><td>${l}${getProvTag(co,field,defP)}</td>${h.map(x=>{
    const v = f(x);
    return `<td>${v != null && v !== 'NaN' ? v : 'N/A'}</td>`;
  }).join('')}</tr>`;
  return`<table class="dt"><tr><th>Metric</th>${h.map(x=>`<th>${x.date||'Unavailable period'}</th>`).join('')}</tr>
   ${row('Revenue','revenue',x=>fM(x.revenue,co.cur),'DEMO')}
   ${row('EBITDA','ebitda',x=>fM(x.ebitda,co.cur),'CALC')}
   ${row('EBITDA margin','ebitdaMargin',x=>fP(safeDiv(x.ebitda,x.revenue)),'CALC')}
   ${row('EBIT','ebit',x=>fM(x.ebit,co.cur),'CALC')}
   ${row('Interest expense','interest',x=>fM(x.interest,co.cur),'DEMO')}
   ${row('Net income','netIncome',x=>fM(x.netIncome,co.cur),'CALC')}
   ${row('Capex','capex',x=>fM(x.capex,co.cur),'DEMO')}
   ${row('Gross debt','debt',x=>fM(x.debt,co.cur),'DEMO')}
   ${row('Cash','cash',x=>fM(x.cash,co.cur),'DEMO')}
   ${row('Net debt / EBITDA','netDebtEbitda',x=>fX(safeDiv(difference(x.debt,x.cash),x.ebitda)),'CALC')}
   ${row('Interest coverage','interestCoverage',x=>fX(safeDiv(x.ebitda,x.interest)),'CALC')}
  </table>`;
}

export function tMarkets(){
  const co=byTicker(S.t);
  return`<div class="grid2">
   ${panel(`PRICE HISTORY — ${co.prov==='DEMO'?'1Y fictional training walk':'historical series unavailable'}`,`<canvas id="pxchart" height="300"></canvas>
     <div class="mcbar" style="justify-content:center;margin-top:6px">${['1M','3M','1Y'].map(tf=>`<button class="abtn ${tf==='1Y'?'on':''}" data-tf="${tf}">${tf}</button>`).join('')}</div>`)}
   ${panel('TRADING SNAPSHOT',`<table class="dt">
     ${[['Last price',fN(co.price,2)+getProvTag(co,'price','DEMO')],
        ['Day change',(fN(co.chg,2)+' ('+fP(safeDiv(co.chg,co.price),2)+')')+getProvTag(co,'chg','DEMO')],
        ['Volume',fS(co.vol)+getProvTag(co,'vol','DEMO')],
        ['52W high',fN(co.hi52,1)+getProvTag(co,'hi52','DEMO')],
        ['52W low',fN(co.lo52,1)+getProvTag(co,'lo52','DEMO')],
        ['Beta',fN(co.beta,2)+getProvTag(co,'beta','DEMO')],
        ['Market cap',fM(peerMultiples(co).mc,co.cur)+getProvTag(co,'marketCap','CALC')],
        ['Enterprise value',fM(peerMultiples(co).ev,co.cur)+getProvTag(co,'enterpriseValue','CALC')],
        ['EV / Reference EBITDA',fX(safeDiv(peerMultiples(co).ev,co.ltm.ebitda))+getProvTag(co,'evLtmEbitda','CALC')]]
      .map(([l,v])=>`<tr><td>${l}</td><td>${v}</td></tr>`).join('')}</table>
     <div class="note">In LIVE mode this panel carries live quote data directly from FMP. Technical indicators never feed the fundamental engines unless explicitly selected.</div>`)}
  </div>`;
}

export function tFinancials(){return panel('OpenBB · Annual filing reconciliation',importPanel(S.t))+historicalStatements();}
function historicalStatements(){
  const co=byTicker(S.t);
  return`<div class="grid2">
   ${panel('INCOME STATEMENT (FY−4 → FY0)',`<table class="dt">
    ${[['Revenue','revenue',x=>fM(x.revenue,co.cur),'DEMO'],
       ['EBITDA','ebitda',x=>fM(x.ebitda,co.cur),'CALC'],
       ['D&A','da',x=>fM(x.da,co.cur),'CALC'],
       ['EBIT','ebit',x=>fM(x.ebit,co.cur),'CALC'],
       ['Interest','interest',x=>fM(x.interest,co.cur),'DEMO'],
       ['Pre-tax','preTax',x=>derivedMoney(difference(x.ebit,x.interest),co.cur),'CALC'],
       ['Net income','netIncome',x=>fM(x.netIncome,co.cur),'CALC']]
     .map(([l,field,f,p])=>`<tr><td>${l}${getProvTag(co,field,p)}</td>${co.hist.map(x=>`<td>${f(x)}</td>`).join('')}</tr>`).join('')}
    <tr class="hl"><td>Reference revenue (${co.ltm?.basis||'UNAVAILABLE'}) ${getProvTag(co,'ltmRevenue','CALC')}</td><td colspan="4" class="faint" style="font-family:var(--sans);font-size:10px;text-align:left">Canonical ${co.ltm?.basis||'UNAVAILABLE'} financials ending ${co.ltm?.asOf||'unknown'}; LTM requires four matched quarters.</td><td>${derivedMoney(co.ltm?.revenue,co.cur)}</td></tr>
    <tr class="hl"><td>Reference EBITDA (${co.ltm?.basis||'UNAVAILABLE'}) ${getProvTag(co,'ltmEbitda','CALC')}</td><td colspan="4" class="faint" style="font-family:var(--sans);font-size:10px;text-align:left">Same canonical period basis.</td><td>${derivedMoney(co.ltm?.ebitda,co.cur)}</td></tr>
   </table>${whyBtn('ltm',{})}`)}
   ${panel('BALANCE SHEET & CASH FLOW (latest FY)',`<table class="dt">
    ${[['Gross debt','debt',fM(co.debt,co.cur),'DEMO'],
       ['Cash & equivalents','cash',fM(co.cash,co.cur),'DEMO'],
       ['Net debt','netDebt',derivedMoney(difference(co.debt,co.cash),co.cur),'CALC'],
       ['Total assets','assets',fM(h4(co).assets,co.cur),'DEMO'],
       ['Total liabilities','liab',fM(h4(co).liab,co.cur),'DEMO'],
       ['Book equity','equity',fM(h4(co).equity,co.cur),'CALC'],
       ['CFO','cfo',fM(h4(co).cfo,co.cur),'CALC'],
       ['Capex','capex',fM(h4(co).capex,co.cur),'DEMO'],
       ['FCF (CFO−Capex)','fcf',derivedMoney(difference(h4(co).cfo,h4(co).capex),co.cur),'CALC']]
     .map(([l,field,v,p])=>`<tr><td>${l}${getProvTag(co,field,p)}</td><td>${v}</td></tr>`).join('')}</table>
    <div class="note">Normalized internal units; display in ${co.cur}. In LIVE mode: INR/USD/EUR/GBP/JPY/AED/SGD with unit toggles (Actual/K/M/B/T).</div>`)}
  </div>
  <div style="margin-top:16px">${panel('FULL HISTORICAL TABLE',histTable())}</div>`;
}

export async function tEstimatesAsync(ticker) {
  // Lazy fetch on first tab open — not on company load (budget discipline)
  const [estData, recData] = await Promise.all([
    fetchEstimates(ticker),
    fetchRecommendations(ticker)
  ]);
  const el = document.getElementById('estimates-panel');
  if (el) el.innerHTML = _renderEstimatesPanel(ticker, estData, recData);
}

function _renderEstimatesPanel(ticker, est, rec) {
  const fmtV = (v, cur) => {
    if (v == null) return 'N/A';
    if (Math.abs(v) >= 1e9) return (v / 1e9).toFixed(1) + 'B';
    if (Math.abs(v) >= 1e6) return (v / 1e6).toFixed(1) + 'M';
    return v.toFixed(2);
  };
  const pTag = (prov, src) => `<span class="prov p-rep" title="${src || 'FMP'}">${prov}</span>`;
  const unavTag = () => `<span class="prov p-demo">UNAVAILABLE</span>`;

  // ── UNAVAILABLE states ──
  if (!est || est.error) {
    const reason = est?.reason || 'Analyst estimates unavailable';
    const badge = est?.error === 'UPGRADE_REQUIRED' ? 'UPGRADE_REQUIRED'
                : est?.error === 'NO_COVERAGE'      ? 'NO_COVERAGE'
                : est?.error === 'RATE_LIMITED'     ? 'RATE_LIMITED'
                : est?.error === 'NOT_CONFIGURED'   ? 'NOT_CONFIGURED'
                : 'UNAVAILABLE';
    return `${panel('CONSENSUS ESTIMATES ' + unavTag(),
      `<div class="note b" style="margin:0">${reason}</div>
       <table class="dt" style="margin-top:12px">
        <tr><th>Metric</th><th>FY+1</th><th>FY+2</th><th>FY+3</th></tr>
        ${['Revenue','EBITDA','EPS'].map(m =>
          `<tr><td>${m}</td><td>${unavTag()}</td><td>${unavTag()}</td><td>${unavTag()}</td></tr>`
        ).join('')}
       </table>`
    )}`;
  }

  // ── LIVE state ──
  const { years, priceTarget, lastUpdated, stale, ageMin, source } = est;
  const staleSuffix = stale ? ` <span style="font-size:10px;color:var(--amber)">STALE (${ageMin}m)</span>` : '';
  const updatedLine = lastUpdated
    ? `<div style="font-size:10px;color:var(--dim);margin-top:4px">Last updated: ${new Date(lastUpdated).toLocaleString()}${staleSuffix}</div>`
    : '';

  const colHdrs = years.map(y => `<th>${y.label} (${y.fiscalYear})</th>`).join('');

  const metricRow = (label, field, analystKey) => {
    const cells = years.map(y => {
      const m = y[field];
      if (!m) return `<td>${unavTag()}</td>`;
      return `<td><span style="color:var(--dim);font-size:10px">L: </span>${fmtV(m.low)}<br>
              <span style="color:var(--fg)"><b>${fmtV(m.avg)}</b></span><br>
              <span style="color:var(--dim);font-size:10px">H: </span>${fmtV(m.high)}<br>
              ${pTag('REPORTED · FMP')}</td>`;
    }).join('');
    const analystCnt = years[0]?.analysts?.[analystKey];
    const analystStr = analystCnt != null ? `${analystCnt} analysts` : '—';
    return `<tr><td><b>${label}</b><br><span style="font-size:10px;color:var(--dim)">${analystStr}</span></td>${cells}</tr>`;
  };

  const tableRows = [
    metricRow('Revenue', 'revenue', 'revenue'),
    metricRow('EBITDA',  'ebitda',  null),       // FMP doesn't report EBITDA analyst count
    metricRow('EPS',     'eps',     'eps')
  ].join('');

  const priceTargetRow = priceTarget
    ? `<div style="margin-top:10px;font-size:12px">
        <b>Price target consensus</b> ${pTag('REPORTED · FMP')}:
        Low <b>${priceTarget.low ?? 'N/A'}</b> &nbsp;·&nbsp;
        Avg <b>${priceTarget.avg ?? 'N/A'}</b> &nbsp;·&nbsp;
        Median <b>${priceTarget.median ?? 'N/A'}</b> &nbsp;·&nbsp;
        High <b>${priceTarget.high ?? 'N/A'}</b>
      </div>`
    : '';

  const estPanel = panel(
    `CONSENSUS ESTIMATES ${pTag('REPORTED · FMP')}`,
    `<div class="note" style="margin-bottom:8px">Column header "Avg (consensus)" = analyst mean, not median. FMP does not report analyst count for EBITDA row.</div>
     <table class="dt">
       <tr><th>Metric</th>${colHdrs}</tr>
       ${tableRows}
     </table>
     ${priceTargetRow}
     ${updatedLine}`
  );

  // ── Finnhub recommendation panel (secondary, silent omission if unavailable) ──
  let recPanel = '';
  if (rec && !rec.error && Array.isArray(rec.months) && rec.months.length > 0) {
    const recHdrs = rec.months.map(m => `<th>${m.period}</th>`).join('');
    const mkRow = (label, key) => `<tr><td>${label}</td>${rec.months.map(m => `<td>${m[key] ?? 0}</td>`).join('')}</tr>`;
    recPanel = panel(
      `ANALYST RECOMMENDATIONS <span class="prov p-rep" title="Finnhub">REPORTED · FINNHUB</span>`,
      `<div class="note" style="margin-bottom:8px;color:var(--amber)">
         Recommendation trend (buy/hold/sell counts) — <b>not estimate revisions.</b> These are analyst rating changes, distinct from consensus estimates above.
       </div>
       <table class="dt">
         <tr><th>Rating</th>${recHdrs}</tr>
         ${mkRow('Strong Buy', 'strongBuy')}
         ${mkRow('Buy',        'buy')}
         ${mkRow('Hold',       'hold')}
         ${mkRow('Sell',       'sell')}
         ${mkRow('Strong Sell','strongSell')}
       </table>`
    );
  }

  return estPanel + (recPanel ? `<div style="margin-top:16px">${recPanel}</div>` : '');
}

export function tEstimates(){
  const co = byTicker(S.t);
  const tk = co.ticker;

  // Trigger lazy fetch; re-render panel when it resolves
  tEstimatesAsync(tk).catch(()=>{});

  // Check if we already have cached estimates
  const cached = window.__estimates?.[tk];
  if (cached) {
    const recCached = window.__recommendations?.[tk];
    return `<div id="estimates-panel">${_renderEstimatesPanel(tk, cached, recCached)}</div>`;
  }

  // Loading state — no synthetic data, no fabrication
  return `<div id="estimates-panel">${panel('CONSENSUS ESTIMATES',
    '<div class="note b" style="margin:0">Loading analyst estimates from FMP…</div>'
  )}</div>`;
}



import {peerBook,peerView} from '../msft-peers.js';
import {download as savePeerBook} from './report.js';
if(typeof document!=='undefined')document.addEventListener('click',event=>{
  if(event.target.id==='ms-peer-export')savePeerBook('MSFT-Peers.xlsx',peerBook(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
});
export function tPeers(){
  return panel('OpenBB · Forward trading comps',importPanel(S.t,true))+(S.t==='MSFT'?panel('Microsoft • Historical filing comparison',peerView()):'')+discovery();
}
function discovery(){
  const co=byTicker(S.t);
  const peers=Object.values(UNIVERSE).filter(c=>c.sector===co.sector&&c.ticker!==co.ticker);
  return`${panel(`PEER DISCOVERY — sector candidates, not approved comparables`,
   `<table class="dt"><tr><th>Company</th><th>Ticker</th><th>Country</th><th>Business comparability</th><th>Status</th><th></th></tr>
    ${peers.map(p=>{const on=!S.excl.has(p.ticker);return`<tr class="${on?'':'faint'}"><td>${p.name}</td><td>${p.ticker}</td><td>${p.country}</td>
      <td>See sourced revenue mix and economic review in COMPS</td>
      <td>${on?'<span class="pos">IN SET</span>':'<span class="faint">EXCLUDED</span>'}</td>
      <td><button class="abtn" data-peer="${p.ticker}">${on?'REMOVE':'ADD'}</button></td></tr>`}).join('')}
   </table>
   <div class="note b">Candidates must pass provenance, period and date checks before entering COMPS. No size-based score implies business comparability. Excluded peers are removed from every multiple statistic and implied valuation.</div>`)}`;
}
