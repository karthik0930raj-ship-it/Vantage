import {ledger,reviewState,decide,reviewFeed} from './msft-review.mjs';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
import {differences} from '../js/msft-inputs.js';
import {syncBook} from './msft-sync.mjs';

const folder=root=>path.join(root,'.vantage','microsoft');
function readRows(root){
 const dir=folder(root);
 if(!fs.existsSync(dir))return [];
 return fs.readdirSync(dir).filter(n=>/^\d+\.json$/.test(n)).sort((a,b)=>parseInt(a)-parseInt(b))
   .map(n=>JSON.parse(fs.readFileSync(path.join(dir,n))));
}
export function history(root){
 const rows=readRows(root);
 ledger(root,rows);
 return rows;
}
function publish(dir,rows){
 const keys=Object.keys(rows[0].values);
 const csv=[['Version','UTC','Source','Changes','Restored from',...keys],
   ...rows.map(r=>[r.id,r.time,r.source,r.changes.length,r.restore||'',...keys.map(k=>r.values[k])])];
 const file=path.join(dir,'versions.csv'),temp=file+'.'+randomUUID();
 try{fs.writeFileSync(temp,csv.map(row=>row.join(',')).join('\r\n')+'\r\n');fs.renameSync(temp,file);}
 finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
}
function record(dir,rows,state,source,restore,log){
 const prior=rows.at(-1);
 if(prior?.version===state.version){
   const csv=path.join(dir,'versions.csv');
   if(!fs.existsSync(csv)||fs.statSync(csv).mtimeMs<fs.statSync(path.join(dir,prior.id+'.json')).mtimeMs)publish(dir,rows);
   return prior;
 }
 const changes=prior?differences(prior.values,state.values).map(key=>({key,before:prior.values[key],after:state.values[key]})):[];
 const row={id:rows.length+1,time:new Date().toISOString(),source:prior?source:'Initial',restore,changes,version:state.version,values:state.values};
 const file=path.join(dir,row.id+'.json');
 const temp=file+'.'+randomUUID();
 fs.writeFileSync(temp,JSON.stringify(row));
 log.append(row,'Draft',source);
 fs.renameSync(temp,file);
 rows.push(row);
 publish(dir,rows);
 return row;
}
export async function auditSync(root,edit){
 const dir=folder(root);
 fs.mkdirSync(dir,{recursive:true});
 const lock=path.join(dir,'writer.lock');
 if(fs.existsSync(lock)&&Date.now()-fs.statSync(lock).mtimeMs>120000)fs.unlinkSync(lock);
 const fd=fs.openSync(lock,'wx');
 try{
   const rows=readRows(root),log=ledger(root,rows);
   function report(row){
     if(log.events.at(-1)?.id!==row.id)throw Error('Missing audit event');
     reviewFeed(root,log);
     return reviewState(log);
   }
   const state=await syncBook(root);
   if(state.locked)return state;
   const head=record(dir,rows,state,state.live?'Excel live':'Excel file',undefined,log);
   state.head=head.id;
   state.review=report(head);
   if(edit?.review===true){
     if(state.command||edit.head!==head.id||edit.version!==head.version)return {...state,conflict:true};
     decide(root,log,head,edit);
     state.review=report(head);
     return state;
   }
   const posting=!!edit;
   const command=state.command?.match(/^RESTORE (\d+) FROM (\d+)$/);
   if(command){
     if(+command[2]!==head.id||!rows[+command[1]-1]||+command[1]>=head.id)return {...state,invalidCommand:true};
     edit={restore:+command[1],head:head.id,version:state.version,live:true,command:state.command};
   }
   if(!edit)return state;
   if(edit.head!==head.id||edit.version!==state.version)return {...state,conflict:true};
   const target=edit.restore?rows[edit.restore-1]:null;
   if(edit.restore!==undefined&&(!target||target.id!==edit.restore||target.id>=head.id))throw Error('Unknown restore target');
   const next=await syncBook(root,{version:state.version,values:target?.values??edit.values,live:edit.live,command:command?state.command:undefined});
   if(next.conflict||next.locked)return next;
   const source=command?'Excel restore':target?'VANTAGE restore':'VANTAGE';
   const saved=record(dir,rows,next,source,target?.id,log);
   return {...next,review:report(saved),head:saved.id,...(command&&posting?{conflict:true}:{})};
 }finally{fs.closeSync(fd);fs.unlinkSync(lock);}
}
