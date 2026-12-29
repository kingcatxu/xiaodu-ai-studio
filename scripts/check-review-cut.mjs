// Build dist first. Two separate browser profiles share one in-memory studio.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {CloudDB} from '../worker/db.js';
import {inspectMP4} from '../worker/mp4.js';
import {readFile} from 'node:fs/promises';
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

    const job='job_d0221464ef49c58f',film='/media/outputs/review40.mp4';
    await CloudDB.put(env,'jobs',CloudDB.stamp({id:job,project_id:project.id,kind:'render',status:'completed',options:{},
      result:{video_url:film,output_revision:project.revision}}));
    const video=await readFile(new URL('../web/overlays/clue.mp4',import.meta.url));
    const path='/api/projects/'+project.id+'/review-cuts';
    async function device(){
      const ctx=await browser.newContext({viewport:{width,height},offline:true,serviceWorkers:'block',hasTouch:width<500});
      profiles.push(ctx);
      const page=await ctx.newPage(),requests=[];
      page.setDefaultTimeout(9000);
      page.on('pageerror',e=>errors.push(e.message));
      await ctx.route('**/*',async route=>{
        const req=route.request(),url=new URL(req.url()),method=req.method();
        assert.equal(url.origin,origin);

        if(url.pathname===film){
          const range=/bytes=(\d+)-(\d*)/.exec(req.headers().range||'');
          const a=range?Number(range[1]):0,b=range?.[2]?Number(range[2]):video.length-1;
          return route.fulfill({status:range?206:200,headers:{'Content-Type':'video/mp4','Accept-Ranges':'bytes',
            ...(range?{'Content-Range':'bytes '+a+'-'+b+'/'+video.length}:{})},body:video.subarray(a,b+1)});
        }
        if(method!=='GET')assert.equal(url.pathname,path);
        if(url.pathname===path){
          assert.equal(url.searchParams.get('revision'),String(project.revision));
          assert.equal(url.searchParams.get('output'),job);
          if(method==='PUT'){
            const data=req.postDataJSON();assert.deepEqual(Object.keys(data).sort(),['cuts','duration','version']);
            for(const c of data.cuts)assert.deepEqual(Object.keys(c).sort(),['end','id','start']);
          }
          requests.push(method);
        }
        const res=await worker.fetch(new Request(url,{method,headers:{...req.headers(),origin},body:req.postDataBuffer()||undefined}),env,{});
        const body=url.pathname==='/'?(await res.text()).replace('<html ','<html data-space-id="root" '):Buffer.from(await res.arrayBuffer());
        await route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',body});
      });
      const click=sel=>page.click(sel);

      const rc=k=>click('#reviewCut [data-rc='+k+']');
      const count=n=>page.waitForFunction(n=>document.querySelectorAll('.rc-segment').length===n,n);
      const waitStored=()=>page.waitForSelector('#reviewCut [data-rc=save][aria-label="已保存"]');
      const save=async(status=200)=>{
        const response=page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()==='PUT');
        await rc('save');assert.equal((await response).status(),status);
        if(status===200)await waitStored();
      };
      await page.goto(origin);await page.waitForSelector('#simpleChatForm');
      const link=page.locator('#workspaceSidebar [data-action=studio-library]').first();
      if(!await link.isVisible()||await link.evaluate(el=>el.getBoundingClientRect().right<=1))await click('.topbar .history-toggle');
      await link.click();await page.fill('#studioSearch','千里接单');

      await click('#studioShelf [data-room=preview]');await click('[data-sr=notes]');
      await page.waitForSelector('.rn-trim');assert.deepEqual(requests,[]);
      return {page,click,rc,save,count,requests};
    }
    const a=await device();
    await a.page.fill('.rn-writing textarea','这段停得久。');
    await a.page.fill('.rn-timing input:first-of-type >> nth=0','1');
    await a.page.locator('.rn-timing input').last().fill('1.8');await a.click('.rn-add');
    await a.click('.rn-trial');await a.count(1);assert.deepEqual(a.requests,['GET']);
    await a.rc('end-more');await a.rc('undo');await a.rc('redo');await a.save();
    const b=await device();await b.click('.rn-trim');await b.count(1);
    assert.deepEqual(b.requests,['GET']);
    await a.rc('start-more');await a.save();
    await b.rc('end-more');await b.save(409);
    await b.click('#rcConfirm .rc-primary');await b.count(2);
    assert.deepEqual(b.requests,['GET','PUT','GET']);
    await b.save();
    await b.rc('raw');await b.rc('loop');
    await b.page.waitForFunction(()=>!document.querySelector('#reviewCut video').paused);
    await b.rc('cut');await b.rc('loop');
    const response=b.page.waitForEvent('download',{timeout:30000});
    await b.rc('export');const file=await response;
    const info=inspectMP4(await readFile(await file.path()));
    assert.equal(info.video_frames,75);assert.equal(info.has_audio,false);
    await file.delete();
    await b.rc('more');await b.page.waitForSelector('#cutSuite video');
    assert.match(await b.page.innerText('.ct-reel'),/试剪\.mp4/);
    await b.click('#cutSuite [data-ct=close]');await b.count(2);
    await b.rc('close');await b.click('.dk-close');await b.click('[data-sr=close]');
    assert.equal(await b.page.inputValue('#studioSearch'),'千里接单');
    assert.deepEqual(b.requests,['GET','PUT','GET','PUT']);
    await a.rc('end-less');await a.rc('close');await a.page.waitForSelector('#rcConfirm');
    await a.page.keyboard.press('Escape');await a.count(1);
    await a.page.evaluate(()=>document.body.setAttribute('data-space-changed','true'));
    await a.page.waitForSelector('#reviewCut',{state:'detached'});
    assert.deepEqual(errors,[]);
    console.log('Review cut passed: private draft, conflict merge, trim, MP4, handoff, return and space change',width,height);
  }finally{
    await Promise.all(profiles.map(profile=>profile.close()));
    env.DB.close();
  }
}
try{await Promise.all([check(1366,838),check(375,812)]);}finally{await browser.close();}
