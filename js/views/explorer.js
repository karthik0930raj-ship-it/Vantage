import { RAW, byTicker } from '../data.js';
import { escapeHTML as esc, fM, fP } from '../utils.js';

const defaults={query:'',sector:'all',country:'all',source:'all',sort:'name',saved:false};
const state={...defaults,selected:'MSFT',view:'map',watch:new Set()};
try{const saved=JSON.parse(localStorage.getItem('vantage-watchlist')||'[]');if(Array.isArray(saved))state.watch=new Set(saved.filter(t=>RAW.some(r=>r[0]===t)));}catch{}

// Ratios use a single annual period, never a mix of annual and LTM figures.
export function explorerMetrics(co){
  const history=[...new Map((co.hist||[]).filter(h=>h.date&&Number.isFinite(Date.parse(h.date))).map(h=>[h.date,h])).values()].sort((a,b)=>a.date.localeCompare(b.date));
  const latest=history.at(-1),previous=history.at(-2);
  const usable=latest&&!(co.prov==='LIVE'&&latest.prov==='DEMO');
  const revenue=usable&&Number.isFinite(latest.revenue)?latest.revenue:null;
  const income=usable&&Number.isFinite(latest.netIncome)?latest.netIncome:null;
  const days=latest&&previous?(Date.parse(latest.date)-Date.parse(previous.date))/86400000:0;
  const comparable=usable&&previous&&days>=300&&days<=430&&!(co.prov==='LIVE'&&previous.prov==='DEMO');
  return {revenue,income,margin:revenue>0&&income!==null?income/revenue:null,
    growth:comparable&&Number.isFinite(previous.revenue)&&previous.revenue>0&&revenue!==null?revenue/previous.revenue-1:null,
    period:usable?latest.date:null,source:co.prov||'UNAVAILABLE',history};
}
export function filterCompanies(companies,filters,watch=new Set()){
  const q=filters.query.trim().toLowerCase();
  return companies.filter(co=>(!q||`${co.name} ${co.ticker} ${co.sector}`.toLowerCase().includes(q))&&
    (filters.sector==='all'||co.sector===filters.sector)&&(filters.country==='all'||co.country===filters.country)&&
    (filters.source==='all'||explorerMetrics(co).source===filters.source)&&(!filters.saved||watch.has(co.ticker)))
    .sort((a,b)=>{if(filters.sort==='name')return a.name.localeCompare(b.name);const x=explorerMetrics(a)[filters.sort],y=explorerMetrics(b)[filters.sort];return x===null?(y===null?a.name.localeCompare(b.name):1):y===null?-1:y-x||a.name.localeCompare(b.name);});
}
const companies=()=>RAW.map(r=>byTicker(r[0]));
const options=(values,selected)=>values.map(v=>`<option value="${esc(v)}" ${selected===v?'selected':''}>${esc(v)}</option>`).join('');
const sourceName=co=>co.prov==='LIVE'?(co.source||'Connected provider'):co.prov==='DEMO'?'Fictional training':'No financial data loaded';
const rows=()=>filterCompanies(companies(),state,state.watch);

