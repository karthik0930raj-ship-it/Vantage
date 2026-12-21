import assert from 'node:assert/strict';
import {normalize,streetCase,median} from '../js/msft-market.js';
import {calculateMicrosoft,appliedCases} from '../js/msft.js';
const base=appliedCases()[0];
const original=structuredClone(base);
const lines=Array.from({length:11},()=>({unit:'USD',vendor:331839e6,sec:331839e6,status:'Match'}));
const sample=['MSFT','CRM','ORCL','GOOGL','AMZN','ADBE'].map((symbol,i)=>({
  symbol,asOf:'2026-12-21T03:59:14Z',statements:[{end:'2026-06-30',lines}],
  forward:[396087415520,478369346810].map(mean=>({price:452.15,date:'2026-12-18',eps:{mean:20},sales:{mean,year_ago_revenue:331839e6},pe:10+i}))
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
