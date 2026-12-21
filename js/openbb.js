const snapshots=new Map(),pending=new Set();
const esc=v=>String(v??'—').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const num=(v,d=2)=>Number.isFinite(v)?v.toLocaleString('en-US',{maximumFractionDigits:d}):'—';
const table=(head,rows)=>'<div style="overflow:auto"><table class="dt"><thead><tr>'+head.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
function display(items,peers){
 const warnings=items.map(x=>x.error||x.warnings?.length?esc(x.symbol)+' · '+esc(x.error||x.warnings.join(', ')):'').filter(Boolean);
 const note=warnings.length?'<p>Unavailable · '+warnings.join(' / ')+'</p>':'';
 const valid=items.filter(x=>!x.error);
 if(peers){
   const rows=valid.flatMap(x=>x.forward.map(f=>[esc(x.symbol),esc(f.period),esc(f.date),num(f.price),num(f.eps?.mean),esc(f.eps?.number_of_analysts),num(f.sales?.mean/1e6),f.pe?num(f.pe)+'×':'—',f.ps?num(f.ps)+'×':'—',esc(f.shareDate),esc(f.reason||'Available')]));
   return note+table(['Issuer','Period','Close date','Close','EPS','Analysts','Sales ($m)','P/E','P/S','Shares as of','Coverage'],rows)+
     '<p class="note">0y and +1y are provider fiscal years, not calendarized NTM. Periods can differ by issuer. P/S uses SEC common shares filed by the close and under 130 days old. Estimates may use adjusted earnings. Retrieved '+valid.map(x=>esc(x.symbol)+' '+esc(x.asOf)).join(' · ')+'</p>';
 }
 const x=valid[0];
 if(!x)return note;
 return note+'<p>'+esc(x.issuer||x.symbol)+' · '+esc(x.asOf)+' · USD millions except EPS</p>'+
 x.statements.map((p,i)=>'<details '+(i?'':'open')+'><summary>'+esc(p.end)+' · '+p.lines.filter(l=>l.status==='Match').length+' of '+p.lines.length+' matched</summary>'+
 table(['Statement','Line','OpenBB','SEC','Δ','Check','Filing'],p.lines.map(l=>{
   const amount=v=>v===null?'—':num(v/(l.unit==='USD'?1e6:1),4);
   const link=l.accession?'<a target="_blank" rel="noopener" title="'+esc(l.tag)+'" href="https://www.sec.gov/Archives/edgar/data/'+Number(x.cik)+'/'+esc(l.accession.replaceAll('-',''))+'/'+esc(l.accession)+'-index.htm">'+esc(l.filed)+'</a>':'—';
   return [esc(l.group),esc(l.label),amount(l.vendor),amount(l.sec),amount(l.delta),esc(l.status),link];
 }))+'</details>').join('')+'<p class="note">Latest matching annual SEC fact by fiscal end. Tolerance $1 or half a cent for EPS. PP&E purchases shown as positive outflows. Missing values stay blank.</p>';
}
export function importPanel(ticker,peers=false){
 if(!/^[A-Z]{1,5}$/.test(ticker))return '';
 const id=ticker+(peers?'peers':'annual');
 const prior=snapshots.get(id);
 const symbols=prior?.map(x=>x.symbol).join(', ')||(peers&&ticker==='MSFT'?'MSFT, CRM, ORCL, GOOGL, AMZN, ADBE':ticker);
 return `<div data-obb="${id}"><p>OpenBB · Yahoo Finance and SEC EDGAR. US issuers reporting in USD. Separate from saved valuation inputs.</p>
 ${peers?'<label>US tickers <input style="width:min(100%,350px);color:inherit;background:var(--bg);padding:7px" value="'+esc(symbols)+'"></label>':''}
 <button class="abtn" ${pending.has(id)?"disabled":""} data-import-obb="${peers?'peers':'annual'}">${peers?'Compare forward multiples':'Import annual statements'}</button>
 <span role="status">${pending.has(id)?"Loading…":""}</span><div data-results>${prior?display(prior,peers):''}</div></div>`;
}
if(typeof document!=='undefined')document.addEventListener('click',async e=>{
 const button=e.target.closest('[data-import-obb]');
 if(!button)return;
 const box=button.closest('[data-obb]'),peers=button.dataset.importObb==='peers';
 const status=box.querySelector('[role=status]'),output=box.querySelector('[data-results]');
 const symbols=[...new Set((peers?box.querySelector('input').value:box.dataset.obb.slice(0,-6)).trim().toUpperCase().split(/[,\s]+/))];
 if(symbols.length>6||symbols.some(s=>!/^[A-Z]{1,5}$/.test(s))){status.textContent='Enter one to six US tickers.';return;}
 pending.add(box.dataset.obb);button.disabled=true;
 const items=[];
 for(const symbol of symbols){
   status.textContent='Loading '+symbol+'…';
   try{
     const res=await fetch('/api/openbb/'+symbol);
     items.push({symbol,...await res.json()});
   }catch{items.push({symbol,error:'Import service unavailable'});}
   output.innerHTML=display(items,peers);
 }
 snapshots.set(box.dataset.obb,items);
 pending.delete(box.dataset.obb);
 const current=document.querySelector('[data-obb="'+box.dataset.obb+'"]');
 if(current && current!==box){
   current.querySelector('[data-results]').innerHTML=display(items,peers);
   current.querySelector('[data-import-obb]').disabled=false;
   current.querySelector('[role=status]').textContent='Import finished';
   if(peers)current.querySelector('input').value=symbols.join(', ');
 }
 status.textContent='Import finished';
 button.disabled=false;
});
