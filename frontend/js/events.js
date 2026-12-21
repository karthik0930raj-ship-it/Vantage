import {wdWorkbook} from './wd40.js';
import { workbenchModels } from './transaction-analysis.js';
import { fetchEstimates } from './loader.js';
import { analysisFor } from './analysis.js';
import { buyout, buyoutMemo } from './buyout.js';
import { sponsorDraft, sponsorDrafts } from './views/tabs-buyout.js';
import { validateDossier } from './research.js';
import { dossierFor } from './views/tabs-review.js';
import { $, $$, clamp } from './utils.js';
import { S, baseFor, scenFor, irmFor, nav, openCo, setTab, setSelStat } from './state.js';
import { byTicker, RAW } from './data.js';
import { render } from './views/shell.js';
import { drawPx, doMC } from './views/charts.js';
import { exportCSV, exportCase, download } from './views/report.js';
import {saved as savedMerger} from './views/activision.js';
import {appliedCases,formulaSheets} from './msft.js';
import { xlsxBuild, analysisWorkbook, analysisDeck } from './office.js';
import { qoeSchedule } from './diligence.js';
import { dcf } from './engines.js';
import { toastMsg, showModal, closeModal, settingsHTML, WHY } from './settings.js';
import { refreshLiveRates } from './loader.js';

/* =====================================================================
   EVENTS
   ===================================================================== */
