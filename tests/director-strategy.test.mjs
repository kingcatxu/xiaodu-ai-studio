import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudMarket as market} from '../worker/market.js';
import {CloudSeries} from '../worker/series.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudInspiration} from '../worker/inspiration.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudJobs} from '../worker/jobs.js';
import {buildTopicRequest} from '../worker/topic-planning.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const options={creator_mode:'simple',story_workflow_version:2,content_type:'business_story'};
const project=(mode,message='先写一集',id)=>({
  id:'work',format:'短剧',revision:1,settings:{...options,director_mode:mode,production_brief:message,
    ...(id?{series:{id,episode:1,parent_id:null}}:{})}
});
const question=(p,user_message=p.settings.production_brief)=>CloudCreative.request(p,{user_message},{series_context:CloudSeries.context(p)});
const choice='参考样本 7708194951012510377';
const modes={auto:'AI 导演',single:'单集短剧',series:'连续短剧',leads:'精准获客',trend:'热门选题',reference:'同行参考'};

test('six directions pass through a single guide. Preserve the author’s text and suppress on out-of-scope work',()=>{
  for(const [mode,label] of Object.entries(modes)){
    const p=project(mode,'五百份样品的快递费');
    const input=question(p);
    assert.equal(input.question,p.settings.production_brief);
    assert.equal(input.task.split('市场样本只借结构').length,2);
    assert.ok(input.task.includes(label));
    assert.equal(market.plan(p).mode_label,label);
    assert.ok(market.guide({director_mode:mode,original:true}).includes(label));
    const prompt=buildTopicRequest({}, {...p.settings,format:p.format,count:3});
    assert.ok(prompt.task.includes(label));
  }
  for(const invalid of [null,'','__proto__','push',1,['trend']])assert.equal(market.validMode(invalid),false);
  const p=project('trend');
  for(const patch of [{format:'口播'},{settings:{...p.settings,content_type:'brand_intro'}},
    {settings:{...p.settings,content_type:'knowledge_explainer'}},{settings:{...p.settings,story_workflow_version:1}}]){
    const other={...p,...patch};
    assert.equal(market.plan(other),null);
    assert.doesNotMatch(question(other).task,/市场样本/);
  }
  for(const text of ['用了什么模型？','给我改字幕','只调整配音','导出视频','改成口播']){
    const other=project('trend',text);
    assert.doesNotMatch(question(other).task,/市场样本/);
  }
});

test('every series has three real alternatives and a distinct business rationale, from the card through topic planning and dialogue',()=>{
  const {examples,series_picks}=market.catalog();
  assert.deepEqual(Object.keys(series_picks),CloudSeries.catalog.map(s=>s.id));
  const reasons=new Set();
  for(const {id} of CloudSeries.catalog){
    const picks=series_picks[id],p=project('series','先写一集',id),plan=market.plan(p);
    assert.equal(new Set(picks).size,3);
    assert.ok(picks.every(key=>examples.some(r=>r.id===key&&r.signal!=='对照')));
    assert.deepEqual(plan.ids,picks);
    assert.equal(plan.selected_id,null);
    assert.equal(plan.series_id,id);
    reasons.add(plan.reason);
    const topics=buildTopicRequest({series_context:CloudSeries.context(p)},{...p.settings,format:p.format,count:3});
    for(const task of [topics.task,question(p).task]){
      assert.ok(task.includes(plan.pattern),id);
      assert.ok(task.includes(plan.reason),id);
      assert.doesNotMatch(task,/\d{19}|海南德汇财税|王亮聊股权/);
    }
    const trend=market.references({series_id:id,director_mode:'trend',count:3});
    assert.ok(trend.length&&trend.every(r=>r.likes>=1000&&picks.includes(r.id)));
  }
  assert.equal(reasons.size,CloudSeries.catalog.length);
  assert.match(question(project('series','先写一集','trade')).task,/同笔生意两种数/);
  assert.match(question(project('series','写一集开票短剧','trade')).task,/道具回扣/);
  assert.match(question(project('series','先写一集','partners')).task,/合伙人签字前/);
  assert.equal(market.aggregate([{brief:'先写一集',views:3000,inquiries:30,appointments:5,contracts:1}]).length,0);
});

test('an explicit sample beats the series suggestions while original facts take precedence over both',()=>{
  const p=project('reference','请写一集，'+choice,'trade');
  const plan=market.plan(p);
  assert.equal(plan.selected_id,'7708194951012510377');
  assert.equal(plan.ids[0],plan.selected_id);
  assert.equal(plan.pattern,'现场追问');
  assert.match(question(p).task,/现场追问/);
  const topics=buildTopicRequest({series_context:CloudSeries.context(p)},{...p.settings,format:'短剧',user_message:'再推荐三条'});
  assert.match(topics.task,/现场追问/);
  assert.doesNotMatch(topics.task,/同笔生意两种数/);
  const guide=market.guide({message:choice,director_mode:'reference',series_id:'trade',original:true});
  assert.match(guide,/原稿优先/);
  assert.doesNotMatch(guide,/现场追问|发票|同笔生意两种数|\d{19}/);
  const other='参考样本 7587753862757371172';
  assert.equal(market.selected(market.topicBrief('新角度 '+other,choice)).id,plan.selected_id);
  assert.equal(market.selected(market.topicBrief('新角度 '+other,'无手选')),undefined);
  assert.equal(market.selected(market.topicBrief('订单'.repeat(700),choice)).id,plan.selected_id);
});

