import { tWorkbench } from './tabs-workbenches.js';
import { tReview } from './tabs-review.js';
import { tBuyout } from './tabs-buyout.js';
import { explorerHTML, bindExplorer } from './explorer.js';
import { $, fN, fP, fM, fS } from '../utils.js';
import { fetchMarketIndices } from '../loader.js';
import { S } from '../state.js';
import { indices, marketStatus, byTicker } from '../data.js';
import { afterTab } from './charts.js';

import { tOverview, tMarkets, tFinancials, tEstimates, tPeers } from './tabs-core.js';
import { tComps, tValuation, tDcf } from './tabs-valuation.js';
import { tLbo, tMa, tRisks } from './tabs-deals.js';
import { tNews, tFilings, tModel, tReport } from './tabs-info.js';
import { tIrm } from './tabs-irm.js';

/* =====================================================================
   RENDER
   ===================================================================== */
export function render(){
  const v=$('#view');
  if(!v) return;
  document.body.dataset.view=S.view;
  if(S.view==='home')v.innerHTML=homeHTML();
  else v.innerHTML=coHTML();
  bindView();
  if(S.view==='co')afterTab();
}

function bindView(){
  bindExplorer();
  // Keep every period readable when tables reflow into mobile records.
  document.querySelectorAll('#content table').forEach(table=>{
    const rows=Array.from(table.rows||[]),header=rows.find(row=>row.querySelector('th'));
    const labels=header?Array.from(header.cells).map(cell=>cell.textContent.trim()):[];
    table.classList.add('responsive-table');
    rows.forEach(row=>{let column=0;Array.from(row.cells).forEach((cell,index)=>{
      if(cell.tagName==='TD'&&index>0&&cell.colSpan===1&&labels[column])cell.dataset.label=labels[column];
      column+=cell.colSpan||1;
    });});
  });
  document.querySelectorAll('#content .inrow').forEach((row,index)=>{
    const label=row.querySelector('label'),input=row.querySelector('input,select');
    if(label&&input){input.id=input.id||`model-field-${index}`;label.htmlFor=input.id;}
  });
}

/* ---- Index tile helpers ---- */
function ccySym(c) {
  if (c === 'USD') return '$';
  if (c === 'GBP') return '£';
  if (c === 'JPY') return '¥';
  if (c === 'INR') return '₹';
  if (c === 'EUR') return '€';
  return '';
}

function renderIndexTile(i) {
  if (i.loading) {
    return `<div class="idx idx-loading"><div class="n">${i.n}</div><div class="v num" style="color:var(--dim);font-size:11px">loading…</div><div class="c num" style="color:var(--faint)">—</div></div>`;
  }
  if (i.unavailable) {
    return `<div class="idx idx-unavail" title="Requires FMP paid plan"><div class="n">${i.n}</div><div class="v num" style="color:var(--dim);font-size:11px">UNAVAILABLE</div><div class="c num" style="color:var(--faint)">premium</div></div>`;
  }
  const sym = ccySym(i.c);
  const vStr = sym + fN(i.v, i.c === 'JPY' ? 0 : 2);
  const chAbs = i.ch != null ? Math.abs(i.ch) : 0;
  const chPct = i.p != null ? i.p * 100 : null;
  const dir = (i.ch == null || i.ch >= 0) ? 'pos' : 'neg';
  const arrow = (i.ch == null || i.ch >= 0) ? '▲' : '▼';
  const staleTag = i.stale ? ' <span style="font-size:9px;color:var(--amber)">STALE</span>' : '';
  return `<div class="idx"><div class="n">${i.n}${staleTag}</div>
    <div class="v num">${vStr}</div>
    <div class="c num ${dir}">${arrow} ${sym}${fN(chAbs, i.c === 'JPY' ? 0 : 2)} (${chPct != null ? chPct.toFixed(2) : '—'}%)</div></div>`;
}

function getIdxHeaderSuffix(liveIndices) {
  if (!liveIndices) return '· loading…';
  if (!liveIndices.indices?.length) return '· unavailable';
  if (liveIndices.stale) {
    const m = liveIndices.ageMin || '?';
    return `· live · FMP · STALE (${m}m)`;
  }
  const t = liveIndices.asOf ? new Date(liveIndices.asOf).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '';
  return `· live · FMP${t ? ' · ' + t : ''}`;
}

let _homeIndicesFired = false;

