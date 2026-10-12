const assert=require('node:assert/strict');
const fs=require('node:fs');
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,channel:process.env.BROWSER_CHANNEL||'msedge'});
  try{
    const page=await browser.newPage({viewport:{width:1440,height:1000}}),errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    let inferenceRequests=0;
    page.on('request',r=>{if(r.url().includes('/api/ai/analyst'))inferenceRequests++;});
    await page.route('**/api/**',route=>{
      const url=route.request().url();
      const body=url.includes('providers/status')?[]:url.includes('market/indices')?{indices:[]}:url.includes('status')?{configured:false}:{error:'UNAVAILABLE',configured:false};
      return route.fulfill({contentType:'application/json',body:JSON.stringify(body)});
    });
    await page.goto(process.env.VANTAGE_TEST_URL||'http://localhost:3126');
 await require('./ui-fixtures.cjs')(page);
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.locator('#theme-toggle').click();
    await page.reload();
 await require('./ui-fixtures.cjs')(page);
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    await page.locator('#theme-toggle').click();
    assert.equal(await page.locator('#theme-toggle').getAttribute('aria-pressed'),'true');
    await page.locator('#examples [data-open="IDEA"]').click();
    const tabs=await page.locator('#tabbar [data-tab]').evaluateAll(nodes=>nodes.map(n=>n.dataset.tab));
    for(const tab of tabs){await page.locator(`#tabbar [data-tab="${tab}"]`).click();await page.locator('#content').waitFor();assert.ok((await page.locator('#content').innerText()).length>20,tab);}
    await page.locator('#tabbar [data-tab="buyout"]').click();
    await page.locator('[data-act="loadsponsor"]').click();
    await page.getByText('SYNTHETIC TRAINING CASE — NOT ITC OR CIPLA',{exact:false}).first().waitFor();
    assert.ok((await page.locator('#content').innerText()).includes('7,557.08'));
    assert.ok((await page.locator('#content').innerText()).includes('BREACH — RETURNS WITHHELD'));
    const [memoDownload]=await Promise.all([page.waitForEvent('download'),page.locator('[data-act="exportsponsormemo"]').click()]);
    const memo=fs.readFileSync(await memoDownload.path(),'utf8');
    assert.ok(memo.includes('HOLD FOR DILIGENCE')&&memo.includes('17.02%')&&memo.includes('WITHHELD'));
    fs.mkdirSync('tmp',{recursive:true});
    await page.screenshot({path:'tmp/sponsor-desktop.png',fullPage:true});
    await page.locator('#tabbar [data-tab="review"]').click();
    await page.locator('[data-review="analyst"]').fill('Test analyst');
    await page.locator('[data-review-note="thesis"]').fill('A sourced thesis must replace this demonstration.');
    await page.locator('[data-act="savereview"]').click();
    assert.equal(await page.locator('[data-review="analyst"]').inputValue(),'Test analyst');
    assert.equal(await page.locator('[data-act="recordreview"]').isDisabled(),true);
    const example=JSON.parse(fs.readFileSync('examples/research-dossier.json','utf8'));
    await page.locator('#dossier-json').fill(JSON.stringify(example));
    await page.locator('[data-act="applydossier"]').click();
    assert.ok((await page.locator('#content').innerText()).includes('Balance sheet and cash-flow identities tie'));
    await page.locator('#tabbar [data-tab="report"]').click();
    const [download]=await Promise.all([page.waitForEvent('download'),page.locator('[data-act="exportcsv"]').click()]);
    assert.ok(download.suggestedFilename().endsWith('.csv'));
    await page.locator('#tabbar [data-tab="ma"]').click();
    await page.locator('[data-ma="syn"]').fill('0');
    await page.locator('#theme-toggle').click();
    assert.equal(await page.locator('[data-ma="syn"]').inputValue(),'0');
    await page.locator('#theme-toggle').click();
    await page.locator('#tabbar [data-tab="review"]').click();
    fs.mkdirSync('tmp',{recursive:true});
    await page.screenshot({path:'tmp/review-desktop.png',fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Mobile page must not overflow horizontally');
    await page.screenshot({path:'tmp/review-mobile.png',fullPage:true});
    for(const width of [320,768,1024,1440]){
      await page.setViewportSize({width,height:900});
      for(const tab of tabs){
        if(width<768)await page.locator('#research-section').selectOption(tab);
        else await page.locator(`#tabbar [data-tab="${tab}"]`).click();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`${tab} overflows at ${width}px`);
      }
    }
    await page.locator('#tabbar [data-tab="dcf"]').click();
    assert.equal(await page.locator('#content .panel').first().locator('th').count(),8,'DCF forecast stays inside its panel with labeled columns');
    await page.locator('#brand').click();
    await page.locator('#hsearch').fill('IDEA');
    await page.locator('#hsearch').press('ArrowDown');
    await page.locator('#hsearch').press('Enter');
    await page.locator('#cohdr').waitFor();
    assert.deepEqual(errors,[]);
    assert.equal(inferenceRequests,0,'Page load must not trigger paid AI inference');
    console.log(`PASS ${tabs.length} browser tabs, research editing, dossier validation, linked statements, blocked sign-off, CSV download, zero-valued merger input; no page errors.`);
    const base=process.env.VANTAGE_TEST_URL||'http://localhost:3126';
    const asset=await fetch(base+'/css/theme.css');
    assert.equal(asset.status,200);
    assert.ok(asset.headers.get('etag'));
    assert.equal((await fetch(base+'/css/theme.css',{headers:{'If-None-Match':asset.headers.get('etag')}})).status,304);
    for(const path of ['/.env','/server.js','/.git/config','/js/%2e%2e/.env'])assert.equal((await fetch(base+path)).status,404,path);
    console.log('PASS static server denies secrets, server source, Git metadata and traversal.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
