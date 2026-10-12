const assert=require('node:assert/strict');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
 const browser=await chromium.launch({channel:process.env.BROWSER_CHANNEL||'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1000},reducedMotion:'reduce'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/**',route=>route.fulfill({contentType:'application/json',body:JSON.stringify(route.request().url().includes('providers/status')?[]:route.request().url().includes('market/indices')?{indices:[]}:{configured:false})}));
  await page.goto(process.env.VANTAGE_TEST_URL||'http://localhost:3126');
 await require('./ui-fixtures.cjs')(page);
  await page.locator('#universe').scrollIntoViewIfNeeded();
  assert.equal(await page.locator('.explorer-table tbody tr').count(),20);
  await page.locator('#explorer-sector').selectOption('Semiconductors');
  assert.equal(await page.locator('.explorer-table tbody tr').count(),3);
  await page.locator('#explorer-map [data-exp-select="NVDA"]').focus();
  await page.keyboard.press('Enter');
  assert.ok((await page.locator('#explorer-detail h3').innerText()).includes('NVIDIA'));
  await page.locator('[data-exp-watch="NVDA"]').click();
  await page.locator('[data-exp-action="saved"]').click();
  assert.equal(await page.locator('.explorer-table tbody tr').count(),1);
  await page.reload();
 await require('./ui-fixtures.cjs')(page);
  assert.equal(await page.locator('#watch-count').innerText(),'1');
  await page.locator('[data-exp-action="saved"]').click();
  assert.equal(await page.locator('.explorer-table tbody tr').count(),1);
  await page.locator('[data-exp-action="reset"]').first().click();
  await page.locator('#explorer-source').selectOption('LIVE');
  assert.equal(await page.locator('.explorer-table').count(),0);
  assert.ok((await page.locator('#explorer-results').innerText()).includes('No companies match'));
  await page.locator('[data-exp-action="reset"]').first().click();
  await page.locator('#explorer-query').fill('Microsoft');
  assert.equal(await page.locator('.explorer-table tbody tr').count(),1);
  const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-exp-action="export"]').click()]);
  assert.equal(download.suggestedFilename(),'vantage-universe.csv');
  const stream=await download.createReadStream();let csv='';for await(const chunk of stream)csv+=chunk;
  assert.ok(csv.includes('MSFT'));assert.ok(csv.includes('DEMO'));assert.equal(csv.split('\r\n').length,2);
  await page.locator('[data-exp-action="reset"]').first().click();
  for(const width of [320,390,768,1024,1440]){
   await page.setViewportSize({width,height:1000});
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`Page overflow at ${width}`);
   const clipped=await page.locator('#universe').evaluate(root=>Array.from(root.querySelectorAll('input,select,button')).filter(el=>el.getClientRects().length&&el.getBoundingClientRect().right>innerWidth+1).map(el=>el.outerHTML));
   assert.deepEqual(clipped,[],`Controls clipped at ${width}`);
  }
  await page.locator('#universe').scrollIntoViewIfNeeded();
  await page.screenshot({path:'tmp/explorer-desktop.png',fullPage:true});
  await page.setViewportSize({width:390,height:844});
  await page.locator('#universe').screenshot({path:'tmp/explorer-mobile.png'});
  await page.locator('#explorer-query').fill('NVIDIA');
  await page.locator('.detail-open').click();await page.locator('#cohdr').waitFor();
  assert.ok((await page.locator('#cohdr').innerText()).includes('NVIDIA'));
  assert.deepEqual(errors,[]);
  console.log('PASS explorer filters, keyboard chart selection, saved watchlist, empty state, filtered CSV, 5 viewport sizes, and research navigation.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
