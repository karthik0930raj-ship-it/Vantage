import './seeded-stub.js';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {debtPresentValue,underwritingGaps} from '../js/underwriting.js';
import {analysisFor} from '../js/analysis.js';
import {baseFor,S} from '../js/state.js';
import {analysisWorkbook} from '../js/office.js';
import {validateDossier} from '../js/research.js';
import {quarterlyExpand} from '../js/diligence.js';
const schedule={currency:'USD',asOf:'2026-09-29',instruments:[{id:'bond',sourceId:'filing',face:100,yield:.1,cashflows:[{years:1,interest:5,principal:0},{years:2,interest:5,principal:100}]}]};
const r=debtPresentValue(schedule,'USD','2026-09-29');
assert.ok(Math.abs(r.value-(5/1.1+105/1.1**2))<1e-10);
assert.equal(r.maturities18m,0);assert.notEqual(r.value,5/.1);
assert.equal(debtPresentValue(null,'USD','2026-09-29').maturities18m,null);
assert.equal(debtPresentValue(schedule,'INR','2026-09-29').value,null);
assert.equal(debtPresentValue(schedule,'USD','2025-09-29').value,null);
assert.ok(debtPresentValue({...schedule,instruments:[{...schedule.instruments[0],face:90}]},'USD',schedule.asOf).error);
for(const ticker of ['MSFT','NVDA']){
  const d=JSON.parse(readFileSync(`examples/case-${ticker}.json`));
  validateDossier(d);
  assert.equal(d.companyEvidence.debtMaturities18m,null);
  assert.ok(d.diligence.every(i=>i.status==='OPEN'));
  assert.equal(d.process.length,0);
  assert.ok(underwritingGaps(d,{cur:'USD',debt:100}).length>=8);
}
S.t='MSFT';
assert.equal(baseFor(S.t).debtMarket,null);
assert.equal(baseFor(S.t).sizePremium,0);
const a=analysisFor(S.t);assert.equal(a.sizing.s,0);assert.ok(a.sizing.releaseBlocked);
assert.equal(a.co.debtMaturities18m,null);
assert.equal(quarterlyExpand({rows:[]}).isQuarterlyModel,false);
assert.ok(quarterlyExpand({rows:[]},[.5,.5]).error);
const bytes=analysisWorkbook(a),parts={};
for(let pos=0;new DataView(bytes.buffer).getUint32(pos,true)===0x04034b50;){
  const dv=new DataView(bytes.buffer),size=dv.getUint32(pos+18,true),n=dv.getUint16(pos+26,true),extra=dv.getUint16(pos+28,true),start=pos+30+n+extra;
  parts[new TextDecoder().decode(bytes.slice(pos+30,pos+30+n))]=new TextDecoder().decode(bytes.slice(start,start+size));pos=start+size;
}
const xml=parts['xl/worksheets/sheet2.xml'];
assert.ok(xml.includes('<f>Assumptions!B2*(1+B3)</f>'));
assert.ok(xml.includes('<f>E5*(1+F3)</f>'));
assert.ok(xml.includes('r="F15"'));assert.ok(!xml.includes('<f>C5*(1+B3)</f>'));
assert.ok(parts['xl/worksheets/sheet5.xml'].includes('Reported LTM EBITDA'));
assert.ok(parts['xl/worksheets/sheet5.xml'].includes('<f>B2</f>'));
assert.ok(parts['xl/workbook.xml'].indexOf('<calcPr')>parts['xl/workbook.xml'].indexOf('</sheets>'));
mkdirSync('tmp',{recursive:true});writeFileSync('tmp/MSFT-reconciliation.xlsx',bytes);
writeFileSync('tmp/MSFT-reconciliation-expected.json',JSON.stringify({ev:a.dcfRes.evv,price:a.dcfRes.price}));
console.log('PASS finite debt PV, missing-evidence gates, draft corrections, sizing block and five-column Excel regression checks.');
