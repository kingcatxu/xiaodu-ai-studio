// Offline smoke audit. Build dist first and provide Playwright and local Chrome.
// Set SURFACE_DIR for JSON measurements and screenshots, SURFACE_WIDTHS to narrow widths.
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import worker from '../dist/server/index.js';
import {createLocalEnv} from './local-bindings.mjs';

const {chromium}=createRequire(import.meta.url)('playwright');
const out=process.env.SURFACE_DIR;
if(out)await mkdir(out,{recursive:true});
const origin='https://studio.test';
const browser=await chromium.launch({channel:'chrome',args:['--disable-gpu']});

function inspect(){
  const dialogs=[...document.querySelectorAll('dialog[open]')];
  const scope=document.activeElement?.closest('dialog[open]')||document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('dialog[open]')||dialogs.at(-1)||document.body;
  const rect=e=>e.getBoundingClientRect();
  const tag=e=>e.id||e.dataset.action||Object.values(e.dataset)[0]||e.className?.toString().slice(0,32)||e.tagName;
  const visible=e=>e.checkVisibility({visibilityProperty:true})&&rect(e).width>1&&rect(e).height>1;
  const controls=[...scope.querySelectorAll('button,a[href],input,textarea,select')].filter(e=>visible(e)&&(!e.closest('#workspaceSidebar')||rect(e).right>0));
  const label=e=>e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')||e.innerText?.trim()||e.title||e.labels?.[0]?.textContent?.trim();
  const off=[],rail=[],unlabeled=[],small=[],over=[],blank=[];
  for(const e of controls){
    const r=rect(e),k=tag(e);
    if(!label(e))unlabeled.push(k);
    if(e.matches('button')&&Math.min(r.width,r.height)<24)small.push(k);
    if(e.matches('button')&&!e.innerText.trim()&&![...e.querySelectorAll('svg,img,canvas,video,i')].some(visible))blank.push(k);
    if(r.left>=-2&&r.right<innerWidth+2)continue;
    let p=e.parentElement;
    while(p&&p!==scope&&!(p.scrollWidth>p.clientWidth&&['auto','scroll'].includes(getComputedStyle(p).overflowX)))p=p.parentElement;
    (p&&p!==scope?rail:off).push(k);
  }
  for(const e of [scope,...scope.querySelectorAll('*')]){
    if(e.clientWidth>8&&e.scrollWidth>e.clientWidth+3&&visible(e)&&!/^(auto|scroll)$/.test(getComputedStyle(e).overflowX))over.push(tag(e));
  }
  const clipped=controls.filter(e=>e.matches('.launcher nav [data-tool],#ctLibrary [data-ct=kind],#motionStudio .mx-timeline button')&&e.scrollWidth>e.clientWidth+2).map(tag);
  return {clipped,scope:tag(scope),depth:dialogs.length,focus:tag(document.activeElement),title:scope.querySelector('h1,h2')?.textContent,
    width:innerWidth,scroll:document.documentElement.scrollWidth,count:controls.length,
    off,unlabeled,small,rail,blank,over:[...new Set(over)].slice(0,16)};
}

