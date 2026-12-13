import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudReasoning} from '../worker/reasoning.js';
import {CloudProviders} from '../worker/providers.js';
import {asLegacyProject} from './legacy-fixtures.mjs';
import {variedTopics} from './casting-topic-fixtures.mjs';

const config={model:'doubao-seed-2-1-pro-260915',base_url:'https://ark.cn-beijing.volces.com/api/v3',api_key:'test-only-12345'};
const reply=(data={body:'收到了。'})=>Response.json({choices:[{message:{content:JSON.stringify(data),reasoning_content:'PRIVATE'},finish_reason:'stop'}],usage:{completion_tokens:21,completion_tokens_details:{reasoning_tokens:13}}});
async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'xd-thinking-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);
  async function api(path,data){
    const method=!data?'GET':path==='settings'?'PATCH':'POST';
    const response=await CloudAPI.handle(new Request('https://studio.example/api/'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{});
    const value=await response.json();
    assert.ok(response.ok,JSON.stringify(value).slice(0,160));
    return value;
  }
  await api('settings',{llm:config});
  return {env,api};
}

test('old encrypted workspaces inherit eight defaults, partial changes persist and invalid changes are atomic',async t=>{
  const {api,env}=await fixture(t);
  const stored=await CloudDB.get(env,'settings','workspace');
  delete stored.data.llm.reasoning_profiles;
  await CloudDB.put(env,'settings',stored);
  const original=await api('settings');
  assert.deepEqual(original.llm.reasoning_profiles,CloudReasoning.defaults);
  assert.equal(original.llm.api_key_configured,true);
  await api('settings',{llm:{reasoning_profiles:{script:'medium',edit:'disabled'}}});
  await api('settings',{llm:{reasoning_profiles:{review:'low'}}});
  for(const patch of [null,[],{other:'low'},{topics:'max'},{review:42},{script:'low',edit:'on'},JSON.parse('{"__proto__":"low"}')]){
    await assert.rejects(api('settings',{llm:{reasoning_profiles:patch}}),{status:400});
  }
  const current=await api('settings');
  assert.deepEqual(current.llm.reasoning_profiles,{...CloudReasoning.defaults,script:'medium',edit:'disabled',review:'low'});
  assert.doesNotMatch(JSON.stringify(current),/test-only-12345/);
  assert.equal(current.llm.api_key_configured,true);
  let seen;
  t.mock.method(globalThis,'fetch',async(_url,init)=>{seen=JSON.parse(init.body);assert.equal(init.headers.Authorization,'Bearer '+config.api_key);return reply();});
  const raw=await CloudJobs.llmJSON(env,{reasoning_effort:'high'},'test',{profile:'script'});
  assert.equal(seen.reasoning_effort,'medium');
  assert.equal(raw._generation.usage.reasoning_tokens,13);
  assert.equal(raw._generation.reasoning_profile,'script');
  assert.doesNotMatch(JSON.stringify(raw),/PRIVATE/);
  await CloudJobs.llmJSON(env,{},'test',{profile:'edit'});
  assert.deepEqual(seen.thinking,{type:'disabled'});
  assert.ok(!('reasoning_effort' in seen||'max_completion_tokens' in seen));
});

test('eight tasks send the selected effort and a separate multipart output budget, without leaking to other providers',async t=>{
  let seen,calls=0;
  t.mock.method(globalThis,'fetch',async(_url,init)=>{seen=JSON.parse(init.body);calls++;return reply();});
  for(const [profile,level] of Object.entries(CloudReasoning.defaults)){
    const result=await CloudProviders.chatJSON(config,'test',{}, {},{profile});
    assert.equal(result.reasoning_profile,profile);
    assert.deepEqual(seen.thinking,{type:'enabled'});
    assert.equal(seen.reasoning_effort,level);
    assert.equal(seen.max_completion_tokens,{high:16384,medium:10240,low:8192}[level]);
    assert.ok(!('max_tokens' in seen));
    assert.equal(seen.stream,true);
    assert.equal(seen.response_format.type,'json_object');
  }
  await CloudProviders.chatJSON(config,'test',{drama_production:{multipart:true}}, {},{profile:'script'});
  assert.equal(seen.max_completion_tokens,32768);
  for(const change of [{base_url:'https://llm.example/v1'},{model:'ep-123'},{model:'other-model'}]){
    await CloudProviders.chatJSON({...config,...change},'test',{}, {XIAODU_ALLOWED_LLM_HOSTS:'llm.example'},{profile:'review'});
    assert.equal(seen.max_tokens,5000);
    assert.ok(!('thinking' in seen||'reasoning_effort' in seen));
  }
  assert.equal(calls,12);
});

