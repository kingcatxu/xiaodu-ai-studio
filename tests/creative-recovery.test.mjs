import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';

const options={user_message:'帮我写一条创业避坑的口播',mode:'ai'};
const reply=(intent,operations=[],next_action=null)=>({assistant_note:'从具体场景切入。',body:'准备整理。',intent,operations,next_action});
const invented={type:'scene',id:'scene_1',values:{text:'不应该写入的台词'}};
const requestTypes=request=>request.output_schema.properties.operations.items.oneOf.map(item=>item.properties.type.enum[0]);
const actionShapes=request=>Object.fromEntries(request.output_schema.properties.next_action.anyOf.filter(x=>x.type==='object').map(x=>[x.properties.type.enum[0],x.properties.options]));

function revisionFixture(selected){
  const project=CloudDB.createProject();
  project.format='短剧';
  Object.assign(project.settings,{creator_mode:'simple',story_workflow_version:2,brand_ai_label:false});
  project.script={title:'原稿',body:'阿哲：这十万呢？\n小都：先看退款。\n阿哲：只退了六万。'};
  project.scenes=Array.from({length:16},(_,i)=>({id:'old_'+i,actor_id:i%2?'xiaodu':'founderZhe',text:'原镜头'+i,duration:6}));
  project.clips=[{id:'vid1',scene_id:'old_0',track:'video',duration:6}];
  const opts={user_message:'再优化，改造，要让客户观众看的明白我们到底在讲啥。要有夸张和冲突。',...(selected?{target:{type:'script',project_revision:project.revision}}:{})};
  const operations=Array.from({length:selected?16:18},(_,i)=>({type:'scene',id:project.scenes[i%16].id,values:{text:'错误的同步写入',duration:10,intensity:4}}));
  if(!selected)operations.push({type:'voice',actor_id:'founderZhe',preset:'current'},{type:'voice',actor_id:'xiaodu',preset:'vivi2'},
    {type:'settings',values:{narrative_style:'satire'}},{type:'reorder',scene_ids:project.scenes.map(s=>s.id).reverse()});
  const raw={...reply('script',operations,{type:'script',options:{revision_note:'保留人物，讲清楚差异。'}}),
    body:'《找回差额》\n阿哲：我委托子都查的那十万呢？\n小都：退款只找到六万。\n阿哲：那四万谁拿走的？\n小都：您当时选的货款扣费。'};
  return {project,opts,raw};
}

test('a whole-story rewrite does not paste new dialogue, duplicate IDs or timing over an old timeline',()=>{
  for(const selected of [true,false]){
    const {project,opts,raw}=revisionFixture(selected);
    const before=structuredClone(project),request=CloudCreative.request(project,opts);
    assert.deepEqual(request.capabilities.operations,[]);
    assert.equal(request.output_schema.properties.operations.maxItems,0);
    assert.deepEqual(Object.keys(actionShapes(request)),['script']);
    assert.deepEqual(request.current_work.clips,[]);
    assert.ok(request.current_work.scenes.every(x=>!('duration' in x||'id' in x)));
    const snapshot=CloudCreative.responseSnapshot(raw,project,opts);
    assert.deepEqual(snapshot.operations,[]);
    assert.deepEqual(CloudCreative.responseSnapshot(snapshot,project,opts),snapshot);
    const result=CloudCreative.apply(project,snapshot,opts);
    assert.equal(result.reply,raw.body);
    assert.deepEqual(result.next_action,raw.next_action);
    assert.equal(result.project_patch,undefined);
    assert.deepEqual(project,before);
  }
});

test('local edits cannot be upgraded to an entire rewrite or used to misdirect paid media',()=>{
  const {project,opts,raw}=revisionFixture(false);
  for(const other of [{target:{type:'scene',id:'old_0'}},{quotes:[{}]},{user_message:'只改第二镜'},{user_message:'优化剧本，台词保持不变'},{user_message:'重写剧本，生成视频'}]){
    assert.ok(CloudCreative.responseSnapshot(raw,project,{...opts,...other}).operations.length);
  }
  for(const obj of [{body:'准备重写。'},{intent:'edit'},{next_action:{type:'video',options:{scene_ids:['old_0']}}}]){
    assert.ok(CloudCreative.responseSnapshot({...raw,...obj},project,opts).operations.length);
  }
  const edit=duration=>CloudCreative.responseSnapshot(reply('edit',[{type:'scene',id:'old_0',values:{action:'把合同放下',duration}}]),project,{user_message:'改动作'});
  assert.deepEqual(edit(6).operations[0].values,{action:'把合同放下'});
  assert.throws(()=>CloudCreative.apply(project,edit(9),{user_message:'改动作'}),/剪辑时长/);
  assert.throws(()=>CloudCreative.apply(project,raw,opts),/改写整集/);
});

