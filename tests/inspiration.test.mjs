import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CloudInspiration } from '../worker/inspiration.js';
import { CloudDB } from '../worker/db.js';
import { CloudAPI } from '../worker/api.js';
import { createLocalEnv } from '../scripts/local-bindings.mjs';

const origin='https://private-studio.example';
const now='2026-12-12T05:00:00.000Z';
const kinds=['口播','情景剧','小故事','服务介绍'].sort();
const ids=feed=>feed.items.map(item=>item.id).sort();
const titles=feed=>feed.items.map(item=>item.title);
const image=(id,extra={})=>({id,name:'店内工作画面.webp',kind:'image',mime:'image/webp',url:`/media/uploads/${id}.webp`,origin:'upload',width:1200,height:800,created_at:'2026-12-11T04:00:00.000Z',...extra});
const project=(id,extra={})=>({id,name:'小店交接的那张清单',format:'口播',script:{title:'小店交接的那张清单',body:'交接时先写下明天谁来跟进。'},scenes:[],clips:[],created_at:'2026-12-11T04:00:00.000Z',...extra});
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
function balanced(feed){
  assert.equal(feed.items.length,6);
  assert.equal(new Set(ids(feed)).size,6);
  assert.equal(new Set(titles(feed)).size,6);
  assert.deepEqual([...new Set(feed.items.map(item=>item.kind))].sort(),kinds);
}

test('daily recommendations change at Shanghai midnight and remain stable within a day',()=>{
  const before=CloudInspiration.build({}, {now:'2026-12-12T15:59:59.999Z'});
  const after=CloudInspiration.build({}, {now:'2026-12-12T16:00:00.000Z'});
  assert.equal(before.day_key,'2026-12-12');assert.equal(after.day_key,'2026-12-13');
  assert.notDeepEqual(ids(before),ids(after));
  assert.deepEqual(CloudInspiration.build({}, {now:'2026-12-12T01:01:00Z'}),before);
  assert.equal(after.updated_at,'2026-12-12T16:00:00.000Z');
  balanced(before);balanced(after);
});

test('change group draws genuinely different ideas from a balanced catalog of at least 24',()=>{
  assert.ok(CloudInspiration.catalog.length>=24);
  const seen=new Set();let previous;
  for(let cursor=0;cursor<24;cursor++){
    const feed=CloudInspiration.build({}, {now,cursor});balanced(feed);
    if(previous)assert.notDeepEqual(ids(feed),ids(previous));
    for(const item of feed.items){seen.add(item.id);assert.ok(item.message.length>60);assert.ok(item.image_url.startsWith('/creative/'));assert.equal(item.cover_kind,'image');}
    assert.equal(feed.rotation,cursor);previous=feed;
  }
  assert.ok(seen.size>=24,`only ${seen.size} distinct recommendations reached`);
});

test('saved topics and a new angle on real recent work appear without repeating an existing title',()=>{
  const complete=project('project_saved',{name:CloudInspiration.catalog[0].title,script:{title:CloudInspiration.catalog[0].title,body:'之前已经讲过支出安排。'},status:'completed',topic_id:'topic_used'});
  const input={projects:[complete,project('project_hidden',{deleted_at:now})],topics:[
    {id:'topic_model',title:'供应商到了，谁来签收？',format:'情景剧',angle:'收货现场两个人各等对方签字，交接记录揭示责任未说明。',status:'idea',created_at:now,_generation:{model:'private-model',api_key:'never-return'}},
    {id:'topic_used',title:'已经选进作品的选题',format:'口播',status:'selected'},
    {id:'topic_duplicate',title:complete.name,status:'idea'},
    {id:'topic_archive',title:'已归档提案',status:'archived'},
    {id:'topic_e2e_check',title:'自动化测试题',status:'idea'}
  ]};
  const feed=CloudInspiration.build(input,{now});balanced(feed);
  assert.ok(feed.items.some(item=>item.source==='topic'&&item.title==='供应商到了，谁来签收？'));
  assert.ok(feed.items.some(item=>item.source==='recent'&&item.message.includes(complete.name)&&item.message.includes('不重复原稿')));
  assert.ok(feed.items.every(item=>![complete.name,'已经选进作品的选题','已归档提案','自动化测试题'].includes(item.title)));
  assert.equal(feed.has_personalized,true);
  assert.doesNotMatch(JSON.stringify(feed),/private-model|never-return|api_key|_generation/);
});

test('even an owner who has used every catalog title gets six distinct new suggestions',()=>{
  const input={projects:CloudInspiration.catalog.map((item,index)=>({id:`project_${index}`,name:item.title,status:'completed',script:{title:item.title,body:''}}))};
  const feed=CloudInspiration.build(input,{now});balanced(feed);
  const completed=new Set(CloudInspiration.catalog.map(item=>item.title));
  assert.ok(feed.items.every(item=>!completed.has(item.title)));
});

