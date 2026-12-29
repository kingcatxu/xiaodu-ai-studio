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
const source=movie('native-audio'),silent=movie('silent-video');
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
      const body=url.pathname==='/'?(await res.text()).replace('<html ','<html data-space-id="root" '):
        Buffer.from(await res.arrayBuffer());
      await route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',body});
    });
    const page=await ctx.newPage();
    page.setDefaultTimeout(10000);
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(origin);
    await page.waitForSelector('.is-welcome #simpleChatInput');
    const click=s=>page.locator(s).click();
    const gone=s=>page.waitForSelector(s,{state:'detached'});
    const reject=()=>click('#confirmDialog[open] [data-action="confirm-no"]');
    const back=()=>page.evaluate(()=>history.back());
    await page.evaluate(()=>openCutSuite({}));
    const launch=tool=>click('#cutSuite [data-ct="'+tool+'"]');
    const park=async id=>{
      await click('#'+id+' header [data-cut-park]');
      await page.waitForSelector('#'+id+':not([open])',{state:'attached'});
      await click('#cutSuite [data-cut-list]');
      await click('#cutDockList [data-cut-restore="'+id+'"]');
      await page.waitForSelector('#'+id+'[open]');
    };

    await launch('transcript-cut');
    await page.setInputFiles('#tcVideoFile',source);
    await page.waitForSelector('#tcStart .tc-ready');
    await page.setInputFiles('#tcSubFile',captions);
    await click('[data-tc=keep][data-i="1"]');
    await page.selectOption('#tcPad','0.25');
    await page.fill('#tcSearch','第二');
    await park('transcriptCut');
    await page.setInputFiles('#tcSubFile',captions);
    await reject();
    await back();
    await reject();
    assert.equal(await page.inputValue('#tcSearch'),'第二');
    assert.equal(await page.inputValue('#tcPad'),'0.25');
    assert.equal(await page.isChecked('[data-tc=keep][data-i="1"]'),true);

    // Park both ends of the handoff, close the shelf that opened them,
    // and bring the same trims back from the home bar.
    await click('[data-tc=join]');
    await page.fill('#cjstart','0.42');
    await back();
    await reject();
    assert.equal(await page.inputValue('#cjstart'),'0.42');
    await click('#clipJoin header [data-cut-park]');
    await click('#transcriptCut header [data-cut-park]');
    await click('#cutSuite [data-ct=close]');
    await gone('#cutSuite');
    assert.equal(await page.evaluate(()=>window.CutDock.unsaved()),true);
    await click('.topbar [data-cut-list]');
    await click('[data-cut-restore=clipJoin]');
    assert.equal(await page.inputValue('#cjstart'),'0.42');
    await click('#clipJoin [data-cj=close]');
    await click('#confirmAccept');
    await gone('#clipJoin');
    await page.evaluate(()=>openCutSuite({}));
    await click('#cutSuite [data-cut-list]');
    await click('[data-cut-restore=transcriptCut]');
    assert.equal(await page.inputValue('#tcSearch'),'第二');
    assert.equal(await page.isChecked('[data-tc=keep][data-i="1"]'),true);

    // Hold the encoder at a known point so both slow and fast systems exercise
    // the close-during-export path. Only the explicit Cancel may abort it.
    await page.evaluate(()=>{
      window.realEncode=window.RangeExport.encode;
      window.RangeExport.encode=(_,__,{signal})=>new Promise((resolve,reject)=>{
        window.exportSignal=signal;
        signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
      });
    });
    await click('[data-tc=export]');
    await click('[data-tc=close]');
    await page.keyboard.press('Escape');
    assert.equal(await page.evaluate(()=>window.exportSignal.aborted),false);
    await click('[data-tc=cancel]');
    await page.waitForSelector('[data-tc=export]:enabled');
    assert.equal(await page.evaluate(()=>window.exportSignal.aborted),true);
    await click('[data-tc=close]');
    await reject();
    await page.evaluate(()=>{window.RangeExport.encode=window.realEncode;});
    await click('[data-tc=undo]');
    await page.selectOption('#tcPad','0.12');
    await click('[data-tc=close]');
    await gone('#transcriptCut');

    await launch('scene-split');
    await page.setInputFiles('#ssPick',source);
    await page.waitForSelector('[data-ss=keep]');
    await page.locator('#ssSeek').evaluate(el=>{el.value='0.5';el.dispatchEvent(new Event('input'));});
    await click('[data-ss=split]');
    await park('sceneSplit');
    await page.keyboard.press('Escape');
    await reject();
    await page.setInputFiles('#ssPick',silent);
    await reject();
    assert.equal(await page.locator('#ssClips [data-ss=keep]').count(),2);
    await click('[data-ss=undo]');
    assert.equal(await page.locator('#ssClips [data-ss=keep]').count(),1);
    await click('[data-ss=close]');
    await gone('#sceneSplit');

    await launch('pause-cut');
    await page.setInputFiles('#paFile',source);
    await page.waitForSelector('#paLevel:enabled');
    await page.selectOption('#paLevel','2');
    const player=()=>page.locator('#pauseCut video').evaluate(el=>el.src);
    const original=await player();
    await park('pauseCut');
    await page.setInputFiles('#paFile',silent);
    await click('#confirmDialog[open] #confirmAccept');
    await page.waitForFunction(()=>document.querySelector('#paMsg')?.textContent.includes('没有原声'));
    assert.equal(await player(),original);
    assert.equal(await page.inputValue('#paLevel'),'2');
    await click('[data-pa=close]');
    await reject();
    await page.keyboard.press('Escape');
    await click('#confirmDialog[open] #confirmAccept');
    await gone('#pauseCut');
    assert.equal(await page.locator('#cutSuite').isVisible(),true);

    await launch('transcript-cut');
    await page.setInputFiles('#tcVideoFile',source);
    await page.waitForSelector('#tcStart .tc-ready');
    await page.setInputFiles('#tcSubFile',captions);
    await click('[data-tc=all]');
    await page.evaluate(()=>document.body.setAttribute('data-space-changed',''));
    await gone('#transcriptCut');
    await gone('#cutSuite');
    assert.deepEqual(errors,[]);
    assert.deepEqual(writes,[]);
    console.log('Cut guards, undo, replacement, busy export and company change passed at',width,height);
  }finally{
    await ctx.close();
    env.DB.close();
  }
}
try{
  await check(1366,838);
  await check(375,812);
}finally{await browser.close();}
