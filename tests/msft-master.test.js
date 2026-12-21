import assert from 'node:assert/strict';
import fs from 'node:fs';
import {appliedCases,calculateMicrosoft} from '../js/msft.js';
import {statements} from '../js/msft-statements.js';
import {masterBook} from '../js/msft-master.js';

const inputs=appliedCases(),base=inputs[0];
base.assets[1]=5;
base.drivers[1][5]=180000;
const calc=()=>statements(base,calculateMicrosoft(base));
const before=calc();
assert.equal(before[0][11].toFixed(2),'290685.68');
assert.equal(before[1][34].toFixed(2),'50677.00');
base.policy[1][2]=.4;
base.policy[1][3]=10000;
const after=calc();
assert.equal(after[1][34].toFixed(2),'46700.17');
assert.ok(after[2][20]<before[2][20]);
for(const [i,row] of after.entries()){
  for(const k of [51,52,53,55,56,57,58])assert.equal(Math.abs(row[k]),0);
  assert.ok(Math.abs(row[54]-before[i][54])<1e-6);
}
const template=fs.readFileSync('examples/MSFT-Master.xlsx');
assert.deepEqual(template,fs.readFileSync('reports/MSFT-Master.xlsx'));
const xml=new TextDecoder().decode(await masterBook(inputs,undefined,new Uint8Array(template)));
for(const [ref,value] of [['D6',10000],['D5',0.4],['G16',180000],['C44',5]]){
  assert.ok(xml.includes('r="'+ref+'"')&&new RegExp('<c r="'+ref+'"[^>]*><v>'+value+'</v>').test(xml));
}
base.policy[1][2]=1.2;
assert.throws(calc);
console.log('PASS Microsoft integrated statements and master export');
