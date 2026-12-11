import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudEffects} from '../worker/effects.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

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

function brandedProject(style='off'){
  const p=project(style);p.settings.brand_bookends=true;p.settings.brand_bookends_version=1;
  p.scenes.unshift({id:'intro',actor_id:'xiaodu',brand_role:'intro',text:'大家好，我是小都。',duration:2});
  p.scenes.push({id:'outro',actor_id:'xiaodu',brand_role:'outro',text:'关注小都，企业经营不迷路。',duration:4});
  return CloudEffects.apply(p);
}
function effectsRuntime(){const box={window:{}};vm.createContext(box);vm.runInContext(readFileSync(new URL('../web/effects.js',import.meta.url),'utf8'),box);return box.window.StudioEffects;}

test('fixed bookends retain real export packaging when optional story effects are off',()=>{
  const p=brandedProject(),plan=p.settings.effects_plan;
  assert.equal(plan.brand_policy,'fixed_bookends');
  assert.deepEqual(plan.scenes.map(s=>s.effects.filter(e=>e.delivery==='export').map(e=>e.kind)),[['brand_intro','whoosh'],[],[],[],['brand_outro','chime']]);
  assert.deepEqual(plan.scenes[0].effects[0].start,0);
  assert.equal(plan.scenes.at(-1).effects[0].start+plan.scenes.at(-1).effects[0].duration,20);
  const prompt=CloudEffects.generationInstructions(p);
  assert(prompt.includes('大家好，我是小都。')&&prompt.includes('关注小都，企业经营不迷路。'));
  assert(prompt.includes('不能替代小都说出这两句完整对白'));
  assert(prompt.includes('不使用变声'));
  const once=JSON.stringify(p);CloudEffects.apply(p);assert.equal(JSON.stringify(p),once,'Planning is idempotent and does not insert dialogue');
});

test('brand renderer scales opening and ending to actual duration, with no brand change to historical projects',()=>{
  const p=brandedProject(),runtime=effectsRuntime(),before=JSON.stringify(p),effects=runtime.prepare(p,{duration:30});
  const intro=effects.events.find(e=>e.kind==='brand_intro'),outro=effects.events.find(e=>e.kind==='brand_outro');
  assert.equal(intro.start,0);assert.equal(intro.duration,3);
  assert.equal(outro.start,24);assert.equal(outro.duration,6);
  assert.equal(outro.start+outro.duration,30);
  assert.equal(effects.visualCount,2);assert.equal(effects.soundCount,2);
  assert.equal(JSON.stringify(p),before);
  delete p.settings.brand_bookends;delete p.settings.brand_bookends_version;
  assert.equal(runtime.prepare(p,{duration:30}),null,'Legacy off projects acquire no new packaging');
  const old=project('auto');old.scenes[0].brand_role='intro';old.scenes.at(-1).brand_role='outro';CloudEffects.apply(old);
  assert(!old.settings.effects_plan.scenes.flatMap(s=>s.effects).some(e=>e.scope==='brand'),'Markers alone cannot upgrade historic work');
});

test('brand events have reserved budget and missing bookends stop a branded export',()=>{
  const runtime=effectsRuntime(),p=brandedProject('story');
  // Deliberately fill each ordinary per-scene budget before the bookends.
  for(const scene of p.settings.effects_plan.scenes)scene.effects.unshift(...Array.from({length:12},(_,i)=>({kind:'tick',delivery:'export',start:scene.start+i*.01,duration:.06,gain:.02})));
  const effects=runtime.prepare(p,{duration:20}),starts=[],gains=[];
  const context={sampleRate:1000,destination:{},createBuffer:(_c,l)=>({getChannelData:()=>new Float32Array(l)}),createBufferSource:()=>({connect(){},start(t){starts.push(t);}}),createGain:()=>{const gain={gain:{value:0},connect(){}};gains.push(gain);return gain;}};
  assert.equal(effects.scheduleAudio(context),12,'Two brand sounds survive outside the 10 ordinary sounds');
  assert(starts.includes(.12)&&starts.includes(16.12));
  assert.equal(effects.events.filter(e=>e.kind==='brand_intro'||e.kind==='brand_outro').length,2);
  assert.equal(gains.filter(g=>g.gain.value===.016).length,2);
  const broken=brandedProject();broken.settings.effects_plan.scenes.at(-1).effects=[];
  assert.throws(()=>runtime.prepare(broken,{duration:20}),/片头片尾包装不完整/);
  delete broken.settings.effects_plan;
  assert.throws(()=>runtime.prepare(broken,{duration:20}),/包装计划尚未准备/);
});
