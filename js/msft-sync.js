import {assumptions,applyInputs,differences} from './msft-inputs.js';

export function connectScenarios({cases,baseline,hasSaved,save,render}){
 let busy=false,remote=null,choice=null,message='Checking connected workbook…';
 const url='/api/msft-scenarios';
 const local=()=>assumptions(cases);
 const dirty=()=>Array.from(document.querySelectorAll('#msft-form input')).some(i=>i.value!==i.defaultValue);
 function show(text,conflict=false){
   message=text;
   const box=document.getElementById('ms-sync');
   if(!box)return;
   if(conflict&&box.dataset.conflict===remote.version)return;
   box.dataset.conflict=conflict?remote.version:'';
   box.textContent=text+' ';
   if(conflict){
     const details=document.createElement('details'),summary=document.createElement('summary');
     summary.textContent='Review differences · browser / Excel';
     details.append(summary);
     const values=local();
     for(const key of differences(values,remote.values)){
       const line=document.createElement('div');
       line.textContent=key+'   '+values[key]+' / '+remote.values[key];
       details.append(line);
     }
     box.append(details);
     for(const [id,label] of [['excel','Use Excel scenarios'],['browser','Keep browser scenarios']]){
       const button=document.createElement('button');
       button.className='btn';button.textContent=label;
       button.onclick=()=>{if(!busy){choice={id,version:remote.version,values:local()};tick();}};
       box.append(button);
     }
   }
 }
 async function tick(){
   if(busy)return;
   busy=true;
   const selected=choice;choice=null;
   try{
     const res=await fetch(url,{cache:'no-store',headers:{'X-Vantage-Sync':'1'}});
     if(!res.ok)throw Error();
     remote=await res.json();
     const values=local();
     if(dirty())return show('Unapplied edits. Apply them before syncing.');
     const resolved=selected&&selected.version===remote.version&&!differences(selected.values,values).length;
     const same=!differences(values,remote.values).length;
     if(!same&&hasSaved()&&!resolved&&(!baseline||baseline.version!==remote.version&&differences(baseline.values,values).length)){
       return show('Scenarios differ. Both copies retained. Choose one complete set after review.',true);
     }
     if(!same&&(resolved?selected.id==='browser':baseline?.version===remote.version)){
       if(remote.locked)return show('Excel is open. Save and close it to send browser changes.');
       const reply=await fetch(url,{method:'POST',headers:{'X-Vantage-Sync':'1','Content-Type':'application/json'},body:JSON.stringify({version:remote.version,values})});
       if(reply.status===409)return show('Workbook changed. Checking again.');
       if(!reply.ok)throw Error();
       remote=await reply.json();
       if(remote.locked)return show('Close Excel to send pending changes.');
     }else if(!same){
       cases.splice(0,3,...applyInputs(cases,remote.values));
       render();
     }
     if(!same||baseline?.version!==remote.version){
       baseline={version:remote.version,values:remote.values};
       save(baseline);
     }
     show(remote.locked?'Synced to saved Excel values. Close Excel before sending edits.':'Synced with MSFT-Live.xlsx');
   }catch{show('Sync paused. Check the local server, workbook and numeric inputs. Browser edits retained.');}
   finally{busy=false;}
 }
 window.setInterval(tick,5000);
 tick();
 return {tick,status:()=>message};
}