export function explorerHTML(){
  return `<section id="universe" class="explorer" aria-labelledby="explorer-title">
    <header class="explorer-heading"><div><p class="section-kicker">The research universe</p><h2 id="explorer-title">Find the business.<br>Then find the difference.</h2><p>Explore fundamentals. Select a company to examine its evidence.</p></div><div class="universe-count"><strong>${RAW.length}</strong><span>companies in coverage<br>Local research universe</span></div></header>
    <div class="explorer-toolbar"><div class="explorer-search"><label for="explorer-query">Find a company</label><input id="explorer-query" data-exp-filter="query" value="${esc(state.query)}" placeholder="Name, ticker, or sector" type="search"></div>
      <div><label for="explorer-sector">Sector</label><select id="explorer-sector" data-exp-filter="sector"><option value="all">All sectors</option>${options([...new Set(RAW.map(r=>r[4]))].sort(),state.sector)}</select></div>
      <div><label for="explorer-country">Country</label><select id="explorer-country" data-exp-filter="country"><option value="all">All countries</option>${options([...new Set(RAW.map(r=>r[3]))].sort(),state.country)}</select></div>
      <div><label for="explorer-source">Data basis</label><select id="explorer-source" data-exp-filter="source"><option value="all">All sources</option><option value="UNAVAILABLE" ${state.source==='UNAVAILABLE'?'selected':''}>Unavailable</option><option value="DEMO" ${state.source==='DEMO'?'selected':''}>Demonstration</option><option value="LIVE" ${state.source==='LIVE'?'selected':''}>Provider data</option></select></div>
      <button class="exp-reset" data-exp-action="reset">Reset filters</button></div>
    <div class="explorer-status"><span id="explorer-count" role="status" aria-live="polite"></span><button data-exp-action="saved" aria-pressed="${state.saved}">Watchlist <span id="watch-count">${state.watch.size}</span></button><button data-exp-action="export">Export results <span aria-hidden="true">↗</span></button></div>
    <div class="explorer-grid"><div class="explorer-main"><div class="map-heading"><div><h3>Growth & profitability</h3><p>Annual revenue growth against net income margin</p></div><div class="view-switch" aria-label="Explorer view"><button data-exp-view="map" aria-pressed="${state.view==='map'}">Map</button><button data-exp-view="table" aria-pressed="${state.view==='table'}">Table</button></div></div>
      <div id="explorer-map" ${state.view==='table'?'hidden':''}></div><p class="map-caveat">Annual periods may differ. Sector economics and accounting affect these ratios; this view is a discovery tool, not a peer valuation.</p>
      <div class="results-heading"><h3>Companies</h3><label for="explorer-sort">Sort by <select id="explorer-sort" data-exp-filter="sort"><option value="name">Company name</option><option value="growth" ${state.sort==='growth'?'selected':''}>Revenue growth</option><option value="margin" ${state.sort==='margin'?'selected':''}>Net margin</option></select></label></div>
      <div id="explorer-results"></div></div><aside id="explorer-detail" class="company-inspector" aria-label="Selected company details"></aside></div>
    <div class="explorer-footnote"><span>Source-aware by design</span><p>Demo figures are deterministic synthetic examples. Provider data is not independently verified. No investment rating or position size is inferred from this screen.</p></div>
  </section>`;
}

function mapHTML(list){
  const valid=list.map(co=>({co,...explorerMetrics(co)})).filter(x=>Number.isFinite(x.growth)&&Number.isFinite(x.margin));
  if(!valid.length)return '<div class="explorer-empty"><strong>No comparable points to plot.</strong><p>Adjust your filters, or select a company from the table to inspect missing financial inputs.</p></div>';
  const extent=key=>{const values=valid.map(x=>x[key]*100),lo=Math.min(0,...values),hi=Math.max(0,...values),pad=Math.max((hi-lo)*.15,1);return[lo-pad,hi+pad];};
  const [xmin,xmax]=extent('growth'),[ymin,ymax]=extent('margin');
  const ticks=(lo,hi)=>Array.from({length:5},(_,i)=>lo+(hi-lo)*i/4);
  return `<div class="scatter" role="group" aria-label="Company map. Horizontal axis: annual revenue growth. Vertical axis: annual net income margin. Select a point for details.">
    <div class="scatter-y-title">Net margin (%)</div><div class="scatter-plot">
    ${ticks(ymin,ymax).map(y=>`<div class="scatter-grid" style="bottom:${(y-ymin)/(ymax-ymin)*100}%"><span>${y.toFixed(0)}%</span></div>`).join('')}
    ${ticks(xmin,xmax).map(x=>`<span class="scatter-x-tick" style="left:${(x-xmin)/(xmax-xmin)*100}%">${x.toFixed(0)}%</span>`).join('')}
    ${valid.map(({co,growth,margin,source})=>`<button class="scatter-point ${state.selected===co.ticker?'selected':''} ${source==='DEMO'?'demo-point':''}" data-exp-select="${esc(co.ticker)}" style="left:${(growth*100-xmin)/(xmax-xmin)*100}%;bottom:${(margin*100-ymin)/(ymax-ymin)*100}%" aria-label="${esc(co.name)}, revenue growth ${fP(growth)}, net margin ${fP(margin)}, ${source}" aria-pressed="${state.selected===co.ticker}"><span class="point-mark"></span><span class="point-label">${esc(co.ticker)}</span></button>`).join('')}
    </div><div class="scatter-x-title">Revenue growth (%)</div></div><div class="map-legend"><span><i class="legend-demo"></i> Demo</span><span><i class="legend-live"></i> Provider</span><span>${valid.length} plotted · ${list.length-valid.length} missing inputs</span></div>`;
}

