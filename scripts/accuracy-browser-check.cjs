// Run with Playwright, Chrome and a local instance using synthetic PDFs only.
const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:8002';
assert(['127.0.0.1','localhost'].includes(new URL(base).hostname));
(async () => {
  const browser = await chromium.launch({channel:'chrome',headless:true});
  const page = await browser.newPage({viewport:{width:1440,height:900},hasTouch:true});
  const errors = [];
  page.on('pageerror', e => { errors.push(e.message); console.error(e.message); });
  await page.route('**/*', r => new URL(r.request().url()).origin === base ? r.continue() : r.abort());
  const check = fn => page.waitForFunction(fn, null, {timeout:120000});
  const click = id => page.locator('#'+id).click({timeout:5000});
  fs.mkdirSync('tmp/accuracy',{recursive:true});
  const screenshot = name => page.screenshot({path:'tmp/accuracy/'+name+'.png'});
  try {
    await page.goto(base);
    await screenshot('welcome');
    await page.setViewportSize({width:375,height:812});
    await screenshot('mobile');
    assert(await page.locator('#mobileLang').isVisible());
    await page.selectOption('#mobileLang','de');
    assert.equal(await page.locator('html').getAttribute('lang'),'de');
    await page.selectOption('#mobileLang','en');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.setViewportSize({width:1440,height:900});
    await page.locator('#fileInput').setInputFiles({name:'fine-bars.pdf',mimeType:'application/pdf',
      buffer:fs.readFileSync('tests/fixtures/fine-bars.pdf')});
    await check(() => state.previewReady && !state.isLoading);
    await click('btnAnalyze');
    await page.check('[name=batchPagesMode][value=all]');
    assert.match(await page.innerText('#batchDialogCount'), /6/);
    await click('btnStartBatch');
    await check(() => !state.isAnalyzing && validResultPages().length === 6);
    assert.equal(await page.evaluate(() => validResult(1).dpi),600);
    await screenshot('measured');
    const box = await page.locator('#cropOverlay').boundingBox();
    await page.mouse.click(box.x+20,box.y+20);
    assert.equal(await page.evaluate(() => validResultPages().length),6);
    await page.touchscreen.tap(box.x+25,box.y+25);
    await page.mouse.move(box.x+20,box.y+20);
    await page.mouse.down();
    await page.mouse.move(box.x+80,box.y+100,{steps:5});
    await page.keyboard.press('Escape');
    await page.mouse.up();
    assert.equal(await page.evaluate(() => validResultPages().length),6);
    await page.locator('#fileInput').setInputFiles({name:'invalid.pdf',mimeType:'application/pdf',
      buffer:Buffer.from('invalid')});
    await check(() => !uploadRequest);
    assert.equal(await page.evaluate(() => validResultPages().length),6);
    assert(await page.isEnabled('#btnDownloadCsv'));
    await page.click('#exactArea summary');
    await page.fill('#boxW','35');
    await page.fill('#boxH','25');
    await page.check('#fixedArea');
    await screenshot('area');
    await page.click('#areaForm button');
    await check(() => state.crop?.fixed && !validResult(1));
    await click('btnNextPage');
    await check(() => state.currentPage === 2 && state.previewReady && !state.isLoading);
    await click('undoCrop');
    await check(() => !state.crop && validResultPages().length === 6);
    await click('btnCheckInkLimit');
    await page.fill('#inkLimitValue','80');
    await click('btnRunInkLimit');
    await check(() => !state.isAnalyzing && window.inkLimit.reportEntries().length === 1);
    await page.click('.ic-production summary');
    await page.locator('.ic-production label').filter({hasText:'Black'}).locator('input').check();
    const csv = await page.evaluate(() => buildResultsCsv());
    assert.match(csv,/Maximum,[0-9.]+,TAC/);
    assert.match(csv,/Black,4.36,CMYK,No/);
    assert.match(csv,/Production average sum,0.00,Total/);
    page.once('dialog',d=>d.accept());
    await click('deleteServer');
    await check(() => state.sourceUnavailable);
    assert(await page.isDisabled('#btnAnalyze'));
    for (const id of ['btnDownloadCsv','btnDownloadReport']) {
      const [dl] = await Promise.all([page.waitForEvent('download',{timeout:15000}),click(id)]);
      assert(fs.statSync(await dl.path()).size > 200);
    }
    await page.setViewportSize({width:375,height:812});
    await screenshot('phone-results');
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    assert.deepEqual(errors,[]);
    console.log('PASS mobile language, batch, crop, undo, TAC, removal, CSV and report');
  } catch(e) {
    await screenshot('failure');
    console.error(await page.evaluate(() => document.body.innerText.slice(0,600)));
    throw e;
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode=1; });
