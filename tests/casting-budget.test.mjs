import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {asLegacyProject} from './legacy-fixtures.mjs';

async function call(env,path,data={},method='POST'){
  return(await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{})).json();
}
async function fixture(t,settings={}){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-budget-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);
  await call(env,'/api/settings',{llm:{api_key:'test-budget-text',model:'test-budget-model'}},'PATCH');
  const project=await call(env,'/api/projects',{name:'预算边界测试',format:'情景剧',settings,script:{body:'小都：这是保留下来的旧稿，不应被超长结果覆盖。',mode:'manual'}});
  return{env,project:await asLegacyProject(env,project)};
}
function stub(t,methods){for(const[name,method]of Object.entries(methods)){const previous=CloudProviders[name];CloudProviders[name]=method;t.after(()=>{CloudProviders[name]=previous;});}}
async function drive(env,job){for(let n=0;n<20&&['queued','running'].includes(job.status);n++)job=await call(env,`/api/jobs/${job.id}/advance`);return job;}
const output=(body,extra={})=>({data:{title:'预算测试',hook:'小都：大家好，我是小都。',body,cta:'小都：关注小都，企业经营不迷路。',source_ids:[],...extra},model:'test-budget-model'});

test('all UI durations accept the exact net-character budget and use saved planned_duration',async t=>{
  for(const [seconds,budget,segments]of [[15,28,2],[20,45,3],[30,80,6],[40,115,8],[45,133,8]])await t.test(seconds+' seconds',async t=>{
    const {env,project}=await fixture(t,{planned_duration:seconds});let calls=0;
    // Full actor labels, punctuation and spaces deliberately exceed the net
    // budget in raw string length; only the actual dialogue characters count.
    const first='我， '.repeat(12),second='你！ '.repeat(budget-12),body=`唐医生（诊所负责人）：${first}\n小都：${second}`;
    stub(t,{chatJSON:async(config,system,payload)=>{calls++;assert.equal(payload.target_duration_seconds,seconds);assert.equal(payload.speech_budget.body_character_budget,budget);assert.equal(payload.speech_budget.body_segment_limit,segments);assert.ok(payload.shot_count<=segments);assert.match(payload.requirements,/口语短句/);assert.match(payload.casting_requirements,/最多 1 位配角/);return output(body);}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'completed',job.error);assert.equal(calls,1);
    const saved=await CloudDB.get(env,'projects',project.id);assert.equal(saved.script.body,body.split('\n').map(line=>line.trim()).join('\n'));
    assert.equal(saved.script.hook,'小都：大家好，我是小都。');assert.equal(saved.script.cta,'小都：关注小都，企业经营不迷路。');
  });
});

test('explicit duration overrides the saved target and absence defaults to 30 seconds',async t=>{
  for(const [settings,options,expected]of [[{planned_duration:45},{duration:15},15],[{}, {},30]])await t.test(JSON.stringify(options),async t=>{
    const {env,project}=await fixture(t,settings);stub(t,{chatJSON:async(config,system,payload)=>{assert.equal(payload.target_duration_seconds,expected);return output('小都：'+'字'.repeat(12));}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script',options}));assert.equal(job.status,'completed',job.error);
  });
});

test('budget plus one and the observed 238-character case stop before any TTS or video without overwriting the project',async t=>{
  for(const length of [81,238])await t.test(length+' net characters',async t=>{
    const {env,project}=await fixture(t,{planned_duration:30});
    await call(env,'/api/settings',{tts:{api_key:'test-budget-tts'},happywan:{base_url:'https://budget-test.cn-beijing.maas.aliyuncs.com',model:'happywan-prime',api_key:'test-budget-video'}},'PATCH');
    let texts=0,voices=0,videos=0;stub(t,{chatJSON:async()=>{texts++;return output('小都：'+'字'.repeat(length));},speech:async()=>{voices++;throw new Error('must not synthesize');},submitHappyWan:async()=>{videos++;throw new Error('must not submit');}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{regenerate_script:true}}));
    assert.equal(job.status,'failed');assert.match(job.error,/30 秒.*80 净字/);assert.ok(job.error.includes(`${length} 净字`));assert.match(job.error,/未截断/);
    assert.equal(texts,2);assert.equal(voices,0);assert.equal(videos,0);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
    assert.equal(job.model_usage.repair_count,1);assert.equal(job.model_usage.attempts.length,2);assert.match(job.error,/已进行 1 次字数修订/);
    await call(env,`/api/jobs/${job.id}/advance`);assert.equal(texts,2,'failed jobs never perform an unbounded rewrite loop');
  });
});

test('12 characters per body segment passes while 11 fails, and fixed bookends are exempt',async t=>{
  for(const length of [11,12])await t.test(String(length),async t=>{
    const{env,project}=await fixture(t,{planned_duration:15});stub(t,{chatJSON:async()=>output('小都：'+'字'.repeat(length))});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,length===12?'completed':'failed',job.error);
    if(length===11){assert.match(job.error,/第 1 段正文只有 11 净字.*12 净字/);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);}
  });
});

test('body segment count, folded non-brand hooks and an empty body cannot bypass the budget',async t=>{
  const cases=[
    ['nine body segments',45,Array.from({length:9},()=>`小都：${'字'.repeat(12)}`).join('\n'),{},/最多安排 8 段正文.*9 段/],
    ['non-brand hook becomes body',30,`小都：${'字'.repeat(70)}`,{hook:`小都：${'字'.repeat(12)}`},/82 净字/],
    ['body only repeats bookends',30,'小都：大家好，我是小都。\n小都：关注小都，企业经营不迷路。',{},/片头片尾以外的正文/],
  ];
  for(const[name,seconds,body,extra,pattern]of cases)await t.test(name,async t=>{
    const{env,project}=await fixture(t,{planned_duration:seconds});stub(t,{chatJSON:async()=>output(body,extra)});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'failed');assert.match(job.error,pattern);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
  });
});

test('invalid AI script targets fail before the text call and are not silently clamped',async t=>{
  for(const value of [0,12,46,'invalid'])await t.test(String(value),async t=>{
    const{env,project}=await fixture(t,{planned_duration:value});let calls=0;stub(t,{chatJSON:async()=>{calls++;return output('小都：'+'字'.repeat(12));}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'failed');assert.match(job.error,/15–45 秒/);assert.equal(calls,0);
  });
});

test('manual historical dialogue can still be reorganized without AI budget rewriting or truncation',async t=>{
  const{env,project}=await fixture(t,{planned_duration:30}),body='唐医生：'+'字'.repeat(160)+'\n小都：先把事情说清楚，我们再决定怎样解决。';
  await CloudDB.updateProject(env,project.id,{script:{body,mode:'manual'}},project.revision);
  stub(t,{chatJSON:async()=>{throw new Error('must not rewrite manual dialogue');}});
  const job=await call(env,'/api/jobs',{project_id:project.id,kind:'storyboard',options:{duration:30}});assert.equal(job.status,'completed',job.error);
  const saved=await CloudDB.get(env,'projects',project.id);assert.equal(saved.scenes.filter(scene=>scene.actor_id==='doctorTang').map(scene=>scene.text).join(''),'字'.repeat(160));
});
