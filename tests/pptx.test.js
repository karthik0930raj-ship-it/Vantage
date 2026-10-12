import './seeded-stub.js';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {spawnSync} from 'node:child_process';
import {pptxBuild,analysisDeck} from '../js/office.js';
import {analysisFor} from '../js/analysis.js';
import {S} from '../js/state.js';

mkdirSync('tmp',{recursive:true});
const cases=[['pptx-regression',pptxBuild('Title & <test>','Subtitle',[{title:'Investment case',bullets:['First','Second'],note:'Source note'},{title:'Empty',bullets:[]}])]];
S.t='MSFT';
cases.push(['MSFT-VANTAGE-IC-fixed',analysisDeck(analysisFor('MSFT'))]);
for(const [name,bytes] of cases){
  const path=resolve('tmp',name+'.pptx');writeFileSync(path,bytes);
  const xml=new TextDecoder().decode(bytes);
  assert.ok(xml.includes('xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"'));
  assert.ok(!xml.includes('<p:clrMapOvr/>'));
  assert.ok(!xml.includes('<a:p><a:pPr algn="l"/><a:p>'));
  if(process.platform==='win32'){
    const args=['-NoProfile','-File','tests/pptx-xml.ps1','-Path',path];
    let result=spawnSync('pwsh',args,{encoding:'utf8'});
    if(result.error?.code==='ENOENT') result=spawnSync('powershell.exe',args,{encoding:'utf8'});
    assert.equal(result.status,0,result.stderr||result.stdout);console.log(result.stdout.trim());
  }
}
console.log('PASS regression and MSFT decks generated with corrected OOXML.');
