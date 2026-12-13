import assert from 'node:assert/strict';
import test from 'node:test';
import {CloudIndustryPlanning as planning,buildTopicRequest} from '../worker/topic-planning.js';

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