test('a one-shot gesture update replaces its old beat but retains custom art direction',()=>{
  const {project}=revisionFixture(false);
  const beat={line:1,role:'hook',change:'暂缓付款',action:'拿起红章'};
  project.script.story_design={beats:[beat]};
  const direction={line:1,actor_id:'founderZhe',action:beat.action,story_beat:beat};
  Object.assign(project.scenes[0],{direction,prompt:'保留木质柜台'});
  project.script.scene_directions=[direction];
  const opts={user_message:'改成把章放回去',target:{type:'scene',id:'old_0'}};
  const {project_patch:patch}=CloudCreative.apply(project,reply('edit',[{type:'scene',id:'old_0',values:{action:'把红章放回抽屉'}}]),opts);
  assert.equal(patch.script.story_design.beats[0].action,'把红章放回抽屉');
  assert.equal(patch.scenes[0].direction.story_beat.action,'把红章放回抽屉');
  assert.equal(patch.script.story_design.beats[0].change,beat.change);
  assert.equal(beat.action,'拿起红章');
  assert.equal(patch.scenes[0].prompt.match(/把红章放回抽屉/g).length,1);
  assert.match(patch.scenes[0].prompt,/保留木质柜台/);
});

test('retry on a legacy blocked draft only restores its text, never a chain, never a paid generation',async t=>{
  const {env}=await fixture(t);
  const {project,opts,raw}=revisionFixture(false);
  const p=await CloudDB.put(env,'projects',project);
  const job=await CloudDB.put(env,'jobs',{id:CloudDB.uid('job'),kind:'creative',project_id:p.id,project_revision:p.revision,options:opts,
    status:'failed',progress:0,step_index:0,steps:[{kind:'creative',status:'failed'}],creative_requires_revision:true,
    _draft:structuredClone(p),_creative_response:raw});
  const call=async action=>{
    const request=new Request('https://studio.example/api/jobs/'+job.id+action,action?{method:'POST',body:'{}'}:{});
    return (await CloudJobs.handle(request,env,{})).json();
  };
  assert.equal((await call('')).saved_rewrite_available,true);
  assert.equal((await call('/retry')).status,'queued');
  const done=await call('/advance');
  assert.equal(done.status,'completed',done.error);
  assert.equal(done.result.reply,raw.body);
  assert.equal(done.has_original_drama,true);
  assert.equal(done.result.next_action,null);
  assert.equal(done.result.project_patch,undefined);
  assert.deepEqual(await CloudDB.get(env,'projects',p.id),p);
  assert.equal(globalThis.fetch.mock.callCount(),0);
});

test('new projects never advertise missing scene or clip IDs and constrain each action separately',()=>{
  const project=CloudDB.createProject(),request=CloudCreative.request(project,options);
  const types=requestTypes(request),actions=actionShapes(request);
  assert.deepEqual(types,request.capabilities.operations.map(item=>item.type));
  for(const missing of ['scene','clip','reorder'])assert.ok(!types.includes(missing));
  assert.ok(!actions.video);
  assert.deepEqual(Object.keys(actions.script.properties),['revision_note']);
  assert.deepEqual(Object.keys(actions.topics.properties),['angle','count']);
  assert.deepEqual(Object.keys(actions.export.properties),[]);
  for(const shape of Object.values(actions))assert.equal(shape.additionalProperties,false);

  project.scenes=[{id:'current'},{id:'second'}];
  project.clips=[{id:'other-clip',scene_id:'second'}];
  const scoped=CloudCreative.request(project,{...options,target:{type:'scene',id:'current'}});
  assert.deepEqual(requestTypes(scoped),['scene']);
  assert.deepEqual(actionShapes(scoped).video.properties.scene_ids.items.enum,['current']);
  assert.deepEqual(scoped.current_work.clips,[]);
});

test('recover extra model parameters only at the text response boundary',()=>{
  const project=CloudDB.createProject();
  const raw=reply('script',[],{type:'script',options:{revision_note:'保留开头',model:'other',duration:30}});
  assert.throws(()=>CloudCreative.apply(project,raw,options),/后续动作参数/);
  const result=CloudCreative.apply(project,CloudCreative.responseSnapshot(raw,project,options),options);
  assert.deepEqual(result.next_action,{type:'script',options:{revision_note:'保留开头'}});
  assert.equal(raw.next_action.options.model,'other');
  const topics=reply('topics',[],{type:'topics',options:{count:200,prompt:'错误选题'}});
  const topicResult=CloudCreative.apply(project,CloudCreative.responseSnapshot(topics,project,options),options);
  assert.deepEqual(topicResult.next_action,{type:'topics',options:{angle:options.user_message,count:3}});
});

