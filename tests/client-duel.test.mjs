import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudClientDuel as duel} from '../worker/client-duel.js';
import {CloudStoryCraft} from '../worker/story-craft.js';
import {buildTopicRequest} from '../worker/topic-planning.js';
import {harness} from './creative-ui-harness.mjs';

const settings={content_type:'business_story',story_workflow_version:2};
const project={format:'短剧',settings};
test('active business stakes from topic selection, including nonstandard endings',()=>{
  for(const format of ['短剧','情景剧','漫剧','小故事']){
    const plan=buildTopicRequest({},{format});
    assert.match(plan.task,/霸总 × 小都.*谁会付代价.*直接换题/);
    assert.match(plan.editorial_requirements,/当场停手/);
    assert.doesNotMatch(plan.task,/钥匙|门牌|找地址/);
  }
  assert.match(duel.guide({id:'fork'}),/两条路线.*不能两次/);
  assert.match(duel.guide({id:'choice'}),/停手.*留给观众/);
  assert.match(duel.guide(),/改口/);
  for(const opts of [{format:'口播'},{content_type:'brand_intro'},{content_type:'knowledge_explainer'},{format:'短剧',user_message:'只演老板和陈姐'}]){
    assert.ok(!buildTopicRequest({},opts).task.includes('霸总 × 小都'));
  }
});
test('existing original scripts and manual casting keep their own direction',()=>{
  const eligible=options=>duel.applies({project,...options});
  assert.ok(eligible({}));
  for(const message of ['不夸张税务后果','不要夸张金额','不要夸张的法律后果','不采用夸张的金额推论和税务说法'])assert.ok(eligible({message}));
  assert.equal(eligible({message:'表演不要夸张'}),false);
  for(const override of [{original:true},{solo:true},{content:'brand_intro'},{format:'口播'},
    {manualIds:['xiaodu','accountantChen']},{manualIds:['owner','clientXu']},
    ...['不想搞笑','原文不动','保留原文','不要小都','别演霸总','让陈姐当顾问'].map(message=>({message}))]){
    assert.equal(eligible(override),false,JSON.stringify(override));
  }
  assert.ok(eligible({manualIds:['xiaodu','founderZhe']}));
  assert.ok(eligible({original:true,message:'让小都拿回主动'}));
  assert.ok(eligible({project:{...project,script:{client_duel:true}},original:true}));
});
test('role relationship is independent of catchphrases, the speaker at the turn and the opening order',()=>{
  const guide=CloudStoryCraft.writingGuide(project);
  assert.match(duel.writing,/经办本领拿回主动/);
  assert.match(duel.writing,/她听不到老板心里的话/);
  assert.match(guide.dialogue,/遮住姓名试读/);
  assert.doesNotMatch(duel.writing+guide.dialogue+duel.guide(),/必须主动打断|开头抢着|先.*再用一句短话|一个人抢答/);
  const p={...project,script:{client_duel:true,body:'小都：对面只回了九家。\n阿哲：我做了十家。\n阿哲：我怎么跟他开口？\n小都：先结他签过的。',story_design:{beats:[
    {line:1,role:'pressure',change:'少一间店的付款确认'},
    {line:3,role:'turn',action:'小都将九份回签单独列明',change:'老板知道不用等最后一家'},
    {line:4,role:'payoff',action:'阿哲把请款单发过去',change:'分开请款'}
  ]}}};
  const check=()=>CloudStoryCraft.quality(p).checks.filter(c=>c.code==='CRAFT_CLIENT_DUEL');
  assert.deepEqual(check(),[]);
  p.script.story_design.beats.pop();
  assert.equal(check().length,1);
  p.script.original_dialogue_restored=true;
  assert.deepEqual(check(),[]);
});
test('advisory checks and the director view use the actual sequence, with no draft mutation',()=>{
  const beats=[{line:1,role:'pressure',change:'承诺<加倍>'},{line:2,role:'turn',change:'小都让他读客户的回话'},{line:3,role:'payoff',change:'老板另筹资金'}];
  const p={...project,script:{client_duel:true,body:'店主：奖金翻倍！\n小都：明早的布款呢？\n店主：我拿自己的钱。',story_design:{beats,stake:'明天开工'},scene_directions:['owner','xiaodu','owner'].map((actor_id,i)=>({line:i+1,actor_id}))}};
  const warning=()=>CloudStoryCraft.quality(p).checks.find(c=>c.code==='CRAFT_CLIENT_DUEL');
  const before=structuredClone(p);
  assert.equal(warning(),undefined);
  assert.deepEqual(p,before);
  const ui=harness();
  ui.box.work=p;
  const render=()=>ui.run('clientStoryMarkup(work)');
  assert.match(render(),/霸总 × 小都.*明天开工.*第 1 句.*&lt;加倍&gt;.*小都反制.*第 2 句.*决定有变.*第 3 句/);
  p.script.scene_directions=[];
  assert.equal(warning(),undefined);
  beats[2].role='pressure';
  assert.equal(warning().line,3);
  assert.match(warning().message,/又下/);
  beats.pop();
  assert.equal(warning().severity,'warning');
  beats.pop();
  assert.match(warning().message,/小都/);
  p.script.client_duel=false;
  assert.equal(warning(),undefined);
  assert.doesNotMatch(render(),/霸总/);
});
