import assert from 'node:assert/strict';
import { scenario, defaults, cases, mergerWorkbook } from '../js/activision.js';

const custom=changes=>Object.assign([...defaults],changes);
const value=(n,v=defaults,i=0)=>scenario(v,i)[n-1].value;
assert.equal(value(35),51001);
assert.equal(value(43),2166);
assert.equal(value(64),425017);
assert.equal(value(53).toFixed(4),'9.3224');
assert.equal(value(54,defaults,2).toFixed(6),'-0.049721');
assert.equal(value(22,defaults,3),75408/330);
assert.equal(value(46,defaults,1),0);
assert.equal(value(47,defaults,2),0);
assert.ok(value(53,custom({13:8}))>value(53));
for(const i of cases.keys()){
  const v=custom({0:81000,1:35,2:20,7:1200});
  for(const row of [23,71,72,81])assert.ok(Math.abs(value(row,v,i))<1e-8);
  const even=custom({7:value(57,defaults,i),8:0,10:100});
  assert.ok(Math.abs(value(54,even,i))<1e-10);
}
for(const change of [{1:80,2:21},{0:200000},{3:0},{6:100},{12:0},{4:NaN}])
  assert.throws(()=>mergerWorkbook(custom(change)));
assert.equal(mergerWorkbook()[0],80);
console.log('PASS Activision funding, PPA, balance sheet, EPS and break-even');
