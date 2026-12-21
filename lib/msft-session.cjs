const {execFile}=require('node:child_process');
const fs=require('node:fs');
module.exports=function session(request){
 return new Promise((resolve,reject)=>{
  const script=fs.readFileSync(require.resolve('../scripts/msft-open.ps1'),'utf8');
  const proc=execFile('powershell.exe',['-NoProfile','-NonInteractive','-Command',script],{windowsHide:true,timeout:15000},(err,stdout)=>{
    if(err)return reject(err);
    try{resolve(JSON.parse(stdout));}catch(e){reject(e);}
  });
  proc.stdin.on('error',reject);
  proc.stdin.end(JSON.stringify(request));
 });
};
