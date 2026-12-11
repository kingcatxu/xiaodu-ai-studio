import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudEffects} from '../worker/effects.js';

const project=(style='auto')=>({name:'退款核对',settings:{video_engine:'happywan',happywan_mode:'audio_track',effects_style:style},scenes:[
  {id:'s1',actor_id:'owner',text:'小都，月底对账怎么总差一笔？',prompt:'店主坐在柜台边询问。',duration:4},
  {id:'s2',actor_id:'xiaodu',text:'先别急，按每笔订单核对退款和到账记录。',prompt:'小都展示对账表。',duration:6},
  {id:'s3',actor_id:'owner',text:'找到了，退款凭据在这里！',prompt:'店主找到遗漏的凭据。',duration:4},
]});

test('scene planning adds restrained accents for bookkeeping, not unrelated transformations',()=>{
  const p=project(),before=JSON.stringify(p.scenes);CloudEffects.apply(p);
  assert.equal(JSON.stringify(p.scenes),before);
  assert.equal(p.settings.effects_plan.duration,14);
  assert.deepEqual(p.settings.effects_plan.scenes.map(s=>s.start),[0,4,10]);
  const events=p.settings.effects_plan.scenes.flatMap(s=>s.effects);
  assert(events.some(e=>e.kind==='push_in'&&e.delivery==='export'));
  assert(events.some(e=>e.kind==='keyword'&&e.delivery==='export'));
  assert(!events.some(e=>['outfit','portal','clone','voice_character','reverse','whoosh'].includes(e.kind)));
  assert.equal(p.settings.effects_plan.timing,'script_estimate');
});

test('explicit scene actions become model directions; concrete packaging remains separate',()=>{
  const p=project('story');p.scenes[1].text='走进门下一秒出现在海边，通过传送门完成瞬移。';
  p.scenes[2].text='找到了，搜索框显示退款提示。';
  CloudEffects.apply(p);
  assert(p.settings.effects_plan.scenes[1].effects.some(e=>e.kind==='portal'&&e.delivery==='model'));
  assert(p.settings.effects_plan.scenes[1].effects.some(e=>e.kind==='whoosh'&&e.delivery==='export'));
  assert(p.settings.effects_plan.scenes[2].effects.some(e=>e.kind==='search_box'&&e.delivery==='export'));
  const prompt=CloudEffects.generationInstructions(p);
  assert(prompt.includes('烟雾')&&prompt.includes('不改变人声音轨的速度和方向'));
  assert(prompt.includes('关键词与轻提示音由工作台导出时添加'));
  assert(!prompt.includes('已经完成')&&!prompt.includes('验收通过'));
});

test('disabling effects removes every post event and every creative generation direction',()=>{
  const p=project('off');p.settings.effects_brief='瞬移、分身、机器人音、搜索框';CloudEffects.apply(p);
  assert(p.settings.effects_plan.scenes.every(s=>s.effects.length===0));
  assert.equal(p.settings.effects_style,'off');
  assert(!CloudEffects.generationInstructions(p).includes('分身'));
});

test('negative requests do not activate a named effect and style changes do not mutate source dialogue',()=>{
  const p=project('subtle');p.settings.effects_brief='不要瞬移。不要分身。不要机器人音。';CloudEffects.apply(p);
  assert(!p.settings.effects_plan.scenes.flatMap(s=>s.effects).some(e=>['portal','clone','voice_character'].includes(e.kind)));
  p.scenes[0].duration=5;CloudEffects.apply(p);
  assert.deepEqual(p.settings.effects_plan.scenes.map(s=>s.start),[0,5,11]);
  for(const s of p.settings.effects_plan.scenes)for(const e of s.effects){
    assert(e.start>=s.start&&e.start+e.duration<=s.start+s.duration+.001);
    assert(e.duration>0);
  }
});

test('prohibitions after commas or subjects do not become visual or voice requests',()=>{
  for(const brief of ['保持小都固定音色，不要变声','声音不变声','只改变画面，禁止机器人音','轻推镜，不要瞬移、分身','人物保持不换装']){
    const p=project('story');p.settings.happywan_mode='voice_reference';p.settings.effects_brief=brief;
    const effects=CloudEffects.plan(p).scenes.flatMap(s=>s.effects);
    assert(!effects.some(e=>['voice_character','portal','clone','outfit'].includes(e.kind)),brief);
  }
  const p=project('story');p.settings.effects_brief='背景从卧室变成海边，不要变声';
  assert(CloudEffects.plan(p).scenes[0].effects.some(e=>e.kind==='background_change'));
});

test('fixed-IP B never adds automatic voice transformations or trusts an old voice-effect plan',()=>{
  const p=project('story');p.settings.effects_brief='机器人音、萝莉音、大叔音、变声，搜索框';
  p.scenes[1].prompt='小都模仿机器人音讲解退款记录。';
  const planned=CloudEffects.plan(p),events=planned.scenes.flatMap(s=>s.effects);
  assert.equal(planned.voice_policy,'reference_only');
  assert(!events.some(e=>e.kind==='voice_character'));
  assert(events.some(e=>e.kind==='search_box'));
  p.settings.effects_plan={version:1,style:'story',scenes:[{index:1,start:0,duration:4,effects:[{delivery:'model',description:'LEGACY_VOICE_TRANSFORMATION'}]}]};
  const prompt=CloudEffects.generationInstructions(p);
  assert(!prompt.includes('LEGACY_VOICE_TRANSFORMATION'));
  assert(prompt.includes('不使用变声')&&prompt.includes('不从动物外形'));
  assert(!prompt.includes('仅在明确剧情中安排角色声音变化'));
});
