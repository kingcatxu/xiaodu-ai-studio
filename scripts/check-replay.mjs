// Offline browser test using the actual deployment bundle and an empty company.
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import worker from '../dist/server/index.js';
import {createLocalEnv} from './local-bindings.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu']});
const origin='https://studio.test';
const dir=process.env.REPLAY_DIR;
if(dir)await mkdir(dir,{recursive:true});
async function check(width,height){
  const env=await createLocalEnv({memory:true}),errors=[],posts=[];
  env.XIAODU_STANDALONE=true;env.XIAODU_USER={id:'root',role:'admin',username:'xiaodu',enabled:true};
  const ctx=await browser.newContext({viewport:{width,height},offline:true,serviceWorkers:'block',hasTouch:width<500});
  const page=await ctx.newPage();
  page.setDefaultTimeout(7800);
  page.on('pageerror',e=>errors.push(e.message));
  const shot=async name=>{if(dir)await page.screenshot({path:dir+'/'+width+'-'+name+'.jpg',quality:88});};
  try{
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin)return route.abort();
      if(req.method()==='POST')posts.push(url.pathname);
      if(url.pathname==='/api/douyin-reference')return route.fulfill({json:{title:'另一个作者的作品',description:'公开文案与话题 #创作',kind:'title',seconds:40,id:'7722536841794161960'}});
      const res=await worker.fetch(new Request(url,{method:req.method(),headers:{...req.headers(),origin},body:req.postDataBuffer()||undefined}),env,{});
      const body=Buffer.from(await res.arrayBuffer());
      if(res.status>=400&&url.pathname.startsWith('/api/'))console.log(res.status,url.pathname,body.toString().slice(0,120));
      return route.fulfill({status:res.status,headers:Object.fromEntries(res.headers),contentType:res.headers.get('content-type')||'application/octet-stream',body});
    });
    await page.addInitScript(()=>document.addEventListener('DOMContentLoaded',()=>document.documentElement.dataset.spaceId='root'));
    await page.goto(origin);
    const link='https://www.douyin.com/user/MS4wLjABAAAAhGAbA3u-3m9M8cwhTNU6nqT7GaItrdKmHessu1LBu7ED1K8EzZTbUzFOCiCA_t7I?from_tab_name=main&modal_id=7724990645533756723';
    await page.fill('#simpleChatInput',link);
    await page.click('#simpleChatForm button[type=submit]');
    const box=page.locator('#replayStudio');
    const button=id=>box.locator('[data-rp="'+id+'"]');
    await box.locator('[data-row="17"]').waitFor({state:'attached'});
    assert.equal(await box.locator('article').count(),18);
    assert.equal(await box.locator('#rpHost').inputValue(),'xiaodu');
    assert.match(await box.locator('#rpCount').innerText(),/3:05/);
    assert.equal(posts.length,0);
    await page.waitForTimeout(200);
    await shot('board');
    assert.ok(await box.evaluate(d=>d.scrollWidth<=d.clientWidth+1&&d.querySelector('.rp-grid').scrollWidth<=d.querySelector('.rp-grid').clientWidth+1));
    await button('copy').click();
    assert.ok((await box.locator('#rpCaption').inputValue()).includes('#纳税缴费信用'));
    await button('copy').click();
    await box.locator('[data-jump="120"]').click();
    assert.match(await page.evaluate(()=>document.activeElement.value),/小规模/);
    await button('save').click();
    await button('enter').waitFor();
    assert.deepEqual(posts,['/api/reference-board']);
    await button('enter').click();
    await page.locator('.studio-page-layer[open]').waitFor();
    await shot('saved');
    await page.keyboard.press('Escape');
    await page.locator('.studio-page-layer[open]').waitFor({state:'hidden'});
    await button('close').click();
    const entry=page.locator('[data-tool="replay-studio"]').first();
    if(!await entry.isVisible())await page.locator('[data-action="layout-tools"]:visible').first().click();
    await entry.click();
    await box.locator('#rpUrl').fill('https://www.douyin.com/video/7722536841794161960');
    await button('lookup').click();
    await box.getByText('另一个作者的作品',{exact:true}).waitFor();
    assert.equal(await box.locator('article').count(),0);
    assert.equal(await box.locator('#rpCaption').inputValue(),'公开文案与话题 #创作');
    await box.locator('#rpSub').setInputFiles({name:'test.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:00,000 --> 00:00:04,000\n这是另一条视频。\n\n2\n00:00:04,000 --> 00:00:08,000\n每个数字都要保留，123。')});
    await page.waitForFunction(()=>document.querySelector('#rpText').value.includes('123'));
    await button('lines').click();
    assert.equal(await box.locator('article').count(),2);
    await box.locator('[data-row="1"] [data-k="sound"]').selectOption('shutter');
    await button('save').click();await button('enter').waitFor();
    await button('close').click();
    await entry.click();
    await box.locator('#rpFile').setInputFiles('web/overlays/clue.mp4');
    await box.locator('.rp-film img').first().waitFor();
    await shot('import');
    assert.equal(posts.filter(p=>p==='/api/reference-board').length,2);
    assert.equal(posts.filter(p=>p==='/api/reference-read'||p.includes('jobs')).length,0);
    await button('close').click();
    const savedWork=await page.evaluate(async()=>{
      const p=(await (await fetch('/api/projects')).json()).find(v=>v.script?.replay?.source?.id==='7724990645533756723');
      const video=await (await fetch('/overlays/clue.mp4')).blob();
      const form=new FormData();form.set('file',new File([video],'配音版.mp4',{type:'video/mp4'}));
      form.set('metadata',JSON.stringify({reference_project_id:p.id}));
      const uploaded=await fetch('/api/assets/upload',{method:'POST',body:form});
      return [p.id,(await uploaded.json()).reference_project_id];
    });
    assert.ok(savedWork[0]&&savedWork[0]===savedWork[1]);
    await page.goto(origin+'/?again=1#replay=7724990645533756723');
    await button('watch').click();
    await box.locator('.rp-viewer[open] video').waitFor();
    await page.waitForFunction(()=>document.querySelector('.rp-viewer video')?.readyState>=2);
    await box.locator('.rp-viewer button').click();
    await button('close').click();
    assert.deepEqual(errors,[]);
    console.log('Replay passed',width,posts);
  }catch(e){
    await shot('error');
    console.error('Player',await page.locator('.rp-viewer video').evaluateAll(v=>v.map(m=>[m.error?.message,m.networkState,m.duration,m.src])));console.error('Last status',await page.locator('#replayStudio footer span').allInnerTexts(),errors);
    throw e;
  }finally{await ctx.close();env.DB.close();}
}
try{await check(1366,880);await check(375,812);}finally{await browser.close();}
