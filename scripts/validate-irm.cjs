#!/usr/bin/env node
// Read-only capture inspection. Does not fetch data, calculate correlations or certify ratings.
const fs=require('node:fs'),path=require('node:path');
const {inspectSnapshots,readinessMarkdown}=require('../lib/validation-readiness.cjs');
function main({root=path.resolve(__dirname,'..'),asOf=new Date().toISOString(),calendar=null,write=true,strict=false}={}){
 const report=inspectSnapshots(root,{asOf,calendar});
 if(write){fs.mkdirSync(path.join(root,'reports'),{recursive:true});fs.writeFileSync(path.join(root,'reports','IRM-VALIDATION.md'),readinessMarkdown(report));fs.writeFileSync(path.join(root,'reports','IRM-READINESS.json'),JSON.stringify(report,null,2)+'\n');}
 console.log(JSON.stringify({status:report.status,generatedAt:report.generatedAt,integrityPassed:report.integrityPassed,counts:report.counts,ratingReleaseAllowed:false}));
 return {report,exitCode:!report.integrityPassed||strict?1:0};
}
module.exports={main};
if(require.main===module){try{const args=process.argv.slice(2),index=args.indexOf('--calendar');let calendar=null;if(index>=0){if(!args[index+1])throw Error('--calendar requires a JSON path');calendar=JSON.parse(fs.readFileSync(path.resolve(args[index+1]),'utf8'));}process.exitCode=main({calendar,strict:args.includes('--strict')}).exitCode;}catch(e){console.error('READINESS INSPECTION FAILED: '+e.message);process.exitCode=1;}}
