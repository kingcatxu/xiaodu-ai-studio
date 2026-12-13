import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudStoryCraft as craft} from '../worker/story-craft.js';
import {CloudWorkflow as workflow} from '../worker/workflow.js';

const old=[
  '别拦，八万六我输好了！尾款不结，五点半那趟车就不带咱的配件了！',
  '你要把那一万八，再付一遍？',
  '机器再趴一天，我赔的还不止一万八！',
  '你请子都来清旧账，这台设备的预付款我已经核过了。'
];
const revised=['小都，我厂里那台切割机坏了，车间停了一上午。','要换配件？','供应商催我先结清设备尾款。请你们子都帮我查查，我记得付过一笔。'];
function episode(dialogue=old){
  return {
    format:'短剧',settings:{story_workflow_version:2,content_type:'business_story'},
    script:{
      title:'设备厂停工，老板请子都清旧账',
      body:dialogue.map((s,i)=>(i%2?'小都':'老板')+'：'+s).join('\n'),
      story_design:{hook:'工厂停工，供应商要求先结款才发配件。'}
    }
  };
}
const context=p=>workflow.quality(p).findings.filter(item=>item.code==='CRAFT_OPENING_CONTEXT');

test('a title, a director note and an explanation in later dialogue do not establish the opening',()=>{
  const p=episode(),before=structuredClone(p);
  const [issue]=context(p);
  assert.equal(issue.level,'warning');
  assert.equal(issue.stage,'script');
  assert.equal(issue.line,1);
  assert.equal(issue.field,'body');
  assert.match(issue.suggestion,/老板.*刚发生的事.*顾问/);
  assert.doesNotMatch(JSON.stringify(issue),/八万六|一万八/);
  assert.deepEqual(p,before);
});

test('the opening check follows the current shot text and links the first spoken shot',()=>{
  const p=episode(revised);
  p.scenes=[{id:'silent',text:''},...old.map((text,i)=>({
    id:'shot'+i,text,direction:{line:i+1,setting:'车间的机器坏了，老板找小都核账。'}
  }))];
  assert.equal(context(p)[0].scene_id,'shot0');
  p.script=episode().script;
  p.scenes[1].text=revised[0];
  assert.deepEqual(context(p),[]);
});

test('missing references are advisory, while a concrete event in either turn is enough',()=>{
  for(const line of ['八万六，今天转吗？','小都，86,000，你就这么打了？','这笔钱你还要我付两遍？','先别签！','你要把那一万八，再付一遍？']){
    assert.equal(context(episode([line,'还等什么？'])).length,1,line);
  }
  for(const dialogue of [
    revised,['八万六的设备款上周已经付清了，厂里怎么又收到了催款单？'],
    ['先别签！','平台把上周那批退款扣了两次。'],
    ['小都，这笔钱能退吗？','房东把你们的押金扣了？'],
    ['昨晚刚把店盘下来，今天门口就贴了张通知。']
  ])assert.deepEqual(context(episode(dialogue)),[]);
});

test('legacy, non-drama formats and restored dialogue are not prompted to change openings',()=>{
  const p=episode();
  for(const draft of [
    {...p,settings:{}},{...p,format:'口播'},{...p,script:{...p.script,original_dialogue_restored:true}},
    ...['knowledge_explainer','brand_intro'].map(content_type=>({...p,settings:{...p.settings,content_type}}))
  ])assert.deepEqual(context(draft),[]);
});

test('a hook in the second or third line allows room for the cause; only the first shot establishes the setting',()=>{
  const p=episode(revised);
  p.script.story_design.beats=[{line:1,role:'setup',action:'把故障机的照片递给小都',change:'交代停工'}];
  p.scenes=revised.map((text,i)=>({text,id:'s'+i,direction:{line:i+1}}));
  for(const line of [2,3]){
    p.script.story_design.beats[1]={line,role:'hook',action:'打开催款单',change:'核对余额'};
    assert.ok(!workflow.quality(p).findings.some(item=>item.code==='CRAFT_HOOK_LATE'&&item.level!=='info'));
  }
  const plan=craft.directorPlan(p);
  assert.match(plan.summary.manual[0],/只听前两句/);
  assert.match(plan.cue(0,true),/交代.*起因/);
  assert.doesNotMatch(plan.cue(1,true),/首镜/);
  assert.match(craft.writingGuide(p).opening,/片名.*不能代替对白/);
  assert.match(craft.writingGuide(p,{original_drama_text:'原文'}).opening,/保留原稿/);
  assert.equal(craft.writingGuide({...p,format:'口播'}).opening,undefined);
});
