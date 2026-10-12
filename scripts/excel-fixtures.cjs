// Explicitly synthetic test cases; not company research or an investment conclusion.
const fs=require('node:fs'),crypto=require('node:crypto');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
(async()=>{
  await import('../tests/browser-stub.js');
  const {UNIVERSE,genCo}=await import('../js/data.js');
  const {analysisFor}=await import('../js/analysis.js');
  const {dcf}=await import('../js/engines.js');
  const {analysisWorkbook}=await import('../js/office.js');
  const {threeStatement}=await import('../js/research.js');
  const example=JSON.parse(fs.readFileSync('examples/research-dossier.json'));
  UNIVERSE['TRAIN-EXCEL']={...genCo('TRAIN-EXCEL'),name:'Fictional Excel verification company',cur:'USD',price:20,shares:100,sharesDil:100,debt:300,cash:100,unrestrictedCash:100,beta:1,tax:.25,daPct:.03,capexPct:.045,
    ltm:{revenue:1000,ebitda:200,netIncome:100,interest:24,basis:'FY',asOf:'2025-12-31'},
    hist:Array.from({length:5},(_,i)=>({date:`${2021+i}-12-31`,currency:'USD',revenue:1000,ebitda:200,netIncome:100,interest:24,equity:400,debt:300,cash:100}))};
  const a=analysisFor('TRAIN-EXCEL');
  const model=threeStatement(example.threeStatement);
  const modes=[['base',{}],['midyear',{midYear:true}],['exit',{tvMethod:'EXIT',exitMult:10,midYear:true}],['ratepath',{waccPath:[.09,.095,.1,.105,.11]}],['linked',{forecastRows:model.rows,baseRevenue:example.threeStatement.opening.revenue,daPct:0,capexPct:0,nwcPct:0}]];
  fs.mkdirSync('tmp/excel-reconciliation',{recursive:true});const fixtures=[];
  for(const [name,override] of modes){
    const base={...a.base,...override},r=dcf(base);if(r.error)throw Error(name+': '+r.error);
    const path=`tmp/excel-reconciliation/${name}.xlsx`;
    fs.writeFileSync(path,analysisWorkbook({...a,base,dcfRes:r},{qoe:[{label:'Synthetic addback',amount:25,sourceId:'fixture'}]}));
    const cells={B16:r.tv,B17:r.pvTv,B18:r.evv,B19:-base.netDebt,B20:r.eq,B21:r.price};
    r.rows.forEach((row,i)=>['rev','ebitda','da','ebit','tax','nopat','capex','dn','fcf','df','pv'].forEach((key,j)=>cells[String.fromCharCode(66+i)+(5+j)]=row[key]));
    fixtures.push({name,path,currency:'USD',units:'USD actual units; 100 shares',inputSha256:hash(JSON.stringify(base)),workbookSha256:hash(fs.readFileSync(path)),cells});
  }
  fs.writeFileSync('tmp/excel-reconciliation/fixtures.json',JSON.stringify(fixtures));
})().catch(e=>{console.error(e);process.exitCode=1});
