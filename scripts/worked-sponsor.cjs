const fs=require('node:fs');
const crypto=require('node:crypto');
(async()=>{
  const {buyout,buyoutMemo,maximumBid,capacityBid,sponsorCases,buyoutReadiness}=await import('../js/buyout.js');
  const input=JSON.parse(fs.readFileSync('examples/sponsor-platform.json','utf8'));
  const base=buyout(input);
  if(base.errors.length)throw new Error(base.errors.join('; '));
  for(const row of base.rows)if(Math.abs(row.cashCheck)>1e-6||Math.abs(row.debtCheck)>1e-6)throw new Error('Roll-forward failed');
  if(Math.abs(base.attributionCheck)>1e-6)throw new Error('Attribution failed');
  fs.mkdirSync('reports',{recursive:true});
  fs.writeFileSync('reports/SPONSOR-IC.md',buyoutMemo(input));
  const bid=maximumBid(input),sized=capacityBid(input,input.financingPolicy),scenarios=sponsorCases(input);
  const sourceHashes=Object.fromEntries(['examples/sponsor-platform.json','js/buyout.js','js/sponsor-capital.js','scripts/worked-sponsor.cjs','lib/sponsor-tearsheet.cjs'].map(file=>[file,crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex')]));
  fs.writeFileSync('reports/sponsor-results.json',JSON.stringify({sourceHashes,input,base,bid,capacityBid:sized,scenarios},null,2));
  fs.writeFileSync('reports/SPONSOR-IC.html',require('../lib/sponsor-tearsheet.cjs')(input,base,bid,sized,scenarios,buyoutReadiness(input)));
  console.log('Wrote reproducible sponsor memo and schedules. Synthetic case; diligence remains open.');
})().catch(e=>{console.error(e.message);process.exitCode=1});
