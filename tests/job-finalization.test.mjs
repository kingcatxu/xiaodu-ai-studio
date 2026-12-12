import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';

const paragraphs=['客户问多少钱，先别急着报最低价。问清他要解决哪件事。','同一份报价，有没有后续调整，服务范围可能不同。把包含的内容说在前面。','先讲清边界，再给合适的方案。你现在最拿不准哪一项？'];
const answer=()=>({title:'报价前先问清这一件事',body:paragraphs.map(text=>'小都：'+text).join('\n'),hook:'',cta:'',source_ids:[],casting:[{actor_id:'xiaodu',reason:'单人讲清报价沟通'}],scene_directions:paragraphs.map((text,index)=>({line:index+1,actor_id:'xiaodu',visible_actor_ids:['xiaodu'],setting:'工作桌旁',action:'小都示意报价单上两栏内容',camera:'稳定半身，段内持续讲述',scene_cut:false})),story_design:{hook:'客户问价格先问什么',payoff:'先说明包含什么再给方案'},editorial_brief:{audience_situation:'刚接到询价的小店经营者',viewer_question:'问价格前先确认什么',opening_image:'放下报价单看向观众',turn_or_change:'从只问价格转向问服务范围',payoff:'先说明包含什么再给方案',production_note:'单人连续讲述，报价单只是辅助'}});
const request=(path,data={},method='POST')=>new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(data)})});
const call=async(env,path,data={},method='POST')=>(await CloudAPI.handle(request(path,data,method),env,{})).json();
async function fixture(t,kind='script'){
  const directory=await mkdtemp(join(tmpdir(),'job-finalization-')),env=await createLocalEnv({directory,memory:true}),originalChat=CloudProviders.chatJSON;let calls=0;
  t.after(async()=>{CloudProviders.chatJSON=originalChat;env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);await call(env,'/api/settings',{llm:{api_key:'test-finalization-key',model:'test-finalization-model'}},'PATCH');
  const created=await call(env,'/api/projects',{name:'原来的文案',format:'口播',script:{title:'已有标题',body:'小都：原文案应在取消后保留。',mode:'manual'},settings:{creator_mode:'simple',content_type:'business_story',production_brief:'报价前先确认客户要解决的具体问题',planned_duration:30,script_needs_rewrite:false}}),project=await CloudDB.get(env,'projects',created.id);
  CloudProviders.chatJSON=async(config,system,payload,bindings,options)=>{calls++;await options?.onContent?.('{"body":"公开的创作片段','{"body":"公开的创作片段');return {data:kind==='discussion'?{body:'这个开头回应了询价的问题。',assistant_note:'结合当前稿讨论。'}:answer(),model:'test-finalization-model',usage:{total_tokens:5}};};
  const job=await call(env,'/api/jobs',{kind,project_id:project.id,options:kind==='discussion'?{user_message:'这稿有什么问题？'}:{mode:'ai'}});
  return {env,project,job,calls:()=>calls};
}
async function drive(env,job,stop=()=>false){for(let n=0;n<6&&['queued','running'].includes(job.status)&&!stop();n++)job=await call(env,`/api/jobs/${job.id}/advance`);return job;}
function beforeFinalCommit(env,action){
  const original=env.DB.batch;let injected=false;
  env.DB.batch=async statements=>{
    const value=statements[0]?._args?.[0];let terminal;try{terminal=typeof value==='string'&&JSON.parse(value);}catch{}
    if(!injected&&terminal?._finalization_id){injected=true;await action(terminal);}
    return original(statements);
  };
  return ()=>injected;
}

test('cancelling at the final transaction preserves cancellation and every byte of the original project',async t=>{
  for(const kind of ['script','discussion'])await t.test(kind,async t=>{
    const {env,project,job,calls}=await fixture(t,kind);let stopped;
    const injected=beforeFinalCommit(env,async()=>{stopped=await call(env,`/api/jobs/${job.id}/cancel`);});
    const finished=await drive(env,job);assert.equal(injected(),true);assert.equal(stopped.status,'cancelled');assert.equal(finished.status,'cancelled');assert.equal(finished.result,null);assert.equal(calls(),1);
    assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);assert.equal((await CloudDB.list(env,'versions')).filter(version=>version.project_id===project.id).length,0);
    const saved=await CloudDB.get(env,'jobs',job.id);assert.ok(kind==='script'?saved._script_responses?.initial:saved._discussion_response,'The paid text receipt survives cancellation');
    const response=await CloudAPI.handle(request(`/api/jobs/${job.id}/events`,{},'GET'),env,{}),reader=response.body.getReader(),frame=new TextDecoder().decode((await reader.read()).value);
    assert.match(frame,/event: final/);assert.equal(JSON.parse(/^data: (.+)$/m.exec(frame)[1]).job.status,'cancelled');assert.doesNotMatch(frame,/_script_responses|_discussion_response|_draft|_finalization_id/);assert.equal((await reader.read()).done,true);
  });
});