export function homeHTML(){
  const idx=indices();const st=marketStatus();
  const liveIndices = window.__liveIndices || null;
  const hdrSuffix = getIdxHeaderSuffix(liveIndices);

  // Lazy-fire indices fetch on first home render; targeted DOM swap on arrival
  if (!_homeIndicesFired) {
    _homeIndicesFired = true;
    fetchMarketIndices().then(data => {
      const grid = document.getElementById('idxgrid');
      const hdr  = document.getElementById('idxhdr');
      if (!grid) return;
      const tiles = indices(); // re-read now that window.__liveIndices is set
      grid.innerHTML = tiles.map(renderIndexTile).join('')||'<div class="market-empty" role="status">Market data is unavailable. Check your data sources to connect market indices.</div>';
      if (hdr) hdr.textContent = getIdxHeaderSuffix(data);
    }).catch(() => {});
  }

  return`<main id="home">
   <section class="home-intro" aria-labelledby="home-title">
    <div><div class="home-kicker">Research, valuation and transaction analysis</div>
      <h1 id="home-title">Start with the company.<br><span>Build the case.</span></h1>
      <p class="tag">From reported financials to review-ready valuation. A considered workspace for company and transaction research.</p>
      <a class="explore-link" href="#universe">Explore the universe <span aria-hidden="true">↘</span></a>
    </div>
    <div class="home-launch"><div class="launch-heading">Your next conviction<br>starts with a question.</div><label for="hsearch">Open a company</label>
      <div id="homesearch"><span class="searchico" aria-hidden="true">↵</span>
        <input id="hsearch" aria-label="Search companies" placeholder="Company, ticker, or sector" autocomplete="off">
        <div id="ac"></div></div>
      <div id="examples">${['MSFT','AAPL','NVDA','IDEA','RELIANCE','HDFCBANK'].map(t=>`<button type="button" data-open="${t}">${t}${['MSFT','AAPL','NVDA'].includes(t)?' <span class="prov p-rep" title="Five selected historical lines checked; not every input or forecast">5 LINES CHECKED</span>':''}</button>`).join('')}</div>
   <div class="note" style="font-size:10px;margin-top:8px"><b>Evidence scope:</b> <a href="reports/RECONCILIATION.md">Five selected historical filing lines for MSFT · AAPL · NVDA reconciled in the stored reports</a> · <a href="docs/CASE-STORY.md">issuer case and limitations</a> · <a href="reports/IRM-VALIDATION.md">IRM study withdrawn; validation not established</a>. Forecasts and valuation inputs require separate evidence. Missing issuer data remains unavailable.</div>
      <div class="launch-foot">Search by name, ticker, or sector <kbd>/</kbd></div>
    </div>
   </section>

   ${explorerHTML()}
   <div class="sect"><h3>Market overview <span id="idxhdr" style="letter-spacing:0;color:var(--faint);text-transform:none">${hdrSuffix}</span>&nbsp;<span style="letter-spacing:0;color:var(--dim);font-size:9px;text-transform:none">· ${st}</span></h3>
   <div id="idxgrid">${idx.map(renderIndexTile).join('')||'<div class="market-empty" role="status">Market data is unavailable. Check your data sources to connect market indices.</div>'}</div></div>

   <section class="sect home-brief"><div><h2>Evidence first.<br>Judgment second.</h2>
    <div class="workflow-steps"><div><strong>Understand the business</strong><p>Reported financials, source filings, and peer selection.</p></div><div><strong>Test the valuation</strong><p>Trading comps, DCF, sensitivities, and transaction analysis.</p></div><div><strong>Make the case</strong><p>Risks, an explicit thesis, and independent review.</p></div></div></div>
    <aside class="environment"><h3>Research environment</h3><div class="demonote"><b>Know the basis of every number.</b>Real issuer figures require provider data or a documented imported case; missing feeds remain unavailable. Check the source and period in each workspace. Demonstration financials cannot produce an investment rating or position size.</div><button class="abtn" data-act="settings">Configure data sources <span aria-hidden="true">↗</span></button><p>Every calculated output retains its provenance and assumption trail.</p></aside>
   </section>
   <footer class="home-footer"><span>VANTAGE <span class="dim">/ Research workstation</span></span><span>Financial research & transaction modeling</span></footer>
  </main>`;
}

