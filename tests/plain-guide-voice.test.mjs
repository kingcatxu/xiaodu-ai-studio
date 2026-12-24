import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudInspiration} from '../worker/inspiration.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudMarket} from '../worker/market.js';
import {CloudPractical} from '../worker/practical.js';
import {TOPIC_SYSTEM_PROMPT,buildTopicRequest,validateTopicBatch} from '../worker/topic-planning.js';

test('all inspiration lanes use conversational titles and notes in a single call per batch',async t=>{
  const lanes=[];
  t.mock.method(CloudJobs,'llmJSON',async(_env,request,prompt)=>{
    lanes.push(request.task);
    assert.match(prompt,/灵感卡.*大白话/);
    const names=['回单','发票','货款','平台结算','报销单','账本'];
    return {items:names.map((name,i)=>({
      kind:request.kinds?.[i%4],
      title:name+'如何进行核对？',
      note:'在此提醒大家，先找出'+name+'。',
      message:'请让小都带着大家看看'+name+'。'
    }))};
  });
  for(const options of [{},{practical_mode:'tutorial'},{comedy_mode:'duo'}]){
    const {items}=await CloudInspiration.feed({},options);
    assert.equal(items.length,6);
    assert.equal(items[0].title,'回单怎么核对？');
    assert.equal(items[0].note,'先找出回单。');
    assert.match(items[0].message,/请让小都带着大家看看回单。/);
    assert.doesNotMatch(items[0].message,/？。/);
  }
  assert.deepEqual(lanes,['home_inspiration','practical_inspiration','duo_inspiration']);
});

const topic={title:'两张单子如何进行核对？',angle:'在此提醒大家，先看付款人。',conflict:'如何进行确认？',
  category:'finance',story_structure:'discovery',hook_type:'object_clue',source_ids:['k1']};
test('spoken topic fields get a light edit without changing source IDs or quoted words',()=>{
  const ctx={knowledge:[{id:'k1'}]};
  for(const content_type of ['business_story','knowledge_explainer','brand_intro','practical_guide']){
    const options={content_type,count:1};
    assert.match(buildTopicRequest(ctx,options).editorial_requirements,/大白话/);
    const [result]=validateTopicBatch([topic],ctx,options);
    assert.equal(result.title,'两张单子怎么核对?');
    assert.equal(result.angle,'先看付款人。');
    assert.equal(result.conflict,'怎么确认?');
    assert.deepEqual(result.source_ids,['k1']);
    const angle='“在此提醒大家，先看付款人。”是他的原话。';
    assert.equal(validateTopicBatch([{...topic,angle}],ctx,options)[0].angle,angle.normalize('NFKC'));
    assert.throws(()=>validateTopicBatch([topic],{},options),/不存在的知识条目/);
  }
  assert.match(TOPIC_SYSTEM_PROMPT,/practical_guide.*正式入口/);
  assert.match(CloudMarket.guide({message:'合伙'}),/这笔钱到底谁出/);
  assert.doesNotMatch(CloudMarket.guide({message:'合伙',original:true}),/这笔钱到底谁出/);
});

test('an explicit everyday topic stays in the requested setting, without forced sales or unrelated industry slots',()=>{
  const options={creator_mode:'simple',format:'口播',user_message:'洗衣服后晾了一天，袖口怎么还湿着？',count:2};
  const request=buildTopicRequest({},options);
  assert.equal(request.everyday,true);
  assert.equal(request.direction,options.user_message.normalize('NFKC'));
  assert.deepEqual(request.industry_slots,[]);
  assert.deepEqual(request.trust_actions,[]);
  assert.equal(request.business_goal,undefined);
  assert.doesNotMatch(JSON.stringify(request.diversity_requirements),/子都|老板|财税代理|获客/);
  const proposals=[
    {...topic,title:'袖口还没干',angle:'把袖口翻出来再晾。',conflict:'袖口叠了几层？'},
    {...topic,title:'衣架挤成一排',angle:'挪开几件，给风留条道。',conflict:'晾衣杆上还能放下吗？',hook_type:'action'}
  ].map(row=>({...row,category:'operations',source_ids:[]}));
  const saved=validateTopicBatch(proposals,{},options);
  assert.ok(saved.every(row=>row.format==='口播'&&!row.audience.includes('经营者')));
  const story=buildTopicRequest({},{...options,format:'短剧',story_workflow_version:2});
  assert.equal(story.everyday,true);
  assert.doesNotMatch(story.task,/只写企业老板|市场样本只借结构/);
  assert.doesNotMatch(story.craft_policy.direction,/老板/);
  assert.equal(validateTopicBatch(proposals,{},{...options,format:'短剧'}).length,2);
  const store=buildTopicRequest({},{...options,user_message:'开洗衣店的老板怎么核对发票？'});
  assert.match(store.task,/委托外部财税代理公司/);
});

