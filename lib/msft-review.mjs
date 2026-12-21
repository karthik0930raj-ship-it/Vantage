import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createHash,createHmac,randomBytes,timingSafeEqual,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';

const digest=x=>createHash('sha256').update(x).digest('hex');
const home=root=>path.join(os.homedir(),'.vantage-review',digest(path.resolve(root).toLowerCase()).slice(0,24));
const dir=root=>path.join(root,'.vantage','microsoft');
const json=file=>JSON.parse(fs.readFileSync(file,'utf8'));
function atomic(file,value){
 const tmp=file+'.'+randomUUID();
 fs.writeFileSync(tmp,value,{mode:0o600});fs.renameSync(tmp,file);
}
export function provision(root,name,role){
 if(!/^[a-z][a-z0-9._-]{1,63}$/.test(name)||!['preparer','reviewer'].includes(role))throw Error('Expected lowercase account and preparer or reviewer');
 const folder=home(root);
 fs.mkdirSync(folder,{recursive:true,mode:0o700});
 const token=randomBytes(32).toString('base64url');
 fs.writeFileSync(path.join(folder,'user-'+name+'.json'),JSON.stringify({role,hash:digest(token)}),{flag:'wx',mode:0o600});
 return token;
}
export function authenticate(root,name,token){
 if(typeof name!=='string'||!/^[a-z][a-z0-9._-]{1,63}$/.test(name)||typeof token!=='string')throw Error('Authentication failed');
 const user=json(path.join(home(root),'user-'+name+'.json'));
 if(!timingSafeEqual(Buffer.from(user.hash),Buffer.from(digest(token))))throw Error('Authentication failed');
 return {name,role:user.role};
}
const sign=(key,data)=>createHmac('sha256',key).update(JSON.stringify(data)).digest('hex');
function archive(file,key){
 const bucket=process.env.VANTAGE_WORM_BUCKET;
 if(!bucket)return;
 const days=Number(process.env.VANTAGE_WORM_DAYS);
 if(!Number.isInteger(days)||days<1)throw Error('Set retention days');
 const until=new Date(Date.now()+days*86400000).toISOString();
 const aws=args=>JSON.parse(execFileSync('aws',['s3api',...args,'--bucket',bucket,'--key',key,'--output','json','--no-cli-pager'],{windowsHide:true,timeout:20000,encoding:'utf8'}));
 const put=aws(['put-object','--body',file,'--object-lock-mode','COMPLIANCE','--object-lock-retain-until-date',until,'--checksum-algorithm','SHA256','--if-none-match','*']);
 if(!put.VersionId)throw Error('Missing object version');
 const head=aws(['head-object','--version-id',put.VersionId,'--checksum-mode','ENABLED']);
 if(head.ObjectLockMode!=='COMPLIANCE'||!(Date.parse(head.ObjectLockRetainUntilDate)>=Date.parse(until)-1000)||head.ChecksumSHA256!==createHash('sha256').update(fs.readFileSync(file)).digest('base64'))throw Error('Retention check failed');
}
export function ledger(root,rows){
 const external=home(root),anchor=path.join(external,'anchor.json'),file=path.join(dir(root),'audit.json');
 if(!fs.existsSync(anchor)){
   if(fs.existsSync(file))throw Error('Missing local audit anchor');
   fs.mkdirSync(external,{recursive:true,mode:0o700});
   fs.writeFileSync(anchor,JSON.stringify({key:randomBytes(32).toString('hex'),tip:'',bucket:process.env.VANTAGE_WORM_BUCKET||''}),{flag:'wx',mode:0o600});
 }
 const control=json(anchor),events=fs.existsSync(file)?json(file):[];
 if(control.bucket!==(process.env.VANTAGE_WORM_BUCKET||'')&&!(process.argv.includes('--enable-archive')&&!control.bucket&&process.env.VANTAGE_WORM_BUCKET))throw Error('Archive configuration changed');
 let previous='',count=0;
 for(const {mac,...entry} of events){
   if(entry.previous!==previous||mac!==sign(control.key,entry))throw Error('Audit verification failed');
   if(entry.action==='Draft'){
     const row=rows[count++];
     if(!row||row.id!==count||digest(JSON.stringify(row))!==entry.snapshot)throw Error('Scenario verification failed');
   }
   previous=mac;
 }
 if(previous!==control.tip||rows.length!==count&&events.length)throw Error('History truncated or extended');
 function append(row,action,actor,note=''){
   const entry={sequence:events.length+1,previous:control.tip,time:new Date().toISOString(),id:row.id,snapshot:digest(JSON.stringify(row)),action,actor,note};
   const event={...entry,mac:sign(control.key,entry)};
   if(control.bucket){
     const temp=path.join(external,randomUUID()+'.json');
     try{
       atomic(temp,JSON.stringify({event,row}));
       archive(temp,'microsoft/'+entry.sequence+'-'+event.mac+'.json');
     }finally{fs.rmSync(temp,{force:true});}
   }
   events.push(event);
   atomic(file,JSON.stringify(events));
   control.tip=event.mac;
   atomic(anchor,JSON.stringify(control));
 }
 if(process.argv.includes('--enable-archive')&&!control.bucket&&process.env.VANTAGE_WORM_BUCKET){
   const temp=path.join(external,randomUUID()+'.json');
   try{
     atomic(temp,JSON.stringify({events,rows}));
     archive(temp,'microsoft/bootstrap-'+randomUUID()+'.json');
   }finally{fs.rmSync(temp,{force:true});}
   control.bucket=process.env.VANTAGE_WORM_BUCKET;
   atomic(anchor,JSON.stringify(control));
 }
 if(!events.length)for(const row of rows)append(row,'Draft','Legacy import');
 return {events,append};
}
export function reviewState(log){
 const last=log.events.at(-1);
 return {sequence:last?.sequence,status:last?.action,actor:last?.actor,archive:!!process.env.VANTAGE_WORM_BUCKET};
}
export function decide(root,log,row,request){
 const user=authenticate(root,request.name,request.token);
 const last=log.events.at(-1);
 if(request.sequence!==last.sequence||row.id!==last.id||request.head!==row.id||request.version!==row.version)throw Error('Stale decision');
 const {action,note}=request;
 if(typeof note!=='string'||!note.trim()||note.length>500)throw Error('Decision reason required');
 if(action==='Submitted'){
   if(user.role!=='preparer'||!['Draft','Changes requested'].includes(last.action))throw Error('Submission denied');
 }else if(!['Approved','Changes requested'].includes(action)||last.action!=='Submitted'||user.role!=='reviewer'||last.actor===user.name)throw Error('Decision denied');
 log.append(row,action,user.name,note.trim());
}
export function reviewFeed(root,log){
 const file=path.join(dir(root),'reviews.csv');
 const body=['Event,Version,UTC,Status,Account or source,Reason',...log.events.map(e=>[e.sequence,e.id,e.time,e.action,e.actor,'"Note: '+e.note.replace(/[\r\n]/g,' ').replaceAll('"','""')+'"'].join(','))].join('\r\n')+'\r\n';
 if(!fs.existsSync(file)||fs.readFileSync(file,'utf8')!==body)atomic(file,body);
}
