// Explicitly synthetic test cases; not company research or an investment conclusion.
const fs=require('node:fs'),crypto=require('node:crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
(async()=>{
  await import('../tests/browser-stub.js');
  const {UNIVERSE,genCo}=await import('../js/data.js');
  const {analysisFor}=await import('../js/analysis.js');
  const {S,baseFor}=await import('../js/state.js');
  const {analysisWorkbook}=await import('../js/office.js');
  const {blankDossier}=await import('../js/research.js');
  const example=JSON.parse(fs.readFileSync('examples/research-dossier.json'));
  UNIVERSE['TRAIN-EXCEL']={...genCo('TRAIN-EXCEL'),name:'Fictional Excel verification company',cur:'USD',price:20,shares:100,sharesDil:100,debt:300,cash:100,unrestrictedCash:100,beta:1,tax:.25,daPct:.03,capexPct:.045,
    ltm:{revenue:1000,ebitda:200,netIncome:100,interest:24,basis:'FY',asOf:'2025-12-31'},
    hist:Array.from({length:5},(_,i)=>({date:`${2021+i}-12-31`,currency:'USD',revenue:1000,ebitda:200,netIncome:100,interest:24,equity:400,debt:300,cash:100}))};
  const modes=[['base',{}],['midyear',{midYear:true}],['exit',{tvMethod:'EXIT',exitMult:10,midYear:true}],['ratepath',{waccPath:[.09,.095,.1,.105,.11]}],['linked',{}]];
  fs.mkdirSync('tmp/excel-reconciliation',{recursive:true});const fixtures=[];
  for(const [name,override] of modes){
    S.review['TRAIN-EXCEL']=name==='linked'?structuredClone(example):blankDossier();
    S.dcf={};S.scen={};S.irm={};S.mc={};
    Object.assign(baseFor('TRAIN-EXCEL'),override);
    const a=analysisFor('TRAIN-EXCEL'),base=a.base,r=a.dcfRes;if(r.error)throw Error(name+': '+r.error);
    const path=`tmp/excel-reconciliation/${name}.xlsx`;
    fs.writeFileSync(path,analysisWorkbook(a,{qoe:[{label:'Synthetic addback',amount:25,sourceId:'fixture'}]}));
    const cells={B16:r.tv,B17:r.pvTv,B18:r.evv,B19:-base.netDebt,B20:r.eq,B21:r.price};
    r.rows.forEach((row,i)=>['rev','ebitda','da','ebit','tax','nopat','capex','dn','fcf','df','pv'].forEach((key,j)=>cells[String.fromCharCode(66+i)+(5+j)]=row[key]));
    const bytes=fs.readFileSync(path),parts={};
    for(let pos=0;bytes.readUInt32LE(pos)===0x04034b50;){const size=bytes.readUInt32LE(pos+18),n=bytes.readUInt16LE(pos+26),extra=bytes.readUInt16LE(pos+28),start=pos+30+n+extra;parts[bytes.subarray(pos+30,pos+30+n).toString()]=bytes.subarray(start,start+size).toString();pos=start+size;}
    const names=[...parts['xl/workbook.xml'].matchAll(/<sheet name="([^"]+)"/g)].map(m=>m[1].replace(/&amp;/g,'&'));
    const sheets=names.map((sheet,i)=>({name:sheet,cells:Object.fromEntries([...parts[`xl/worksheets/sheet${i+1}.xml`].matchAll(/<c r="([^"]+)"[^>]*><v>([^<]+)<\/v><\/c>/g)].map(m=>[m[1],Number(m[2])]))}));
    if(Object.values(parts).some(xml=>xml.includes('<f>')))throw Error('Snapshot contains an editable calculation formula.');
    const assumptionRows=[...parts['xl/worksheets/sheet1.xml'].matchAll(/<row r="(\d+)">(.+?)<\/row>/g)];
    const waccRow=assumptionRows.find(m=>m[2].includes('>WACC</t>'))?.[1];
    fixtures.push({name,path,mode:'FROZEN SNAPSHOT',currency:'USD',units:'USD actual units; 100 shares',inputSha256:hash(JSON.stringify(base)),workbookSha256:hash(bytes),cells,sheets,editCell:waccRow?`B${waccRow}`:null});
  }
  fs.writeFileSync('tmp/excel-reconciliation/fixtures.json',JSON.stringify(fixtures));
})().catch(e=>{console.error(e);process.exitCode=1});
