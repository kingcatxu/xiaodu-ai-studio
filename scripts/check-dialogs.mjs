// Optional offline UI regression. Build dist first, then run with Chrome and Playwright available.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import worker from '../dist/server/index.js';
import {createLocalEnv} from './local-bindings.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']});
const origin='https://studio.test';

async function check(width,height){
  const env=await createLocalEnv({memory:true});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'root',role:'admin',username:'xiaodu',enabled:true};
  const context=await browser.newContext({offline:true,hasTouch:width<500,serviceWorkers:'block',viewport:{width,height}});
  try{
    const errors=[];
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin||req.method()!=='GET')return route.abort();
      const res=await worker.fetch(new Request(url,{headers:req.headers()}),env,{});
      return route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',
        body:Buffer.from(await res.arrayBuffer())});
    });
    const lines=['刚才翻到了哪一页？','关掉窗口，就能接着看。'];
    for(let i=0;i<12;i++){
      const body={format:'短剧',name:i?'草稿'+i:'上回看到这里',script:{body:lines.join('\n'),source_ids:[]},
        scenes:lines.map((text,j)=>({id:'s'+j,actor_id:j?'xiaodu':'owner',text,duration:4}))};
      const res=await worker.fetch(new Request(origin+'/api/projects',{method:'POST',
        headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}),env,{});
      assert.ok((await res.json()).id);
    }
    await page.goto(origin);
    const click=s=>page.locator(s+':visible').first().click();
    const nav=async selector=>{
      const button=page.locator('#workspaceSidebar '+selector).first();
      if(!await button.isVisible()||await button.evaluate(el=>el.getBoundingClientRect().right<=1))
        await click('.topbar .history-toggle');
      await button.click();
    };
    const back=async selector=>{
      await page.evaluate(()=>history.back());
      await page.waitForSelector(selector);
    };
    const draft='写到一半的开场。';
    await page.fill('#simpleChatInput',draft);
    await nav('[data-view=actors]');
    await page.fill('#actorSearch','小都');
    await click('#pageContent [data-action=edit-actor]');
    await page.waitForSelector('#actorForm');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#workspaceDialog:not([open])',{state:'attached'});
    assert.equal(await page.inputValue('#actorSearch'),'小都');
    await click('[data-layer-back]');
    assert.equal(await page.inputValue('#simpleChatInput'),draft);

    await nav('[data-view=settings]');
    await page.waitForSelector('#settingsForm');
    await page.evaluate(()=>{
      for(const d of document.querySelectorAll('#settingsForm details'))if(d.querySelector('#providerKey_llm'))d.open=true;
    });
    await page.fill('#providerKey_llm','test');
    await back('#confirmDialog[open]');
    await click('[data-action=confirm-no]');
    assert.equal(await page.inputValue('#providerKey_llm'),'test');
    await back('#confirmDialog[open]');
    await click('[data-action=confirm-yes]');
    await page.waitForSelector('#simpleChatInput');

    await nav('[data-action=studio-library]');
    await page.fill('#studioSearch','上回');
    await click('#workspaceDialog [data-action=studio-report]');
    await page.waitForSelector('#outcomesForm');
    await page.keyboard.press('Escape');
    assert.equal(await page.inputValue('#studioSearch'),'上回');
    await page.fill('#studioSearch','');
    const last=page.locator('#studioProjects .shelf-open').last();
    await last.scrollIntoViewIfNeeded();
    await last.focus();
    const saved=await last.evaluateHandle(button=>{
      let scroller=button.parentElement;
      while(scroller&&!scroller.scrollTop)scroller=scroller.parentElement;
      return {button,scroller,y:scroller?.scrollTop};
    });
    assert.ok(await saved.evaluate(s=>s.y>0));
    await last.click();
    await page.waitForSelector('.studio-page-layer #simpleChatMessages',{state:'attached'});
    await back('#studioSearch');
    assert.ok(await saved.evaluate(s=>s.scroller.scrollTop===s.y&&s.button===document.activeElement));
    await page.waitForFunction(()=>history.state?.xiaoduModal);
    await back('#simpleChatInput');
    await page.waitForSelector('dialog[open]',{state:'hidden'});
    assert.equal(await page.inputValue('#simpleChatInput'),draft);
    // Keep the original editor parked under the library, a work and quick find.
    await nav('[data-action=studio-library]');
    await page.fill('#studioSearch','上回');
    await click('#studioProjects .shelf-open');
    await page.waitForSelector('.studio-page-layer #simpleChatMessages',{state:'attached'});
    await page.keyboard.press('Control+k');
    await page.fill('#jumpText','模型设置');
    await click('#jumpRows [data-jump=settings]');
    await click('.studio-page-layer[data-kind=settings] .sl-route');
    assert.equal(await page.locator('.sl-stop').count(),5);
    await click('[data-sl-stop="1"]');
    await page.waitForSelector('#workspaceDialog #studioSearch');
    assert.equal(await page.inputValue('#studioSearch'),'上回');
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open]',{state:'hidden'});
    assert.equal(await page.inputValue('#simpleChatInput'),draft);

    // Restore only on demand. A cancelled replacement must leave the new text alone.
    const second='再补上最后一句。';
    await page.fill('#simpleChatInput','');
    await page.fill('#simpleChatInput',second);
    await click('#rescueEntry');
    assert.equal(await page.locator('.sl-preview').innerText(),draft);
    await click('[data-use]');
    await click('[data-action=confirm-no]');
    assert.equal(await page.inputValue('#simpleChatInput'),second);
    await click('[data-append]');
    const joined=second+'\n'+draft;
    assert.equal(await page.inputValue('#simpleChatInput'),joined);
    page.on('dialog',d=>d.accept());
    await page.reload();
    await page.waitForSelector('#rescueEntry');
    assert.equal(await page.inputValue('#simpleChatInput'),'');
    await click('#rescueEntry');
    await click('[data-use]');
    assert.equal(await page.inputValue('#simpleChatInput'),joined);
    await page.fill('#simpleChatInput','');
    await click('#rescueEntry');
    await click('[data-forget]');
    await click('[data-action=confirm-yes]');
    await page.waitForSelector('#rescueEntry',{state:'hidden'});
    assert.deepEqual(errors,[]);
    console.log('Dialog checks passed at',width,height);
  }finally{
    await context.close();
    env.DB.close();
  }
}
try{
  await check(1366,838);
  await check(375,812);
}finally{await browser.close();}
