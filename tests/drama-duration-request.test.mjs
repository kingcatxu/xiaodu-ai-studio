import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudDrama} from '../worker/drama.js';
import {CloudProviders} from '../worker/providers.js';

test('only an explicit whole-drama request selects a timed version',()=>{
  const parse=CloudDrama.requestedSeconds;
  for(const [message,seconds] of [
    ['给我写一集45秒的经营短剧',45],['全片目标时长调整为 ４０ 秒',40],['请压缩到三十五秒。',35],
    ['改成25秒',25],['不超过 20 秒',20],['15秒',15],['整集不要超过四十五秒',45],
    ['第一镜头15秒，成片控制在40秒，最后一段20秒',40],['不要做成30秒，改成45秒。',45]
  ])assert.equal(parse(message),seconds,message);
  for(const message of [
    '',null,'别控制在45秒','不要改成30秒','不限时，别强行压缩到45秒','第一镜头控制在15秒',
    '前35秒要有冲突','每段45秒，按剧情分段','按45秒一段分开制作','开场要压缩到20秒',
    '每一段不超过45秒','45秒左右一段','做成一分三十秒的短剧','写一条一百三十秒短剧',
    '给他十五秒考虑','老板说“做成30秒的广告”','样本时长45秒','100秒的剧本','全片时长14秒','这集要做60秒',
    '整集不少于45秒','我想要完整的原稿，分镜按剧情调整。'
  ])assert.equal(parse(message),null,String(message));
});

const lines=['小都这笔钱怎么回事','两张凭证都有收款人'];
const dialogue=n=>Array.from({length:n},(_,i)=>(i%2?'xiaodu':'owner')+'：'+lines[i%2]).join('\n');
const response=n=>({title:'回单',body:dialogue(n),source_ids:[]});

async function setup(t){
  const directory=await mkdtemp(join(tmpdir(),'xd-drama-seconds-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock',XIAODU_LLM_API_KEY:'fixture-only',XIAODU_STANDALONE:true});
  const requests=[],responses=[];
  t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected network call'));
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push(payload);
    assert.ok(responses.length,'extra model call');
    const data=responses.shift();
    if(data instanceof Error)throw data;
    return {model:config.model,data};
  });
  const call=async(path,value)=>(await CloudAPI.handle(new Request('https://example.invalid/api/'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)
  }),env,{})).json();
  const project=await call('projects',{name:'回单',format:'短剧',settings:{creator_mode:'simple',planned_duration:30}});
  const read=()=>CloudDB.get(env,'projects',project.id);
  async function drive(job){
    for(let n=0;n<8&&['queued','running'].includes(job.status);n++)job=await call('jobs/'+job.id+'/advance',{});
    return job;
  }
  async function submit(options,kind='script'){
    return drive(await call('jobs',{kind,project_id:project.id,expected_revision:(await read()).revision,options}));
  }
  const retry=async(job,script_action)=>drive(await call('jobs/'+job.id+'/retry',{script_action}));
  return {requests,responses,read,submit,retry};
}

test('the original prompt wins over stale form duration and model notes',async t=>{
  const {requests,responses,read,submit}=await setup(t);
  responses.push({intent:'script',body:'先看凭证。',operations:[],next_action:{type:'script',options:{revision_note:'控制在20秒'}}},response(10));
  const first=await submit({user_message:'写一集45秒经营短剧，老板请子都查这两笔钱。'},'creative');
  const job=await submit({duration:30,source_creative_job_id:first.id,revision_note:'控制在20秒'});
  assert.equal(job.status,'completed',job.error);
  assert.equal(requests[1].speech_budget.target_duration_seconds,45);
  const p=await read();
  assert.equal(p.script.drama_plan.duration_seconds,40);
  assert.equal(p.settings.planned_duration,45);
  assert.equal(job.options.duration,45);
});

