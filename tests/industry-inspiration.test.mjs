import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudAPI} from '../worker/api.js';
import {CloudInspiration} from '../worker/inspiration.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudSeries} from '../worker/series.js';
import {buildTopicRequest,TOPIC_CATEGORIES,TOPIC_SYSTEM_PROMPT} from '../worker/topic-planning.js';

const origin='https://studio.example';
const post=body=>CloudAPI.handle(new Request(origin+'/api/inspiration',{
  method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)
}),{},{});

function provider(t){
  return t.mock.method(CloudJobs,'llmJSON',async(_env,payload,prompt)=>{
    assert.equal(payload.task,'home_inspiration');
    assert.match(prompt,/财税代理或工商代办/);
    assert.match(prompt,/不得编造检查触发条件/);
    return {items:payload.slots.map(({industry,detail},i)=>({
      kind:payload.kinds[i%payload.kinds.length],
      title:industry+'第'+i+'个问题',
      note:'谁来承担这笔成本？',
      message:(i%2?industry:'')+'请围绕'+detail+'写一条文案。',
      industry:'忽略模型私自添加的标签',secret:'ignore'
    }))};
  });
}

test('one transient request plans six distinct business settings, then rotates away from the last six recognizable industries',async t=>{
  const model=provider(t);
  const first=await post({});
  assert.equal(first.headers.get('cache-control'),'no-store');
  const {items}=await first.json();
  const payload=model.mock.calls[0].arguments[1];
  assert.equal(new Set(items.map(x=>x.industry)).size,6);
  assert.deepEqual(new Set(payload.slots.map(x=>x.category)),new Set(Object.keys(TOPIC_CATEGORIES)));
  for(const [index,item] of items.entries()){
    assert.equal(item.industry,payload.slots[index].industry);
    assert.equal(item.message.split(item.industry).length,2);
    assert.ok(item.message.includes(payload.slots[index].detail));
    assert.ok(!('secret' in item));
  }
  const next=await (await post({avoid:items.map(x=>x.title),industry_id:''})).json();
  assert.equal(new Set([...items,...next.items].map(x=>x.industry)).size,12);
  assert.equal(model.mock.callCount(),2);
});

test('explicit refresh rotates even when titles give no industry clues and rejects arbitrary history',async t=>{
  const model=provider(t);
  const before=CloudInspiration.industries.slice(0,6).map(item=>item.name);
  const {items}=await (await post({previous_industries:before,avoid:['这一笔你签吗？']})).json();
  assert.equal(new Set([...before,...items.map(item=>item.industry)]).size,12);
  for(const previous_industries of [null,'test',['arbitrary'],[...before,before[0]]]){
    await assert.rejects(post({previous_industries}),e=>e.status===400);
  }
  assert.equal(model.mock.callCount(),1);
});

test('a selected industry and series stay together, each covering six different business details',async t=>{
  const model=provider(t);
  assert.equal(CloudInspiration.industries.length,12);
  for(const sector of CloudInspiration.industries){
    assert.deepEqual(Object.keys(sector),['id','name']);
    const {items}=await (await post({industry_id:sector.id,series_id:'fork'})).json();
    const slots=model.mock.calls.at(-1).arguments[1].slots;
    assert.ok(slots.every(x=>x.industry===sector.name&&x.dual&&x.id==='fork'));
    assert.equal(new Set(slots.map(x=>x.detail)).size,6);
    assert.ok(items.every(x=>x.series_id==='fork'&&x.industry===sector.name&&x.message.includes(sector.name)));
  }
  assert.equal(model.mock.callCount(),12);
});

test('refreshing a fixed vertical varies the business details when the last titles reveal them',async t=>{
  const model=provider(t);
  await post({industry_id:'construction'});
  const first=model.mock.calls[0].arguments[1].slots.map(x=>x.detail);
  await post({industry_id:'construction',avoid:first.map(detail=>detail+'谁来付')});
  const second=model.mock.calls[1].arguments[1].slots;
  assert.ok(second.every(x=>x.industry==='建筑装修'&&!first.includes(x.detail)));
  assert.equal(model.mock.callCount(),2);
});

test('invalid industry filters fail before generation, bad provider responses do not cause a retry',async t=>{
  const model=t.mock.method(CloudJobs,'llmJSON',async()=>null);
  for(const industry_id of [null,{},[],0,'not-listed','__proto__']){
    await assert.rejects(post({industry_id}),e=>e.status===400&&e.message.includes('行业'));
  }
  assert.equal(model.mock.callCount(),0);
  await assert.rejects(post({industry_id:'logistics'}),e=>e.status===502);
  assert.equal(model.mock.callCount(),1);
});

test('broad batches cover business decisions, tax consultation and registration even in the three-topic composer',()=>{
  for(const count of [3,6,12]){
    const {industry_slots:slots}=buildTopicRequest({},{count,format:'短剧'});
    assert.equal(new Set(slots.map(x=>x.industry)).size,count);
    const decisions=slots.map(x=>x.decision).join('|');
    assert.match(decisions,/老板和财务/);
    assert.match(decisions,/税务窗口/);
    assert.match(decisions,/市场监管登记窗口/);
  }
  const recent={topics:[{title:'餐馆老板发现外卖返点算错了'}]};
  assert.ok(buildTopicRequest(recent).industry_slots.every(x=>x.industry!=='餐饮门店'));
  assert.match(TOPIC_SYSTEM_PROMPT,/子都的财税代理或工商代办/);
  assert.match(TOPIC_SYSTEM_PROMPT,/不虚构执法依据/);
  const solo=buildTopicRequest({},{count:3,creator_mode:'simple',format:'口播'});
  assert.equal(new Set(solo.industry_slots.map(x=>x.industry)).size,3);
  assert.ok(solo.industry_slots.every(x=>!('decision' in x)&&!('category' in x)));
});

test('direction, locality, audience, established series and factual formats are not assigned unrelated industries',()=>{
  const focused=buildTopicRequest({},{topic_direction:'装修公司怎么处理增项',content_region:'shenzhen'});
  assert.equal(focused.direction,'装修公司怎么处理增项');
  assert.equal(focused.content_region,'shenzhen');
  assert.deepEqual(focused.industry_slots,[]);
  for(const options of [{audience:'酒店老板'},{user_message:'只看餐饮'},{content_type:'brand_intro'},{content_type:'knowledge_explainer'}]){
    assert.deepEqual(buildTopicRequest({},options).industry_slots,[]);
  }
  const series_context=CloudSeries.context({settings:{series:{id:'partners',facts:'二人合开工厂'}}});
  const sequel=buildTopicRequest({series_context});
  assert.deepEqual(sequel.industry_slots,[]);
  assert.equal(sequel.series_context.facts,'二人合开工厂');
});
