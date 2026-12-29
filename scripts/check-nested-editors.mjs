// Run after build.mjs with Chrome and Playwright. The Worker only uses an in-memory database.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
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
  const ctx=await browser.newContext({offline:true,serviceWorkers:'block',hasTouch:width<500,viewport:{width,height}});
  try{
    const errors=[],saves=[];
    const page=await ctx.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror',e=>errors.push(e.message));
    const write=(path,method,body)=>worker.fetch(new Request(origin+path,{
      method,headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)
    }),env,{});
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin||!['GET','PATCH'].includes(req.method()))return route.abort();
      const res=req.method()==='PATCH'?await write(url.pathname,'PATCH',req.postDataJSON()):
        await worker.fetch(new Request(url,{headers:req.headers()}),env,{});
      if(req.method()==='PATCH')saves.push(res.status);
      return route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',
        body:Buffer.from(await res.arrayBuffer())});
    });

    const create=async name=>{
      const lines=['刚才翻到了哪一页？','关掉窗口，就能接着看。'];
      const res=await write('/api/projects','POST',{format:'短剧',name,script:{body:lines.join('\n'),source_ids:[]},
        scenes:lines.map((text,i)=>({id:'s'+i,actor_id:i?'xiaodu':'owner',text,duration:4}))});
      const p=await res.json();
      assert.ok(p.id);
      return p;
    };
    const a=await create('小巷的早晨'),b=await create('海边的傍晚');
    // Keep the fixture in the offline job list so polling cannot erase a selection mid-click.
    const now=new Date().toISOString();
    const message={id:'fixture',kind:'creative',status:'completed',project_id:a.id,created_at:now,
      options:{user_message:'这句话放在第一个镜头'},result:{}};
    await env.DB.prepare('INSERT INTO records(collection,id,payload,created_at,updated_at) VALUES(?,?,?,?,?)')
      .bind('jobs',message.id,JSON.stringify(message),now,now).run();
    await page.goto(origin);
    await page.waitForSelector('#simpleChatInput');
    const input=page.locator('#simpleChatInput');
    const chat=async()=>{
      if(!await input.isVisible())await page.click('.work-switch [data-pane=chat]');
      await input.waitFor({state:'visible'});
    };
    const jump=async project=>{
      await page.keyboard.press('Control+k');
      await page.fill('#jumpText',project.name);
      await page.click('#jumpRows [data-action=open-project][data-id="'+project.id+'"]');
      await page.waitForSelector('#simpleChatMessages[data-project-id="'+project.id+'"]',{state:'attached'});
      await chat();
    };
    const edit=name=>page.evaluate(async value=>{
      recordEdit(p=>p.name=value);
      try{await saveNow();return state.project.revision;}
      catch(e){if(e.status!==409)throw e;return 'conflict';}
    },name);
    const back=async()=>{
      const count=await page.locator('dialog[open]').count();
      await page.keyboard.press('Escape');
      await page.waitForFunction(n=>document.querySelectorAll('dialog[open]').length===n-1,count);
    };
    const verify=async (id,text)=>{
      await chat();
      assert.equal(await input.inputValue(),text);
      assert.deepEqual(await page.evaluate(()=>[state.project.id,state.chatDrafts[state.project.id]]),[id,text]);
    };

    // The first editor is parked underneath B and a second copy of A.
    await jump(a);
    await input.fill('先改开头');
    await jump(b);
    await input.fill('傍晚这一段先留着');
    await jump(a);
    await verify(a.id,'先改开头');
    await input.fill('开头改好了，接下来改结尾');
    const innerRevision=await edit('小巷的早晨第二版');
    assert.ok(innerRevision>a.revision);
    await back();await back();
    await verify(b.id,'傍晚这一段先留着');
    await back();await back();
    await verify(a.id,'开头改好了，接下来改结尾');
    assert.deepEqual(await page.evaluate(()=>[state.project.name,state.project.revision]),['小巷的早晨第二版',innerRevision]);
    const revision=await edit('第三版');
    assert.ok(revision>innerRevision);
    assert.deepEqual(saves,[200,200]);

    // A concurrent writer advances the actual Worker record and forces a genuine conflict.
    const external=await write('/api/projects/'+a.id,'PATCH',{expected_revision:revision,name:'其他设备更新的版本'});
    assert.equal(external.status,200);
    const server=await external.json();
    assert.equal(await edit('本地未保存的版本'),'conflict');
    assert.deepEqual(saves,[200,200,409]);
    const banner=page.locator('.studio-page-layer[open] #errorStrip');
    await banner.waitFor({state:'visible'});
    const [download]=await Promise.all([page.waitForEvent('download'),banner.locator('[data-action=download-local]').click()]);
    const copy=JSON.parse(await readFile(await download.path(),'utf8'));
    assert.equal(copy.project.id,a.id);
    assert.equal(copy.project.name,'本地未保存的版本');
    await banner.locator('[data-action=reload-project]').click();
    await page.click('#confirmDialog [data-action=confirm-no]');
    assert.equal(await page.evaluate(()=>state.conflict),true);
    await banner.locator('[data-action=reload-project]').click();
    await page.click('#confirmDialog [data-action=confirm-yes]');
    await banner.waitFor({state:'hidden'});
    assert.deepEqual(await page.evaluate(()=>[state.conflict,state.project.name,state.project.revision]),
      [false,server.name,server.revision]);
    await verify(a.id,'开头改好了，接下来改结尾');

    // Exercise the real selection action against a synthetic, completed chat message.
    const source=page.locator('[data-chat-source-job=fixture] [data-quote-field=user_message]');
    await source.scrollIntoViewIfNeeded();
    await source.evaluate(el=>{
      const range=document.createRange();
      range.selectNodeContents(el);
      window.getSelection().removeAllRanges();
      window.getSelection().addRange(range);
    });
    await page.click('.studio-page-layer[open] #chatSelectionAction');
    assert.equal(await page.evaluate(()=>state.chatQuotes[state.project.id].at(-1).text),'这句话放在第一个镜头');
    await back();await back();
    assert.equal(await page.locator('dialog[open]').count(),0);
    assert.deepEqual(errors,[]);
    console.log('Nested editors, conflict recovery and quoting passed at',width,height);
  }finally{
    await ctx.close();
    env.DB.close();
  }
}

try{
  await check(1366,838);
  await check(375,812);
}finally{await browser.close();}
