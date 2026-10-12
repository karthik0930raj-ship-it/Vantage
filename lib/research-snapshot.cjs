const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
function saveSnapshot(root,payload){
 const capturedAt=new Date().toISOString();
 const data={...payload,schema:'VANTAGE-OBSERVATION-1',capturedAt,eligibleForOutcomeStudy:false};
 // Local exclusive-create files are tamper-evident, not externally immutable archives.
 const bytes=JSON.stringify(data,null,2)+'\n',sha256=hash(bytes);
 const dir=path.join(root,'snapshots',capturedAt.slice(0,10));fs.mkdirSync(dir,{recursive:true});
 const stem=capturedAt.replace(/[:.]/g,'-')+'-'+sha256.slice(0,12),file=path.join(dir,stem+'.json');
 fs.writeFileSync(file,bytes,{flag:'wx'});fs.writeFileSync(path.join(dir,stem+'.sha256'),sha256+'  '+stem+'.json\n',{flag:'wx'});
 return{file,sha256,capturedAt};
}
module.exports={saveSnapshot,hash};
