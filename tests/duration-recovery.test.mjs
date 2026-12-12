import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';

// Both the 122-character initial answer and the 120-character revision fit at
// 35 seconds. Replaying the first response would silently discard the shown edit.
const revised=[
  '有人要你先做服务再签合同，怎样把需求聊明白？可以先让对方具体说一说，这次最想解决哪件事。',
  '比如客户说想改一版招牌，先确认要不要换名字、改尺寸，做几套方案，这些细节都写在同一张清单里。',
  '把清单发给对方，约好确认方式和交付时间。等双方都确认再开工，就少了一次来回返工的麻烦。'
];
const initial=[revised[0].replace('有人','有位客户'),...revised.slice(1)];
const concise=['接单前，先问清楚客户需要什么。','比如改招牌，先写清尺寸、名字和方案数量。','双方确认清单和交付时间再开工。'];
const body=lines=>lines.map(line=>'小都：'+line).join('\n');
const counts={target_seconds:30,body_characters:120,budget_characters:105,extend_seconds:35};

function answer(lines){
  return {
    title:'接单前把需求说清楚',body:body(lines),hook:'',cta:'',source_ids:[],
    casting:[{actor_id:'xiaodu',reason:'小都向店主讲述接单经验'}],
    story_design:{hook:'怎样把需求聊明白',payoff:'先把需求列成清单，再开工'},
    scene_directions:lines.map((_,index)=>({line:index+1,actor_id:'xiaodu',visible_actor_ids:['xiaodu'],
      setting:'招牌店内',action:'小都指向桌上的需求清单',camera:'中景',scene_cut:false}))
  };
}

async function failedDraft(t,{second=revised,third=concise}={}){
  const directory=await mkdtemp(join(tmpdir(),'xd-duration-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  const requests=[];
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push(payload);
    const lines=[initial,second,third][requests.length-1];
    assert.ok(lines,'only the explicitly requested extra edit can call the model again');
    if(lines instanceof Error)throw lines;
    return {data:answer(lines),model:config.model,usage:{total_tokens:10},request_id:'draft-'+requests.length};
  });
  const call=async(path,data,method='POST')=>{
    const request=new Request('https://studio.example/api/'+path,{
      method,headers:{'content-type':'application/json'},body:JSON.stringify(data)
    });
    return (await CloudAPI.handle(request,env,{})).json();
  };
  await CloudDB.ensureSeed(env);
  await call('settings',{llm:{api_key:'mock-only',model:'test-model'}},'PATCH');
  const {id}=await call('projects',{name:'我的新视频',format:'口播',settings:{
    creator_mode:'simple',planned_duration:30,production_brief:'讲讲小店接单前如何确认需求。'
  }});
  const read=()=>CloudDB.get(env,'projects',id);
  const before=await read();
  const job=await call('jobs',{kind:'script',project_id:id,expected_revision:before.revision,options:{duration:30}});
  const path='jobs/'+job.id;
  const retry=action=>call(path+'/retry',action?{script_action:action}:undefined);
  async function drive(state){
    for(let n=0;n<5&&['queued','running'].includes(state.status);n++)state=await call('jobs/'+state.id+'/advance');
    return state;
  }
  const failed=await drive(job);
  assert.equal(failed.status,'failed');
  assert.equal(requests.length,2);
  assert.equal(failed.live_preview.body,body(second));
  assert.equal(failed.model_usage.attempts[0].validation.body_characters,122);
  assert.deepEqual(await read(),before);
  return {env,before,read,requests,call,path,failed,retry,drive};
}

function checkSaved(job,saved,expected,seconds){
  assert.equal(job.status,'completed',job.error);
  assert.equal(job.script_recovery,undefined);
  assert.deepEqual(job.steps.map(step=>[step.kind,step.status]),[['script','completed'],['storyboard','completed']]);
  assert.equal(saved.settings.planned_duration,seconds);
  assert.deepEqual(saved.scenes.map(scene=>scene.text),expected);
  assert.equal(saved.script.body,body(expected));
  assert.equal(saved.scenes.reduce((ms,scene)=>ms+Math.round(scene.duration*1000),0),seconds*1000);
}

test('a duration choice survives reload and extends the last visible draft without another text request',async t=>{
  const {call,path,retry,drive,requests,read,failed}=await failedDraft(t);
  const reloaded=await call('bootstrap',undefined,'GET');
  for(const job of [failed,await call(path,undefined,'GET'),reloaded.jobs.find(row=>row.id===failed.id)]){
    assert.deepEqual(job.script_recovery,counts);
    assert.equal(job._script_responses,undefined);
    assert.equal(job._draft,undefined);
  }
  const queued=await retry('extend');
  assert.equal(queued.id,failed.id);
  const result=await drive(queued);
  checkSaved(result,await read(),revised,35);
  assert.equal(result.model_usage.request_id,'draft-2');
  assert.equal(result.model_usage.usage.total_tokens,20);
  assert.equal(requests.length,2);
});

