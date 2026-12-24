import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudWorkspaceWriting} from '../worker/workspace-writing.js';
import {buildTopicRequest,validateTopicBatch} from '../worker/topic-planning.js';

const profile={about:'本店经营鲜切花和花束',audience:'喜欢养花的朋友',style:'像朋友一样聊天'};
const company='阿南鲜花';
const legacy=/子都|小都|外部财税|委托方老板|代理记账|never-send/;

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'workspace-writing-'));
  const env=await createLocalEnv({directory,memory:true});
  env.XIAODU_USER={id:'never-send-id',username:'never-send-name',role:'user',company};
  const requests=[],original=CloudProviders.chatJSON;
  t.after(async()=>{
    CloudProviders.chatJSON=original;
    env.DB.close();
    await rm(directory,{recursive:true,force:true});
  });
  let response;
  CloudProviders.chatJSON=async(config,system,payload)=>{
    requests.push({system,payload});
    return {data:structuredClone(response),model:'local-test-model'};
  };
  async function call(path,data={},method='POST'){
    const res=await CloudAPI.handle(new Request('https://studio.example'+path,{method,
      headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{});
    const result=await res.json();
    assert.ok(res.ok,result.detail);
    return result;
  }
  await CloudDB.ensureSeed(env);
  await call('/api/settings',{llm:{api_key:'local-test-key',model:'local-test-model'}},'PATCH');
  const actor={...await CloudDB.get(env,'actors','owner'),id:'actor_florist',name:'阿锦',role:'花艺师',company_actor:true};
  await CloudDB.put(env,'actors',actor);
  await call('/api/space-profile',{...profile,presenter_actor_id:actor.id},'PATCH');
  const project=(format,settings={})=>call('/api/projects',{name:'月季怎么又蔫了',format,
    settings:{creator_mode:'simple',content_type:'business_story',planned_duration:30,
      production_brief:'讲一讲收到月季应该怎么养。',presenter_actor_id:actor.id,...settings}});
  async function run(project,kind,data,options={}){
    response=data;
    let job=await call('/api/jobs',{kind,project_id:project.id,options});
    for(let n=0;n<25&&['queued','running'].includes(job.status);n++)job=await call('/api/jobs/'+job.id+'/advance');
    return job;
  }
  async function complete(...args){
    const job=await run(...args);
    assert.equal(job.status,'completed',job.error);
    return CloudDB.get(env,'projects',args[0].id);
  }
  return {env,project,actor,requests,run,complete,inspire:(data,input={})=>{response=data;return call('/api/inspiration',input);}};
}

function checkRequests(requests){
  assert.ok(requests.length);
  for(const {system,payload} of requests){
    assert.deepEqual(payload.workspace,{company,profile});
    assert.match(system,/大白话/);
    assert.doesNotMatch(JSON.stringify({system,payload}),legacy);
  }
}

function script(ids,lines){
  const cast=[...new Set(ids)];
  return {title:'月季怎么又蔫了',hook:'',body:lines.map((line,i)=>ids[i]+'：'+line).join('\n'),cta:'',source_ids:[],notes:'',
    casting:cast.map(actor_id=>({actor_id,reason:'讲养花的窍门'})),
    scene_directions:ids.map((actor_id,i)=>({line:i+1,actor_id,visible_actor_ids:cast,
      setting:'花房',action:'轻轻抬起花枝',camera:'近景',scene_cut:false}))};
}

test('only a signed-in company account uses company writing defaults',()=>{
  assert.equal(CloudWorkspaceWriting.current({}),null);
  assert.equal(CloudWorkspaceWriting.current({XIAODU_USER:{role:'admin',company,profile}}),null);
  assert.deepEqual(CloudWorkspaceWriting.current({XIAODU_USER:{role:'user',company,profile:{style:'',secret:'never-send'}}}),{company});
  const legacyRequest=buildTopicRequest({},{creator_mode:'simple',format:'口播'});
  assert.match(JSON.stringify(legacyRequest),/小都/);
});

test('inspiration, topics and discussion use the company brief and current cast',async t=>{
  const {env,actor,project,requests,inspire,complete}=await fixture(t);
  const ideas={items:Array.from({length:6},(_,i)=>({kind:'短剧',title:'月季花的故事'+(i+1),
    note:'换水的时候看见一片烂叶子。',message:'拍一场老周和阿锦的戏，要让大家都听明白。'}))};
  const result=await inspire(ideas);
  assert.equal(result.items.length,6);
  assert.doesNotMatch(JSON.stringify(result),legacy);
  assert.ok(requests[0].payload.actors.some(a=>a.id===actor.id));
  const p=await project('口播');
  const topic={title:'月季怎么又蔫了',angle:'看一眼花瓶，水都臭了。',format:'口播',cast_hint:['小都'],
    source_ids:[],category:'operations',conflict:'叶子泡在水里',story_structure:'reversal',hook_type:'dialogue'};
  await complete(p,'topics',{topics:[topic]},{count:1});
  const [saved]=await CloudDB.list(env,'topics');
  assert.deepEqual(saved.cast_hint,[actor.name]);
  assert.equal(saved.audience,profile.audience);
  assert.deepEqual(requests.at(-1).payload.actors.map(a=>a.id),[actor.id]);
  await complete(p,'discussion',{body:'开场就给观众看那片烂叶子。'},{user_message:'第一镜怎么拍？'});
  checkRequests(requests);
  assert.throws(()=>validateTopicBatch([{...topic,source_ids:['not-in-this-space']}],
    {workspace:{company},actors:[actor],knowledge:[]},{count:1}),/不存在的知识/);
});

test('a custom presenter carries through company introduction and storyboard',async t=>{
  const {actor,project,requests,complete}=await fixture(t);
  const p=await project('口播',{content_type:'brand_intro'});
  const draft=script([actor.id,actor.id,actor.id],[
    '你看，这朵月季，刚插进瓶子就蔫了。水里还有几片叶子，先捞出来。',
    '花瓶冲一遍，重新换水。看看还有没有叶子泡在水里。',
    '先等一等，再看看它能不能挺起来。'
  ]);
  await complete(p,'script',draft);
  const saved=await complete(p,'storyboard');
  checkRequests(requests);
  assert.deepEqual(requests[0].payload.presenter,{id:actor.id,name:actor.name});
  assert.deepEqual(saved.script.casting.actor_ids,[actor.id]);
  assert.deepEqual(saved.settings.cast_actor_ids,[actor.id]);
  assert.deepEqual(saved.scenes.map(s=>s.actor_id),[actor.id,actor.id,actor.id]);
});

test('manual drama excludes unselected actors and keeps user-provided names verbatim',async t=>{
  const {actor,project,requests,complete,run}=await fixture(t);
  const phrase='小都和子都是我家两只猫的名字。';
  const p=await project('短剧',{casting_mode:'manual',cast_actor_ids:['owner',actor.id],production_brief:phrase});
  const ids=['owner',actor.id,'owner',actor.id];
  const draft=script(ids,[phrase+'你看这花是不是叫猫咬了？','你这里面还有好几片叶子呢，我先拿出来看看。',
    '我还以为多泡点水就能挺起来，你看都泡烂了。','那咱们先把花瓶冲一下，再换干净的水。']);
  await complete(p,'script',draft);
  const saved=await complete(p,'storyboard');
  assert.ok(JSON.stringify(requests[0].payload).includes(phrase));
  assert.ok(saved.script.body.includes(phrase));
  assert.deepEqual(new Set(requests[0].payload.actors.map(a=>a.id)),new Set(ids));
  assert.deepEqual(saved.scenes.map(s=>s.actor_id),ids);
  assert.deepEqual(saved.settings.cast_actor_ids,['owner',actor.id]);
  const invalid=await run(p,'script',{...draft,casting:[{actor_id:'actor_from_other_company'}]});
  assert.equal(invalid.status,'failed');
  assert.match(invalid.error,/未知|未获准/);
});
