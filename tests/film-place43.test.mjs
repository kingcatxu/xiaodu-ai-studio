import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudFilmPlace} from '../worker/film-place.js';
import {CloudAPI} from '../worker/api.js';

const id='project_test',base={asset_id:'asset_a',other_id:'asset_b',at_ms:1200,revision:1};
async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'film43-'));
  const env=await createLocalEnv({memory:true,directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  const project=await CloudDB.put(env,'projects',{...CloudDB.createProject('同一秒看两版','口播'),id});
  const bytes=await readFile(new URL('../web/overlays/clue.mp4',import.meta.url));
  for(const asset of [base.asset_id,base.other_id]){
    const key='uploads/'+asset+'.mp4';
    await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'video/mp4'}});
    await CloudDB.put(env,'assets',{id:asset,kind:'video',mime:'video/mp4',origin:'upload',reference_project_id:id,
      url:'/media/'+key,...(asset===base.asset_id?{duration:2,reference_revision:1}:{duration:1.5})});
  }
  const set=patch=>CloudFilmPlace.route(env,id,'PUT',()=>({...base,...patch}));
  const get=()=>CloudFilmPlace.route(env,id,'GET');
  return {env,set,get,project};
}

test('成片位置接口禁止跨站写入，刷新后可再读，不进浏览器缓存',async t=>{
  const {env}=await fixture(t);
  const root='https://studio.example';
  async function call(method,origin=root){
    const req=new Request(root+'/api/projects/'+id+'/film-place',{method,
      headers:{origin,'content-type':'application/json'},body:method==='PUT'?JSON.stringify(base):undefined});
    const res=await CloudAPI.handle(req,env,{});
    assert.equal(res.status,200);
    assert.equal(res.headers.get('cache-control'),'no-store');
    return res.json();
  }
  await assert.rejects(call('PUT','https://other.example'),{status:403});
  assert.deepEqual(await call('GET'),{place:null});
  const saved=await call('PUT');
  assert.equal(saved.place.at_ms,base.at_ms);
  assert.deepEqual(await call('GET'),saved);
});

test('双版对看仅在明确保存后记住位置，支持初版无稿号的旧片，不改作品或任务',async t=>{
  const {env,get,set,project}=await fixture(t);
  assert.deepEqual(await get(),{place:null});
  assert.deepEqual(await CloudDB.list(env,'film_places'),[]);
  const saved=await set({});
  assert.ok(Number.isFinite(Date.parse(saved.place.updated_at)));
  assert.deepEqual(saved.place,{...base,updated_at:saved.place.updated_at});
  assert.deepEqual(await get(),saved);
  for(const at_ms of [0,1499])assert.equal((await set({at_ms})).place.at_ms,at_ms);
  assert.equal((await get()).place.at_ms,1499);
  assert.equal((await CloudDB.list(env,'film_places')).length,1);
  assert.deepEqual(await CloudDB.get(env,'projects',id),project);
  assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
});

test('不接受回放区间外的时间、同片、自带链接、其他作品或跨空间片号',async t=>{
  const {env,get,set}=await fixture(t),saved=await set({});
  for(const patch of [{at_ms:-1},{at_ms:0.1},{at_ms:1500},{at_ms:'40'},{revision:0},
    {url:'https://example.org/fake'},{asset_id:'../asset_b'},{other_id:'asset_a'}])
    await assert.rejects(set(patch),{status:400});
  await assert.rejects(set({other_id:'asset_unknown'}),{status:409});
  await assert.rejects(CloudFilmPlace.route(env,id,'POST'),{status:405});
  await assert.rejects(CloudFilmPlace.route(env,'project_other','GET'),{status:404});
  const {get:other}=await fixture(t);
  assert.deepEqual(await other(),{place:null});
  const asset=await CloudDB.get(env,'assets',base.other_id);
  for(const patch of [{reference_project_id:'project_other'},{duration:0},{reference_revision:2},
    {mime:'video/webm'},{origin:'browser-export'},{reference_revision:null},{url:'/media/uploads/asset_a.mp4'}]){
    await CloudDB.put(env,'assets',{...asset,...patch});
    await assert.rejects(set({}),{status:409});
    assert.deepEqual(await get(),{place:null});
  }
  await CloudDB.put(env,'assets',asset);
  assert.deepEqual(await get(),saved);
  await env.BUCKET.delete('uploads/asset_b.mp4');
  assert.deepEqual(await get(),{place:null});
  await assert.rejects(set({}),{status:409});
});

test('回收站不可访问，改稿后不沿用旧位置，保存中换片不能覆盖原记录',async t=>{
  const {env,get,set}=await fixture(t),saved=await set({});
  await CloudDB.setProjectDeleted(env,id,1,true);
  await assert.rejects(get(),{status:410});
  await assert.rejects(set({}),{status:410});
  await CloudDB.setProjectDeleted(env,id,1,false);
  const asset=await CloudDB.get(env,'assets',base.other_id),head=env.BUCKET.head.bind(env.BUCKET);
  env.BUCKET.head=async key=>{
    if(key==='uploads/asset_b.mp4')await CloudDB.del(env,'assets',base.other_id);
    return head(key);
  };
  await assert.rejects(set({at_ms:1300}),{status:409});
  env.BUCKET.head=head;
  await CloudDB.put(env,'assets',asset);
  assert.deepEqual(await get(),saved);
  await CloudDB.updateProject(env,id,{name:'已改稿'},1);
  assert.deepEqual(await get(),{place:null});
  await assert.rejects(set({}),{status:409});
  await assert.rejects(set({revision:2}),{status:409});
});
