import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CloudProviders } from '../worker/providers.js';
import { CloudDB } from '../worker/db.js';
import { CloudAPI } from '../worker/api.js';
import { createLocalEnv } from '../scripts/local-bindings.mjs';

const origin='https://private-studio.example';
async function fixture(seed=false){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-inspiration-'));
  const env=await createLocalEnv({directory,memory:true});
  if(seed)await CloudDB.ensureSeed(env);
  return {env,async close(){env.DB.close();await rm(directory,{recursive:true,force:true});}};
}
async function request(env,path,body){
  const init=body===undefined?{}:{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify(body)};
  try{return await CloudAPI.handle(new Request(origin+path,init),env,{waitUntil(value){return value;}});}
  catch(error){return new Response(JSON.stringify({detail:error.message}),{status:error.status||500,headers:{'content-type':'application/json'}});}
}
const kinds=['口播','情景剧','小故事','服务介绍','口播','小故事'];
const ideas=(tag='第一轮')=>kinds.map((kind,index)=>({
  kind,title:tag+'标题'+(index+1),note:'先从一个经营细节切入',message:'请结合经营者的实际工作，写一个有画面感的'+kind+'文案。'
}));
async function setup(t,configured=true){
  const f=await fixture();t.after(f.close);
  if(configured)Object.assign(f.env,{XIAODU_LLM_MODEL:'dummy-text',XIAODU_LLM_API_KEY:'fake-key'});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('External requests are disabled in tests'));
  return f.env;
}
const post=(env,data={})=>request(env,'/api/inspiration',data);
const snapshot=async env=>Promise.all(['records','metadata'].map(table=>env.DB.prepare('SELECT * FROM '+table).all()));

test('each new batch calls the configured text model exactly once and writes nothing, even on a fresh install',async t=>{
  const env=await setup(t),before=await snapshot(env),payloads=[];
  const provider=t.mock.method(CloudProviders,'chatJSON',async(config,prompt,payload)=>{
    assert.equal(config.model,'dummy-text');assert.equal(config.api_key,'fake-key');
    assert.match(prompt,/短视频/);payloads.push(payload);return {data:{items:ideas('批次'+payloads.length)}};
  });
  const first=await post(env);assert.equal(first.status,200);assert.equal(first.headers.get('cache-control'),'no-store');
  const a=await first.json(),avoid=a.items.map(x=>x.title);
  const second=await post(env,{avoid});assert.equal(second.status,200);
  const b=await second.json();
  assert.equal(new Set(a.items.map(x=>x.id)).size,6);
  assert.notDeepEqual(a.items.map(x=>x.title),b.items.map(x=>x.title));
  assert.deepEqual(payloads[1].avoid,avoid);
  assert.notEqual(payloads[0].variation,payloads[1].variation);
  assert.equal(provider.mock.callCount(),2);
  assert.deepEqual(await snapshot(env),before);
  assert.equal(globalThis.fetch.mock.callCount(),0);
});

test('no saved ideas, script, media or model internals enter the feed or its prompt',async t=>{
  const env=await setup(t);
  for(const collection of ['projects','jobs','topics','assets'])
    await CloudDB.put(env,collection,{id:'private_'+collection,name:'private-saved',title:'private-saved',script:{body:'private-script'}});
  const before=await snapshot(env);
  t.mock.method(CloudProviders,'chatJSON',async(config,prompt,payload)=>{
    assert.doesNotMatch(JSON.stringify([prompt,payload]),/private-saved|private-script|fake-key/);
    return {data:{items:ideas().map(item=>({...item,image_url:'https://tracking.invalid/',secret:'leak',source:'local'}))},request_id:'private-internal'};
  });
  const response=await post(env);assert.equal(response.status,200);
  const text=await response.text();assert.doesNotMatch(text,/private-|tracking|leak|image_url|source|fake-key|_generation/);
  assert.deepEqual(await snapshot(env),before);
});

test('GET cannot create a charge, even with old cursor parameters',async t=>{
  const env=await setup(t);
  const read=await request(env,'/api/inspiration?cursor=1');
  assert.equal(read.status,405);assert.equal(read.headers.get('allow'),'POST');
  assert.equal(globalThis.fetch.mock.callCount(),0);
  assert.equal((await env.DB.prepare('SELECT * FROM metadata').all()).results.length,0);
});

test('unconfigured service makes no network call and returns no fallback suggestions',async t=>{
  const env=await setup(t,false);
  const response=await post(env);assert.equal(response.status,400);
  const data=await response.json();assert.match(data.detail,/密钥|模型/);assert(!data.items);
  assert.equal(globalThis.fetch.mock.callCount(),0);
});

