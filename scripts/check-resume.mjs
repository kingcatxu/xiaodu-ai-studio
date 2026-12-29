// Build dist first. Requires Playwright and Chrome. All requests stay in the in-memory fixture.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import worker from '../dist/server/index.js';
import {createLocalEnv} from './local-bindings.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']});
const origin='https://studio.test';
const admin={id:'root',role:'admin',username:'xiaodu',enabled:true};
const member={id:'branch35',role:'user',username:'branch35',company:'测试分部',enabled:true};

async function create(env,name){
  const scenes=Array.from({length:10},(_,i)=>({
    id:'scene'+(i+1),actor_id:i%2?'xiaodu':'owner',text:'第 '+(i+1)+' 段，'+(i%2?'还记得上次看到哪里吗？':'从这句台词接着讲。'),duration:4
  }));
  const body={format:'短剧',name,script:{body:scenes.map(s=>s.text).join('\n'),source_ids:[]},scenes};
  const res=await worker.fetch(new Request(origin+'/api/projects',{method:'POST',
    headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}),env,{});
  const project=await res.json();
  assert.ok(res.ok&&project.id,project.detail);
  assert.equal(project.scenes.length,scenes.length);
  return project;
}

async function check(width,height){
  const env=await createLocalEnv({memory:true});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER=admin;
  const ctx=await browser.newContext({offline:true,serviceWorkers:'block',hasTouch:width<500,viewport:{width,height}});
  try{
    const a=await create(env,'灯下的小店'),b=await create(env,'傍晚的河畔');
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
    const page=await ctx.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push(e.message));
    const home=async()=>{
      await page.waitForSelector('.is-welcome #simpleChatInput');
      assert.equal(await page.evaluate(()=>state.current_user.id),env.XIAODU_USER.id);
      assert.equal(await page.locator('dialog[open]').count(),0);
    };
    const library=async()=>{
      const nav=page.locator('#workspaceSidebar [data-action=studio-library]').first();
      if(!await nav.isVisible()||await nav.evaluate(el=>el.getBoundingClientRect().right<=1))
        await page.click('.topbar .history-toggle');
      await nav.click();
      await page.waitForSelector('#studioSearch');
    };
    const back=async()=>{
      const n=await page.locator('dialog[open]').count();
      await page.keyboard.press('Escape');
      await page.waitForFunction(count=>document.querySelectorAll('dialog[open]').length===count-1,n);
    };
    const places=()=>page.evaluate(()=>JSON.parse(sessionStorage.getItem('xiaodu:places:1')));
    const scene=a.scenes[6];
    const card='[data-creative-scene="'+scene.id+'"]';
    const visibleScene=async()=>{
      await page.waitForSelector('.chat-result-tabs [data-id=scenes][aria-pressed=true]');
      await page.waitForFunction(selector=>{
        const node=document.querySelector(selector);
        if(!node?.clientHeight)return false;
        const view=node.closest('.creative-canvas-content'),r=node.getBoundingClientRect(),v=view.getBoundingClientRect();
        const visible=Math.min(r.bottom,v.bottom,innerHeight)-Math.max(r.top,v.top,0);
        return view.scrollTop>0&&visible>Math.min(r.height,v.height)*.4;
      },card);
      assert.equal(await page.evaluate(()=>state.project.id),a.id);
      assert.ok((await page.locator(card).textContent()).includes(scene.text));
    };
    await page.goto(origin);
    await home();
    await library();
    await page.fill('#studioSearch','灯下');
    await page.selectOption('#studioOrder','created');
    await page.click('#studioProjects .shelf-open[data-id="'+a.id+'"]');
    await page.click('.chat-result-tabs [data-id=scenes]');
    await page.locator(card).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await visibleScene();
    await page.click('.studio-page-layer [data-places]');
    await page.selectOption('#resumeChoice','3');
    await page.click('#resumePin');
    assert.equal((await places()).pins[0].position.sceneId,a.scenes[2].id);
    await page.click('[data-book-drop="0"]');
    await page.selectOption('#resumeChoice','7');
    await page.click('#resumePin');
    await page.waitForSelector('#resumePin:disabled');
    await back();
    await page.click('.studio-page-layer [data-layer-back]');
    assert.equal(await page.inputValue('#studioSearch'),'灯下');
    await back();
    await home();
    const saved=await places();
    assert.equal(saved.recent[0].position.id,a.id);
    assert.equal(saved.recent[0].position.stage,'scenes');
    assert.equal(saved.pins[0].position.stage,'scenes');
    assert.equal(saved.pins[0].position.sceneId,scene.id);
    assert.ok(!JSON.stringify(saved).includes(a.name));
    assert.ok(!JSON.stringify(saved).includes(scene.text));
    // A full reload drops in-memory canvas scroll offsets. Only an explicit resume may reopen A.
    await page.reload();
    await home();
    await page.click('#resumeLast');
    await visibleScene();
    // Change the automatic record. The manual bookmark must keep pointing to the earlier scene.
    await page.click('.chat-result-tabs [data-id=script]');
    await page.waitForSelector('.chat-result-tabs [data-id=script][aria-pressed=true]');
    await back();
    await home();
    await page.reload();
    await home();
    assert.equal((await places()).recent[0].position.stage,'script');
    await page.click('#resumeList');
    await page.click('#resumeDesk [data-marks]');
    await page.click('#resumeDesk [data-book-open]');
    await visibleScene();
    await back();
    await page.waitForSelector('#resumeDesk [data-marks][aria-pressed=true]');
    await back();
    await home();

    await library();
    assert.equal(await page.inputValue('#studioSearch'),'');
    await page.waitForSelector('#studioProjects .studio-title[data-id="'+b.id+'"]');
    await page.click('#shelfResume');
    await page.waitForSelector('.shelf-work[data-shelf-restored] .studio-title[data-id="'+a.id+'"]');
    assert.equal(await page.inputValue('#studioSearch'),'灯下');
    assert.equal(await page.inputValue('#studioOrder'),'created');
    assert.equal(await page.locator('#studioProjects .studio-title').count(),1);
    await page.click('#shelfForget');
    await page.waitForSelector('#shelfHistory',{state:'hidden'});
    await back();
    await home();

    await page.click('#resumeList');
    await page.click('#resumeDesk #resumeForget');
    await page.click('#confirmDialog [data-action=confirm-no]');
    await page.click('#resumeDesk #resumeForget');
    await page.click('#confirmDialog [data-action=confirm-yes]');
    await page.waitForSelector('#resumeDesk',{state:'detached'});
    await home();
    await page.waitForSelector('#resumeLast',{state:'hidden'});
    await page.reload();
    await home();
    assert.equal(await page.isVisible('#resumeLast'),false);
    assert.equal(await places(),null);

    // Reuse identical fixture project IDs under a new identity to test browser storage isolation.
    await library();
    await page.fill('#studioSearch','傍晚');
    await page.click('#studioProjects .shelf-open[data-id="'+b.id+'"]');
    await page.waitForSelector('.chat-result-tabs');
    await back();
    await back();
    await home();
    await page.waitForSelector('#resumeLast');
    assert.equal((await places()).recent[0].position.id,b.id);
    env.XIAODU_USER=member;
    await page.reload();
    await home();
    assert.equal(await page.isVisible('#resumeLast'),false);
    await library();
    await page.waitForSelector('#studioProjects .studio-title[data-id="'+b.id+'"]');
    assert.equal(await page.isVisible('#shelfResume'),false);
    assert.equal(await page.inputValue('#studioSearch'),'');
    assert.deepEqual(writes,[]);
    assert.deepEqual(errors,[]);
    console.log('Resume, shelf filters, clear and account isolation passed at',width,height);
  }finally{
    await ctx.close();
    env.DB.close();
  }
}

try{
  await check(1366,838);
  await check(375,812);
}finally{await browser.close();}