export function coHTML(){
  const co=byTicker(S.t);
  // Module routing: the sector determines which modules are offered. Financial-sector
  // companies get no LBO or M&A screens (FCFF/LBO are blocked for them by design);
  // the IRM track drives the rest. Nothing is hidden that the engines still support.
  const sector=(co.sector||'').toLowerCase();
  const financial=/bank|financial|insurance/.test(sector);
  const all=[['overview','OVERVIEW'],['markets','MARKETS'],['financials','FINANCIALS'],['estimates','ESTIMATES'],['peers','PEERS'],['comps','COMPS'],['valuation','VALUATION'],['dcf','DCF'],['lbo','LBO'],['ma','M&A'],['risks','RISKS'],['news','NEWS'],['filings','FILINGS'],['model','MODEL'],['review','REVIEW'],['report','REPORT'],['irm','IRM RATING']];
  all.splice(all.findIndex(([k])=>k==='lbo')+1,0,['buyout','SPONSOR IC'],['purchaseAccounting','PPA'],['credit','CREDIT'],['sotp','SOTP']);
  const hidden=new Set(financial?['lbo','buyout','ma']:[]);
  const tabs=all.filter(([k])=>!hidden.has(k));
  return`<div id="cohdr">
    <div><span class="nm">${co.name}</span><br><span class="tk">${co.ticker} · ${co.exch} · ${co.country} · ${co.sector}</span></div>
    <div><span class="px num">${co.cur==='INR'?'₹':co.cur==='USD'?'$':co.cur==='GBP'?'£':''}${fN(co.price,2)}</span> <span class="ch num ${co.chg>=0?'pos':'neg'}">${Number.isFinite(co.chg)?(co.chg>=0?'▲':'▼'):''} ${fN(Number.isFinite(co.chg)?Math.abs(co.chg):null,2)} (${fP(Number.isFinite(co.chg)&&co.price>0?co.chg/co.price:null,2)})</span></div>
    <div class="hstat">MARKET CAP<b>${fM([co.price,co.shares].every(Number.isFinite)?co.price*co.shares:null,co.cur)}</b></div>
    <div class="hstat">ENTERPRISE VALUE<b>${fM([co.price,co.shares,co.debt,co.cash].every(Number.isFinite)?co.price*co.shares+co.debt-co.cash:null,co.cur)}</b></div>
    <div class="hstat">SHARES<b>${fS(co.shares)}</b></div>
    <div class="hstat">BETA<b>${fN(co.beta,2)}</b></div>
    <div class="hstat">52W RANGE<b>${fN(co.lo52,1)} – ${fN(co.hi52,1)}</b></div>
    <div class="hstat">LAST UPDATED<b>${co.isLoadingLive ? 'loading live data…' : co.stale?`stale cache (${co.staleAge??'unknown'}s); ${co.retrievedAt||'original time unavailable'}`:co.prov==='LIVE'?`${co.source?.toUpperCase()||'PROVIDER'} · ${co.quoteFetchedAt||co.retrievedAt||'time unavailable'}`:co.prov==='DEMO'?'fictional training':'data unavailable'}</b></div>
    <span class="badge ${co.prov==='LIVE'&&!co.stale?'b-live':'b-demo'}" style="align-self:center">${co.stale?'STALE CACHE':co.prov==='LIVE'?(co.source?`LIVE · ${co.source.toUpperCase()}`:'LIVE DATA'):co.prov==='DEMO'?'FICTIONAL TRAINING':'DATA UNAVAILABLE'}</span>
  </div>
  <div id="tabbar">${tabs.map(([k,l])=>`<button class="tab ${S.tab===k?'on':''}" data-tab="${k}" aria-pressed="${S.tab===k}">${l}</button>`).join('')}</div>
  <div class="mobile-section"><label for="research-section">Research section</label><select id="research-section">${tabs.map(([k,l])=>`<option value="${k}" ${S.tab===k?'selected':''}>${l}</option>`).join('')}</select></div>
  <div class="note">${co.prov==='DEMO'?'SYNTHETIC DEMONSTRATION — no investment rating':`Reference financials: ${co.ltm?.basis||'UNAVAILABLE'} ending ${co.ltm?.asOf||'unknown'}. Source verification and independent review required.`}</div><div id="content">${tabHTML()}</div>
  <div class="foot">VANTAGE · Research and transaction modeling workstation. <span class="prov p-demo">DEMO</span> = sample data (not real). <span class="prov p-rep">REPORTED</span> = from provider. <span class="prov p-calc">CALC</span> = computed by engine (auditable). <span class="prov p-est">EST</span> = estimate, never reported. <span class="prov p-as">ASSUM</span> = user/model assumption. Not investment advice.</div>`;
}

export function whyBtn(fn,args,title){
  return`<span class="why" data-why="${fn}" data-args='${JSON.stringify(args||{})}' data-title="${title||''}">Why?</span>`;
}

export function panel(hd,body,extra){
  return`<div class="panel"><div class="hd"><span>${hd}</span>${extra||''}</div><div class="bd">${body}</div></div>`;
}

/* ---------------- tabs ---------------- */
import {microsoftPanel} from '../msft.js';
export function tabHTML(){
  const show=S.t==='MSFT' && ['overview','dcf','valuation','estimates','review','report'].includes(S.tab);
  return (show?microsoftPanel():'')+workspaceTab();
}
function workspaceTab(){
  switch(S.tab){
    case'review':return tReview();
    case'overview':return tOverview();
    case'markets':return tMarkets();
    case'financials':return tFinancials();
    case'estimates':return tEstimates();
    case'peers':return tPeers();
    case'comps':return tComps();
    case'valuation':return tValuation();
    case'dcf':return tDcf();
    case'lbo':return tLbo();
    case'buyout':return tBuyout();
    case'ma':return tMa();
    case'purchaseAccounting':case'credit':case'sotp':return tWorkbench(S.tab);
    case'risks':return tRisks();
    case'news':return tNews();
    case'filings':return tFilings();
    case'model':return tModel();
    case'report':return tReport();
    case'irm':return tIrm();
  }
}
