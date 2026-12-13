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
    assert.match(prompt,/委托外部财税代理公司子都/);
    assert.match(prompt,/税务疑点、市监登记差异只作委托起因/);
    assert.ok(payload.characters.every(x=>x.id==='xiaodu'||x.relationship.includes('客户老板')));
    for(const slot of payload.slots){
      assert.equal(slot.cast.length,2);
      assert.equal(slot.cast[1],'xiaodu');
      assert.ok(payload.characters.some(x=>x.id===slot.cast[0]&&x.relationship.includes('客户老板')));
      assert.match(slot.decision,/老板委托子都.+顾问/);
      assert.doesNotMatch(slot.detail+slot.decision,/员工|工资|提成|排班|老板和财务|监管窗口/);
    }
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
    assert.match(item.message,/老板委托外部财税代理公司子都/);
    assert.match(item.message,item.kind==='口播'?/小都单人讲清受托查办/:/只演委托方老板与子都的小都两人/);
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

test('a renamed commission cannot reuse the same professional intervention and ending in the transient feed',async t=>{
  const model=t.mock.method(CloudJobs,'llmJSON',async(_env,{slots})=>({items:slots.map(({industry},i)=>({
    title:'第'+i+'个标题',kind:'短剧',
    note:'小都分清有回签的门店和暂时有争议的那家',
    message:'请写一集'+industry+'短剧。老板委托子都向旧客户催收'+(i+3)+'万元招牌制作费，小都按回签范围把已经确认的门店单独请款，老板亲自去说明未结的那一笔。'
  }))}));
  await assert.rejects(post({series_id:'fork',industry_id:'creative'}),error=>error.status===502&&error.message.includes('相同的委托'));
  assert.equal(model.mock.callCount(),1);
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

test('cross-border sales and domestic live shopping have different transactions and rotate independently',async t=>{
  const model=provider(t);
  const previous_industries=CloudInspiration.industries.filter(x=>x.id!=='trade').slice(0,6).map(x=>x.name);
  assert.ok(previous_industries.includes('电商直播'));
  const first=await (await post({previous_industries})).json();
  assert.ok(first.items.some(x=>x.industry==='跨境电商与外贸'));
  const {items}=await (await post({industry_id:'trade'})).json();
  assert.ok(items.every(x=>x.message.includes('跨境电商与外贸')));
  assert.ok(model.mock.calls.at(-1).arguments[1].slots.some(x=>/海外仓|跨境/.test(x.detail)));
});

test('even three topics cover outsourced loss prevention, tax and registration work',()=>{
  for(const count of [3,6,12]){
    const {industry_slots:slots}=buildTopicRequest({},{count,format:'短剧'});
    assert.equal(new Set(slots.map(x=>x.industry)).size,count);
    const decisions=slots.map(x=>x.decision).join('|');
    assert.ok(slots.every(x=>x.decision.includes('老板委托子都')));
    assert.match(decisions,/及时止损/);
    assert.match(decisions,/税务申报疑点/);
    assert.match(decisions,/市监登记信息/);
    if(count>=6)assert.match(decisions,/拒绝违规委托/);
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
  assert.match(focused.task,/委托外部财税代理公司子都/);
  assert.match(focused.diversity_requirements.cast,/仅填一位委托方老板/);
  for(const options of [{audience:'酒店老板'},{user_message:'只看餐饮'},{content_type:'brand_intro'},{content_type:'knowledge_explainer'}]){
    assert.deepEqual(buildTopicRequest({},options).industry_slots,[]);
  }
  const series_context=CloudSeries.context({settings:{series:{id:'partners',facts:'二人合开工厂'}}});
  const sequel=buildTopicRequest({series_context});
  assert.deepEqual(sequel.industry_slots,[]);
  assert.equal(sequel.series_context.facts,'二人合开工厂');
  assert.match(sequel.diversity_requirements.cast,/不改变委托关系/);
});

test('a batch varies how the advisor earns trust even for one client industry or one continuing series',async t=>{
  const model=provider(t);
  await post({industry_id:'software',series_id:'fork'});
  const [,payload,prompt]=model.mock.calls[0].arguments;
  assert.equal(model.mock.callCount(),1);
  const series_context=CloudSeries.context({settings:{series:{id:'partners',facts:'二人合开工厂'}}});
  for(const batch of [payload,buildTopicRequest({},{count:12}),buildTopicRequest({},{topic_direction:'续费结算'}),buildTopicRequest({series_context})]){
    assert.equal(batch.trust_actions.length,batch.count);
    assert.equal(new Set(batch.trust_actions).size,batch.count);
    for(let i=0;i<batch.count;i+=6){
      const six=batch.trust_actions.slice(i,i+6).join(' ');
      assert.match(six,/暂不能下结论|无权代定/);
      assert.match(six,/多余的委托|少让老板跑一趟/);
      assert.match(six,/复查|反馈/);
      assert.match(six,/反常细节|亲手试出/);
    }
  }
  for(const instruction of [prompt,TOPIC_SYSTEM_PROMPT]){
    assert.match(instruction,/每题只取一个动作/);
    assert.match(instruction,/老板随后做的事/);
    assert.match(instruction,/不编业绩、客户证言或保证结果/);
  }
  for(const options of [{content_type:'knowledge_explainer'},{content_type:'brand_intro'},{creator_mode:'simple',format:'口播'}]){
    assert.deepEqual(buildTopicRequest({},options).trust_actions,[]);
  }
});

test('a complete commission is sent verbatim and partial requests receive only the missing context',async t=>{
  const messages=[
    '请写一条软件服务短剧，老板委托子都查续费，小都划掉已包含的维护费，老板把多算的钱从报价里扣掉。',
    '写一条软件服务情景剧，阿哲找子都算续费，小都演示两种方案，阿哲改选按月付。',
    '请写软件服务小故事，老板委托子都核实进度款，小都挑出未验收的那期，老板重新排付款计划。',
    '请写软件服务口播，老板委托子都复核续费，小都单人示范怎样看免费维护期。',
    '请写短剧，老板委托子都查新报价，小都帮他把重复项目划掉。',
    '请写软件服务情景剧，老板委托子都算清预付成本，重新报价。'
  ];
  const model=t.mock.method(CloudJobs,'llmJSON',async(_env,{kinds})=>({items:messages.map((message,i)=>({
    message,title:'角度'+i,note:'看清报价里多算的项目',kind:kinds[i%kinds.length]
  }))}));
  const {items}=await (await post({industry_id:'software'})).json();
  assert.equal(model.mock.callCount(),1);
  assert.deepEqual(items.slice(0,4).map(item=>item.message),messages.slice(0,4));
  assert.equal(items[4].message.replace(/^背景为软件服务。/,''),messages[4]);
  assert.ok(items[4].message.includes('软件服务'));
  assert.match(items[5].message,/小都/);
  assert.ok(items[5].message.endsWith(messages[5]));
  for(const {message} of items){
    assert.equal(message.split('子都').length,2);
    assert.equal(message.split('小都').length,2);
    assert.equal(message.split('软件服务').length,2);
  }
});
