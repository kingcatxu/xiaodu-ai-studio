import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudWorkflow} from '../worker/workflow.js';

const origin='https://studio.example';
async function workspace(t,id='root'){
  const directory=await mkdtemp(join(tmpdir(),'xd-copy-'));
  const env=await createLocalEnv({directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id,company:'公司'+id,role:id==='root'?'admin':'user'};
  await CloudDB.ensureSeed(env);
  async function call(path,payload,method='POST',headers={}){
    const result=await CloudAPI.handle(new Request(origin+'/api/projects'+path,{
      method,headers:{origin,'content-type':'application/json',...headers},
      body:payload===undefined?undefined:JSON.stringify(payload)
    }),env,{waitUntil(){assert.fail('Copying should not schedule work');}});
    assert.ok(result?.ok);
    if(path.endsWith('/fork'))assert.equal(result.status,201);
    return result.json();
  }
  const fork=(p,options={},headers)=>call('/'+p.id+'/fork',{expected_revision:p.revision,request_id:'copy_1',...options},'POST',headers);
  return {env,call,fork};
}

test('a saved project copy carries media, camera work and editable takes but starts with fresh approvals and history',async t=>{
  const {env,call,fork}=await workspace(t);
  const movie=await CloudDB.put(env,'assets',{id:'local_movie',kind:'video',duration:7,url:'/media/outputs/test/clip.mp4'});
  const scene={id:'s1',actor_id:'xiaodu',text:'先看这张小票。',duration:3,planned_duration:3,
    direction:{camera:'近景',action:'用手指点一下票上的日期。',visible_actor_ids:['xiaodu','owner']},
    asset_id:movie.id,video_asset_id:movie.id,generated_video:true,active_take_id:'cut1'};
  const clip={id:'c1',track:'video',duration:3,start:0,scene_id:scene.id,asset_id:movie.id,trim_start:2,enabled:true};
  const created=await call('',{name:'拍摄底稿',format:'短剧',width:1920,height:1080,
    script:{title:'小票上的日期',body:'小都：先看这张小票。',mode:'manual'},scenes:[scene],clips:[clip],
    settings:{creator_mode:'simple',casting_mode:'manual',cast_actor_ids:['xiaodu','owner'],narrative_style:'suspense'}});
  const original=await CloudDB.get(env,'projects',created.id);
  original.review_status='approved';
  original.workflow={approvals:{script:{status:'approved',fingerprint:await CloudWorkflow.fingerprint(original,'script')}}};
  original.scenes[0].takes=[{id:'cut1',asset_id:movie.id,duration:3,slice_start:2,job_id:'old_job',provider_task_id:'private_task',
    source_signature:CloudWorkflow.mediaSignature(original.scenes[0],original)}];
  original.script.generation={model:'plain',request_id:'private_generation',credentials:{token:'private_token'}};
  original.settings.extra={api_key:'private_key',_lease:'private_lease',nested:[{password:'private_pw'}]};
  await CloudDB.put(env,'projects',original);
  for(const key of ['publications','reviews','jobs','versions','production_reviews']){
    await CloudDB.put(env,key,{id:key+'_old',project_id:original.id,status:'completed'});
  }
  await call('/'+original.id+'/conversation',{title:'置顶的旧对话',pinned:true,expected_version:0},'PATCH');
  const initial=await CloudDB.get(env,'projects',original.id);
  const copy=await fork(original);
  assert.notEqual(copy.id,original.id);
  assert.equal(copy.name,'拍摄底稿 · 副本');
  assert.equal(copy.revision,1);
  assert.equal(copy.script.title,original.script.title);
  assert.deepEqual([copy.width,copy.height],[1920,1080]);
  assert.deepEqual(copy.settings.actor_visual_snapshots,original.settings.actor_visual_snapshots);
  assert.deepEqual(copy.clips,[clip]);
  assert.deepEqual(copy.scenes[0].direction,scene.direction);
  assert.equal(copy.scenes[0].takes[0].slice_start,2);
  assert.equal(copy.pinned_at,null);
  assert.equal(copy.conversation_title,null);
  assert.equal(copy.review_status,'pending');
  assert.equal(copy.workflow.stages.script.status,'pending');
  assert.deepEqual(copy.workflow.approvals,{});
  assert.equal(copy._fork,undefined);
  const storedCopy=await CloudDB.get(env,'projects',copy.id);
  assert.doesNotMatch(JSON.stringify(storedCopy),/private_|old_job/);
  assert.equal(storedCopy.workflow,undefined);
  for(const key of ['publications','reviews','jobs','versions','production_reviews','conversation_metadata']){
    assert.ok((await CloudDB.list(env,key)).every(row=>row.project_id!==copy.id));
  }
  const retaken=await call('/'+copy.id+'/takes',{expected_revision:1,scene_id:'s1',take_id:'cut1'});
  assert.equal(retaken.scenes[0].media_stale,false);
  const changed=await call('/'+copy.id,{
    expected_revision:retaken.revision,
    scenes:[{...retaken.scenes[0],text:'再看看这个日期。'}],
    script:{...retaken.script,body:'小都：再看看这个日期。'}
  },'PATCH');
  assert.equal(changed.revision,retaken.revision+1);
  assert.equal(changed.scenes[0].media_stale,true);
  assert.deepEqual(await CloudDB.get(env,'projects',original.id),initial);
  assert.equal((await fork(original)).script.body,changed.script.body);
});

test('idempotent concurrent forks cannot replace an edited or deleted copy',async t=>{
  const {env,call,fork}=await workspace(t);
  const p=await call('',{name:'给客户看',format:'口播'});
  const options={name:' 新的开头 '};
  const copies=await Promise.all(Array.from({length:6},()=>fork(p,options)));
  assert.equal(new Set(copies.map(c=>c.id)).size,1);
  const c=copies[0];
  assert.equal(c.name,'新的开头');
  assert.equal((await CloudDB.list(env,'projects')).length,2);
  await assert.rejects(fork(p,{name:'不一样的名字'}),{status:409});
  await assert.rejects(fork(p,{...options,expected_revision:2}),{status:409});
  const changed=await call('/'+p.id,{expected_revision:p.revision,name:'原片新标题'},'PATCH');
  assert.equal((await fork(p,options)).id,c.id);
  await assert.rejects(fork(p,{request_id:'another'}),{status:409});
  await call('/'+c.id,{expected_revision:c.revision},'DELETE');
  await assert.rejects(fork(p,options),{status:410});
  const again=await fork(changed,{request_id:'another'});
  assert.notEqual(again.id,c.id);
  assert.equal(again.name,'原片新标题 · 副本');
  assert.equal(again.revision,1);
});

test('independent company databases cannot copy one another’s work, credentials or actor selection',async t=>{
  const a=await workspace(t,'a'),b=await workspace(t,'b');
  const actor=await CloudDB.get(a.env,'actors','owner');
  await CloudDB.put(a.env,'actors',{...actor,id:'actor_amy',name:'阿梅'});
  const p=await a.call('',{name:'花店开业',format:'口播',settings:{presenter_actor_id:'actor_amy'}});
  await assert.rejects(b.fork(p),{status:404});
  assert.equal((await CloudDB.list(b.env,'projects')).length,0);
  await assert.rejects(a.fork(p,{}, {origin:'https://other.invalid'}),{status:403});
  await assert.rejects(a.call('/'+p.id+'/fork',{request_id:'k'}),{status:428});
  for(const options of [{name:' '},{request_id:'../bad'},{expected_revision:'1'},{settings:{}},{source_project_id:'outside'},{clips:[]}]){
    await assert.rejects(a.fork(p,options),{status:400});
  }
  const copy=await a.fork(p);
  assert.equal(copy.settings.presenter_actor_id,'actor_amy');
  assert.equal(copy.settings.brand_profile_version,'company-v1');
  assert.equal(copy.settings.brand_mark,false);
  await assert.rejects(b.call('/'+copy.id,undefined,'GET'),{status:404});
  await a.call('/'+p.id,{expected_revision:p.revision},'DELETE');
  await assert.rejects(a.fork(p,{request_id:'new'}),{status:410});
  assert.equal((await a.call('/'+copy.id,undefined,'GET')).name,copy.name);
});

test('forking a later episode keeps the current story notes but no live link to its predecessor',async t=>{
  const {env,call,fork}=await workspace(t);
  const p=await call('',{name:'第二集',format:'短剧'});
  const source=await CloudDB.get(env,'projects',p.id);
  source.settings.series={id:'risk',episode:2,parent_id:'previous',facts:'店主收到账单',threads:'明天退款'};
  source.settings.series_version=5;
  await CloudDB.put(env,'projects',source);
  const copy=await fork(source);
  assert.deepEqual(copy.settings.series,{id:'risk',episode:1,parent_id:null,facts:'店主收到账单',threads:'明天退款'});
  assert.equal(copy.settings.series_version,undefined);
  assert.deepEqual(copy.series_memory,[]);
});

test('named versions are revision-checked and still accept older clients without a revision',async t=>{
  const {call}=await workspace(t,'a');
  const p=await call('',{name:'换种讲法',format:'口播'});
  const path='/'+p.id+'/versions';
  const first=await call(path,{label:'原稿',expected_revision:p.revision});
  assert.equal(first.snapshot.name,'换种讲法');
  const latest=await call('/'+p.id,{name:'第二稿',expected_revision:p.revision},'PATCH');
  await assert.rejects(call(path,{label:'打磨前',expected_revision:p.revision}),{status:409});
  await assert.rejects(call(path,{label:'打磨前',expected_revision:String(latest.revision)}),{status:400});
  const saved=await call(path,{label:'已打磨'});
  assert.equal(saved.snapshot.name,'第二稿');
  assert.equal(saved.project_revision,latest.revision);
  assert.ok(!(await call(path,undefined,'GET')).some(v=>v.label==='打磨前'));
});

test('changes between source read and insert cancel the copy and the named version',async t=>{
  const {env,call,fork}=await workspace(t,'b');
  const p=await call('',{name:'正在写',format:'口播'});
  const db=env.DB;
  let edits=0;
  env.DB={...db,prepare(query){
    if(!query.includes('SELECT ?,?,?,?,? WHERE EXISTS'))return db.prepare(query);
    return {bind(...args){return {async run(){
      const draft=await CloudDB.get(env,'projects',p.id);
      // A metadata-only change can preserve the creative revision.
      draft.settings.theme=edits++?'light':'creator';
      await CloudDB.put(env,'projects',draft);
      return db.prepare(query).bind(...args).run();
    }}}};
  }};
  await assert.rejects(fork(p),{status:409});
  await assert.rejects(call('/'+p.id+'/versions',{label:'另存',expected_revision:p.revision}),{status:409});
  assert.equal(edits,2);
  assert.equal((await CloudDB.list(env,'projects')).length,1);
  assert.equal((await CloudDB.list(env,'versions')).length,0);
});
