import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spaceDirectory} from '../scripts/workspaces.mjs';
import vm from 'node:vm';
import {CloudAPI} from '../worker/api.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const window={};
for(const name of ['cut-library','launchpad']){
  vm.runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),{window});
}
const {prepare,matches,entry}=window.CutLibrary;
const mb=1024*1024;
const file={name:'export.mp4',size:mb};
const origin='https://studio.test';
const labels={series:'千里接单',label:'第一版'};
async function spaces(t){
  const root=await mkdtemp(join(tmpdir(),'xiaodu-version-test-'));
  const stores=[];
  t.after(async()=>{
    for(const env of stores)env.DB.close();
    await rm(root,{recursive:true,force:true});
  });
  return async id=>{
    const user={role:'user',id:id.repeat(32),company:id};
    const directory=spaceDirectory(root,user);
    const env=await createLocalEnv({memory:true,directory});
    stores.push(env);
    return Object.assign(env,{XIAODU_STANDALONE:true,XIAODU_USER:user});
  };
}
async function save(env,cut_version,ext='mp4'){
  const form=new FormData();
  form.append('file',new File([Buffer.from('0000ftypisom')],'draft.'+ext));
  form.append('metadata',JSON.stringify({cut_version,duration:1,width:720,height:1280}));
  return CloudAPI.handle(new Request(origin+'/api/assets/upload',{method:'POST',headers:{origin},body:form}),env,{});
}
async function list(env){
  const res=await CloudAPI.handle(new Request(origin+'/api/assets',{headers:{origin}}),env,{});
  return (await res.json()).filter(a=>a.cut_version);
}

test('project intake preserves the original file and rejects mixed or oversized projects',async()=>{
  const plan=window.LaunchPad.plan;
  const project={name:'作品.XDCUT',size:10};
  const [[kind,args]]=await plan([project]);
  assert.equal(kind,'clip-join');
  assert.equal(args.projectFile,project);
  await assert.rejects(plan([project,file]));
  await assert.rejects(plan([{...project,size:360*mb+65537}]));
});
test('shortcuts present common and editing tools as distinct button groups',()=>{
  const html=window.LaunchPad.markup(()=>'<svg/>');
  assert.equal((html.match(/data-bank="main"/g)||[]).length,5);
  assert.equal((html.match(/data-bank="edit"/g)||[]).length,5);
  assert.match(html,/data-action="scene-split"/);
  assert.match(html,/data-action="pause-cut"/);
});
test('version upload names the file explicitly and never forwards the original path',()=>{
  assert.equal(prepare(file,' 千里接单 ',' 第一版 ').filename,'千里接单 · 第一版.mp4');
  assert.equal(prepare({...file,name:'demo.MOV'},'a/b','rough').filename,'a b · rough.mov');
  assert.throws(()=>prepare({...file,size:40*mb+1},'a','draft'),/40 MB/);
  assert.throws(()=>prepare({...file,name:'example.txt'},'a','draft'));
  assert.throws(()=>prepare(file,'','draft'));
  assert.throws(()=>prepare(file,'a','x'.repeat(31)));
});
test('search combines category, title and version terms',()=>{
  const items=[entry({...file,cut_version:labels}),entry(file),{name:'千里接单 第一版',kind:'成片'}];
  assert.equal(matches(items,'剪辑版','第一  接单').length,1);
  assert.equal(matches(items,'','千里').length,2);
  assert.equal(matches(items,'素材','EXPOrt').length,1);
  assert.equal(matches(items,'成片','第二版').length,0);
});
test('same-named saves are separate workspace videos and only public version labels are stored',async t=>{
  const space=await spaces(t);
  const a=await space('a'),b=await space('b');
  const res=await save(a,{...labels,unused:'never persist this field'});
  assert.equal(res.status,201);
  const one=await res.json();
  assert.deepEqual(one.cut_version,labels);
  const two=await (await save(a,labels)).json();
  assert.notEqual(one.id,two.id);
  assert.equal((await list(a)).length,2);
  assert.equal((await list(b)).length,0);
  const missing=await CloudAPI.handle(new Request(origin+one.url),b,{}).catch(e=>e);
  assert.equal(missing.status,404);
});
test('malformed labels and audio disguised as a version cannot enter the video list',async t=>{
  const space=await spaces(t);
  const env=await space('a');
  for(const data of [null,[],{...labels,series:' '},{...labels,label:'x'.repeat(31)},{...labels,series:'x\n'}]){
    await assert.rejects(save(env,data),e=>e.status===400);
  }
  await assert.rejects(save(env,labels,'m4a'),e=>e.status===400);
  assert.equal((await list(env)).length,0);
  assert.equal((await save(env,undefined)).status,201);
  assert.equal((await list(env)).length,0);
});