async function run(width){
  const height=width===320?640:width<700?812:838;
  const env=await createLocalEnv({memory:true});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'root',username:'xiaodu',company:'示例公司',role:'admin',enabled:true};
  const context=await browser.newContext({offline:true,hasTouch:width<700,serviceWorkers:'block',viewport:{width,height}});
  const rows=[],errors=[];
  try{
    const page=await context.newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror',e=>errors.push(e.message));
    await context.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(url.origin!==origin||req.method()!=='GET')return route.abort();
      if(url.pathname==='/account/me')return route.fulfill({json:{user:env.XIAODU_USER}});
      if(url.pathname==='/account/users')return route.fulfill({json:{users:[env.XIAODU_USER,{id:'a',username:'example',company:'一个名字特别长的示例公司',enabled:true,role:'user'}]}});
      const res=await worker.fetch(new Request(url,{headers:req.headers()}),env,{});
      return route.fulfill({status:res.status,contentType:res.headers.get('content-type')||'application/octet-stream',body:Buffer.from(await res.arrayBuffer())});
    });
    for(let i=0;i<3;i++){
      const lines=['刚才翻到了哪一页？','关掉窗口，就能接着看。'];
      const body={format:'短剧',name:i?'草稿'+i:'上回看到这里',script:{body:lines.join('\n'),source_ids:[]},
        scenes:lines.map((text,j)=>({id:'s'+j,actor_id:j?'xiaodu':'owner',text,duration:4}))};
      const res=await worker.fetch(new Request(origin+'/api/projects',{method:'POST',
        headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)}),env,{});
      assert.ok((await res.json()).id);
    }
    const save=async key=>{
      await page.waitForTimeout(165);
      const row={key,...await page.evaluate(inspect)};
      rows.push(row);
      if(row.off.length||row.unlabeled.length||row.small.length||row.blank.length||row.clipped.length||row.scroll>width)
        errors.push(key+' '+JSON.stringify({off:row.off,unlabeled:row.unlabeled,small:row.small,blank:row.blank,clipped:row.clipped,scroll:row.scroll}));
      if(out){
        await page.screenshot({path:join(out,width+'-'+key+'.jpg'),quality:85,animations:'disabled',timeout:20000});
        await writeFile(join(out,width+'.json'),JSON.stringify({rows,errors},null,2));
      }
      return row;
    };
    const click=s=>page.locator(s+':visible').first().click();
    const home=async()=>{
      await page.goto(origin);
      await page.waitForSelector('#simpleChatInput');
    };
    const jump=async()=>{
      await page.keyboard.press('Control+k');
      await page.waitForSelector('#jumpText');
    };
    const esc=async()=>{
      await page.keyboard.press('Escape');
      await page.waitForTimeout(110);
    };
    const back=async()=>{
      for(let i=0;i<4&&await page.locator('dialog[open]').count();i++)await esc();
      if(await page.locator('dialog[open]').count())throw Error('Esc did not return');
      await page.waitForSelector('#simpleChatInput');
    };
    const visit=async (key,fn)=>{
      try{
        await fn();
        const result=await save(key);
        if(!result.depth||result.title==='快速查找')throw Error('Missing tool dialog');
        if(key==='post-formats'){
          await esc(); // Back from the format picker to the unsaved sample.
          await page.waitForSelector('#psStatus');
          await esc();
          await page.waitForSelector('#confirmDialog[open]');
          await save('post-confirm');
          await click('#confirmDialog [data-action=confirm-no]');
          await page.waitForSelector('#psStatus');
          await esc();
          await click('#confirmDialog [data-action=confirm-yes]');
        }
        await back();
      }catch(e){
        errors.push(key+' '+e.message.split('\n')[0]);
        await home();
      }
    };
    await home();
    await save('home');
    for(const id of ['edit','fx','main']){
      await click('#launchPad [data-lp-mode='+id+']');
      if(id!=='main')await save('launch-'+id);
    }
    await jump();
    await save('jump');
    const keys=await page.locator('#jumpRows [data-jump]').evaluateAll(nodes=>nodes.map(e=>e.dataset.jump));
    await esc();
    for(const key of keys){
      if(key==='home')continue;
      await visit(key,async()=>{
        await jump();
        await click('#jumpRows [data-jump="'+key+'"]');
      });
    }
    const nav=async selector=>{
      const button=page.locator('#workspaceSidebar '+selector).first();
      if(!await button.isVisible()||await button.evaluate(el=>el.getBoundingClientRect().right<=1))
        await click('.topbar .history-toggle');
      await button.click();
    };
    const pick=async key=>{
      await jump();
      await click('#jumpRows [data-jump="'+key+'"]');
    };
    await page.locator('.launcher nav').scrollIntoViewIfNeeded();
    await save('home-tools');
    for(const id of ['write','make','deliver']){
      await click('.ed-filters [data-id='+id+']');
      await save('tools-'+id);
    }
    await home();
    await visit('video-finder',()=>click('[data-tool=finder]'));
    await visit('appearance',()=>click('#studioLook'));
    await visit('account',()=>nav('#privateAccount'));
    await visit('directory',()=>nav('.space-entry'));
    await visit('new-account',async()=>{
      await nav('.space-entry');
      await click('.space-manager button.space-primary');
    });
    await visit('actor-edit',async()=>{
      await nav('[data-view=actors]');
      await click('#pageContent [data-action=edit-actor]');
    });
    await visit('cut-drafts',async()=>{
      await nav('[data-action=cut-suite]');
      await click('[data-ct=drafts]');
    });
    await visit('cut-library',async()=>{
      await nav('[data-action=cut-suite]');
      await click('[data-ct=library]');
    });
    await visit('library-report',async()=>{
      await nav('[data-action=studio-library]');
      await click('#workspaceDialog [data-action=studio-report]');
    });
    await visit('project-versions',async()=>{
      await nav('[data-action=studio-library]');
      await click('#studioProjects .shelf-open');
      for(const key of ['script','scenes','desk','video']){
        await click('.chat-result-tabs [data-id='+key+']');
        await save('project-'+key);
      }
      await click('[data-action=creative-versions]');
    });
    await visit('calendar-new',async()=>{
      await nav('[data-action=content-calendar]');
      await click('[data-pl=new]');
    });
    await visit('post-formats',async()=>{
      await nav('[data-action=post-studio]');
      await click('[data-ps=sample]');
      await save('post-edit');
      for(const key of ['style','publish']){
        await click('[data-ps=tab][data-id='+key+']');
        await save('post-'+key);
      }
      await click('[data-ps=formats]');
    });
    await visit('desk-bin',async()=>{
      await pick('today');
      await click('[data-dy=tab][data-id=drafts]');
      await save('desk-drafts');
      await click('[data-dy=bin][data-id=trash]');
    });
    for(const key of ['wall','record','notes','cover','package','quiet']){
      await visit('tool-'+key,async()=>{
        await pick('today');
        await click('[data-dy=tab][data-id=tools]');
        await click('[data-dy=tool][data-id='+key+']');
        await click('[data-dy=use]');
      });
    }
    console.log(width,rows.length,'surfaces',rows.reduce((sum,r)=>sum+r.count,0),'controls',errors);
    if(out)await writeFile(join(out,width+'.json'),JSON.stringify({rows,errors},null,2));
    if(errors.length)process.exitCode=1;
  }finally{await context.close();env.DB.close();}
}
try{await Promise.all((process.env.SURFACE_WIDTHS||'1366,375,320').split(',').map(w=>run(Number(w))));}
finally{await browser.close();}
