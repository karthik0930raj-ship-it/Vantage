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
       const reply=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({version:state.version,live:!!state.live,values:workbook})});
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
     if(conflicts.length)return show('Choose a value for each differing cell. Other edits have synced.',conflicts,browser,workbook);
     show(state.live?'Synced with open Excel. Save in Excel to keep changes.':'Synced with MSFT-Live.xlsx');
   }catch{show('Sync paused. Check the local server, workbook and numeric inputs. Browser edits retained.');}
   finally{busy=false;}
 }
 window.setInterval(tick,5000);
 tick();
 return {tick,status:()=>message};
}
