import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudDramaWriting as writing} from '../worker/drama-writing.js';
import {CloudStoryCraft as craft} from '../worker/story-craft.js';

const cast=['owner','xiaodu'];
const project={format:'短剧',settings:{story_workflow_version:2,creator_mode:'simple'}};

test('new commissions work as scenes without an obligatory salutation, stock price or product pitch',()=>{
  for(const guide of [writing.storyRule(),writing.discussionRule]){
    assert.match(guide,/老板的原判断有道理/);
    assert.match(guide,/谁何时知道什么/);
    assert.doesNotMatch(guide,/八万尾款|采购上月就换了/);
  }
  assert.match(craft.writingGuide(project).dialogue,/把术语翻成手头这笔生意/);
  assert.doesNotMatch(craft.writingGuide({...project,format:'口播'}).dialogue,/抢答/);
  assert.doesNotMatch(writing.storyRule({original:true}),/委托书|节奏示例/);
  assert.doesNotMatch(writing.storyRule({solo:true}),/两位当事人|反问/);
});

test('a long line performs a handoff exactly once, with the listener reacting only at the spoken cue',()=>{
  const first='我都查了两回了，这个纸箱是昨天出的库，物流那头也找到签收记录了。'+
    '我本来想着赶在客户下班前把这批货的账结了，偏偏发现他们又算了一次包装费。';
  const lines=[{speaker:'owner',text:first},{speaker:'xiaodu',text:'我帮你把两张单子的批次对一下。'}];
  const beat={line:1,role:'hook',action:'将结算单递给小都',change:'客户急着结账'};
  const script={scene_directions:[
    {line:1,actor_id:'owner',visible_actor_ids:cast,action:beat.action,interaction:'小都听到「包装费」才抬头',effect_hint:'轻微纸声',
      scene_cut:true,story_beat:beat,camera:'双人中景缓缓推近',emotion:'不甘',motivation:'不想背上额外费用'},
    {line:2,actor_id:'xiaodu',visible_actor_ids:cast,action:'把单据放到一起',interaction:'老板放开手'}
  ],story_design:{beats:[beat,{line:2,role:'setup'}]}};
  writing.prepare(script,lines);
  const rows=script.body.split('\n'),directions=script.scene_directions;
  assert.equal(rows.length,3);
  assert.equal(rows.slice(0,2).map(row=>row.slice(6)).join(''),first);
  assert.equal(directions.filter(d=>d.action===beat.action).length,1);
  assert.equal(directions.filter(d=>d.story_beat).length,1);
  assert.equal(directions.filter(d=>d.scene_cut).length,1);
  assert.match(rows[1],/包装费/);
  assert.doesNotMatch(directions[0].interaction,/包装费/);
  assert.match(directions[1].interaction,/包装费/);
  assert.equal(directions[1].effect_hint,'');
  assert.doesNotMatch(directions[1].camera,/推近/);
  assert.equal(directions[1].motivation,directions[0].motivation);
  assert.deepEqual(script.story_design.beats.map(b=>b.line),[1,3]);
  assert.deepEqual(directions.map(d=>d.line),[1,2,3]);
});

test('the next video gets physical state without quoted dialogue and distinguishes pickup from speaker change',()=>{
  const scenes=[{actor_id:'owner',text:'包装费怎么扣了两遍？',visible_actor_ids:cast,direction:{
    action:'老板递给小都一张蓝单，问：包装费怎么扣了两遍？',interaction:'小都听见“包装费”时手停住'}},
    {actor_id:'owner',visible_actor_ids:cast}];
  const continuation=craft.shotHandoff(scenes,1);
  assert.match(continuation,/蓝单.*手停住.*上一人/);
  assert.doesNotMatch(continuation,/包装费|两遍|听者刚才/);
  scenes[1].actor_id='xiaodu';
  assert.match(craft.shotHandoff(scenes,1),/听者刚才/);
  scenes[0].text='好';
  scenes[0].direction.action='老板收好红章';
  assert.match(craft.shotHandoff(scenes,1),/收好红章/);
  scenes[1].scene_cut=true;
  assert.equal(craft.shotHandoff(scenes,1),'');
});

test('an explicit framing or push-in is not contradicted by the compact framing fallback',()=>{
  const rows=cast.map((actor_id,i)=>({line:i+1,actor_id,visible_actor_ids:cast,source:'llm',camera:i?'从中景推至双人近景':'双人中远景'}));
  const raw=new Map(rows.map(d=>[d.line,{...d}]));
  const staged=craft.stageDialogue(rows,raw);
  assert.deepEqual(staged.map(d=>d.shot_size),['双人中远景','双人近景']);
  assert.deepEqual(craft.stageDialogue(rows,new Map(rows.map(d=>[d.line,d]))),rows);
});

test('review locates accidental prop resets and a promotional ending with no hard gate on intentional styles',()=>{
  const scripted={...project,scenes:['托你们查的账对过了吗？','我核过结算单了。','大家点赞关注。'].map((text,i)=>({
    text,id:'s'+i,actor_id:cast[i%2],visible_actor_ids:cast,direction:{line:i+1,action:i===1?'拿起文件夹':'把结算单递给小都'}
  }))};
  const warnings=()=>craft.quality(scripted).checks.filter(c=>['CRAFT_REPLAYED_ACTION','CRAFT_PROMO_ENDING'].includes(c.code));
  assert.deepEqual(warnings().map(c=>[c.severity,c.scene_id]),[['warning','s2'],['warning','s2']]);
  scripted.settings={...project.settings,ending_strategy:'soft_cta'};
  scripted.scenes[1].direction.scene_cut=true;
  assert.deepEqual(warnings(),[]);
  scripted.scenes[1].direction.scene_cut=false;
  scripted.format='口播';
  assert.deepEqual(warnings(),[]);
});
