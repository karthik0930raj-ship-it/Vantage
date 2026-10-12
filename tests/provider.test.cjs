const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..');
const annual=[{date:'2025-12-31',revenue:1000,ebitda:200,operatingIncome:170,netIncome:100,interestExpense:30,weightedAverageShsOut:100,weightedAverageShsOutDil:102,reportedCurrency:'USD'}];
const quarters=['2026-06-30','2026-03-31','2025-12-31','2025-09-30'].map(date=>({date,revenue:200,ebitda:50,netIncome:20,interestExpense:5,reportedCurrency:'USD'}));
const balance=[{date:'2024-12-31',totalDebt:9999},{date:'2025-12-31',totalDebt:300,shortTermDebt:20,longTermDebt:280,cashAndCashEquivalents:100,restrictedCash:10,totalAssets:800,totalLiabilities:400,totalStockholdersEquity:400}];
const cashflow=[{date:'2025-12-31',depreciationAndAmortization:30,capitalExpenditure:-40,netCashProvidedByOperatingActivities:130}];
let quarterAvailable=true,envContents=null;
const sandbox={__dirname:root,process:{env:{FMP_API_KEY:'offline-fixture',NVIDIA_API_KEY:'offline-fixture'},exit:()=>{throw new Error('Unexpected exit');}},console:{log(){},warn(){},error(){}},Buffer,URL,URLSearchParams,AbortSignal,setTimeout,clearTimeout,setInterval:()=>0,
  require:name=>name==='fs'?{readFileSync(){if(envContents!==null)return envContents;throw new Error('No files in mocked provider environment');},existsSync:()=>envContents!==null}:name==='http'?{createServer:()=>({listen(){}})}:name.startsWith('./')?require(path.join(root,name)):require(name),
  fetch:async url=>{
    const u=new URL(url),endpoint=u.pathname.split('/').at(-1);
    const data=endpoint==='profile'?[{symbol:'TEST',companyName:'Test company',currency:'USD',sector:'Software',price:10,beta:1,marketCap:1000}]:endpoint==='quote'?[{price:10,sharesOutstanding:100}]:endpoint==='income-statement'?(u.searchParams.get('period')==='quarter'?(quarterAvailable?quarters:[]):annual):endpoint==='balance-sheet-statement'?balance:endpoint==='cash-flow-statement'?cashflow:[];
    return{ok:true,status:200,json:async()=>data};
  }};
vm.runInNewContext(fs.readFileSync(path.join(root,'server.js'),'utf8')+'\nglobalThis.readFixture = getNormalizedCompany; globalThis.readEnvKey = getEnvKey;',sandbox);
(async()=>{
  assert.equal(sandbox.readEnvKey('ADDED_TEST_KEY'),'');envContents='ADDED_TEST_KEY=fixture-added-after-first-miss';assert.equal(sandbox.readEnvKey('ADDED_TEST_KEY'),'fixture-added-after-first-miss');console.log('PASS newly added .env key is visible without restarting or exposing a real key');
  const co=await sandbox.readFixture('TEST');
  assert.equal(co.hist.length,5);assert.equal(co.hist[0].revenue,null);assert.equal(co.hist[4].revenue,1000);
  assert.equal(co.debt,300,'Balance sheet must match latest income statement, not array index');
  assert.equal(co.ltm.basis,'LTM');assert.equal(co.ltm.revenue,800);assert.equal(co.ltm.ebitda,200);assert.equal(co.ltm.interest,20);assert.equal(co.ltm.netIncome,80);
  assert.equal(co.hi52,null);assert.equal(co.lo52,null);assert.equal(co.sharesDil,102);
  // A new symbol bypasses the URL cache and verifies annual fallback without inventing LTM.
  annual[0].weightedAverageShsOut=null;
  const originalFetch=sandbox.fetch;
  sandbox.fetch=async url=>{const response=await originalFetch(url); const rows=await response.json(); const endpoint=new URL(url).pathname.split('/').at(-1); if(endpoint==='profile')for(const row of rows)delete row.marketCap; if(endpoint==='quote')for(const row of rows)delete row.sharesOutstanding; return {...response,json:async()=>rows};};
  const missingShares=await sandbox.readFixture('MISSING_SHARES');
  assert.equal(missingShares.shares,null);assert.equal(missingShares.provMap?.shares,'UNAVAILABLE');
  sandbox.fetch=originalFetch;
  quarterAvailable=false;const annualOnly=await sandbox.readFixture('TEST2');assert.equal(annualOnly.ltm.basis,'FY');assert.equal(annualOnly.ltm.revenue,1000);assert.equal(annualOnly.hist[0].revenue,null);
  console.log('PASS offline provider integration: matched fiscal statements, true four-quarter aggregation, explicit FY fallback, no invented history or price range.');
})().catch(e=>{console.error(e);process.exitCode=1;});
