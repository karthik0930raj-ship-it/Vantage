import assert from 'node:assert/strict';
import {normalize,median} from '../js/msft-market.js';
import {rolling} from '../js/msft-roll.js';
import {calculateMicrosoft,appliedCases} from '../js/msft.js';
const base=appliedCases()[0],plan=calculateMicrosoft(base),original=structuredClone(base);
const lines=Array.from({length:11},()=>({unit:'USD',vendor:331839e6,sec:331839e6,status:'Match'}));
const sample=['MSFT','CRM','ORCL','GOOGL','AMZN','ADBE'].map((symbol,i)=>({
  capital:{wcRelease:4820,quarters:['2025-09-30','2025-12-31','2026-03-31','2026-06-30'].map((d,i)=>[d,20+i,10+i]),segments:[76795,15484,40558,5357,206455,47711],end:'2026-09-30',fy:2027,annual:false,form:'10-Q',income:1,cfo:2,cfi:-1,cff:-2,accession:'fixture',filed:'2026-10-28',cash:20281,investments:44228,current:4391,long:31090,leases:70973,basic:7426,diluted:7446,assets:779403,equity:470509,liabilities:308894,ppe:346844,revenue:92279,ebit:45915,capex:39367,leaseAdds:5192,depreciation:11100,amort:1000},symbol,asOf:'2026-12-21T03:59:14Z',statements:[{end:'2026-06-30',lines}],
  forward:[396087415520,478369346810].map(mean=>({shares:7426194552,shareDate:'2026-10-22',price:452.15,date:'2026-12-18',eps:{mean:20},sales:{mean,year_ago_revenue:331839e6},pe:10+i}))
}));
const snap=normalize(sample);
assert.equal(median(snap.peers,'pe',1),13);
assert.equal(median(snap.peers.slice(0,3),'pe',1),null);
for(const [end,annual,days] of [['2026-09-30',false,273],['2026-12-31',false,181],['2027-03-31',false,91],['2027-06-30',true,366]]){
 const c=sample[0].capital;
 if(annual)c.segments=[0,0,0,0,268127,63712];
 Object.assign(c,{end,annual,form:annual?'10-K':'10-Q',filed:end});
 sample[0].forward.forEach(x=>x.date=x.shareDate=end);
 sample[0].statements[0].end=annual?end:'2026-06-30';
 const updated=normalize(sample);
 const model=rolling(base,plan,updated,true);
 assert.equal(model.periods[0][53],days);
 assert.equal(model.periods[0][21],annual?2028:2027);
 assert.equal(model.periods[0][25],updated.peers[0].sales[0]-(annual?0:c.revenue));
 for(const r of model.periods){
   assert.ok(Math.abs(r[44])<1e-5);
   assert.ok(Math.abs(r[62]+r[65]+r[68]+r[71]-r[45])<1e-6);
   assert.equal(r[51],r[59]+r[60]);
 }
}
assert.deepEqual(base,original);
lines[1].status='Review';
assert.throws(()=>normalize(sample));
console.log('PASS quarterly and annual Microsoft rollover and scenario isolation');
