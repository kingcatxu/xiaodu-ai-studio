import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import vm from 'node:vm';

const source=readFileSync(new URL('../web/cut-vault.js',import.meta.url),'utf8');
function fixture(){
  let owner='company_a',opened=0;
  const window={indexedDB:{open(){opened++;throw new DOMException('blocked','SecurityError');}}};
  vm.runInNewContext(source,{window,Blob,File});
  window.CutVault.init(()=>owner);
  const draft={tool:'paceStudio',name:'剪辑一',data:{format:1},files:[new File(['video'],'sample.mp4')]};
  return {vault:window.CutVault,draft,owner,opened:()=>opened,change:user=>{owner=user;}};
}

test('no database access on a stale owner or an invalidated save',async()=>{
  const {vault,draft,owner,opened,change}=fixture();
  await assert.rejects(vault.list('company_b'),/账号/);
  await assert.rejects(vault.get('company_b','a'),/账号/);
  await assert.rejects(vault.drop('company_b','a'),/账号/);
  await assert.rejects(vault.rename('company_b','a','剪辑'),/账号/);
  const writing=vault.add(owner,draft);
  vault.reset();
  await assert.rejects(writing,/账号/);
  const another=vault.add(owner,draft);
  change(null);
  await assert.rejects(another,/账号/);
  assert.equal(opened(),0);
});

test('invalid metadata, binary JSON and oversized files are rejected before copying',async()=>{
  const {vault,draft,owner,opened}=fixture();
  const large=new File(['x'],'movie.mp4');
  Object.defineProperty(large,'size',{value:401*1048576});
  for(const [bad,why] of [
    [{files:[large]},/400 MB/],[{files:[]},/素材/],[{tool:'__proto__'},/剪辑/],
    [{data:{raw:draft.files[0]}},/剪辑参数/],[{data:{notes:'剧'.repeat(710000)}},/2 MB/],
    [{thumb:new Blob(['<svg/>'],{type:'image/svg+xml'})},/预览图/],
    [{name:' '},/名字/],[{name:'字'.repeat(97)},/96/],[{detail:'字'.repeat(161)},/说明/],
    [{duration:Infinity},/时间/],[{time:-1},/时间/]
  ])await assert.rejects(vault.add(owner,{...draft,...bad}),why);
  assert.equal(opened(),0);
});

test('blocked site storage and inaccessible source files have actionable errors',async()=>{
  const {vault,draft,owner}=fixture();
  await assert.rejects(vault.list(owner),/浏览器禁止/);
  await assert.rejects(vault.add(owner,draft),/浏览器禁止/);
  draft.files[0].slice=()=>{throw new DOMException('not readable','NotReadableError');};
  await assert.rejects(vault.add(owner,draft),/重新选片/);
});

// Set XIAODU_CUT_VAULT_BROWSER=1 with Playwright and Chrome installed to
// exercise real IDB transactions and file copies in a disposable, offline profile.
if(process.env.XIAODU_CUT_VAULT_BROWSER==='1')test('browser round trip, isolation, atomic limits and deletion',async()=>{
  const {chromium}=createRequire(import.meta.url)('playwright');
  const browser=await chromium.launch({channel:'chrome',headless:true});
  try{
    const ctx=await browser.newContext({offline:true,serviceWorkers:'block'});
    await ctx.route('**/*',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><body></body>'}));
    async function tab(){
      const page=await ctx.newPage();
      await page.goto('https://local.test/');
      await page.addScriptTag({content:source});
      await page.evaluate(()=>{
        window.account='company_a';
        CutVault.init(()=>window.account);
        window.make=()=>({tool:'clipJoin',name:'本机剪辑',data:{format:1,time:2},files:[new File(['raw'],'abc.xdcut')]});
      });
      return page;
    }
    const a=await tab();
    const row=await a.evaluate(async()=>{
      const root=await navigator.storage.getDirectory();
      const handle=await root.getFileHandle('test.mp4',{create:true});
      const writer=await handle.createWritable();
      const data=new Uint8Array(4*1048576+2);
      data[0]=21;data[data.length-1]=76;
      await writer.write(data);await writer.close();
      const movie=await handle.getFile(),draft=make();
      draft.files.push(movie);
      draft.thumb=new Blob(['preview'],{type:'image/jpeg'});
      const saved=await CutVault.add(account,draft);
      // Invalidate the source file before reading the stored copy in a new tab.
      await root.removeEntry('test.mp4');
      draft.data.time=99;
      return {id:saved.id,lastModified:movie.lastModified};
    });
    await a.close();
    const b=await tab(),c=await tab();
    const result=await b.evaluate(async id=>{
      const [head]=await CutVault.list(account);
      const {files,data}=await CutVault.get(account,id);
      const copy=files[1],bytes=new Uint8Array(await copy.arrayBuffer());
      await CutVault.rename(account,id,'修改后');
      const after=await CutVault.get(account,id);
      return [head.name,await head.thumb.text(),!('files'in head)&&!('data'in head),data.time,
        copy instanceof File,copy.name,copy.type,copy.lastModified,bytes.length,bytes[0],bytes.at(-1),
        after.name,await after.files[0].text()];
    },row.id);
    assert.deepEqual(result,['本机剪辑','preview',true,2,true,'test.mp4','video/mp4',row.lastModified,
      4194306,21,76,'修改后','raw']);
    const other=await c.evaluate(async id=>{
      window.account='company_b';
      CutVault.reset();
      const mine=await CutVault.list(account);
      const ops=await Promise.allSettled([CutVault.get(account,id),CutVault.drop(account,id),
        CutVault.rename(account,id,'no')]);
      window.account='company_a';
      return [mine.length,...ops.map(o=>o.status)];
    },row.id);
    assert.deepEqual(other,[0,'rejected','rejected','rejected']);
    const fill=page=>page.evaluate(async()=>{
      const p=Array.from({length:7},()=>CutVault.add(account,make()));
      const results=await Promise.allSettled(p);
      return results.map(r=>r.status==='fulfilled'?'ok':r.reason.message);
    });
    const statuses=(await Promise.all([fill(b),fill(c)])).flat();
    assert.equal(statuses.filter(s=>s==='ok').length,11);
    assert.ok(statuses.every(s=>s==='ok'||s.includes('12 份')));
    const after=await b.evaluate(async id=>{
      const before=(await CutVault.list(account)).length;
      await CutVault.drop(account,id);
      const rows=await CutVault.list(account);
      return [before,rows.length,rows.some(row=>row.id===id)];
    },row.id);
    assert.deepEqual(after,[12,11,false]);
  }finally{await browser.close();}
});