test('a default form duration never shortens a full draft or carries over an old instruction',async t=>{
  const {requests,responses,read,submit}=await setup(t);
  responses.push(response(4),response(14));
  const first=await submit({revision_note:'改成25秒'});
  assert.equal(first.status,'completed',first.error);
  assert.equal(requests[0].target_duration_seconds,25);
  const next=await submit({duration:25,user_message:'新写一集短剧，按剧情分段',revision_note:'模型提议做成25秒。'});
  assert.equal(next.status,'completed',next.error);
  assert.ok(requests[1].drama_production.multipart);
  assert.equal((await read()).script.drama_plan.duration_seconds,56);
});

test('a user-requested cut carries the selected source and repairs after per-shot rounding',async t=>{
  const {requests,responses,read,submit}=await setup(t);
  const original=dialogue(14);
  responses.push(response(10),response(7));
  const job=await submit({duration:45,user_message:'把原稿精简到30秒',original_drama_text:original});
  assert.equal(job.status,'completed',job.error);
  assert.equal(requests.length,2);
  for(const request of requests)assert.equal(request.original_drama_text,original);
  assert.equal(requests[1].repair.measured.body_characters,90);
  assert.equal(requests[1].repair.measured.estimated_seconds,40);
  const p=await read();
  assert.equal(p.settings.planned_duration,30);
  assert.equal(p.script.drama_plan.duration_seconds,28);
  assert.equal(p.script.body,dialogue(7));
  assert.equal(p.script.original_dialogue_restored,undefined);
});

test('a failed timed draft can retain dialogue by extending to the measured plan, never the stale form value',async t=>{
  const {requests,responses,read,submit,retry}=await setup(t);
  responses.push(response(12),response(10));
  const before=await read();
  const failed=await submit({user_message:'压缩到30秒',duration:45});
  assert.equal(failed.status,'failed');
  assert.deepEqual(await read(),before);
  assert.equal(failed.script_recovery.estimated_seconds,40);
  assert.equal(failed.script_recovery.extend_seconds,40);
  const saved=await retry(failed,'extend');
  assert.equal(saved.status,'completed',saved.error);
  assert.equal(requests.length,2);
  const p=await read();
  assert.equal(p.script.drama_plan.duration_seconds,40);
  assert.equal(p.settings.planned_duration,40);
  assert.equal(p.script.body,dialogue(10));
});

test('timing allows brief responses beyond ten lines when the estimated episode fits',async t=>{
  const {responses,read,submit}=await setup(t);
  responses.push(response(11));
  const job=await submit({user_message:'拍成45秒短剧'});
  assert.equal(job.status,'completed',job.error);
  const p=await read();
  assert.equal(p.scenes.length,11);
  assert.equal(p.script.drama_plan.duration_seconds,44);
  // The engine still caps each part at ten lines. It is the sum of both
  // parts that must fit the episode, not an allowance of 45 seconds each.
  assert.equal(p.script.drama_plan.parts.length,2);
  assert.equal(p.script.drama_plan.parts.reduce((sum,part)=>sum+part.duration_seconds,0),44);
});

test('the 45-second ceiling cannot be bypassed by rounding or an extra manual shortening',async t=>{
  const {requests,responses,read,submit,retry}=await setup(t);
  responses.push(response(13),response(12),response(11));
  const job=await submit({user_message:'做成45秒短剧'});
  assert.equal(job.status,'failed');
  assert.equal(job.script_recovery.estimated_seconds,48);
  assert.equal(job.script_recovery.extend_seconds,null);
  const next=await retry(job,'shorten');
  assert.equal(next.status,'completed',next.error);
  assert.equal(requests.length,3);
  assert.equal((await read()).script.drama_plan.duration_seconds,44);
});

test('a transport failure on an explicitly timed request cannot restore an oversized original as a new script',async t=>{
  const {requests,responses,read,submit}=await setup(t);
  responses.push(Object.assign(new Error('timeout'),{provider_code:'request_timeout'}));
  const before=await read();
  const job=await submit({user_message:'改成30秒',original_drama_text:dialogue(14)});
  assert.equal(requests.length,1);
  assert.equal(job.status,'failed');
  assert.equal(job.restore_original_available,undefined);
  assert.deepEqual(await read(),before);
});
