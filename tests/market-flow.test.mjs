import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudDB} from '../worker/db.js';
import {CloudInspiration} from '../worker/inspiration.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudMarket} from '../worker/market.js';
import {CloudProviders} from '../worker/providers.js';
import {buildTopicRequest} from '../worker/topic-planning.js';

const reference='参考样本 7708194951012510377';
const question='跨境电商退款，帮我写一集经营短剧，老板委托子都处理具体的财税或工商难题。\n请原创人物经历、冲突、对白和结局，只借鉴叙事方法。编号仅用于匹配，剧本和发布文案中不得出现样本编号或来源。'+reference;
const project={id:'studio',revision:1,format:'短剧',settings:{creator_mode:'simple',story_workflow_version:2,content_type:'business_story'}};
const body='owner：小都，这退款怎么算了两回？\nxiaodu：您看子都标的这一笔，是上个月的。\nowner：我明白了，那得对上个月的账。';
const script={title:'一笔退款，两张单',body,source_ids:[]};
const once=(text,pattern)=>{
  assert.equal(text.match(/市场样本只借结构/g)?.length,1);
  assert.match(text,pattern);
  assert.doesNotMatch(text,/7708194951012510377|海南德汇|DO_NOT_FORWARD/);
};

test('business topic batches and one-shot inspiration use relevant market structures without saving them',async t=>{
  const options={...project.settings,format:'短剧',topic_direction:'合伙人出资',count:3};
  const request=buildTopicRequest({topics:[{title:reference}]},options);
  once(request.task,/合伙人签字前/);
  assert.equal(request.count,3);
  assert.equal(request.trust_actions.length,3);
  for(const override of [{story_workflow_version:1},{format:'口播'},{creator_mode:'advanced',format:'口播'},{content_type:'brand_intro'},{content_type:'knowledge_explainer'}])
    assert.doesNotMatch(buildTopicRequest({},{...options,...override}).task,/市场样本/);
  const model=t.mock.method(CloudJobs,'llmJSON',async(_env,payload,prompt)=>{
    once(prompt,/同笔生意两种数/);
    assert.match(prompt,/不套用于口播或服务介绍/);
    return {items:payload.slots.map((slot,i)=>({kind:payload.kinds[i%4],title:slot.industry+i,note:'核实账单',message:'请写'+slot.detail}))};
  });
  const result=await CloudInspiration.feed({},{industry_id:'trade',avoid:['DO_NOT_FORWARD']});
  assert.equal(model.mock.callCount(),1);
  assert.equal(result.items.length,6);
  assert.doesNotMatch(JSON.stringify(result),/市场样本|DO_NOT_FORWARD/);
});

test('a selected technique wins over keywords and survives a whole episode rewrite without widening edits',()=>{
  const first=CloudCreative.request(project,{user_message:question});
  once(first.task,/现场追问/);
  const existing={...project,settings:{...project.settings,production_brief:question},script,scenes:[{id:'s1',text:'这笔退款呢？',actor_id:'owner'}]};
  const rewrite=CloudCreative.request(existing,{user_message:'打磨整集剧本，保留原来两个人物。'});
  once(rewrite.task,/原稿优先/);
  assert.deepEqual(rewrite.capabilities.operations,[]);
  for(const user_message of ['剧本第一句改短','把这段文案换个配音','用这个剧本生成视频','导出这集成片','只改这集的字幕','用了什么模型？','这集改成口播']){
    assert.doesNotMatch(CloudCreative.request(existing,{user_message}).task,/市场样本/,user_message);
  }
  const targeted=CloudCreative.request(existing,{user_message:question,target:{type:'scene',id:'s1'}});
  assert.doesNotMatch(targeted.task,/市场样本/);
  const quote={id:'q',source_role:'user',source_job_id:'old',source_field:'user_message',text:reference,project_revision:1};
  const source={id:'old',project_id:project.id,status:'completed',project_revision:1,options:{user_message:question}};
  const quoted=CloudCreative.request(existing,{user_message:'讨论这个故事',quotes:[quote]},{quote_sources:[source]});
  assert.doesNotMatch(quoted.task,/市场样本/);
  for(const override of [{story_workflow_version:1},{content_type:'brand_intro'},{content_type:'knowledge_explainer'}]){
    const work={...project,settings:{...project.settings,...override}};
    assert.doesNotMatch(CloudCreative.request(work,{user_message:question}).task,/市场样本/);
  }
  const forged=CloudCreative.apply(project,{body:'收到',intent:'script',operations:[{type:'settings',values:{production_brief:reference}}]},{user_message:'写一集物流老板短剧'});
  assert.equal(CloudMarket.selected(forged.project_patch.settings.production_brief),undefined);
});

test('the same choice reaches the formal script through an approved creative action, including compact and fixed durations',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'market-flow-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock',XIAODU_LLM_API_KEY:'fixture-only',XIAODU_STANDALONE:true});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected external request'));
  const requests=[];
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push({system,payload});
    const creative={body:payload.question?.startsWith('控制在')?'先从这笔退款切入。':body,assistant_note:'先看退款。',intent:'script',operations:[{type:'settings',values:{production_brief:'模型的需求摘要'}}],next_action:{type:'script',options:{revision_note:'按方案写稿'}}};
    return {model:config.model,data:payload.capabilities?creative:payload.current_work?{body:'先看这一笔退款。'}:script};
  });
  const post=async(path,value)=>(await CloudAPI.handle(new Request('https://studio.example/api/'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)
  }),env,{})).json();
  async function submit(p,kind,options){
    let job=await post('jobs',{kind,project_id:p.id,expected_revision:p.revision,options});
    for(let i=0;i<6&&['queued','running'].includes(job.status);i++)job=await post('jobs/'+job.id+'/advance',{});
    assert.equal(job.status,'completed',JSON.stringify(job.error));
    return job;
  }
  for(const fixed of [false,true]){
    const message=(fixed?'控制在30秒。':'')+question;
    const created=await post('projects',{name:'退款',format:'短剧',settings:{...project.settings,production_brief:message}});
    const first=await submit(created,'creative',{user_message:message});
    once(requests.at(-1).payload.task,/现场追问/);
    const work=await CloudDB.get(env,'projects',created.id);
    assert.equal(work.settings.production_brief,message);
    await submit(work,'script',{format:'短剧',source_creative_job_id:first.id,revision_note:'按方案写稿'});
    const {system,payload}=requests.at(-1);
    once(payload.task,/现场追问/);
    if(!fixed)assert.match(payload.task,/本轮提的初稿.*不要原样转录/);
    assert.doesNotMatch(system,/市场样本/);
    if(!fixed)assert.equal(payload.original_drama_text,body);
    assert.equal(!!payload.drama_production?.multipart,!fixed);
    const saved=await CloudDB.get(env,'projects',work.id);
    assert.equal(saved.settings.production_brief,message);
    assert.equal(saved.script.body,body);
    assert.doesNotMatch(saved.script.body,/参考样本/);
  }
  const p=await post('projects',{name:'先讨论',format:'短剧',settings:project.settings});
  await submit(p,'discussion',{question:'先讨论换代账公司的短剧怎么演？'});
  once(requests.at(-1).payload.task,/老板亲自验收/);
  assert.equal(requests.length,5);
  assert.equal((await CloudDB.get(env,'projects',p.id)).revision,p.revision);
});
