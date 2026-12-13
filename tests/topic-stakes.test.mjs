import assert from 'node:assert/strict';
import test from 'node:test';
import {CloudIndustryPlanning as planning,buildTopicRequest,validateTopicBatch} from '../worker/topic-planning.js';

test('each sector rotates the human question and evidence with the actual business detail',()=>{
  for(const {id} of planning.industries){
    const batch=recent=>planning.schedule(6,{industry_id:id,recent});
    const first=batch([]),second=batch(first.map(item=>item.detail));
    assert.equal(new Set(first.map(row=>row.human_question)).size,6);
    assert.equal(new Set([...first,...second].map(row=>row.check)).size,12,id);
    for(const item of [...first,...second])assert.ok(item.check?.length>=5&&item.human_question.endsWith('？'),id);
    if(id==='trade')assert.match([...first,...second].find(x=>x.detail==='海外仓重复扣费').check,/包裹追踪号/);
    if(id==='retail')assert.match([...first,...second].find(x=>x.detail==='商铺转让').check,/储值承诺/);
  }
});

test('select the consequences of an owner decision without overwriting a specified business or forcing drama on a presenter',()=>{
  const focused=buildTopicRequest({},{topic_direction:'咖啡馆转让后老顾客的储值余额',format:'短剧'});
  assert.deepEqual(focused.industry_slots,[]);
  assert.match(focused.task,/守住什么承诺.*具体动作.*用户明确选题时保留主题/);
  assert.match(focused.diversity_requirements.conflict,/谁会付出什么代价/);
  for(const opts of [{format:'口播',creator_mode:'simple'},{content_type:'knowledge_explainer'},{content_type:'brand_intro'}]){
    const request=buildTopicRequest({},opts);
    assert.ok(!request.task.includes(planning.selection));
    assert.ok(request.industry_slots.every(row=>!row.human_question&&!row.check));
  }
});

const pressure='把承诺过免收的招牌制作费也装进请款单，老板为了赶付货款想反悔';
const turn='小都按回签范围把已经确认的九家门店单独请款';
const payoff='老板给师父打电话承认第十家招牌是自己答应送的';
const former={title:'这回我没跟您借钱',format:'短剧',story_design:{stake:pressure,turn,payoff}};
const options={format:'短剧',count:1};
const pitch={
  title:'师父的药房开业了',format:'短剧',category:'finance',story_structure:'choice',hook_type:'dialogue',
  angle:'招牌厂老板委托子都找连锁店催款，他担心开口会丢面子。小都分开请款。',conflict:pressure,
  editorial_brief:{turn_or_change:turn,payoff}
};
const fresh={
  title:'维修单怎么退回来了',format:'短剧',category:'contract',story_structure:'discovery',hook_type:'action',
  angle:'工厂老板想帮老客户垫付维修款，委托子都查为什么退单。小都找到费用的真正承担方。',conflict:'老板认为设备已经过保，担心影响交期要先付款',
  editorial_brief:{turn_or_change:'小都核实合同里整机和部件的保修期分别起算',payoff:'宁可多等两天也要和供货商重签维修单'}
};
test('new stories and topic generation share a bounded list of conflicts without passing scripts or private role notes',()=>{
  const ctx={
    recent_stories:[{...former,body:'不可泄露',story_design:{...former.story_design,private:'不可泄露'}},
      {title:'口播',format:'口播',story_design:former.story_design},
      {title:'介绍篇',content_type:'brand_intro',story_design:former.story_design}],
    topics:[{...pitch,id:'selected'},{...fresh,id:'other',source_ids:['不可泄露']}]
  };
  const frames=planning.novelty(ctx,{excludeId:'selected'});
  assert.deepEqual(frames,[{title:former.title,pressure:pressure.normalize('NFKC'),turn,payoff},
    {title:fresh.title,pressure:fresh.conflict.normalize('NFKC'),turn:fresh.editorial_brief.turn_or_change,payoff:fresh.editorial_brief.payoff}]);
  assert.equal(planning.novelty(ctx,{limit:1}).length,1);
  assert.equal(planning.novelty(ctx,{limit:0}).length,0);
  const request=buildTopicRequest(ctx,options);
  assert.deepEqual(request.recent_stories,planning.novelty(ctx));
  assert.doesNotMatch(JSON.stringify(request),/不可泄露|介绍篇/);
  for(const args of [{format:'口播'},{content_type:'brand_intro'},{content_type:'knowledge_explainer'}])
    assert.ok(!Object.hasOwn(buildTopicRequest(ctx,args),'recent_stories'));
});
test('avoid two recycled causal beats despite title, amount and industry changes while respecting a specified reprise',()=>{
  const ctx={recent_stories:[former]};
  const renamed={...fresh,editorial_brief:{
    turn_or_change:turn.replace('九家','十家'),
    payoff:payoff.replace('十家','十一家')
  }};
  assert.throws(()=>validateTopicBatch([renamed],ctx,options),/旧剧情/);
  assert.throws(()=>validateTopicBatch([pitch,renamed],{}, {...options,count:2}),/两处雷同/);
  assert.equal(validateTopicBatch([renamed],ctx,{...options,topic_direction:'沿用上一集的办法，换维修客户'}).length,1);
  assert.equal(validateTopicBatch([{...fresh,conflict:pressure}],ctx,options).length,1);
  assert.equal(validateTopicBatch([fresh],ctx,options).length,1);
});
test('unrestricted new commissions lead with professional action over a lecture, preserving every option and the source order for a requested direction',()=>{
  const vague={...pitch,editorial_brief:{turn_or_change:'小都提醒老板要注意风险',payoff:'老板听完表示感谢'}};
  const raw=[vague,fresh];
  assert.deepEqual(validateTopicBatch(raw,{}, {...options,count:2}).map(t=>t.title),[fresh.title,vague.title]);
  assert.deepEqual(validateTopicBatch(raw,{}, {...options,count:2,user_message:'按我给的顺序写'}).map(t=>t.title),[vague.title,fresh.title]);
  assert.deepEqual(raw.map(t=>t.title),[vague.title,fresh.title]);
});
