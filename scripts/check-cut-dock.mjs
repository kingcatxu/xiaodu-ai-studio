// Build dist first. Requires Playwright and Chrome. No network, uploads or paid calls.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import worker from '../dist/server/index.js';
import {createLocalEnv} from './local-bindings.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']});
const origin='https://studio.test';
const movie=fileURLToPath(new URL('../web/overlays/mark.mp4',import.meta.url));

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
      const body=url.pathname==='/'?(await res.text()).replace('<html ','<html data-space-id="root" '):
        Buffer.from(await res.arrayBuffer());
      await route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',body});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>errors.push(e.message));
    const nav=async action=>{
      const entry=page.locator('#workspaceSidebar [data-action="'+action+'"]').first();
      if(!await entry.isVisible()||await entry.evaluate(el=>el.getBoundingClientRect().right<=1))
        await page.click('.topbar .history-toggle');
      await entry.click();
    };
    const click=action=>page.click('#paceStudio [data-pc="'+action+'"]');
    const edit=async()=>{
      await nav('pace-studio');
      await page.setInputFiles('#paceStudio[open] #pcInput',movie);
      await page.waitForSelector('#paceStudio.pc-ready #pcCards [data-style=punch]:enabled',{state:'attached'});
      await page.waitForSelector('#pcModal',{state:'hidden'});
      assert.equal(await page.inputValue('#pcRate'),'1');
      await page.locator('#pcRate').press('ArrowRight');
      assert.ok(Number(await page.inputValue('#pcRate'))>1);
      await page.locator('#pcSeek').press('PageUp');
      assert.ok(Number(await page.inputValue('#pcSeek'))>0);
      await page.waitForSelector('#paceStudio [data-pc=undo]:enabled');
    };
    const park=async()=>{
      await page.click('#paceStudio header [data-cut-park]');
      await page.waitForSelector('#paceStudio:not([open])',{state:'attached'});
      assert.equal(await page.locator('#paceStudio').isVisible(),false);
      await page.waitForSelector('.topbar [data-cut-list]');
    };
    const stateOfCut=()=>page.evaluate(()=>['pcRate','pcSeek','pcIndex','pcNew','pcFile'].map(id=>{
      const el=document.getElementById(id);
      return el.value??el.textContent;
    }));
    await page.goto(origin);
    await page.waitForSelector('.is-welcome #simpleChatInput');
    await edit();
    const saved=await stateOfCut(),editor=await page.locator('#paceStudio').elementHandle();
    await park();
    await nav('studio-library');
    await page.waitForSelector('#workspaceDialog[open] #studioShelf');
    await page.keyboard.press('Escape');
    await page.waitForSelector('dialog[open]',{state:'detached'});
    await page.click('.topbar [data-cut-list]');
    await page.waitForSelector('#cutDockList[open]');
    await page.click('#cutDockList [data-cut-restore=paceStudio]');
    await page.waitForSelector('#paceStudio[open] #pcRate');
    assert.ok(await editor.evaluate(el=>el===document.getElementById('paceStudio')));
    assert.deepEqual(await stateOfCut(),saved);
    await click('undo');
    assert.equal(await page.inputValue('#pcRate'),'1');
    await click('redo');
    assert.deepEqual(await stateOfCut(),saved);
    await click('exit');
    await page.waitForSelector('#pcModal:not([hidden])');
    await click('cancel');
    assert.deepEqual(await stateOfCut(),saved);
    await click('exit');
    await click('ok');
    await page.waitForSelector('#paceStudio',{state:'detached'});

    // A parked editor and its object URLs belong to the original company only.
    await edit();
    await park();
    await page.evaluate(()=>document.body.setAttribute('data-space-changed',''));
    await page.waitForSelector('#paceStudio',{state:'detached'});
    await page.waitForSelector('#cutDockList[open]',{state:'detached'});
    assert.deepEqual(errors,[]);
    assert.deepEqual(writes,[]);
    console.log('Cut dock, resume, undo, discard and space invalidation passed at',width,height);
  }finally{
    await ctx.close();
    env.DB.close();
  }
}
try{
  await check(1366,838);
  await check(375,812);
}finally{await browser.close();}