function resultsHTML(list){
  if(!list.length)return '<div class="explorer-empty"><strong>No companies match these filters.</strong><p>Try another sector or country, or reset the filters to see the full universe.</p><button class="abtn" data-exp-action="reset">Reset filters</button></div>';
  return `<table class="explorer-table"><thead><tr><th scope="col">Company / sector</th><th scope="col">Growth</th><th scope="col">Net margin</th><th scope="col">Basis</th><th scope="col">Select</th></tr></thead><tbody>${list.map(co=>{const m=explorerMetrics(co);return `<tr class="${co.ticker===state.selected?'is-selected':''}"><th scope="row"><button data-exp-select="${esc(co.ticker)}" aria-pressed="${state.selected===co.ticker}"><span class="company-ticker">${esc(co.ticker)}</span><span class="company-name">${esc(co.name)}</span><span class="company-sector">${esc(co.sector)} · ${esc(co.country)}</span></button></th><td data-label="Revenue growth">${fP(m.growth)}</td><td data-label="Net margin">${fP(m.margin)}</td><td data-label="Data basis"><span class="source-chip">${m.source}</span><small>${m.period||'Period unavailable'}</small></td><td><button class="select-company" data-exp-select="${esc(co.ticker)}" aria-label="Inspect ${esc(co.name)}">↗</button></td></tr>`;}).join('')}</tbody></table>`;
}

function historyHTML(co,m){
  const data=m.history.filter(h=>Number.isFinite(h.revenue)&&h.revenue>=0&&!(co.prov==='LIVE'&&h.prov==='DEMO')).slice(-5);
  if(!data.length)return '<p class="detail-missing">Annual revenue history is unavailable.</p>';
  const max=Math.max(...data.map(h=>h.revenue),1);
  return `<div class="history-bars" role="img" aria-label="Annual revenue in ${esc(co.cur)}: ${esc(data.map(h=>`${h.date}: ${fM(h.revenue,co.cur)}`).join('; '))}">${data.map(h=>`<div><span class="history-value">${fM(h.revenue,co.cur)}</span><div class="history-track"><span style="height:${h.revenue/max*100}%"></span></div><span>${esc(h.date.slice(0,4))}</span></div>`).join('')}</div>`;
}

function detailHTML(co){
  if(!co)return '<div class="detail-empty"><span class="section-kicker">Company details</span><h3>A closer look starts here.</h3><p>Select a company from the map or results to inspect its fundamentals.</p></div>';
  const m=explorerMetrics(co),saved=state.watch.has(co.ticker);
  return `<div class="detail-top"><span class="source-chip">${m.source==='DEMO'?'DEMONSTRATION':'PROVIDER DATA'}</span><button class="watch-toggle" data-exp-watch="${esc(co.ticker)}" aria-pressed="${saved}" aria-label="${saved?'Remove from':'Add to'} watchlist">${saved?'Saved ✓':'+ Watch'}</button></div>
    <div class="issuer-monogram" aria-hidden="true">${esc(co.ticker.slice(0,2))}</div><p class="detail-ticker">${esc(co.exch)} : ${esc(co.ticker)}</p><h3>${esc(co.name)}</h3><p class="detail-classification">${esc(co.sector)} · ${esc(co.country)}</p>
    <dl class="detail-metrics"><div><dt>Annual revenue</dt><dd>${fM(m.revenue,co.cur)}</dd></div><div><dt>Revenue growth</dt><dd>${fP(m.growth)}</dd></div><div><dt>Net income</dt><dd>${fM(m.income,co.cur)}</dd></div><div><dt>Net margin</dt><dd>${fP(m.margin)}</dd></div></dl>
    <div class="detail-history"><h4>Revenue history <span>${esc(co.cur)} · annual</span></h4>${historyHTML(co,m)}</div>
    <details class="evidence-details"><summary>Source & calculation notes</summary><dl><div><dt>Source</dt><dd>${esc(sourceName(co))}</dd></div><div><dt>Annual period ending</dt><dd>${m.period||'Unavailable'}</dd></div><div><dt>Readiness</dt><dd>${m.source==='DEMO'?'Synthetic illustration. Not investment-ready.':m.source==='LIVE'?'Provider-delivered. Filing verification required.':'Unavailable. Load source-backed financial data.'}</dd></div></dl><p>Growth = annual revenue / prior annual revenue − 1. Net margin = annual net income / revenue. Missing or noncomparable periods are not estimated. Monetary values remain in the issuer’s currency.</p></details>
    <div class="detail-next"><h4>Next diligence step</h4><p>${m.source==='DEMO'?'Connect reported financials before interpreting this company’s metrics.':'Reconcile the annual period to filings before comparing valuation.'}</p></div>
    <button class="abtn pri detail-open" data-open="${esc(co.ticker)}">Open research workspace <span aria-hidden="true">↗</span></button>`;
}