test('task selection uses the current turn and structured job rather than quoted screenplay or system instructions',()=>{
  for(const [text,expected] of [
    ['帮我写一条经营情景短剧，让两位人物同框互动。','script'],['帮我构思一条小故事，讲一位老板委托子都。','script'],
    ['文案再口语一点，像和小老板面对面聊天。','rewrite'],['字幕小一点，放下面，画面干净一些。','edit'],
    ['第二个镜头让两个人同框，动作自然一点。','storyboard'],['你写剧本的豆包模型开最高深度思考了吗？','chat'],
    ['帮我想选题','topics'],['先做一集','script'],['重写一下这段剧情','rewrite'],['把第一镜改成双人同框','storyboard'],
    ['给老板加一点迟疑的眼神','performance'],['检查这里的剧情逻辑','review'],['你现在用什么模型','chat'],['只修改第二镜的错别字','edit'],
  ])assert.equal(CloudReasoning.conversation({question:text,task:'分镜审查表演选题',conversation_context:[{role:'user',content:'改写剧本'}]}),expected,text);
  assert.equal(CloudReasoning.script('initial',{}, {revision_note:'按当前要求创作一集',original_drama_text:'原文'}),'script');
  assert.equal(CloudReasoning.script('initial',{script:{body:'已有稿'}},{revision_note:'要有冲突'}),'rewrite');
  assert.equal(CloudReasoning.script('dialogue_repair',{},{}),'rewrite');
  assert.equal(CloudReasoning.script('budget_repair',{},{}),'rewrite');
});

test('jobs route creative, discussion and topics through real request construction',async t=>{
  const {api}=await fixture(t),bodies=[];
  const project=await api('projects',{format:'短剧',name:'测试作品'});
  let output;
  t.mock.method(globalThis,'fetch',async(_url,init)=>{bodies.push(JSON.parse(init.body));return reply(output);});
  for(const [kind,question,profile] of [
    ['creative','给我设计一个双人同框分镜','storyboard'],['creative','给我一些眼神表演的建议','performance'],
    ['discussion','检查剧本逻辑','review'],['discussion','你好呀','chat'],['creative','只改错别字','edit'],
    ['creative','你先做一集','script'],['creative','帮我打磨这个剧本','rewrite'],['topics','帮我想选题','topics'],
  ]){
    output=kind==='topics'?{topics:variedTopics()}:{body:'先讨论细节。',intent:'discuss',operations:[],next_action:null};
    let job=await api('jobs',{kind,project_id:project.id,options:{user_message:question}});
    for(let n=0;n<6&&['running','queued'].includes(job.status);n++)job=await api('jobs/'+job.id+'/advance',{});
    assert.equal(job.status,'completed',question+' '+job.error);
    assert.equal(job.model_usage.reasoning_profile,profile,question);
    assert.equal(job.model_usage.usage.reasoning_tokens,13);
    assert.equal(bodies.at(-1).reasoning_effort,CloudReasoning.defaults[profile]);
    assert.doesNotMatch(JSON.stringify(job),/PRIVATE/);
  }
  assert.equal(bodies.length,8);
});