test('trend mode distinguishes the first idea request from a direct commission, follow-up or an advisory turn',()=>{
  const p=project('trend','物流企业年底对账');
  assert.match(question(p).task,/先选题。intent=topics/);
  for(const text of ['直接写一集物流短剧','你觉得这剧怎么样','先讨论，不要写稿','按刚才的方案写一集']){
    assert.doesNotMatch(question(project('trend',text)).task,/先选题。intent=topics/);
  }
  assert.doesNotMatch(question({...p,topic_id:'chosen'}).task,/先选题。intent=topics/);
  const after=CloudCreative.request(p,{user_message:'试试看',conversation_context:[{role:'user',content:'刚才的选题'}]});
  assert.doesNotMatch(after.task,/先选题。intent=topics/);
});

test('ephemeral inspiration uses its selected series and mode without trusting generated routing or creating a second call',async t=>{
  const mock=t.mock.method(CloudJobs,'llmJSON',async(_,request,prompt)=>{
    assert.match(prompt,/精准获客/);
    assert.match(prompt,/合伙人签字前/);
    return {items:request.slots.map((s,i)=>({kind:'短剧',title:'窗口'+i,note:'出资清单',message:'写一集开店故事',series_id:'invalid'}))};
  });
  await assert.rejects(CloudInspiration.feed({},{director_mode:'unknown'}),e=>e.status===400);
  const batch=await CloudInspiration.feed({},{director_mode:'leads',series_id:'partners'});
  assert.ok(batch.items.every(x=>x.series_id==='partners'));
  assert.equal(mock.mock.callCount(),1);
});

test('the child script job keeps the director entry, resists a model-only host switch, and drops the legacy 30 second default',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'director-entry-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock',XIAODU_LLM_API_KEY:'mock',XIAODU_STANDALONE:true});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected external request'));
  const requests=[];
  const response={body:'先确认跨境订单日期。',intent:'script',operations:[{type:'settings',values:{format:'口播'}}],
    next_action:{type:'script',options:{revision_note:'口播，下单日期'}}};
  const story={title:'没到的那一笔',body:'founderZhe：那两千块，怎么像是少算了一回？\nxiaodu：你看这笔货款，是上月哪天进来的？\nfounderZhe：原来上月就到了，我得再对对那笔账。',source_ids:[]};
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push(payload);
    return {model:config.model,data:payload.capabilities?response:story};
  });
  const call=async(path,data)=>CloudAPI.handle(new Request('https://studio.example/api/'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)
  }),env,{});
  const post=async(...args)=>{
    const res=await call(...args),value=await res.json();
    assert.ok(res.ok,JSON.stringify(value));return value;
  };
  const run=async(p,kind,options)=>{
    let job=await post('jobs',{kind,project_id:p.id,expected_revision:p.revision,options});
    for(let i=0;i<8&&['queued','running'].includes(job.status);i++)job=await post('jobs/'+job.id+'/advance',{});
    assert.equal(job.status,'completed',JSON.stringify(job.error));
    return job;
  };
  const p=project('leads','先写一集','trade');
  await assert.rejects(call('projects',{name:'样片',format:'短剧',settings:{...p.settings,director_mode:'constructor'}}),e=>e.status===400);
  const created=await post('projects',{name:'样片',format:'短剧',settings:{...p.settings,planned_duration:30}});
  const creative=await run(created,'creative',{user_message:p.settings.production_brief});
  const saved=await CloudDB.get(env,'projects',created.id);
  assert.equal(saved.format,'短剧');
  await run(saved,'script',{format:saved.format,duration:30,source_creative_job_id:creative.id,revision_note:creative.result.next_action.options.revision_note});
  assert.equal(requests.length,2);
  for(const input of requests){
    assert.match(input.task,/精准获客/);
    assert.match(input.task,/同笔生意两种数/);
    assert.equal(input.series_context.series.id,'trade');
  }
  const final=requests[1];
  assert.equal(final.user_message,p.settings.production_brief);
  assert.doesNotMatch(final.revision_note||'',/口播/);
  assert.ok(final.drama_production.multipart);
  assert.equal(final.target_duration_seconds,undefined);
  assert.equal(final.speech_budget,undefined);
  const work=await CloudDB.get(env,'projects',saved.id);
  assert.equal(work.format,'短剧');
  assert.equal(work.settings.director_mode,'leads');
  assert.equal(work.script.body,story.body);
  const intentional=CloudCreative.apply(p,response,{user_message:'改成口播'});
  assert.equal(intentional.project_patch.format,'口播');
});
