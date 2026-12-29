// Build the app first. Exercise real shelf endpoints in memory, including reordered replies.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {createLocalEnv} from './local-bindings.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu']});
const origin='https://studio.test';
async function check(width,height){
  const env=await createLocalEnv({memory:true});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'root',username:'xiaodu',role:'admin',enabled:true};
  const ctx=await browser.newContext({viewport:{width,height},offline:true,serviceWorkers:'block',hasTouch:width<500});
  try{
    const run=(path,data,method='POST')=>worker.fetch(new Request(origin+path,{method,headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)}),env,{});
    const seed=async name=>{
      const result=await run('/api/projects',{name,format:'短剧',script:{body:'拿出当时的收据。',source_ids:[]},scenes:[]});
      const project=await result.json();assert.ok(result.ok&&project.id,project.detail);
    };
    await seed('千里接单 第一集');await seed('月末的奶茶店');
    let pauseReport=true,reportReads=0,drop=false,dropAggregate=false,holdDetail=false;
    const release=Promise.withResolvers(),detail=Promise.withResolvers(),errors=[];
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url()),path=url.pathname;
      assert.equal(url.origin,origin);
      if(req.method()!=='GET')assert.match(path,/^\/api\/(shelf-views(?:\/view_\w+)?|projects\/\w+\/outcomes)$/);
      if(drop&&path==='/api/shelf-views')return route.abort();
      if(dropAggregate&&path==='/api/outcomes')return route.fulfill({status:503,json:{detail:'模拟断线'}});
      const res=await worker.fetch(new Request(url,{method:req.method(),headers:{...req.headers(),origin},body:req.postDataBuffer()||undefined}),env,{});
      const body=path==='/'?(await res.text()).replace('<html ','<html data-space-id="root" '):Buffer.from(await res.arrayBuffer());
      if(path==='/api/outcomes'){reportReads++;if(pauseReport)await release.promise;}
      if(holdDetail&&path.startsWith('/api/projects/')&&path.endsWith('/outcomes'))await detail.promise;
      await route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',body});
    });
    const tab=async()=>{
      const page=await ctx.newPage();
      page.on('pageerror',e=>errors.push(e.message));
      page.setDefaultTimeout(7000);
      await page.goto(origin);await page.waitForSelector('#simpleChatForm');
      const library=async()=>{
        const link=page.locator('#workspaceSidebar [data-action=studio-library]').first();
        if(!await link.isVisible()||await link.evaluate(el=>el.getBoundingClientRect().right<=1))
          await page.click('.topbar .history-toggle');
        await link.click();await page.waitForSelector('#studioSearch');
      };
      await library();
      const command=k=>page.locator('#viewOrganizer [data-vo='+k+']').first().click();
      const manage=async()=>{await page.click('[data-sv=manage]');await page.waitForSelector('[data-vo=apply]');};
      const submit=()=>page.click('#viewOrganizer [type=submit]');
      const done=()=>page.waitForSelector('#viewOrganizer',{state:'detached'});
      return {page,library,command,manage,submit,done};
    };
    const {page:p,library,command,manage,submit,done}=await tab();
    const count=()=>p.locator('.shelf-work').count();
    const editReport=()=>p.locator('[data-action=studio-report]').first().click();
    const close=()=>p.keyboard.press('Escape');
    await p.fill('#studioSearch','千里接单');assert.equal(await count(),1);
    await editReport();
    await p.fill('#outcomesForm [name=views]','360');
    await p.click('[form=outcomesForm]');
    await p.waitForSelector('.shelf-metrics');
    pauseReport=false;release.resolve();
    await p.getByText('查看复盘',{exact:true}).first().waitFor();
    assert.match(await p.innerText('.shelf-metrics'),/360/);
    assert.equal(reportReads,1,'Returning must not restart the pending report request');
    await p.selectOption('#studioFilter','有剧本');
    await p.click('[data-sv=new]');
    await p.fill('#svName','千里 · 有剧本');
    await close();await p.waitForSelector('[data-vo=discard]');
    drop=true;await submit();await p.waitForSelector('.sv-message:not(:empty)');
    await p.waitForFunction(()=>document.querySelector('.sv-message').textContent.includes('确认'));
    assert.equal(await p.inputValue('#svName'),'千里 · 有剧本');
    drop=false;await submit();await done();
    await p.waitForFunction(()=>document.querySelector('#svSaved')?.textContent.includes('千里'));
    await seed('千里接单 第二集');
    const second=await tab();
    await second.manage();await second.command('apply');await second.done();
    assert.equal(await second.page.locator('.shelf-work').count(),2);
    assert.equal(await second.page.inputValue('#studioFilter'),'有剧本');
    await manage();await command('edit');
    await p.fill('#svName','旧窗口的名字');
    await second.manage();await second.command('edit');await second.page.fill('#svName','新窗口的名字');
    await second.submit();await second.page.waitForSelector('[data-vo=apply]');
    await submit();
    await p.waitForFunction(()=>document.querySelector('.sv-message').textContent.includes('改过'));
    assert.equal(await p.inputValue('#svName'),'旧窗口的名字');
    await command('reload');await p.locator('[data-vo=apply]').getByText('新窗口的名字').waitFor();
    await command('delete');await command('back');await command('apply');await done();
    assert.equal(await count(),1);
    await manage();await command('delete');await submit();await p.waitForSelector('.sv-empty');
    await close();await done();await p.click('#studioClear');assert.equal(await count(),2);
    holdDetail=true;await editReport();
    await close();await p.waitForSelector('#studioShelf',{state:'hidden'});
    dropAggregate=true;await library();await p.waitForSelector('[data-shelf-retry]');
    const late=p.waitForResponse(r=>r.url().includes('/api/projects/')&&r.url().endsWith('/outcomes'));
    detail.resolve();await late;
    dropAggregate=false;await p.click('[data-shelf-retry]');await p.waitForSelector('.shelf-metrics');
    assert.equal(await p.locator('#outcomesForm').count(),0,'Stale form should not reopen');
    assert.equal(await count(),2);assert.deepEqual(errors,[]);
    console.log('Shelf sync, saved counts, delayed results, offline retry, conflict and delete passed',width,height);
  }finally{await ctx.close();env.DB.close();}
}
try{await Promise.all([check(1366,838),check(375,812)]);}finally{await browser.close();}
