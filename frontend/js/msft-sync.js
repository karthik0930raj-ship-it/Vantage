import {reviewPanel} from './msft-review.js';
import {assumptions,applyInputs,differences} from './msft-inputs.js';
import {statements} from './msft-statements.js';

// Preserve unresolved cells independently on both sides, including across reloads.
export function mergeInputs(base,local,excel,choices={}){
 const browser={...local},workbook={...excel},common={},conflicts=[];
 for(const key of Object.keys(local)){
   const a=local[key],b=excel[key],prior=base?.[key],choice=choices[key];
   let value;
   if(a===b||b===prior)value=a;
   else if(a===prior)value=b;
   else if(choice?.a===a&&choice.b===b)value=choice.source==='excel'?b:a;
   else{conflicts.push(key);common[key]=prior;continue;}
   browser[key]=workbook[key]=common[key]=value;
 }
 return {browser,workbook,common,conflicts};
}

export function connectScenarios({cases,baseline,hasSaved,save,render,calculate}){
 let busy=false,message='Checking connected workbook…';
 const choices={},url='/api/msft-scenarios';
 const local=()=>assumptions(cases);
 const dirty=()=>Array.from(document.querySelectorAll('#msft-form input')).some(i=>i.value!==i.defaultValue);
 function show(text,keys=[],a,b){
   message=text;
   const box=document.getElementById('ms-sync');
   if(!box)return;
   const signature=JSON.stringify([text,keys.map(k=>[k,a[k],b[k]])]);
   if(box.dataset.sync===signature)return;
   box.dataset.sync=signature;
   box.textContent=text;
   for(const key of keys){
     const row=document.createElement('div');
     row.textContent=key+' ';
     for(const [source,label,value] of [['browser','Use VANTAGE',a[key]],['excel','Use Excel',b[key]]]){
       const button=document.createElement('button');
       button.className='btn';button.textContent=label+' '+value;
       button.onclick=()=>{choices[key]={source,a:a[key],b:b[key]};tick();};
       row.append(button);
     }
     box.append(row);
   }
 }
 const headers={'X-Vantage-Sync':'1'};
 async function tick(){
   if(busy)return;
   busy=true;
   try{
     const res=await fetch(url,{cache:'no-store',headers});
     if(!res.ok)throw Error();
     let state=await res.json();
     reviewStatus(state);
     if(state.invalidCommand)return show('Stale Excel restore. Clear Versions B5 and review the latest version.');
     if(state.locked)return show('Excel session unavailable. Changes retained for retry.');
     if(dirty())return show('Unapplied edits. Apply them before syncing.');
     const values=local(),excel=state.values;
     const closed=baseline?.live&&!state.live&&baseline.version!==state.version;
     const base=!hasSaved()?values:closed?undefined:baseline?.values;
     const {browser,workbook,common,conflicts}=mergeInputs(base,values,excel,choices);
     const used={...choices};
     const changed=differences(values,browser).length;
     const draft=applyInputs(cases,browser);
     try{
       for(const set of [draft,applyInputs(cases,workbook)])set.forEach((item,i)=>{
         const result=calculate(item);
         if(!i)statements(item,result);
       });
     }catch{return show('Combined inputs fail model checks. Review rates, lives and quarter weights. Both copies retained.');}
     if(differences(excel,workbook).length){
       const reply=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({version:state.version,head:state.head,live:!!state.live,values:workbook})});
       if(reply.status===409)return show('Workbook changed. Checking again.');
       if(!reply.ok)throw Error();
       state=await reply.json();
       if(state.locked)return show('Workbook busy. Retrying.');
       if(dirty()||differences(values,local()).length)return show('New edits detected. Rechecking.');
     }
     for(const key of Object.keys(used))if(used[key]===choices[key])delete choices[key];
     if(changed){cases.splice(0,3,...draft);render();}
     if(changed||baseline?.version!==state.version||!!baseline?.live!==!!state.live||differences(common,baseline?.values||{}).length){
       baseline={version:state.version,values:common,live:!!state.live};
       save(baseline);
     }
     reviewStatus(state);
     if(conflicts.length)return show('Choose a value for each differing cell. Other edits have synced.',conflicts,browser,workbook);
     show(state.live?'Synced with open Excel. Save in Excel to keep changes.':'Synced with MSFT-Live.xlsx');
    }catch{reviewStatus(null);show('Sync paused. Check the local server, workbook and numeric inputs. Browser edits retained.');}
   finally{busy=false;}
 }
 function reviewStatus(state){
   const el=document.getElementById('ms-review-status');
   if(el)el.textContent=state?.review&&!dirty()&&!differences(local(),state.values).length?'v'+state.head+' · '+state.review.status+' · '+state.review.actor:'Unverified or pending edits';
 }
 document.addEventListener('input',e=>{if(e.target.closest('#msft-form'))reviewStatus(null);});
 async function versions(panel){
   const box=panel.querySelector('div');
   box.textContent='Loading version history…';
   try{
     const response=await fetch('/api/msft-history',{headers,cache:'no-store'});
     if(!response.ok)throw Error();
     const rows=await response.json(),head=rows.at(-1);
     if(!head){box.textContent='Waiting for the first successful sync.';return;}
     box.replaceChildren();
     const add=(tag,text,parent=box)=>{
       const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
     };
     const select=(label,index)=>{
       const el=add('select','',add('label',label+' '));
       for(const row of [...rows].reverse()){
         const option=add('option','v'+row.id+' · '+row.time.slice(0,19).replace('T',' ')+' UTC · '+row.source+(row.restore?' v'+row.restore:'')+' · '+row.changes.length+' changes',el);
         option.value=row.id;
       }
       el.value=index;el.onchange=compare;return el;
     };
     const from=select('Compare',Math.max(1,head.id-1)),to=select('With',head.id);
     const result=add('div','');
     function compare(){
       const a=rows[from.value-1],b=rows[to.value-1];
       result.replaceChildren();
       const keys=differences(a.values,b.values);
       add('p',keys.length+' differing inputs · USD millions, rates as decimals and lives in years.',result);
       const table=add('table','',result),tr=add('tr','',table);
       for(const text of ['Cell','v'+a.id,'v'+b.id,'Change'])add('th',text,tr);
       for(const key of keys){
         const row=add('tr','',table);
         for(const v of [key,a.values[key],b.values[key],Number((b.values[key]-a.values[key]).toPrecision(10))])add('td',v,row);
       }
       if(a.id===head.id||!differences(a.values,head.values).length)return;
       const button=add('button','Restore v'+a.id+' over v'+head.id,result);
       button.className='btn';
       button.disabled=b.id!==head.id;
       if(button.disabled)add('p','Select the latest version on the right to review before restoring.',result);
       button.onclick=async()=>{
         if(busy||dirty()||differences(local(),head.values).length){
           add('p','Finish syncing edits and reopen history before restoring.',result);return;
         }
         if(!window.confirm('Restore all scenario inputs from v'+a.id+' as a new version?'))return;
         busy=true;button.disabled=true;
         try{
           const reply=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({restore:a.id,head:head.id,version:head.version,live:!!baseline?.live})});
           if(!reply.ok)throw Error();
           const next=await reply.json();
           if(next.locked||next.invalidCommand||next.head<=head.id)throw Error();
           if(!dirty()&&!differences(local(),head.values).length){
             cases.splice(0,3,...applyInputs(cases,next.values));
             baseline={version:next.version,values:next.values,live:!!next.live};
             save(baseline);render();
             show('Restored v'+a.id+' as v'+next.head+(next.live?'. Save in Excel to keep changes.':'.'));
           }else show('Restored in Excel. Review pending edits.');
         }catch{add('p','Restore unavailable. Reopen history and check the latest version.',result);}
         finally{busy=false;}
       };
     }
     compare();
   }catch{box.textContent='Version history unavailable.';}
 }
 document.addEventListener('toggle',e=>{
   if(e.target.id==='ms-review'&&e.target.open)reviewPanel(e.target,local,dirty,reviewStatus);
   if(e.target.id==='ms-versions'&&e.target.open)versions(e.target);
 },true);
 if(location.hash==='#ms-review'){
   let opened=false;
   const timer=window.setInterval(()=>{
     if(!opened&&document.querySelector('[data-open="MSFT"]')){
       document.querySelector('[data-open="MSFT"]').click();opened=true;return;
     }
     if(!document.getElementById('ms-review'))document.querySelector('[data-tab="dcf"]')?.click();
     const panel=document.getElementById('ms-review');
     if(panel){window.clearInterval(timer);panel.open=true;panel.scrollIntoView();}
   },1000);
   window.setTimeout(()=>window.clearInterval(timer),60000);
 }
 window.setInterval(tick,5000);
 tick();
 return {tick,status:()=>message};
}
