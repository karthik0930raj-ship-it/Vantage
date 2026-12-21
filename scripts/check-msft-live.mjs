import {syncBook} from '../lib/msft-sync.mjs';
import {applyInputs} from '../js/msft-inputs.js';
import fs from 'node:fs';
import {normalize} from '../js/msft-market.js';
import {appliedCases,calculateMicrosoft} from '../js/msft.js';
import {rolling} from '../js/msft-roll.js';
const snap=normalize(JSON.parse(fs.readFileSync('tmp/msft-market.json')));
const saved=await syncBook('.');
const base=applyInputs(appliedCases(),saved.values)[0];
for(const capex of ['saved',180000,190000]){
 if(capex!=='saved')base.drivers[1][5]=capex;
 const expected=[];
 for(const street of [true,false]){
  const model=rolling(base,calculateMicrosoft(base),snap,street);
  console.log(capex,street,model.value);
  model.rows.forEach((row,i)=>row.forEach((v,j)=>{
   if(v?.f)expected.push([street?'Street':'Rebased',i+1,j+1,v.v]);
  }));
 }
 fs.writeFileSync('tmp/check'+capex+'.json',JSON.stringify(expected));
}