const lesson=request=>CloudPractical.request({settings:{production_brief:request,practical_mode:'tutorial'}},{},{});
test('a non-finance tutorial can mention a physical model and still rejects leaked prompt instructions',()=>{
  const task=lesson('教孩子折纸模型');
  assert.equal(task.refs.length,0);
  assert.match(CloudPractical.prompt,/大白话/);
  assert.match(CloudPractical.prompt,/法规、菜单和按钮名保留原字/);
  assert.doesNotMatch(task.payload.task,/老板|营业|受托/);
  const raw={title:'纸屋顶怎么折？',summary:'两条边都要贴着中间那条折痕。',audience:'学折纸的孩子',prepare:'一张正方形纸',
    trouble:'两边一高一低就展开重新折。',finish:'看两边是不是一样高。',steps:[
      {label:'压折痕',say:'把这张纸对折，再打开。',detail:'把左边和右边对齐，压一压再打开。',check:'中间有一条折痕。',visual:'用手压一次。'},
      {label:'折两角',say:'把上面两个角折到中间。',detail:'上面的两个角往里折，挨着中间那条线。',check:'两边在中间碰上。',visual:'把两个角折到中间。'},
      {label:'翻过来',say:'把纸模型翻过来，看看屋顶歪没歪。',detail:'把纸翻到另一面，检查两边的斜边。',check:'屋顶两边一样高。',visual:'把纸翻过来。'}
    ]};
  const script=CloudPractical.prepare(raw,task,'xiaodu');
  assert.equal(CloudPractical.matches(script),true);
  assert.match(script.body,/把纸模型翻过来/);
  raw.steps[2].say='我是一个语言模型，我会遵守要求。';
  assert.throws(()=>CloudPractical.prepare(raw,task,'xiaodu'),/编辑提示/);
});

test('the same-day payment check accepts its own natural example but still requires disambiguation',()=>{
  const task=lesson('同一天两笔付款，发哪张回单？');
  const raw={title:'发哪张回单？',summary:'把两份付款记录放一起看。',audience:'经办人',prepare:'付款记录和回单',
    trouble:'分不清先别发，问问经办人。',finish:'再对一次付款用途。',steps:[
      {label:'找记录',say:'光看金额分不出来。',detail:'找齐这一天的两份付款记录和回单。',check:'两笔记录都在。',visual:'摆两张纸。'},
      {label:'查用途',say:'一笔是定金，另一笔是尾款。',detail:'查当天的付款记录，找出写明用途的那一行。',check:'纸上圈出了定金。',visual:'指向第一张纸。'},
      {label:'再对一遍',say:'回单上写的，也是定金吗？',detail:'对照回单上的附言，看看有没有写这笔钱的用途。',check:'回单附言也写了定金。',visual:'把回单放在旁边。'}
    ]};
  assert.ok(task.payload.checks.some(item=>item.includes(raw.steps[0].say.slice(0,-1))));
  assert.ok(CloudPractical.matches(CloudPractical.prepare(raw,task,'xiaodu')));
  raw.steps[0].say='先把两张回单拿出来。';
  assert.throws(()=>CloudPractical.prepare(raw,task,'xiaodu'),/金额也相同/);
});
