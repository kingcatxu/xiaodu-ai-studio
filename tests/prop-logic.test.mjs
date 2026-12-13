import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudCreative} from '../worker/creative.js';
import {CloudDramaWriting as writing} from '../worker/drama-writing.js';
import {CloudMarket} from '../worker/market.js';

const sample='参考样本 7601143365614357800';
const message='请写一集经营短剧，老板委托子都核对新厂房地址。只取道具回扣，不采用夸张的金额推论和税务说法。'+sample;
const work={format:'短剧',settings:{creator_mode:'simple',content_type:'business_story',story_workflow_version:2,director_mode:'reference'}};
const draft='店主：厂房搬了，周五客户要验货，帮我办迁址。\n小都：这串钥匙是哪来的？\n店主：客户验货也得改期？';

test('a selected prop is used twice without requiring a dispute over ownership, money or tax',()=>{
  const first=CloudCreative.request(work,{user_message:message});
  assert.match(first.task,/道具回扣.*开场用它办事.*原始记录.*亲手复核.*结尾他再用这件东西/);
  assert.match(first.task,/只改标签.*都不算解决/);
  assert.match(first.task,/经历、冲突、对白和结局均须原创/);
  for(const original of [false,true]){
    const guide=CloudMarket.guide({message,original});
    assert.match(guide,/编号、来源.*不进剧本.*发布文案/);
    assert.doesNotMatch(guide,/7601143365614357800|暴躁老黄|两张椅子|有价格或归属争议的实物/);
  }
  assert.doesNotMatch(CloudMarket.guide({message:'写跨境电商核算短剧',original:true}),/已有的道具/);
});

test('the pitch and both writing passes distinguish business choices from formal conditions',()=>{
  for(const guide of [writing.discussionRule,writing.storyRule(),writing.storyRule({original:true})]){
    assert.ok(guide.includes(writing.evidenceRule));
    assert.match(guide,/怎么认识.*老板追问.*查给他看/);
    assert.match(guide,/生意和委托的手续分开查.*具体约定.*停工、停付或改期/);
    assert.match(guide,/不能单凭.*付款或一方口述.*认定权属.*当面核对.*原始记录.*自己选.*谁跟进/);
  }
  const edit=writing.storyRule({original:true});
  assert.match(edit,/改正从事实跳到结论.*不编造答复.*逐字锁定的部分不动/);
  const presenter=CloudCreative.request({...work,format:'口播'},{user_message:'讲解一下经营地址的常见问题。'});
  assert.ok(!presenter.task.includes(writing.evidenceRule));
});

test('compact output asks for a visible service result, protecting original dialogue and cast',()=>{
  const packet={drama_production:{multipart:true},original_drama_text:draft,
    output_schema:{properties:{scene_directions:{items:{properties:{line:{},action:{}}}},
      story_design:{properties:{beats:{}}},body:{}}}};
  writing.compact(packet);
  assert.equal(packet.original_drama_text,draft);
  assert.match(packet.task,/保留原发言者/);
  assert.match(packet.writing_guide.evidence_check,/锁定原文不改.*原始记录.*手续进度.*谁跟进.*发布文案/);
  assert.doesNotMatch(JSON.stringify(packet.writing_guide),/7601143365614357800/);
});
