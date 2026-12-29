// Build dist first. Requires Playwright and Chrome. Exercises the in-memory app with local test footage only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import worker from '../dist/server/index.js';
import {createLocalEnv} from './local-bindings.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']});
const origin='https://studio.test';
const movie=name=>fileURLToPath(new URL('../tests/fixtures/'+name+'.mp4',import.meta.url));
const source=movie('native-audio');
const captions={name:'clip.srt',mimeType:'text/plain',buffer:Buffer.from(
  '1\n00:00:00,100 --> 00:00:00,400\n第一句\n\n2\n00:00:00,550 --> 00:00:00,900\n第二句'
)};

async function check(width,height){
  const env=await createLocalEnv({memory:true});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'root',role:'admin',username:'xiaodu',enabled:true};
  const ctx=await browser.newContext({offline:true,serviceWorkers:'block',hasTouch:width<500,viewport:{width,height}});
  try{
    const errors=[],writes=[];
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(req.method()!=='GET')writes.push([req.method(),url.pathname]);
      if(url.origin!==origin||req.method()!=='GET')return route.abort();
      const res=await worker.fetch(new Request(url,{headers:req.headers()}),env,{});
      const body=url.pathname==='/'?(await res.text()).replace('<html ','<html data-space-id="'+env.XIAODU_USER.id+'" '):
        Buffer.from(await res.arrayBuffer());
      await route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',body});
    });
    const visit=async()=>{
      const tab=await ctx.newPage();
      tab.setDefaultTimeout(12000);
      tab.on('pageerror',e=>errors.push(e.message));
      await tab.goto(origin);
      await tab.waitForSelector('.is-welcome #simpleChatInput');
      assert.equal(await tab.evaluate(()=>state.current_user.id),env.XIAODU_USER.id);
      return tab;
    };
    let page=await visit();
    const click=s=>page.locator(s).click();
    const wait=s=>page.waitForSelector(s);
    const gone=s=>page.waitForSelector(s,{state:'detached'});
    const openSuite=()=>page.evaluate(()=>openCutSuite({}));
    const tool=k=>click('#cutSuite [data-ct="'+k+'"]');
    const park=id=>click('#'+id+' header [data-cut-park]');
    const confirm=async()=>{
      await click('#cutDraftForm [type=submit]');
      await page.waitForFunction(()=>!document.querySelector('#cutDraftForm')||document.querySelector('#cutDraftForm .cv-error'));
      assert.equal(await page.locator('#cutDraftForm .cv-error').count(),0);
    };
    const save=async(id,name)=>{
      await click('[data-cut-restore="'+id+'"] + [data-cut-store]');
      await page.fill('#cvName',name);
      await confirm();
      await page.waitForFunction(id=>document.querySelector('[data-cut-restore="'+id+'"] + [data-cut-store]')?.textContent.includes('已存'),id);
    };
    const use=name=>page.locator('.cv-row').filter({hasText:name}).locator('[data-cv-open]').click();
    const back=async id=>{await page.keyboard.press('Escape');await gone('#'+id);};

    await openSuite();
    await tool('transcript-cut');
    await page.setInputFiles('#tcVideoFile',source);
    await wait('#tcStart .tc-ready');
    await page.setInputFiles('#tcSubFile',captions);
    await click('[data-tc=keep][data-i="1"]');
    await page.fill('#tcSearch','第二');
    await click('[data-tc=join]');
    await page.fill('#cjstart','0.51');
    await park('clipJoin');
    await park('transcriptCut');
    assert.equal(await page.evaluate(async()=> (await CutVault.list('root')).length),0);
    await click('#cutSuite [data-cut-list]');
    await save('clipJoin','拼接 A');
    await save('transcriptCut','台词 B');
    assert.equal(await page.evaluate(()=>CutDock.unsaved()),false);
    await page.close();

    // Open another tab, not the original DOM. No user-selected file is supplied again.
    page=await visit();
    await click('.topbar [data-cut-list][data-mode=drafts]');
    await page.fill('#cvQuery','拼接');
    const input=page.locator('#cvQuery');
    assert.ok((await input.boundingBox()).width>110);
    await click('[data-cv-rename]');
    await page.fill('#cvName','连起来的两段');
    await confirm();
    await page.fill('#cvQuery','');
    await use('连起来的两段');
    await page.waitForFunction(()=>document.querySelector('#cjstart')?.value==='0.51');
    await back('clipJoin');
    await use('台词 B');
    await wait('#tcSearch');
    assert.equal(await page.inputValue('#tcSearch'),'第二');
    assert.equal(await page.isChecked('[data-tc=keep][data-i="1"]'),true);
    await back('transcriptCut');
    await page.close();

    // The same browser signed in to a different account must show an empty shelf.
    const root=env.XIAODU_USER;
    env.XIAODU_USER={id:'member37',role:'user',username:'member37',enabled:true};
    page=await visit();
    await openSuite();await tool('drafts');
    await wait('#cutDraftShelf .cv-empty');
    assert.equal(await page.locator('[data-cv-open]').count(),0);
    await page.close();
    env.XIAODU_USER=root;
    page=await visit();
    await click('.topbar [data-cut-list][data-mode=drafts]');
    const drop=()=>page.locator('[data-cv-delete]').first().click();
    await drop();await click('#confirmDialog [data-action=confirm-no]');
    assert.equal(await page.locator('[data-cv-open]').count(),2);
    await drop();await click('#confirmAccept');
    await page.waitForFunction(()=>CutDrafts.count()===1);
    await page.reload();
    await click('.topbar [data-cut-list][data-mode=drafts]');
    assert.equal(await page.locator('[data-cv-open]').count(),1);
    assert.deepEqual(errors,[]);
    assert.deepEqual(writes,[]);
    console.log('Explicit saves, new tabs, edit recovery, rename, delete and account isolation passed at',width,height);
  }finally{
    await ctx.close();
    env.DB.close();
  }
}
try{
  await check(1366,838);
  await check(375,812);
}finally{await browser.close();}
