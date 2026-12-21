import {differences} from './msft-inputs.js';
export async function reviewPanel(panel,local,dirty,status){
 const box=panel.querySelector('div'),headers={'X-Vantage-Sync':'1'};
 const add=(tag,text,parent=box)=>{
   const el=document.createElement(tag);el.textContent=text;parent.append(el);return el;
 };
 box.textContent='Checking audit records…';
 try{
   const get=async name=>{
     const res=await fetch('/api/msft-'+name,{headers,cache:'no-store'});
     if(!res.ok)throw Error();
     return res.json();
   };
   const state=await get('scenarios'),events=await get('review');
   if(!state.review||events.at(-1)?.sequence!==state.review.sequence)throw Error();
   const {review,version,head}=state;
   box.replaceChildren();status(state);
   add('p','Review covers 313 scenario inputs only. '+(review.archive?'Compliance archive enabled.':'Local integrity checks only. No immutable archive.'));
   const table=add('table',''),titles=add('tr','',table);
   for(const h of ['UTC','Version','Action','Account or source','Reason'])add('th',h,titles);
   for(const event of events.reverse()){
     const row=add('tr','',table);
     for(const value of [event.time,event.id,event.action,event.actor,event.note])add('td',value,row);
   }
   if(review.status==='Approved')return;
   const form=add('form','');
   function field(label,type){
     const el=add('input','',add('label',label+' ',form));
     el.type=type;el.required=true;el.autocomplete='off';return el;
   }
   const name=field('Account','text'),token=field('Personal credential','password'),note=field('Review reason','text');
   note.maxLength=500;
   const actions=review.status==='Submitted'?['Approved','Changes requested']:['Submitted'];
   for(const action of actions){
     const btn=add('button',({Submitted:'Submit for review',Approved:'Approve', 'Changes requested':'Request changes'})[action],form);
     btn.className='btn';btn.value=action;
   }
   const msg=add('p','');
   form.onsubmit=async e=>{
     e.preventDefault();e.stopPropagation();
     if(dirty()||differences(local(),state.values).length){msg.textContent='Sync your inputs and reopen review.';return;}
     const body=JSON.stringify({name:name.value.trim(),token:token.value,note:note.value,action:e.submitter.value,sequence:review.sequence,head,version});
     token.value='';
     try{
       const res=await fetch('/api/msft-review',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body});
       if(!res.ok)throw Error();
       await reviewPanel(panel,local,dirty,status);
     }catch{msg.textContent='Decision blocked. Check credentials, role, version and audit integrity. Reopen review before retrying.';}
   };
 }catch{status(null);box.textContent='Review blocked. Verify the local audit records and connected workbook.';}
}
