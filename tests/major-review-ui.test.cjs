const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'msedge'});try{
 const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(route.request().url().includes('providers/status')?[]:{configured:false,error:'UNAVAILABLE'})}));
 await page.goto(process.env.VANTAGE_TEST_URL||'http://localhost:3126');
 assert.equal(await page.evaluate(async()=>(await import('/js/data.js')).byTicker('MSFT').price),null);
 assert.ok((await page.locator('#explorer-results').innerText()).includes('UNAVAILABLE'));
 await page.locator('#examples [data-open="MSFT"]').click();
 assert.ok((await page.locator('#cohdr').innerText()).includes('DATA UNAVAILABLE'));
 const emptyTabs=await page.locator('#tabbar [data-tab]').evaluateAll(nodes=>nodes.map(n=>n.dataset.tab));for(const tab of emptyTabs){await page.locator(`#tabbar [data-tab="${tab}"]`).click();assert.ok((await page.locator('#content').innerText()).length>10,tab);}assert.deepEqual(errors,[]);
 for(const tab of ['news','filings']){await page.locator(`#tabbar [data-tab="${tab}"]`).click();assert.ok((await page.locator('#content').innerText()).includes('UNAVAILABLE'));assert.equal(await page.locator('#content [data-act="toast"]').count(),0);}
 for(const kind of ['purchaseAccounting','credit','sotp']){
   await page.locator(`#tabbar [data-tab="${kind}"]`).click();await page.locator('[data-act="loadworkbench"]').click();await page.getByText('FICTIONAL TRAINING — not the issuer shown in the page header.',{exact:false}).waitFor();
   const draft=JSON.parse(await page.locator('#workbench-json').inputValue());if(kind==='sotp'){draft.netDebt+=100;await page.locator('#workbench-json').fill(JSON.stringify(draft));await page.locator('[data-act="applyworkbench"]').click();assert.ok((await page.locator('#content').innerText()).includes('29.39'));}
   if(kind==='purchaseAccounting'){
     assert.ok((await page.locator('#content').innerText()).includes('245.00'));
     await page.locator('#tabbar [data-tab="ma"]').click();assert.ok((await page.locator('#content').innerText()).includes('1.046'));
     await page.locator('#tabbar [data-tab="purchaseAccounting"]').click();draft.stepUps[0].amount=200;
     await page.locator('#workbench-json').fill(JSON.stringify(draft));await page.locator('[data-act="applyworkbench"]').click();
     await page.locator('#tabbar [data-tab="ma"]').click();assert.ok((await page.locator('#content').innerText()).includes('1.032'),'PPA edits must change the shared merger EPS output');
   }
   if(kind==='credit')assert.ok((await page.locator('#content').innerText()).includes('-23.00'));
   await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),kind+' mobile overflow');await page.setViewportSize({width:1440,height:1000});
 }
 await page.screenshot({path:'tmp/major-sotp.png',fullPage:true});
 await require('./ui-fixtures.cjs')(page);
 await page.evaluate(async()=>{const {S}=await import('/js/state.js'),{UNIVERSE}=await import('/js/data.js');const co=UNIVERSE.MSFT;co.prov='LIVE';co.retrievedAt=new Date().toISOString();window.__estimates={MSFT:{ticker:'MSFT',currency:'USD',lastUpdated:co.retrievedAt,years:[{date:'2026-12-31',revenue:{avg:1000},ebitda:{avg:200},eps:{avg:10}},{date:'2027-12-31',revenue:{avg:1200},ebitda:{avg:240},eps:{avg:12}}]}};S.t='MSFT';});
 await page.locator('#tabbar [data-tab="comps"]').click();assert.ok((await page.locator('#content').innerText()).includes('APPROVED NTM'));assert.ok((await page.locator('#content').innerText()).includes('Capital and dilution bridge unavailable'));assert.ok((await page.locator('#content').textContent()).includes('Revenue mix overlap'));
 await page.locator('#tabbar [data-tab="valuation"]').click();assert.match(await page.locator('#content').innerText(),/VALUATION UNAVAILABLE/,'Missing LIVE capital evidence withholds valuation exhibits.');
 // Resume chart checks with the explicitly synthetic UI fixtures, not an unsupported LIVE company.
 await require('./ui-fixtures.cjs')(page);
 await page.locator('#tabbar [data-tab="valuation"]').click();await page.locator('svg[aria-label="Valuation football field"]').waitFor();const ff=await page.locator('svg[aria-label="Valuation football field"]').innerHTML();
 await page.locator('#tabbar [data-tab="irm"]').click();assert.equal(await page.locator('svg[aria-label="Valuation football field"]').innerHTML(),ff);
 await page.locator('#tabbar [data-tab="valuation"]').click();
 await page.waitForFunction(()=>{const c=document.querySelector('#mchist');return c&&c.width>0;});
 await page.emulateMedia({media:'print'});assert.equal(await page.evaluate(()=>getComputedStyle(document.documentElement).getPropertyValue('--chart-label').trim()),'#424b46');
 await page.pdf({path:'tmp/major-valuation-print.pdf',format:'A4',printBackground:true});await page.emulateMedia({media:'screen'});
 await page.locator('#tabbar [data-tab="review"]').click();const q=JSON.parse(fs.readFileSync('examples/quarterly-dossier.json','utf8'));await page.locator('#dossier-json').fill(JSON.stringify(q));await page.locator('[data-act="applydossier"]').click();assert.ok((await page.locator('#content').innerText()).includes('2026-03-31'));assert.ok((await page.locator('#content').innerText()).includes('Annual flows sum four quarters'));
 const count=await page.evaluate(async()=>(await import('/js/state.js')).baseFor('MSFT').forecastRows.length);assert.equal(count,5);
 assert.deepEqual(errors,[]);console.log('PASS unseeded unavailable states, PPA/credit/SOTP edits and mobile layout, NTM, unified SVG, print palette/PDF and quarterly dossier → live DCF path');
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
