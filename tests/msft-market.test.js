import assert from 'node:assert/strict';
import {normalize,streetCase,median,rebase} from '../js/msft-market.js';
import {calculateMicrosoft,appliedCases} from '../js/msft.js';
const base=appliedCases()[0];
const original=structuredClone(base);
const lines=Array.from({length:11},()=>({unit:'USD',vendor:331839e6,sec:331839e6,status:'Match'}));
const sample=['MSFT','CRM','ORCL','GOOGL','AMZN','ADBE'].map((symbol,i)=>({
  capital:{end:'2026-09-30',filed:'2026-10-28',cash:20281,investments:44228,current:4391,long:31090,leases:70973,basic:7426,diluted:7446},symbol,asOf:'2026-12-21T03:59:14Z',statements:[{end:'2026-06-30',lines}],
  forward:[396087415520,478369346810].map(mean=>({shares:7426194552,shareDate:'2026-10-22',price:452.15,date:'2026-12-18',eps:{mean:20},sales:{mean,year_ago_revenue:331839e6},pe:10+i}))
}));
const snap=normalize(sample);
const forecast=calculateMicrosoft(streetCase(base,snap));
assert.deepEqual(base,original);
assert.equal(median(snap.peers,'pe',1),13);
assert.equal(median(snap.peers.slice(0,3),'pe',1),null);
for(const i of [0,1]){
 const [a,b]=forecast.years[i];
 assert.ok(Math.abs(a+b-snap.peers[0].sales[i])<1e-6);
 assert.equal(b,calculateMicrosoft(base).years[i][1]);
}
sample[0].forward[0].sales.year_ago_revenue=1;
assert.throws(()=>normalize(sample));
sample[0].forward[0].sales.year_ago_revenue=331839e6;
lines[1].status='Review';
assert.throws(()=>normalize(sample));
console.log('PASS OpenBB scenario isolation, FY alignment and median controls');
const current=rebase(base,snap);
assert.equal(current.assumptions[6].toFixed(6),'7446.194552');
assert.deepEqual(forecast.flows.slice(0,3).map(x=>x.days),[13,103,194]);
assert.equal(current.trade.grossDebt,106454);
const valuation=date=>calculateMicrosoft(rebase(base,{...snap,date}));
const end=valuation('2026-12-31');
assert.equal(end.flows[0].cash,0);
assert.equal(valuation('2027-01-01').flows[1].days,89);
assert.ok(Math.abs(end.preTradeCash-valuation('2026-12-18').preTradeCash-valuation('2026-12-18').flows[0].cash)<1e-6);
assert.equal(rebase(base,{...snap,date:'2026-12-09'}).trade.payable,7426.194552*.98);
assert.equal(current.trade.payable,0);
assert.deepEqual(base,original);