document.addEventListener('click',e=>{
  if(e.target.id==='ovl'){closeModal();return}
  const t=e.target.closest('[data-act],[data-tab],[data-open],[data-why],[data-peer],[data-stat],[data-tf],[data-mc],[data-sc],[data-dcf],[data-lbo],[data-ma],[data-cmd],[data-acitem]');
  if(!t)return;
  const d=t.dataset;
  if(d.act==='quartertemplate')fetch('/examples/quarterly-dossier.json').then(r=>{if(!r.ok)throw new Error('Example unavailable');return r.text();}).then(text=>download('fictional-quarterly-dossier.json',text,'application/json')).catch(err=>toastMsg(err.message,'err'));
  if(d.act==='loadforward'){
    const ticker=S.t,C=analysisFor(ticker).compsRes,peers=C.candidatePeers||C.peers;t.disabled=true;
    (async()=>{for(const co of [byTicker(ticker),...peers])await fetchEstimates(co.ticker);if(S.t===ticker)render();})().catch(err=>{toastMsg(err.message,'err');t.disabled=false;});
  }
  if(d.act==='loadworkbench'){
    const ticker=S.t,kind=d.kind;
    if(workbenchModels[kind])fetch('/examples/transaction-workbenches.json').then(r=>{if(!r.ok)throw new Error('Example unavailable');return r.json();}).then(data=>{const dossier=dossierFor(ticker);dossier[kind]=data[kind];dossier.approval=null;if(S.t===ticker)render();}).catch(err=>toastMsg(err.message,'err'));
  }
  if(d.act==='applyworkbench'){
    try{if(!workbenchModels[d.kind])throw new Error('Unknown workbench');const draft=JSON.parse(document.getElementById('workbench-json').value),result=workbenchModels[d.kind](draft);if(result.error)throw new Error(result.error);const dossier=dossierFor(S.t);dossier[d.kind]=draft;dossier.approval=null;render();toastMsg('Inputs validated; outputs remain subject to independent review.','ok');}catch(err){toastMsg(err.message,'err');}
  }
  if(d.act==='home')nav('home');
  if(d.act==='settings')showModal('DATA PROVIDERS',settingsHTML());
  if(d.act==='refreshrates')refreshLiveRates();
  if(d.act==='closemodal')closeModal();
  if(d.act==='palette')openPalette();
  if(d.act==='openreport')setTab('report');
  if(d.act==='print'){window.print()}
  if(d.act==='exportcsv')exportCSV();
  if(d.act==='exportcase')exportCase();
  if(d.act==='loadsponsor'){
    const ticker=S.t;
    fetch('/examples/sponsor-platform.json').then(r=>{if(!r.ok)throw new Error('Training case unavailable.');return r.json();}).then(draft=>{
      sponsorDrafts[ticker]=draft;if(S.t===ticker)render();toastMsg('Synthetic training case loaded. Export your changes to retain them.','ok');
    }).catch(err=>toastMsg(err.message,'err'));
  }
  if(d.act==='applysponsor'){
    try{
      const draft=JSON.parse(document.getElementById('sponsor-json').value),result=buyout(draft);
      if(result.errors.length)throw new Error(result.errors.join(' '));
      if(!draft.name||!draft.currency||!draft.memo||!Array.isArray(draft.sources)||!Array.isArray(draft.diligence))throw new Error('Name, currency, memo, sources and diligence are required.');
      if(typeof draft.analyst!=='string'||Object.values(draft.memo).some(v=>typeof v!=='string')||draft.sources.some(s=>!s||typeof s!=='object')||draft.diligence.some(s=>!s||typeof s!=='object'))throw new Error('Use text for analyst and memo fields, and objects for source and diligence records.');
      sponsorDrafts[S.t]=draft;render();toastMsg('Sponsor case recalculated. Evidence exceptions remain visible.','ok');
    }catch(err){toastMsg(err.message,'err');}
  }
  if(d.act==='exportsponsormemo'){
    const draft=sponsorDraft(),result=buyout(draft);
    if(result.errors.length){toastMsg('Correct model inputs before exporting the memo.','err');return;}
    download(`${S.t}-sponsor-IC.md`,buyoutMemo(draft),'text/markdown');
  }
  if(d.act==='exportsponsorcase')download(`${S.t}-sponsor-case.json`,JSON.stringify(sponsorDraft(),null,2),'application/json');
  if(d.act==='wdexcel'){
    download('WD40-editable-LBO.xlsx',wdWorkbook(),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    return;
  }
  if(d.act==='msftmaster' && S.t==='MSFT'){
    const status=document.querySelector('#master-status');
    const inputs=appliedCases(),merger=savedMerger();
    t.disabled=true;
    status.textContent='Preparing applied workbook…';
    import('./msft-master.js').then(async ({masterBook})=>{
      const response=await fetch('examples/MSFT-Master.xlsx');
      if(!response.ok)throw Error('Template unavailable');
      const bytes=await masterBook(inputs,merger,new Uint8Array(await response.arrayBuffer()));
      download('MSFT-Master.xlsx',bytes,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      status.textContent='Exported applied inputs. Open in Excel to recalculate.';
    }).catch(error=>{status.textContent='Export failed. '+error.message;}).finally(()=>{t.disabled=false;});
    return;
  }
  if(d.act==='msftexcel' && S.t==='MSFT'){
    download('MSFT-recast-DCF.xlsx',xlsxBuild(formulaSheets()),'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    return;
  }
  if(d.act==='exportxlsx'||d.act==='exportpptx'){
    const a=analysisFor(S.t),dossier=dossierFor(S.t);
    const qoe=qoeSchedule(a.co.ltm?.ebitda??0,dossier.adjustments||[]);
    if(d.act==='exportxlsx'){
      if(a.dcfRes.error){toastMsg(a.dcfRes.error,'err');return;}
      const sponsorInput=sponsorDrafts[S.t];
      download(`${S.t}-VANTAGE-snapshot.xlsx`,analysisWorkbook(a,{qoe:qoe.lines,process:dossier.process||[],sponsorInput,sponsorResult:sponsorInput?buyout(sponsorInput):null}),
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      toastMsg('Frozen Excel snapshot exported. Editing cells does not recalculate analysis; edit in VANTAGE and export again.','ok');
    } else {
      download(`${S.t}-VANTAGE-IC-deck.pptx`,analysisDeck(a,{
        thesis:(dossier.notes?.thesis||'').split(/\n+/).filter(Boolean).slice(0,4),
        nextSteps:(dossier.notes?.nextSteps||'').split(/\n+/).filter(Boolean).slice(0,4)}),
        'application/vnd.openxmlformats-officedocument.presentationml.presentation');
      toastMsg('IC deck exported (16:9 PPTX).','ok');
    }
  }
  if(d.act==='savereview'){
    const record=dossierFor(S.t);
    document.querySelectorAll('[data-review]').forEach(el=>record[el.dataset.review]=el.value);
    document.querySelectorAll('[data-review-note]').forEach(el=>record.notes[el.dataset.reviewNote]=el.value);
    record.approval=null;render();toastMsg('Research notes saved in this session. Export the package to retain them.','ok');
  }
  if(d.act==='applydossier'){
    try {const record=validateDossier(JSON.parse(document.getElementById('dossier-json').value));record.approval=null;S.review[S.t]=record;render();toastMsg('Dossier validated and applied.','ok');}catch(err){toastMsg(err.message,'err');}
  }
  if(d.act==='recordreview'){
    const a=analysisFor(S.t),reviewer=document.getElementById('reviewer-name').value.trim();
    if(a.review.blockers.length||!reviewer||reviewer===a.dossier.analyst){toastMsg('Resolve blockers and supply an independent reviewer.','err');return;}
    dossierFor(S.t).approval={reviewer,date:new Date().toISOString(),signature:a.review.signature};render();
  }
  if(d.act==='dossiertemplate'){
    fetch('/examples/research-dossier.json').then(r=>{if(!r.ok)throw new Error('Example unavailable');return r.text();}).then(t=>download('research-dossier-example.json',t,'application/json')).catch(e=>toastMsg(e.message,'err'));
  }
  if(d.act==='runmc')doMC(S.mc.runs||5000);
  if(d.act==='toast')toastMsg(d.msg);
  if(d.tab)setTab(d.tab);
  if(d.open)openCo(d.open);
  if(d.why)WHY[d.why]?.();
  if(d.peer){S.excl.has(d.peer)?S.excl.delete(d.peer):S.excl.add(d.peer);render()}
  if(d.stat){setSelStat(d.stat);render()}
  if(d.tf){$$('[data-tf]').forEach(b=>b.classList.toggle('on',b===t));drawPx(d.tf)}
  if(d.mc)doMC(+d.mc);
  if(d.acitem)openCo(d.acitem);
  if(d.cmd)runCmd(d.cmd);
});

document.addEventListener('input',e=>{
  const d=e.target.dataset;
  const co=S.t?byTicker(S.t):null;
  if((d.review||d.reviewNote)&&co){const record=dossierFor(S.t);if(d.review)record[d.review]=e.target.value;else record.notes[d.reviewNote]=e.target.value;record.approval=null;return;}
  if(d.irm&&co){
    const irm=irmFor(S.t);
    const v=parseFloat(e.target.value);
    if(d.irm==='Q')irm.Q=Math.max(0.001,v);
    else if(d.irm==='X0')irm.X0=Math.max(0.001,v);
    else if(d.irm==='m')irm.m=clamp(v/100,0.02,0.85);
    else if(d.irm==='C')irm.C=Math.max(0,v);
    else if(d.irm==='K')irm.K=Math.max(0,v);
    else if(d.irm==='bMax')irm.bMax=clamp(v/100,0.001,0.20);
    else if(d.irm==='sigmaTarget')irm.sigmaTarget=clamp(v/100,0.01,0.50);
    else if(d.irm==='nav')irm.nav=Math.max(1000,v);
    else if(d.irm==='buffer')irm.buffer=clamp(v/100,0,0.40);
    else if(d.irm==='horizonYears')irm.horizonYears=clamp(v,1,10);
    else if(d.irm==='lambda')irm.lambda=clamp(v,0.01,0.50);
    else if(d.irm==='flag_B')irm.B=Boolean(e.target.checked);
    else if(d.irm==='flag_L')irm.L=Boolean(e.target.checked);
    else if(d.irm.startsWith('conf_')){
      const method=d.irm.replace('conf_','');
      if(irm.conf)irm.conf[method]=e.target.value;
    }
    else if(d.irm.startsWith('risk_p_')){
      const idx=parseInt(d.irm.replace('risk_p_',''),10);
      if(irm.riskRows?.[idx])irm.riskRows[idx].p=clamp(parseInt(e.target.value,10)||1,1,3);
    }
    else if(d.irm.startsWith('risk_i_')){
      const idx=parseInt(d.irm.replace('risk_i_',''),10);
      if(irm.riskRows?.[idx])irm.riskRows[idx].i=clamp(parseInt(e.target.value,10)||1,1,3);
    }
    else if(d.irm.startsWith('adj_')){
      const parts=d.irm.split('_');
      const leg=parts[1];
      const idx=parseInt(parts[2],10);
      if(irm.adjustments[idx])irm.adjustments[idx][leg]=v;
    }
    render();return;
  }
  if(d.terminal&&co){const b=baseFor(S.t);if(d.terminal==='mode')b.terminal=e.target.value==='normalized'?{roic:null,ebitMargin:null,tax:null,daPct:null,nwcPct:null}:null;else if(b.terminal)b.terminal[d.terminal]=e.target.value.trim()===''?null:parseFloat(e.target.value)/100;S.mc.res=null;render();return;}
  if(d.dcf&&co){const b=baseFor(S.t);const v=parseFloat(e.target.value);
    const snap=()=>({g13:b.growth[0],g45:b.growth[3],m:b.margin[0],da:b.daPct,cx:b.capexPct,nwc:b.nwcPct,tax:b.tax,rf:b.rf,erp:b.erp,kd:b.preTaxDebt,tgr:b.tgr,xmult:b.exitMult,nd:b.netDebt,sh:b.shares,beta:b.beta});
    const before=snap(),p0=dcf(b).price;
    const map={g13:()=>{const g=clamp(v/100,-0.2,0.4);b.growth=[g,g,g,b.growth[3],b.growth[4]]},
      g45:()=>{const g=clamp(v/100,-0.2,0.4);b.growth=[b.growth[0],b.growth[1],b.growth[2],g,g]},
      m:()=>{const m=clamp(v/100,-1,0.85);b.margin=b.margin.map(()=>m)},
      da:()=>b.daPct=clamp(v/100,0,0.4),cx:()=>b.capexPct=clamp(v/100,0,0.5),
      nwc:()=>b.nwcPct=clamp(v/100,-0.3,0.5),tax:()=>b.tax=clamp(v/100,0,0.5),
      rf:()=>{b.rf=v/100;b.rfProv='ASSUM (user)';b.rfIsLive=false;b.rfUserModified=true;b.wacc=null;},
      erp:()=>b.erp=v/100,kd:()=>b.preTaxDebt=v/100,
      tgr:()=>b.tgr=clamp(v/100,0,0.1),xmult:()=>b.exitMult=v||1,
      tvm:()=>b.tvMethod=e.target.value,nd:()=>b.netDebt=v,sh:()=>b.shares=v,beta:()=>{}};
    if(d.dcf==='beta'){if(Number.isFinite(v)){b.beta=v;b.betaProv='ASSUM (user)';}}else map[d.dcf]?.();
    baseFor(S.t); // Refresh the shared discount rate before recording valuation impact.
    // Assumption change log: old value, new value, author, date and the valuation
    // impact (re-solved DCF price delta) — surfaced on the Model tab.
    const after=snap();
    if(d.dcf in before&&before[d.dcf]!==after[d.dcf]){
      const p1=dcf(b).price;
      S.changes[S.t]=[{field:d.dcf,old:+(before[d.dcf]??0).toFixed(4),new:+(after[d.dcf]??0).toFixed(4),
        author:dossierFor(S.t).analyst||'analyst (unsigned)',date:new Date().toISOString().slice(0,10),
        impact:+((p1??0)-(p0??0)).toFixed(3)},...(S.changes[S.t]||[])].slice(0,10);
    }
    S.mc.res=null;render();return}
  if(d.sc&&co){const i=+d.sc,f=d.f,sc=scenFor(S.t);let v=parseFloat(e.target.value);
    if(f==='prob'){sc[i].prob=clamp(v,0,100)/100}else if(f==='gD')sc[i].ov.gD=clamp(v,-20,20)/100;
    else if(f==='mD')sc[i].ov.mD=clamp(v,-30,30)/100;
    S.mc.res=null;render();return}
  if(d.lbo&&co){const L=S.lbo[S.t];const v=parseFloat(e.target.value);
    const map={debtPct:()=>L.debtPct=clamp(v,0,90)/100,rate:()=>L.rate=clamp(v,0,30)/100,
      amort:()=>L.amort=clamp(v,0,30)/100,sweep:()=>L.sweep=clamp(v,0,100)/100,
      distributionPct:()=>L.distributionPct=clamp(v,0,100)/100,
      years:()=>L.years=clamp(Math.round(v),1,10),exitMult:()=>L.exitMult=v||8,
      growth:()=>L.growth=clamp(v,-20,30)/100,margin:()=>L.margin=clamp(v,-100,85)/100,daPct:()=>L.daPct=clamp(v,0,100)/100,nwcPct:()=>L.nwcPct=clamp(v,-30,50)/100,minCash:()=>L.minCash=Math.max(0,v),revolverLimit:()=>L.revolverLimit=Math.max(0,v),maxLeverage:()=>L.maxLeverage=Math.max(0,v),minCoverage:()=>L.minCoverage=Math.max(0,v)};
    map[d.lbo]?.();render();return}
  if(d.ma&&co){const v=e.target.value;
    if(d.ma==='acq')S.ma.acq=v;else {const n=Number(v);if(!Number.isFinite(n)||n<0)return;S.ma[d.ma]=n;}
    if(d.ma==='prem')S.ma.prem=clamp(S.ma.prem,0,100)/100;
    if(d.ma==='stock')S.ma.stock=clamp(S.ma.stock,0,100)/100;
    if(['rate','cashYield','feesPct','phase1','phase2','phase3'].includes(d.ma))S.ma[d.ma]=clamp(S.ma[d.ma],0,100)/100;
    render();return}
});

document.addEventListener('change', e => {
  if (e.target?.dataset?.irm) {
    e.target.dispatchEvent(new Event('input', { bubbles: true }));
  }
});

/* search */
export function doSearch(q){
  q=q.trim().toLowerCase();
  const ac = $('#ac');
  if(!ac) return;
  if(!q){ac.style.display='none';return}
  const hits=RAW.filter(r=>r[0].toLowerCase().includes(q)||r[1].toLowerCase().includes(q)||r[4].toLowerCase().includes(q)).slice(0,8);
  ac.innerHTML=hits.map(r=>`<div class="item" data-acitem="${r[0]}"><span><span class="t">${r[0]}</span> · ${r[4]}</span><span class="faint" style="font-size:10px">${r[1]} · ${r[2]} ${r[3]}</span></div>`).join('')||'<div class="item faint">No match — demo universe covers 14 tickers</div>';
  ac.style.display='block';
}

const searchEl=$('#search');
if(searchEl){
  searchEl.addEventListener('input',e=>doSearch(e.target.value));
  searchEl.addEventListener('keydown',e=>{if(e.key==='Enter'){const f=$('#ac .item');if(f)openCo(f.dataset.acitem);const ac=$('#ac');if(ac)ac.style.display='none';e.target.blur()}});
}

document.addEventListener('click',e=>{
  const ac = $('#ac');
  if(ac && !e.target.closest('#searchwrap'))ac.style.display='none';
  if(!e.target.closest('#homesearch'))$('#homesearch #ac')&&($('#homesearch #ac').style.display='none');
});

document.addEventListener('input',e=>{
  if(e.target.id==='hsearch'){
    const q=e.target.value.trim().toLowerCase();const box=$('#homesearch #ac');
    if(!box) return;
    if(!q){box.style.display='none';return}
    const hits=RAW.filter(r=>r[0].toLowerCase().includes(q)||r[1].toLowerCase().includes(q)||r[4].toLowerCase().includes(q)).slice(0,8);
    box.innerHTML=hits.map(r=>`<div class="item" data-acitem="${r[0]}"><span><span class="t">${r[0]}</span> · ${r[4]}</span><span class="faint" style="font-size:10px">${r[1]}</span></div>`).join('')||'<div class="item faint">No match</div>';
    box.style.display='block';
  }
});

/* palette */
export const CMDS=[['Search company','/'],['Open overview','C'],['Open DCF','D'],['Run comps','—'],['Open LBO','L'],['Open M&A','M'],['Open valuation hub','V'],['Generate report','R'],['IRM rating & pipeline','I'],['Model checks & lineage','F10-style: MODEL tab'],['Data providers','⚙'],['Back to dashboard','G'],['Refresh data','demo: re-seeds nothing (deterministic)']];

export function openPalette(){
  $('#ovl').style.display='block';
  $('#pal').style.display='block';
  $('#palin').value='';
  palList('');
  $('#palin').focus();
}

export function palList(q){
  q=q.toLowerCase();
  const cos=RAW.filter(r=>!q||r[0].toLowerCase().includes(q)||r[1].toLowerCase().includes(q)).slice(0,6)
   .map(r=>[`<span class="cmd">▲ ${r[1]}</span>`,r[0],`open:${r[0]}`]);
  const cmds=CMDS.filter(c=>!q||c[0].toLowerCase().includes(q)).slice(0,8)
   .map(c=>[`<span class="cmd">${c[0]}</span>`,c[1],`cmd:${c[0]}`]);
  $('#pallist').innerHTML=cos.concat(cmds).map((c,i)=>`<div class="item ${i===0?'acsel':''}" data-cmd="${c[2]}">${c[0]}<span class="hint">${c[1]}</span></div>`).join('')||'<div class="item faint">No results</div>';
}

export function runCmd(id){
  closeModal();
  if(id.startsWith('open:'))return openCo(id.slice(5));
  const c=id.slice(4);
  if(!S.t&&['Open overview','Open DCF','Open LBO','Open M&A','Open valuation hub','Generate report','IRM rating & pipeline','Model checks & lineage'].includes(c))return toastMsg('Open a company first (press / to search)','err');
  if(c==='Open overview')setTab('overview');if(c==='Open DCF')setTab('dcf');
  if(c==='Run comps')setTab('comps');if(c==='Open LBO')setTab('lbo');
  if(c==='Open M&A')setTab('ma');if(c==='Open valuation hub')setTab('valuation');
  if(c==='Generate report'){if(S.view!=='co')openCo('IDEA','report');else setTab('report')}
  if(c==='IRM rating & pipeline')setTab('irm');
  if(c==='Model checks & lineage')setTab('model');
  if(c==='Data providers')showModal('DATA PROVIDERS',settingsHTML());
  if(c==='Back to dashboard')nav('home');
  if(c==='Search company'){$('#search')?.focus()}
  if(c==='Refresh data')toastMsg('Demo provider is deterministic — data identical by design. Live mode re-fetches via provider registry.','ok');
}

const palin = $('#palin');
if(palin){
  palin.addEventListener('input',e=>palList(e.target.value));
  palin.addEventListener('keydown',e=>{if(e.key==='Enter'){const f=$('#pallist .item');if(f)runCmd(f.dataset.cmd)}});
}

/* keyboard */
document.addEventListener('change',e=>{
  if(e.target.id==='research-section'){setTab(e.target.value);document.getElementById('research-section')?.focus();}
});
document.addEventListener('keydown',e=>{
  if(e.target.id!=='hsearch')return;
  const box=document.querySelector('#homesearch #ac');
  const items=Array.from(box?.querySelectorAll('[data-acitem]')||[]);
  if(e.key==='Escape'){if(box)box.style.display='none';return;}
  if(!items.length)return;
  let index=items.findIndex(item=>item.classList.contains('acsel'));
  if(e.key==='ArrowDown'||e.key==='ArrowUp'){
    e.preventDefault();index=(index+(e.key==='ArrowDown'?1:-1)+items.length)%items.length;
    items.forEach((item,i)=>item.classList.toggle('acsel',i===index));
  }
  if(e.key==='Enter'){e.preventDefault();openCo(items[Math.max(index,0)].dataset.acitem);}
});
document.addEventListener('keydown',e=>{
  if(e.target?.id==='brand'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();nav('home');return}
  const typing=/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName);
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();openPalette();return}
  if(e.key==='Escape'){closeModal();return}
  if(typing)return;
  if(e.key==='/'){e.preventDefault();(S.view==='home'?$('#hsearch'):$('#search'))?.focus();return}
  if(S.view!=='co')return;
  const map={c:'overview',d:'dcf',l:'lbo',m:'ma',r:'report',i:'irm',v:'valuation',f:'financials',p:'comps',k:'risks',g:null};
  const k=e.key.toLowerCase();
  if(k==='g')nav('home');else if(map[k])setTab(map[k]);
});