test('never guess a scene by position, rewrite an existing project, or broaden a media request',()=>{
  const project=CloudDB.createProject();
  project.scenes=[{id:'stable-id',text:'当前台词'}];
  const before=structuredClone(project);
  const raw=reply('script',[invented],{type:'script',options:{extra:'ignored'}});
  assert.throws(()=>CloudCreative.apply(project,CloudCreative.responseSnapshot(raw,project,options),options),/未匹配到当前稿的镜头/);
  for(const malformed of [{scene_id:'stable-id'},{scene_ids:null},{scene_ids:''},{scene_ids:['scene_1']}]){
    const media=reply('video',[],{type:'video',options:malformed});
    assert.throws(()=>CloudCreative.apply(project,CloudCreative.responseSnapshot(media,project),{user_message:'请生成视频'}),/后续动作参数|镜头范围/);
  }
  assert.deepEqual(project,before);
});

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-creative-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);
  const project=await CloudDB.put(env,'projects',CloudDB.createProject());
  t.mock.method(globalThis,'fetch',async()=>{throw new Error('Unexpected paid request');});
  return {env,project};
}

test('new requests recover during the first advance, and bootstrap exposes the same public state',async t=>{
  const {env,project}=await fixture(t);
  const api=async (path,data,method='POST')=>{
    const request=new Request('https://studio.example/api/'+path,{method,body:JSON.stringify(data)});
    return (await CloudAPI.handle(request,env,{})).json();
  };
  await api('settings',{llm:{api_key:'test-only-fixture',model:'test-model'}},'PATCH');
  t.mock.method(CloudProviders,'chatJSON',async()=>({
    data:reply('topics',[invented],{type:'topics',options:{prompt:'模型附加信息',count:10}})
  }));
  const job=await api('jobs',{kind:'creative',project_id:project.id,options:{user_message:'帮我想选题'}});
  const result=await api('jobs/'+job.id+'/advance',{});
  assert.equal(result.status,'completed',result.error);
  assert.deepEqual(result.result.next_action,{type:'topics',options:{angle:'帮我想选题',count:3}});
  const bootstrap=await api('bootstrap?project_id='+project.id,undefined,'GET');
  const reloaded=bootstrap.jobs.find(item=>item.id===job.id);
  assert.equal(reloaded.text_response_saved,true);
  assert.ok(!reloaded._creative_response);
  assert.equal(CloudProviders.chatJSON.mock.callCount(),1);
  assert.equal(globalThis.fetch.mock.callCount(),0);
});

async function cachedJob(t,raw){
  const {env,project}=await fixture(t);
  const job=await CloudDB.put(env,'jobs',{
    id:CloudDB.uid('job'),kind:'creative',project_id:project.id,project_revision:project.revision,options,
    status:'failed',progress:0,step_index:0,steps:[{kind:'creative',status:'failed'}],
    _draft:structuredClone(project),_creative_response:raw
  });
  const post=async action=>{
    const request=new Request('https://studio.example/api/jobs/'+job.id+'/'+action,{method:'POST',body:'{}'});
    return (await CloudJobs.handle(request,env,{})).json();
  };
  return {env,project,post};
}

test('retry repairs a legacy cached script plan containing both bad options and phantom shots, without paying twice',async t=>{
  const raw=reply('script',[invented],{type:'script',options:{prompt:'bad',revision_note:'改 scene_1'}});
  const {post}=await cachedJob(t,raw);
  assert.equal((await post('retry')).status,'queued');
  const done=await post('advance');
  assert.equal(done.status,'completed',done.error);
  assert.deepEqual(done.result.next_action,{type:'script',options:{revision_note:options.user_message}});
  assert.ok(!done.result.project_patch?.scenes);
  assert.ok(!done._creative_response);
  assert.equal(globalThis.fetch.mock.callCount(),0);
});

test('an invalid targeted edit is actionable and cannot replay the identical failure forever',async t=>{
  const {env,project,post}=await cachedJob(t,reply('edit',[invented]));
  env.XIAODU_STANDALONE=true;
  const log=t.mock.method(console,'warn',()=>{});
  await post('retry');
  const failed=await post('advance');
  assert.equal(failed.status,'failed');
  assert.match(failed.error,/先生成文案和分镜/);
  assert.equal(failed.creative_requires_revision,true);
  assert.deepEqual(log.mock.calls.map(call=>JSON.parse(call.arguments[0])),[
    {event:'creative_failed',reason:'invalid_scene',saved_reply:true,requires_revision:true}
  ]);
  await assert.rejects(post('retry'),error=>error.status===409);
  assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
  assert.equal(globalThis.fetch.mock.callCount(),0);
});