test('recent uploaded and generated image covers refresh the feed without remote or deleted media',()=>{
  const input={projects:[project('project_live',{scenes:[{reference_asset_ids:['asset_shared','asset_portrait']}]}),project('project_removed',{deleted_at:now,scenes:[{reference_asset_ids:['asset_deleted_only','asset_shared']}]}),project('project_e2e',{name:'自动化测试作品'})],actors:[{id:'actor_host',portrait_asset_id:'asset_portrait'}],assets:[
    image('asset_old'),
    image('asset_new',{created_at:now,_object_key:'secret-object-key',api_key:'do-not-expose'}),
    image('asset_generated',{origin:'ai-image',project_id:'project_live',url:'/media/outputs/render_123/cover.webp',created_at:'2026-12-12T04:00:00Z'}),
    image('asset_remote',{url:'https://tracker.invalid/cover.webp',created_at:now}),
    image('asset_protocol',{url:'//tracker.invalid/cover.webp',created_at:now}),
    image('asset_signed',{url:'/media/uploads/a.webp?token=private',created_at:now}),
    image('asset_encoded',{url:'/media/uploads/%2e%2e/cover.webp',created_at:now}),
    image('asset_traversal',{url:'/media/uploads/../cover.webp',created_at:now}),
    image('asset_double_slash',{url:'/media/uploads//cover.webp',created_at:now}),
    image('asset_svg',{mime:'image/svg+xml',url:'/media/uploads/a.svg',created_at:now}),
    image('asset_seed',{origin:'seed',url:'/media/seed/portrait.webp',created_at:now}),
    image('asset_portrait',{created_at:now}),
    image('asset_actor',{actor_id:'actor_host',created_at:now}),
    image('asset_deleted_only',{created_at:now}),
    image('asset_removed_output',{origin:'ai-image',project_id:'project_removed',created_at:now}),
    image('asset_foreign',{origin:'ai-image',project_id:'other-tenant-project',created_at:now}),
    image('asset_orphan',{origin:'ai-image',created_at:now}),
    image('asset_fixture_01',{created_at:now}),
    image('asset_fixture_project',{project_id:'project_e2e',created_at:now}),
    image('asset_pixel',{width:1,height:1,created_at:now}),
    image('asset_audio',{kind:'audio',mime:'audio/mpeg',created_at:now}),
    image('asset_shared',{created_at:'2026-12-11T05:00:00Z'})
  ]};
  const permitted=new Set(['/media/uploads/asset_new.webp','/media/uploads/asset_old.webp','/media/outputs/render_123/cover.webp','/media/uploads/asset_shared.webp']);
  const seen=new Set();
  for(let cursor=0;cursor<8;cursor++){
    const feed=CloudInspiration.build(input,{now,cursor});balanced(feed);
    assert.ok(feed.items.some(item=>item.image_url==='/media/uploads/asset_new.webp'),'newest upload is visible immediately');
    for(const item of feed.items)if(item.image_url.startsWith('/media/')){assert.ok(permitted.has(item.image_url),item.image_url);seen.add(item.image_url);assert.ok(item.cover_label);}
    assert.doesNotMatch(JSON.stringify(feed),/secret-object-key|do-not-expose|other-tenant|tracker\.invalid/);
  }
  assert.deepEqual([...seen].sort(),[...permitted].sort());
  const initial=CloudInspiration.build({assets:[image('asset_old')]},{now});
  const refreshed=CloudInspiration.build({assets:[image('asset_old'),image('asset_new',{created_at:now})]},{now});
  assert.notDeepEqual(initial.items.map(item=>item.image_url),refreshed.items.map(item=>item.image_url));
});

test('API recommendation GET is read-only on a completely empty database and makes no provider call',async()=>{
  const f=await fixture();const originalFetch=globalThis.fetch;let calls=0;
  globalThis.fetch=async()=>{calls++;throw new Error('No outbound requests allowed');};
  try{
    const before=await f.env.DB.prepare('SELECT * FROM records ORDER BY collection,id').all();
    for(const cursor of [0,1]){const response=await request(f.env,`/api/inspiration?cursor=${cursor}`);assert.equal(response.status,200);balanced(await response.json());}
    const after=await f.env.DB.prepare('SELECT * FROM records ORDER BY collection,id').all();
    assert.deepEqual(after,before);assert.equal(calls,0);
    assert.equal((await f.env.DB.prepare('SELECT * FROM metadata').all()).results.length,0,'GET must not seed projects or appearance migrations');
  }finally{globalThis.fetch=originalFetch;await f.close();}
});

test('live API returns new registered covers and preserves projects/jobs byte for byte',async()=>{
  const f=await fixture();try{
    await CloudDB.put(f.env,'projects',project('project_live'));
    await CloudDB.put(f.env,'jobs',{id:'job_existing',project_id:'project_live',status:'completed',result:{message:'保持原结果'}});
    await CloudDB.put(f.env,'assets',image('asset_new'));
    const before=await f.env.DB.prepare('SELECT * FROM records ORDER BY collection,id').all();
    const response=await request(f.env,'/api/inspiration');assert.equal(response.status,200);
    const feed=await response.json();assert.ok(feed.items.some(item=>item.image_url==='/media/uploads/asset_new.webp'));
    assert.deepEqual(await f.env.DB.prepare('SELECT * FROM records ORDER BY collection,id').all(),before);
    assert.equal(response.headers.get('Cache-Control'),'no-store');
  }finally{await f.close();}
});

test('invalid cursors fail clearly and failed optional reads fall back to safe curated images',async()=>{
  const f=await fixture();try{
    for(const value of ['-1','1.5','nope','1e9','9007199254740992','']){const response=await request(f.env,'/api/inspiration?cursor='+encodeURIComponent(value));assert.equal(response.status,400,value);}
    const fallback=await CloudInspiration.feed({DB:{prepare(){throw new Error('storage unavailable');}}},{now});balanced(fallback);
    assert.equal(fallback.has_personalized,false);assert.ok(fallback.items.every(item=>item.image_url.startsWith('/creative/')));
    balanced(CloudInspiration.build({projects:[null,false],topics:null,assets:'invalid'},{now}));
  }finally{await f.close();}
});

test('bootstrap with every project deleted leaves the homepage empty without creating work',async()=>{
  const f=await fixture(true);try{
    for(const value of await CloudDB.list(f.env,'projects'))await CloudDB.put(f.env,'projects',{...value,deleted_at:now});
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
