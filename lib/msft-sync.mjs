import session from './msft-session.cjs';
import fs from 'node:fs';
import path from 'node:path';
import {createHash,randomUUID} from 'node:crypto';
import {unpack} from '../js/msft-master.js';
import {zip} from '../js/office.js';
import {assumptions,applyInputs,differences} from '../js/msft-inputs.js';
import {appliedCases,calculateMicrosoft} from '../js/msft.js';
import {statements} from '../js/msft-statements.js';

const revision=values=>createHash('sha256').update(JSON.stringify(values)).digest('hex');
function validate(values){
 const cases=applyInputs(appliedCases(),values);
 cases.forEach((c,i)=>{
   const result=calculateMicrosoft(c);
   if(!Number.isFinite(result.value))throw Error('Invalid valuation');
   if(!i)statements(c,result);
 });
 return assumptions(cases);
}
const decode=f=>new TextDecoder().decode(f.data);
export async function syncBook(root,edit){
 const file=path.join(root,'MSFT-Live.xlsx'),owner=path.join(root,'~$MSFT-Live.xlsx');
 const req={file,keys:Object.keys(assumptions(appliedCases()))};
 const inspect=()=>process.platform==='win32'?session(req):null;
 const open=await inspect();
 if(open){
   const values=validate(open.values),version=revision(values);
   const state={values,version,live:true,command:open.command};
   if(!edit)return state;
   if(edit.version!==version||!edit.live)return {...state,conflict:true};
   const next=validate(edit.values);
   const patch=Object.fromEntries(differences(values,next).map(k=>[k,next[k]]));
   if(!edit.command&&!Object.keys(patch).length)return state;
   const updated=validate((await session({...req,expected:open.values,patch,command:edit.command}))?.values);
   if(differences(next,updated).length)return {...state,conflict:true};
   return {values:updated,version:revision(updated),live:true};
 }
 if(edit?.live)return {conflict:true};
 const original=fs.readFileSync(file),files=await unpack(new Uint8Array(original));
 const part=name=>files.find(f=>f.name===name);
 const workbook=part('xl/workbook.xml'),xml=decode(workbook);
 const rels=decode(part('xl/_rels/workbook.xml.rels'));
 const inputs=assumptions(appliedCases()),values={},sheets=[];
 for(const name of ['Base','Downside','Upside','Statements']){
   const id=xml.match(new RegExp('<sheet name="'+name+'"[^>]*r:id="(rId[0-9]+)"'))?.[1];
   const rel=rels.match(new RegExp('<Relationship [^>]*Id="'+id+'"[^>]*>'))?.[0];
   const target=rel?.match(/Target="(worksheets\/sheet\d+\.xml)"/)?.[1];
   const sheet=part('xl/'+target);
   const source=decode(sheet);
   const pattern=/<c r="([A-Z]+\d+)"[^>]*?(?:\/>|>[\s\S]*?<\/c>)/g;
   for(const [cell,ref] of source.matchAll(pattern)){
     const key=name+'!'+ref;
     if(!Object.hasOwn(inputs,key))continue;
     if(cell.includes('<f')||/ t="(?!n")/.test(cell))throw Error('Expected number in '+key);
     values[key]=Number(cell.match(/<v>([^<]+)<\/v>/)?.[1]);
   }
   sheets.push({sheet,source,pattern,name});
 }
 const current=validate(values),version=revision(current);
 const state={values:current,version,locked:fs.existsSync(owner)};
 if(!edit)return state;
 if(edit.version!==version)return {...state,conflict:true};
 if(state.locked)return state;
 const next=validate(edit.values);
 if(!differences(current,next).length)return state;
 for(const {sheet,source,pattern,name} of sheets){
   sheet.data=source.replace(pattern,(cell,ref)=>{
     const key=name+'!'+ref;
     if(!Object.hasOwn(next,key)||current[key]===next[key])return cell;
     return cell.replace(/<v>[^<]+<\/v>/,'<v>'+next[key]+'</v>');
   });
 }
 workbook.data=xml.replace(/<calcPr [^>]*\/>/,'<calcPr calcId="0" fullCalcOnLoad="1" calcMode="auto"/>');
 const temp=file+'.'+randomUUID(),backup=path.join(root,'tmp','msft-before-sync.xlsx');
 try{
   fs.writeFileSync(temp,zip(files),{flag:'wx'});
   fs.mkdirSync(path.dirname(backup),{recursive:true});
   if(await inspect()||fs.existsSync(owner)||!original.equals(fs.readFileSync(file)))throw Error('Workbook changed');
   fs.writeFileSync(backup,original);
   fs.renameSync(temp,file);
 }finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
 return {values:next,version:revision(next),locked:false};
}