test('bad inputs and cross-site requests cannot start generation',async t=>{
  const env=await setup(t);
  for(const payload of [{avoid:'x'},{avoid:new Array(7).fill('标题')},{avoid:[null]},{avoid:['a'.repeat(81)]},{model:'different'},{cursor:0},{api_key:'leak'}])
    assert.equal((await post(env,payload)).status,400);
  await assert.rejects(CloudAPI.handle(new Request(origin+'/api/inspiration',{method:'POST',headers:{origin:'https://unrelated.example'}}),env,{}),e=>e.status===403);
  assert.equal(globalThis.fetch.mock.callCount(),0);
});

test('invalid, repeated or incomplete model suggestions are rejected without paid retries',async t=>{
  const env=await setup(t),before=await snapshot(env);
  const variants=[
    ideas().slice(1),
    ideas().map((entry,i)=>i===1?{...entry,title:'第一轮标题１！'}:entry),
    ideas().map(entry=>({...entry,kind:'口播'})),
    ideas().map(entry=>({...entry,message:' '})),
    ideas().map(entry=>({...entry,kind:'invalid'})),
    ideas()
  ];
  let index=0;
  const model=t.mock.method(CloudProviders,'chatJSON',async()=>({data:{items:variants[index++]}}));
  for(let i=0;i<variants.length;i++){
    const result=await post(env,{avoid:i===variants.length-1?['第一轮标题1']:[]});
    assert.equal(result.status,502);assert(!(await result.json()).items);
  }
  assert.equal(model.mock.callCount(),variants.length);assert.deepEqual(await snapshot(env),before);
});

test('provider outage returns an actionable error without reusing an old batch',async t=>{
  const env=await setup(t);
  let call=0;t.mock.method(CloudProviders,'chatJSON',async()=>{
    if(++call>1)throw CloudDB.error(503,'模型服务暂不可用');
    return {data:{items:ideas()}};
  });
  assert.equal((await post(env)).status,200);
  const failed=await post(env);
  assert.equal(failed.status,503);assert.deepEqual(await failed.json(),{detail:'模型服务暂不可用'});assert.equal(call,2);
});

test('bootstrap with every project deleted leaves the homepage empty without creating work',async()=>{
  const f=await fixture(true);try{
    for(const value of await CloudDB.list(f.env,'projects'))await CloudDB.put(f.env,'projects',{...value,deleted_at:CloudDB.now()});
    const before=await CloudDB.list(f.env,'projects');
    const response=await request(f.env,'/api/bootstrap');assert.equal(response.status,200);
    const state=await response.json();assert.equal(state.project,null);assert.deepEqual(state.projects,[]);assert.deepEqual(state.reviews,[]);assert.deepEqual(state.versions,[]);
    assert.deepEqual(await CloudDB.list(f.env,'projects'),before);assert.deepEqual(await CloudDB.list(f.env,'jobs'),[]);
  }finally{await f.close();}
});

test('the first home message can retry creation concurrently without duplicate blank conversations',async()=>{
  const f=await fixture(true);try{
    const before=(await CloudDB.list(f.env,'projects')).length;
    const payload={request_id:'home_7afdf62e_123',name:'收到客户的第一个问题',format:'口播'};
    const responses=await Promise.all(Array.from({length:4},()=>request(f.env,'/api/projects',payload)));
    assert.ok(responses.every(response=>response.status===201));
    const projects=await Promise.all(responses.map(response=>response.json()));
    assert.equal(new Set(projects.map(value=>value.id)).size,1);assert.equal((await CloudDB.list(f.env,'projects')).length,before+1);
    const saved=await CloudDB.updateProject(f.env,projects[0].id,{name:'对话继续后已经改好的标题'},projects[0].revision);
    const retry=await request(f.env,'/api/projects',payload);assert.equal((await retry.json()).name,saved.name);
    assert.deepEqual(await CloudDB.get(f.env,'projects',saved.id),saved,'retry must not overwrite or even restamp existing work');
    assert.equal((await request(f.env,'/api/projects',{...payload,request_id:'../project_demo'})).status,400);
    assert.equal((await request(f.env,'/api/projects',{...payload,request_id:'x'.repeat(129)})).status,400);
    await CloudDB.setProjectDeleted(f.env,saved.id,saved.revision,true);
    assert.equal((await request(f.env,'/api/projects',payload)).status,410);
    assert.equal((await CloudDB.list(f.env,'projects')).length,before+1);
  }finally{await f.close();}
});
