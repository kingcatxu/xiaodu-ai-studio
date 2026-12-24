import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudPerformance} from '../worker/performance.js';

const actors=[{id:'xiaodu',name:'小都',voice:{speed:1,pitch:-1,volume:1.1}},{id:'owner',name:'店主'}];
const line=(text,direction={})=>({actor_id:'xiaodu',text,direction});
const plan=(scenes,delivery_style='lively',settings={})=>
  CloudPerformance.plan(scenes,actors,{delivery_style,...settings});

test('the same copy has an opening, a quick question, a turn, a measured figure, a reveal and a clean landing',()=>{
  const scenes=[
    line('工程做完了，钱也付了。'),line('谁去工地干过活？！'),line('可是，名单压根对不上。'),
    line('开票金额都快到五百万了。'),line('真相就藏在转账记录里。'),line('拿出合同，把人和账对上。')
  ];
  const before=structuredClone({scenes,actors});
  const takes=plan(scenes);
  assert.deepEqual(takes.map(t=>t.delivery.beat),['open','question','turn','count','reveal','close']);
  const [open,question,turn,count,reveal,close]=takes;
  assert.ok(open.tts.speed>1.1&&question.tts.speed>turn.tts.speed);
  assert.ok(reveal.tts.pause_ms>question.tts.pause_ms&&close.tts.pause_ms<reveal.tts.pause_ms);
  assert.ok(count.tts.speed<=1.1&&count.tts.pause_ms>=110);
  assert.match(question.tone,/疑问词/);
  assert.match(reveal.tone,/结论落重/);
  assert.match(count.tone,/数字分组/);
  for(const t of takes){
    assert.ok(t.prompt.includes(t.tone));
    assert.ok(t.delivery.emphasis&&t.delivery.label);
    assert.ok(Number.isInteger(t.tts.pause_ms)&&t.tts.pause_ms>0&&t.tts.pause_ms<200);
  }
  assert.deepEqual(plan(scenes),takes);
  assert.deepEqual({scenes,actors},before);
});

test('natural, lively and punchy change speed and tail independently of pitch and gain',()=>{
  const scenes=[line('看这里。'),line('先把付钱的记录找出来。'),line('听清了。'),line('你再看最后一行。')];
  const modes=['natural','lively','punchy'].map(style=>plan(scenes,style));
  assert.deepEqual(modes.map(takes=>takes[1].tts.speed),[1.02,1.15,1.24]);
  assert.deepEqual(modes.map(takes=>takes[1].tts.pause_ms),[95,70,50]);
  for(const [,normal,stress] of modes){
    assert.ok(stress.tts.speed>normal.tts.speed);
    assert.ok(stress.tts.pause_ms<normal.tts.pause_ms);
    assert.deepEqual(Object.keys(stress.tts).sort(),['pause_ms','speed']);
  }
  const [fast]=CloudPerformance.plan(scenes,[{id:'xiaodu',voice:{speed:1.3}}],{delivery_style:'punchy'});
  assert.ok(fast.tts.speed*1.3<=1.4);
  const [faster]=CloudPerformance.plan(scenes,[{id:'xiaodu',voice:{speed:1.6}}],{delivery_style:'punchy'});
  assert.equal(faster.tts.speed,1);
});

test('numeric questions keep the question shape while sensitive subjects override a dramatic hook',()=>{
  for(const figure of ['500万元','五百万','百分之十三','１３９家','二〇二四年']){
    const [take]=plan([line('为什么是'+figure+'？')],'punchy');
    assert.equal(take.delivery.beat,'question');
    assert.ok(take.tts.speed<=1.15&&take.tts.pause_ms>=110);
    assert.match(take.tone,/疑问词.*数字和单位/);
  }
  for(const scene of [line('三名工人遇难了！'),line('我还是没见到他。',{emotion:'悲伤'}),line('受害者怎么办？')]){
    const [take]=plan([scene],'punchy');
    assert.equal(take.delivery.beat,'soft');
    assert.ok(take.tts.speed<=1.04&&take.tts.pause_ms>=150);
    assert.match(take.tone,/放柔起声/);
    assert.doesNotMatch(take.tone,/冲劲|上挑|带笑/);
  }
});

test('a speaker can fix speed while acting, reaction, expression and the next actor keep their own delivery',()=>{
  const scenes=[line('你凭什么这么说？',{emotion:'愤怒',intensity:4,visible_actor_ids:['xiaodu','owner']}),
    {actor_id:'owner',text:'不对！听我说。'}];
  const [question,answer]=plan(scenes,'punchy',{actor_voice_overrides:{xiaodu:{speed:.93}}});
  assert.equal(question.tts.speed,1);
  assert.equal(question.delivery.fixed_speed,true);
  assert.match(question.tone,/压住火气/);
  assert.ok(question.action&&question.reaction&&question.tts.pause_ms>0);
  assert.equal(answer.delivery.fixed_speed,false);
  assert.equal(answer.delivery.beat,'rebuttal');
  assert.ok(answer.tts.speed>1.2);
  const [manual]=plan(scenes,'punchy',{actor_performance_overrides:{xiaodu:'低声慢说，轻轻摇头'}});
  assert.deepEqual(manual.tts,{speed:1,pause_ms:0});
  assert.equal(manual.tone,'低声慢说');
  const [onlyPitch]=plan(scenes,'lively',{actor_voice_overrides:{xiaodu:{pitch:-2}}});
  assert.equal(onlyPitch.delivery.fixed_speed,false);
  assert.ok(onlyPitch.tts.speed>1.1);
});

test('branding and existing projects without a selected style retain the original voice profile',()=>{
  const intro={...line('欢迎回来。'),brand_role:'intro'};
  assert.deepEqual(plan([intro],'punchy'),CloudPerformance.plan([intro],actors,{}));
  const scenes=[line('你觉得呢？')];
  const legacy=CloudPerformance.plan(scenes,actors,{});
  assert.equal(legacy[0].delivery,undefined);
  assert.deepEqual(plan(scenes,'__proto__'),legacy);
  assert.deepEqual(plan(scenes,'unknown'),legacy);
});