test('a newer lease wins immediately before finalization and its current preview is not replaced',async t=>{
  const {env,project,job,calls}=await fixture(t);let replacement;
  const injected=beforeFinalCommit(env,async()=>{const current=await CloudDB.get(env,'jobs',job.id);replacement=await CloudDB.put(env,'jobs',{...current,_lease:'newer-real-worker',_lease_until:Date.now()+180000,progress:77,live_preview:{phase:'streaming',body:'更新任务的当前进度'}});});
  const returned=await drive(env,job,injected);assert.equal(injected(),true);assert.equal(returned.status,'running');assert.equal(returned.progress,77);assert.equal(returned.live_preview.body,replacement.live_preview.body);
  assert.deepEqual(await CloudDB.get(env,'jobs',job.id),replacement);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);assert.equal(calls(),1);
});

test('an edit racing the final commit keeps the user revision and records the generated text as stale',async t=>{
  const {env,project,job,calls}=await fixture(t);let edited;
  const injected=beforeFinalCommit(env,async()=>{await call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,name:'用户刚改好的作品',script:{...project.script,body:'小都：这是我刚写的新稿。'}},'PATCH');edited=await CloudDB.get(env,'projects',project.id);});
  const finished=await drive(env,job);assert.equal(injected(),true);assert.equal(finished.status,'completed');assert.equal(finished.result.stale,true);assert.equal(finished.result.output_revision,project.revision);assert.equal(finished.live_preview.phase,'stale');assert.equal(calls(),1);
  assert.deepEqual(await CloudDB.get(env,'projects',project.id),edited);assert.equal(edited.revision,project.revision+1);assert.equal(finished.result.project_patch.script.body,answer().body);
});

test('completion winning a late cancellation reports completion without retroactively cancelling an already committed draft',async t=>{
  const {env,project,job,calls}=await fixture(t),original=env.DB.prepare;let injected=false,finished;
  env.DB.prepare=query=>{
    const wrap=statement=>({...statement,bind(...values){return wrap(statement.bind(...values));},async run(){if(!injected&&query.includes("'$.status','cancelled'")){injected=true;finished=await drive(env,job);}return statement.run();}});
    const statement=original(query);return query.includes("'$.status','cancelled'")?wrap(statement):statement;
  };
  const cancelled=await call(env,`/api/jobs/${job.id}/cancel`);assert.equal(injected,true);assert.equal(finished.status,'completed',finished.error);assert.equal(cancelled.status,'completed');assert.equal(cancelled.result.output_revision,project.revision+1);
  const current=await CloudDB.get(env,'projects',project.id);assert.equal(current.script.body,answer().body);assert.equal(current.revision,project.revision+1);assert.equal(calls(),1);
  await call(env,`/api/jobs/${job.id}/advance`);assert.equal((await CloudDB.get(env,'projects',project.id)).revision,current.revision);assert.equal((await CloudDB.list(env,'versions')).filter(version=>version.project_id===project.id).length,1);
});
