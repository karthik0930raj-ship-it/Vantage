import {cases,fields,defaults,scenario,mergerWorkbook,notes,sources} from '../activision.js';
import {download} from './report.js';

const key='vantage.activision.2';
const fmt=n=>n.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
export function saved(){
  try{
    const current=localStorage.getItem(key);
    const v=JSON.parse(current || localStorage.getItem('vantage.activision.1'));
    if(!current && Array.isArray(v) && v[15]===0)v[15]=13;
    if(Array.isArray(v)){scenario(v);return v;}
  }catch{/* Use the reported case if saved inputs are unavailable. */}
  return defaults;
}
function results(v){
  const columns=cases.map((_,i)=>scenario(v,i));
  const at=n=>columns[0][n-1].value;
  const table=indices=>`<div style="overflow:auto"><table><thead><tr><th>USD m except EPS</th>${cases.map(c=>'<th>'+c+'</th>').join('')}</tr></thead><tbody>${indices.map(n=>`<tr><td>${columns[0][n-1].label}</td>${columns.map(c=>{
    const {value,percent}=c[n-1];
    return '<td>'+fmt(value*(percent?100:1))+(percent?'%':'')+'</td>';
  }).join('')}</tr>`).join('')}</tbody></table></div>`;
  return `<p style="font-size:18px;margin:14px 0">Year 1 EPS <b>$${fmt(at(53))}</b> vs $${fmt(at(44))} standalone · <b>${fmt(at(54)*100)}%</b></p>
    <p>Break-even requires $${fmt(at(57))}m of realized EBIT synergies against $${fmt(at(49))}m modeled. Microsoft reported $9.55 FY23 pro forma EPS.</p>
    ${table([53,54,55,56,57,58,71])}
    <p class="note">50/25/25 denotes cash, debt and stock. Run rate assumes full synergies without the integration charge.</p>
    ${[[18,23],[24,36],[37,52],[59,72],[73,81],[82,86]].map(([a,b])=>`<details style="margin:12px 0"><summary style="cursor:pointer">${columns[0][a-1].label}</summary>${table(Array.from({length:b-a},(_,i)=>a+i+1))}</details>`).join('')}`;
}
export function activisionView(){
  const v=saved();
  return `<div id="atvi"><p>Historical case · October 13, 2023 close · USD millions. Microsoft paid primarily cash. Financing alternatives and synergies are illustrative.</p>
    <div id="atvi-output">${results(v)}</div>
    <details open><summary style="cursor:pointer;font-weight:600">Edit custom case · cash funds the remainder</summary>
    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(195px,1fr));gap:12px;margin:16px 0">
    ${fields.map(([name],i)=>`<label>${name}<input type="number" step="any" value="${v[i]}" style="width:100%;display:block;padding:8px;background:var(--bg);color:var(--txt);border:1px solid var(--border2)"></label>`).join('')}</div></details>
    <button class="abtn" id="atvi-export">Export merger Excel</button> <button class="abtn" id="atvi-reset">Reset case</button> <span role="status"></span>
    <details style="margin-top:16px"><summary>Basis and sources</summary>${notes.slice(1,-1).map(n=>'<p>'+n+'</p>').join('')}${sources.map(([l,u])=>`<a href="${u}" target="_blank" rel="noopener">${l}</a><br>`).join('')}</details></div>`;
}
function update(e){
  const root=e.target.closest('#atvi');
  if(!root)return;
  const inputs=[...root.querySelectorAll('input')],status=root.querySelector('[role=status]');
  if(e.target.id==='atvi-reset')inputs.forEach((el,i)=>el.value=defaults[i]);
  const v=inputs.map(el=>el.valueAsNumber),output=root.querySelector('#atvi-output');
  try{
    const open=[...output.querySelectorAll('details')].map(el=>el.open);
    output.innerHTML=results(v);
    output.querySelectorAll('details').forEach((el,i)=>el.open=open[i]);
    root.querySelector('#atvi-export').disabled=false;
  }catch(err){
    output.textContent=status.textContent=err.message;
    root.querySelector('#atvi-export').disabled=true;
    return;
  }
  try{localStorage.setItem(key,JSON.stringify(v));status.textContent='Saved locally';}
  catch{status.textContent='Browser storage unavailable';}
  if(e.target.id==='atvi-export')download('MSFT-Activision.xlsx',mergerWorkbook(v),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
}
if(typeof document!=='undefined'){
  document.addEventListener('input',e=>{if(e.target.matches('#atvi input'))update(e);});
  document.addEventListener('click',e=>{if(['atvi-reset','atvi-export'].includes(e.target.id))update(e);});
}
