import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';

const title='谁退了第二份餐？';
const body='owner：一份餐扣两回钱，你让我白忙啊？\naccountantChen：退了两单啊。\nowner：两张单上，取餐号都是十七。\naccountantChen：我把补打的也算进去了。这份我现在给你补上。\nowner：钱回来了。下次纸能补打，账可别补扣。';
const question='写一集店主和陈姐因退单起争执的短剧。';
const script={title,body,source_ids:[]};
const oldRules=/小都固定为主角|小都为固定主角|包含小都和一名|小都和对方都必须|指定两人时由小都/;

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'drama-narrative-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock',XIAODU_LLM_API_KEY:'fixture-only',XIAODU_STANDALONE:true});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('no external requests'));
  const requests=[],replies=[];
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push({system,payload});
    assert.ok(replies.length,'unexpected additional model call');
    return {model:config.model,data:replies.shift()};
  });
  const call=async(path,value)=>(await CloudAPI.handle(new Request('https://example.invalid/api/'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)
  }),env,{})).json();
  async function write({settings={},options={},responses=[script]}={}){
    replies.push(...responses);
    const p=await call('projects',{name:title,format:'短剧',settings:{creator_mode:'simple',...settings}});
    let job=await call('jobs',{kind:'script',project_id:p.id,expected_revision:p.revision,options:{mode:'ai',format:'短剧',user_message:question,...options}});
    for(let i=0;i<6&&['queued','running'].includes(job.status);i++)job=await call('jobs/'+job.id+'/advance',{});
    assert.equal(job.status,'completed',job.error);
    return CloudDB.get(env,'projects',p.id);
  }
  return {requests,write};
}

test('the first draft and full draft share an audible conflict, visible proof and earned payoff',async t=>{
  const {requests,write}=await fixture(t);
  const first=CloudCreative.request({format:'短剧',settings:{story_workflow_version:2}},{user_message:question});
  const saved=await write();
  assert.equal(requests.length,1);
  for(const prompt of [first.task,requests[0].system]){
    assert.match(prompt,/固定两位当事人.*同一地点.*接话.*判断依据/);
    assert.doesNotMatch(prompt,/节奏示例|验收单底联|每次.*必须主动打断/);
    assert.match(prompt,/不提前说破/);
  }
  assert.doesNotMatch(JSON.stringify(requests[0]),oldRules);
  assert.match(requests[0].payload.casting_requirements,/用户指定小都.*实际回应/);
  assert.equal(saved.script.body,body);
  assert.deepEqual([...new Set(saved.scenes.map(s=>s.actor_id))],['owner','accountantChen']);
  assert.ok(saved.scenes.some(s=>s.visible_actor_ids.length===2));
  assert.ok(saved.scenes.every(s=>!s.visible_actor_ids.includes('xiaodu')));
});

test('a single correction recovers the original pair without inserting a presenter',async t=>{
  const {requests,write}=await fixture(t);
  const saved=await write({responses:[{...script,body:'owner：我给大家讲讲怎么处理退款。'},script]});
  assert.equal(requests.length,2);
  assert.equal(requests[1].payload.repair.reason,'missing_dialogue');
  assert.doesNotMatch(JSON.stringify(requests[1]),oldRules);
  assert.equal(saved.script.body,body);
});

test('explicit short cuts use the same cast rules and respect a single manual performer',async t=>{
  const {requests,write}=await fixture(t);
  const two=await write({options:{user_message:'退单短剧控制在30秒。'}});
  assert.equal(two.script.body,body);
  assert.doesNotMatch(JSON.stringify(requests[0]),oldRules);
  assert.equal(requests[0].payload.speech_budget.target_duration_seconds,30);
  assert.match(requests[0].system,/固定两位当事人/);
  const solo=await write({options:{casting_mode:'manual',actor_ids:['xiaodu'],user_message:'小都一人演，控制在30秒。'},
    responses:[{...script,body:'xiaodu：这一单还没出餐怎么就退了两次？\nxiaodu：第二张是补打的，钱多扣了，我现在就退。'}]});
  assert.equal(requests.length,2);
  assert.deepEqual(solo.scenes.map(s=>s.actor_id),['xiaodu','xiaodu']);
  assert.doesNotMatch(requests[1].payload.requirements,/双人或多人关系镜/);
});

test('explicit group, single performer and named brand actor requests retain their intended cast',async t=>{
  const {requests,write}=await fixture(t);
  const group=body.replace('owner：两张单上','cashierTao：两张单上');
  const three=await write({options:{user_message:'店主、陈姐和小陶演一场退单争议。'},responses:[{...script,body:group}]});
  assert.deepEqual([...new Set(three.scenes.map(s=>s.actor_id))],['owner','accountantChen','cashierTao']);
  assert.equal(three.scenes.some(s=>s.visible_actor_ids.includes('xiaodu')),false);
  const single=await write({options:{casting_mode:'manual',actor_ids:['xiaodu'],user_message:'让小都一人演发现退错钱。'},
    responses:[{...script,body:'xiaodu：十七号怎么退了两次？\nxiaodu：第二张是补打的。我得把钱退回去。'}]});
  assert.ok(single.scenes.every(s=>s.actor_id==='xiaodu'&&s.visible_actor_ids.length===1));
  assert.doesNotMatch(JSON.stringify(requests.at(-1)),/固定两位当事人|双人或多人关系镜|写足一场对手戏/);
  const pair=await write({options:{user_message:'让店主和小都对戏。'},responses:[{...script,body:body.replaceAll('accountantChen','xiaodu')}]});
  assert.deepEqual([...new Set(pair.scenes.map(s=>s.actor_id))],['owner','xiaodu']);
  assert.equal(requests.length,3);
});

test('supplied dialogue and series endings override the default example and outcome',async t=>{
  const {requests,write}=await fixture(t);
  const original=body.replaceAll('owner','店主').replaceAll('accountantChen','陈姐');
  const saved=await write({options:{original_drama_text:original}});
  assert.equal(saved.script.body,body);
  assert.equal(requests[0].payload.original_drama_text,original);
  assert.doesNotMatch(requests[0].system,/节奏示例|固定两位当事人/);
  for(const [id,pattern] of [['fork',/两条路分别演清/],['choice',/停在动手做决定/]]){
    const first=CloudCreative.request({format:'短剧',settings:{story_workflow_version:2}},{user_message:question},{series_context:{series:{id}}});
    assert.match(first.task,pattern);
    assert.doesNotMatch(first.task,/节奏示例/);
  }
});