function refresh(root){
  const list=rows();
  if(!list.some(co=>co.ticker===state.selected))state.selected=list[0]?.ticker||null;
  root.querySelector('#explorer-count').textContent=`${list.length} of ${RAW.length} companies${state.saved?' · Watchlist':''}`;
  root.querySelector('#watch-count').textContent=state.watch.size;
  root.querySelector('#explorer-map').innerHTML=mapHTML(list);
  root.querySelector('#explorer-results').innerHTML=resultsHTML(list);
  root.querySelector('#explorer-detail').innerHTML=detailHTML(list.find(co=>co.ticker===state.selected));
  root.querySelector('[data-exp-action="saved"]').setAttribute('aria-pressed',state.saved);
}

export function bindExplorer(){
  const root=document.getElementById('universe');if(!root)return;
  refresh(root);
  const filter=e=>{const key=e.target.dataset.expFilter;if(!key)return;state[key]=e.target.value;refresh(root);};
  root.addEventListener('input',e=>{if(e.target.dataset.expFilter==='query')filter(e);});
  root.addEventListener('change',e=>{if(e.target.dataset.expFilter!=='query')filter(e);});
  root.addEventListener('click',e=>{
    const button=e.target.closest('button');if(!button)return;
    const d=button.dataset;
    if(d.expSelect){
      state.selected=d.expSelect;const inMap=button.closest('#explorer-map');refresh(root);
      if(window.matchMedia('(max-width:960px)').matches){
        const detail=root.querySelector('#explorer-detail'),heading=detail.querySelector('h3');
        heading.tabIndex=-1;heading.focus({preventScroll:true});detail.scrollIntoView({block:'start'});
      }else root.querySelector(`${inMap?'#explorer-map':'#explorer-results'} [data-exp-select="${state.selected}"]`)?.focus({preventScroll:true});
    }
    if(d.expWatch){state.watch.has(d.expWatch)?state.watch.delete(d.expWatch):state.watch.add(d.expWatch);try{localStorage.setItem('vantage-watchlist',JSON.stringify([...state.watch]));}catch{}refresh(root);root.querySelector('[data-exp-watch]')?.focus({preventScroll:true});}
    if(d.expView){state.view=d.expView;root.querySelector('#explorer-map').hidden=state.view==='table';root.querySelectorAll('[data-exp-view]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.expView===state.view));}
    if(d.expAction==='saved'){state.saved=!state.saved;refresh(root);}
    if(d.expAction==='reset'){Object.assign(state,defaults);root.querySelectorAll('[data-exp-filter]').forEach(el=>el.value=state[el.dataset.expFilter]);refresh(root);root.querySelector('#explorer-query').focus();}
    if(d.expAction==='export'){
      const csv=[['Ticker','Company','Sector','Country','Currency','Source','Period','Annual revenue','Net income','Revenue growth','Net margin'],...rows().map(co=>{const m=explorerMetrics(co);return[co.ticker,co.name,co.sector,co.country,co.cur,m.source,m.period,m.revenue,m.income,m.growth,m.margin];})].map(row=>row.map(v=>{const text=String(v??'');return '"'+(typeof v==='string'&&/^[=+@\-\t\r]/.test(text)?"'":'')+text.replace(/"/g,'""')+'"';}).join(',')).join('\r\n');
      const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download='vantage-universe.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
  });
}
