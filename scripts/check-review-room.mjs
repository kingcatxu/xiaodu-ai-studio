// Build dist first. Two separate browser profiles share one in-memory studio.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {createLocalEnv} from './local-bindings.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu']});
const origin='https://studio.test';
async function check(width,height){
  const env=await createLocalEnv({memory:true}),profiles=[],errors=[];
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'root',username:'xiaodu',role:'admin',enabled:true};
  try{
    const scenes=['三家公司都去了同一个工地？','先看看工人名单。'].map((text,i)=>({
      id:'line'+i,actor_id:i?'owner':'xiaodu',text,duration:4
    }));
    const result=await worker.fetch(new Request(origin+'/api/projects',{method:'POST',
      headers:{origin,'content-type':'application/json'},body:JSON.stringify({
        name:'千里接单',format:'短剧',script:{body:scenes.map(s=>s.text).join('\n'),source_ids:[]},scenes
      })}),env,{});
    const project=await result.json();assert.ok(result.ok&&project.id,project.detail);
    const path='/api/projects/'+project.id+'/note-snapshot';
    async function device(){
      const ctx=await browser.newContext({viewport:{width,height},offline:true,serviceWorkers:'block',hasTouch:width<500});
      profiles.push(ctx);
      const page=await ctx.newPage(),requests=[];
      page.setDefaultTimeout(9000);
      page.on('pageerror',e=>errors.push(e.message));
      await ctx.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url()),method=req.method();
        assert.equal(url.origin,origin);
        if(method!=='GET')assert.equal(url.pathname,path);
        if(url.pathname===path){
          assert.equal(url.searchParams.get('revision'),String(project.revision));
          assert.equal(url.searchParams.get('output'),'');
          requests.push(method);
        }
        const res=await worker.fetch(new Request(url,{method,headers:{...req.headers(),origin},body:req.postDataBuffer()||undefined}),env,{});
        const body=url.pathname==='/'?(await res.text()).replace('<html ','<html data-space-id="root" '):Buffer.from(await res.arrayBuffer());
        await route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',body});
      });
      const click=sel=>page.click(sel);
      const action=k=>click('#rnBackup [data-nb='+k+']');
      const notes=()=>page.locator('.rn-card .rn-message').allTextContents();
      const open=async()=>{
        await click('[data-sr=notes]');await page.waitForSelector('#dk-notes-panel .rn-backup');
      };
      const backup=async()=>{
        const prior=requests.length;
        await click('.rn-backup');await page.waitForSelector('#rnBackup [data-nb=reload]');
        assert.deepEqual(requests.slice(prior),['GET']);
      };
      const confirm=async(k,status=200)=>{
        const prior=requests.length;
        await action(k);await page.waitForSelector('[data-nb=confirm]');
        assert.equal(requests.length,prior,'Opening confirmation must not write');
        const response=k==='put'&&page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='PUT');
        await action('confirm');
        if(response)assert.equal((await response).status(),status);
        await page.waitForSelector('#rnBackup [data-nb=reload]');
        assert.deepEqual(requests.slice(prior),k==='put'?['PUT']:[]);
      };
      const add=async text=>{await page.fill('.rn-writing textarea',text);await click('.rn-add');};
      await page.goto(origin);await page.waitForSelector('#simpleChatForm');
      const link=page.locator('#workspaceSidebar [data-action=studio-library]').first();
      if(!await link.isVisible()||await link.evaluate(el=>el.getBoundingClientRect().right<=1))await click('.topbar .history-toggle');
      await link.click();await page.fill('#studioSearch','千里接单');
      await click('#studioShelf [data-room=preview]');await open();
      assert.deepEqual(await notes(),[]);assert.deepEqual(requests,[],'Reviewing must never fetch the backup automatically');
      return {page,requests,notes,open,click,action,add,backup,confirm};
    }
    const first='开头语气再急一点。',second='第二句停半秒。';
    const a=await device();
    await a.add(first);assert.deepEqual(await a.notes(),[first]);assert.deepEqual(a.requests,[]);
    await a.backup();await a.confirm('put');await a.action('close');
    const b=await device();
    await b.backup();await b.confirm('pull');await b.action('close');
    assert.deepEqual(await b.notes(),[first]);
    await b.click('.rn-toggle');assert.deepEqual(b.requests,['GET']);
    await b.backup(); // Leave version 1 open on this device.
    await a.add(second);assert.deepEqual(a.requests,['GET','PUT']);
    await a.backup();await a.confirm('put');
    await b.confirm('put',409);
    assert.match(await b.page.innerText('.nb-status'),/重新读取/);
    await b.action('reload');await b.confirm('pull');await b.action('close');
    assert.deepEqual((await b.notes()).sort(),[first,first,second].sort());
    assert.equal(await b.page.locator('.rn-card[data-done=true]').count(),1);
    await b.click('.dk-close');await b.open();
    assert.equal((await b.notes()).length,3,'Merged copies persist locally after reopening');
    await b.click('.dk-close');await b.click('[data-sr=close]');
    assert.equal(await b.page.inputValue('#studioSearch'),'千里接单');
    assert.deepEqual(b.requests,['GET','GET','PUT','GET']);
    assert.deepEqual(a.requests,['GET','PUT','GET','PUT']);
    assert.deepEqual(errors,[]);
    console.log('Review notes passed: manual backup, local merge, stale rejection and preview return',width,height);
  }finally{
    await Promise.all(profiles.map(profile=>profile.close()));
    env.DB.close();
  }
}
try{await Promise.all([check(1366,838),check(375,812)]);}finally{await browser.close();}