test('explicit shortening edits the last displayed draft exactly once and keeps the requested duration',async t=>{
  const {retry,drive,requests,read}=await failedDraft(t);
  const queued=await retry('shorten');
  const result=await drive(queued);
  assert.equal(requests.length,3);
  assert.equal(requests[2].original_script.body,body(revised));
  assert.equal(requests[2].target_duration_seconds,30);
  assert.equal(requests[2].speech_budget.body_character_budget,105);
  assert.equal(result.model_usage.request_id,'draft-3');
  assert.equal(result.model_usage.usage.total_tokens,30);
  checkSaved(result,await read(),concise,30);
});

test('one more oversized edit prompts another choice, with the newest draft available to extend',async t=>{
  const third=[revised[0].replace('具体',''),...revised.slice(1)];
  const {retry,drive,requests,read,before}=await failedDraft(t,{third});
  const failed=await drive(await retry('shorten'));
  assert.equal(failed.status,'failed');
  assert.equal(failed.script_recovery.body_characters,118);
  assert.equal(failed.live_preview.body,body(third));
  assert.equal(requests.length,3);
  assert.deepEqual(await read(),before);
  const result=await drive(await retry('extend'));
  checkSaved(result,await read(),third,failed.script_recovery.extend_seconds);
  assert.equal(requests.length,3);
});

test('an infeasible extension or missing action cannot restart the failed job or overwrite the project',async t=>{
  const second=[...revised,'最后把双方确认过的方案放在一起，交付前再逐项核对，这样接手的同事也能看清每一项需求。'];
  const {env,failed,retry,read,before,requests}=await failedDraft(t,{second});
  assert.ok(failed.script_recovery.body_characters>Math.floor(45*3.5));
  assert.equal(failed.script_recovery.extend_seconds,null);
  const snapshot=await CloudDB.get(env,'jobs',failed.id);
  await assert.rejects(retry(),error=>error.status===409);
  await assert.rejects(retry('extend'),error=>[400,409].includes(error.status));
  await assert.rejects(retry('unknown'),error=>error.status===400);
  assert.deepEqual(await CloudDB.get(env,'jobs',failed.id),snapshot);
  assert.deepEqual(await read(),before);
  assert.equal(requests.length,2);
});

test('competing duration choices can claim the failed draft only once',async t=>{
  const {retry,drive,read,requests}=await failedDraft(t);
  const attempts=await Promise.allSettled([retry('extend'),retry('shorten')]);
  const accepted=attempts.filter(result=>result.status==='fulfilled');
  assert.equal(accepted.length,1);
  const result=await drive(accepted[0].value),extended=attempts[0].status==='fulfilled';
  checkSaved(result,await read(),extended?revised:concise,extended?35:30);
  assert.equal(requests.length,extended?2:3);
});

test('a network failure during explicit shortening preserves the displayed draft for a later extension',async t=>{
  const error=Object.assign(new Error('模拟网络超时'),{status:504});
  const {retry,drive,read,before,requests,call,path}=await failedDraft(t,{third:error});
  const failed=await drive(await retry('shorten'));
  assert.equal(failed.status,'failed');
  assert.equal(requests.length,3);
  assert.deepEqual(await read(),before);
  const reloaded=await call(path,undefined,'GET');
  assert.equal(reloaded.live_preview.body,body(revised));
  assert.deepEqual(reloaded.script_recovery,counts);
  await assert.rejects(call(path+'/retry',{script_action:'shorten',expected_retry_count:0}),error=>error.status===409);
  const result=await drive(await call(path+'/retry',{script_action:'extend',expected_retry_count:reloaded.retry_count}));
  checkSaved(result,await read(),revised,35);
  assert.equal(result.model_usage.request_id,'draft-2');
  assert.equal((await read()).script.generation.request_id,'draft-2');
  assert.equal(result.model_usage.usage.total_tokens,20);
  assert.equal(requests.length,3);
});

for(const action of ['extend','shorten']){
  test('a conflicting project revision can '+action+' a separate copy without changing subsequent edits',async t=>{
    const {env,failed,retry,drive,read,before,requests,call,path}=await failedDraft(t);
    await CloudDB.updateProject(env,before.id,{name:'用户后来改过的标题'},before.revision);
    const changed=await read();
    await assert.rejects(retry(action),error=>error.status===409);
    const fork=()=>call(path+'/fork',{script_action:action,expected_retry_count:0});
    const child=await fork();
    assert.equal(child.parent_job_id,failed.id);
    assert.notEqual(child.project_id,before.id);
    assert.equal((await fork()).id,child.id);
    const result=await drive(child),extended=action==='extend';
    checkSaved(result,await CloudDB.get(env,'projects',child.project_id),extended?revised:concise,extended?35:30);
    assert.deepEqual(await read(),changed);
    assert.equal(requests.length,extended?2:3);
  });
}