test('slow initial screenplay yields before a repair and never resubmits the paid draft',async t=>{
  const {api,env}=await fixture(t);
  const p=await asLegacyProject(env,await api('projects',{name:'一笔收入',format:'情景剧',settings:{planned_duration:30}}));
  await api('settings',{llm:{reasoning_profiles:{rewrite:'low'}}});
  const seen=[];
  const original=Date.now;
  let delay=0;
  t.mock.method(Date,'now',()=>original()+delay);
  t.mock.method(globalThis,'fetch',async(_url,init)=>{
    seen.push(JSON.parse(init.body));
    delay+=40000;
    return reply({title:'预算',body:'小都：'+'字'.repeat(seen.length===1?100:30),hook:'小都：大家好，我是小都。',cta:'小都：关注小都，企业经营不迷路。',source_ids:[]});
  });
  let job=await api('jobs',{project_id:p.id,kind:'script'});
  const path='jobs/'+job.id+'/advance';
  job=await api(path,{});
  assert.equal(job.status,'running',job.error);
  assert.equal(seen.length,1);
  const row=await CloudDB.get(env,'jobs',job.id);
  assert.ok(!row._lease&&!row._external_inflight);
  assert.equal(row._script_responses.initial._generation.reasoning_profile,'script');
  for(let n=0;n<5&&job.status==='running';n++)job=await api(path,{});
  assert.equal(job.status,'completed',job.error);
  assert.deepEqual(seen.map(item=>item.reasoning_effort),['high','low']);
  assert.deepEqual(job.model_usage.attempts.map(item=>item.reasoning_profile),['script','rewrite']);
  assert.equal(job.model_usage.usage.reasoning_tokens,26);
});

async function stream(t){
  const timer=t.mock.timers;
  timer.enable({apis:['Date','setTimeout']});
  const next=()=>new Promise(resolve=>setImmediate(resolve));
  let calls=0,visible='',source;
  t.mock.method(globalThis,'fetch',async()=>{
    calls++;
    return new Response(new ReadableStream({start(controller){source=controller;}}),{headers:{'content-type':'text/event-stream'}});
  });
  const outcome=CloudProviders.chatJSON(config,'test',{}, {},{profile:'script',onContent:s=>{visible+=s;}}).then(value=>({value}),error=>({error}));
  await next();
  return {outcome,get visible(){return visible;},get calls(){return calls;},
    async tick(ms){timer.tick(ms);await next();},
    async push(delta){source.enqueue(new TextEncoder().encode('data: '+JSON.stringify({choices:[{delta}]})+'\n\n'));await next();},
    async end(){source.enqueue(new TextEncoder().encode('data: [DONE]\n\n'));await next();}
  };
}
test('a slow thinking stream can reach visible JSON beyond the old cutoff, without exposing private chunks',async t=>{
  const f=await stream(t);
  await f.tick(250000);await f.push({reasoning_content:'PRIVATE'});
  await f.tick(120000);assert.equal(f.visible,'');
  await f.push({content:'{"body":"完整"}'});await f.end();
  const {value}=await f.outcome;
  assert.equal(value.data.body,'完整');
  assert.doesNotMatch(JSON.stringify(value)+f.visible,/PRIVATE/);
  assert.equal(f.calls,1);
});
test('deep reasoning cannot overrun the hard total deadline or cause a duplicate charge',async t=>{
  const f=await stream(t);
  for(let i=0;i<2;i++){await f.tick(240000);await f.push({reasoning_content:'PRIVATE'});}
  await f.tick(60000);
  const {error}=await f.outcome;
  assert.equal(error.timeout_phase,'total');
  assert.equal(error.elapsed_ms,540000);
  assert.equal(f.visible,'');
  assert.equal(f.calls,1);
});
test('private activity after visible content cannot prolong an idle partial draft',async t=>{
  const f=await stream(t);
  await f.push({content:'{"body":"待补齐'});
  await f.tick(104999);await f.push({reasoning_content:'PRIVATE'});await f.tick(1);
  const {error}=await f.outcome;
  assert.equal(error.timeout_phase,'idle');
  assert.doesNotMatch(JSON.stringify(error)+f.visible,/PRIVATE/);
  assert.equal(f.calls,1);
});
