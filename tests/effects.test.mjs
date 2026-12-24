import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudEffects} from '../worker/effects.js';
import {CloudStoryCraft} from '../worker/story-craft.js';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const project=(style='auto')=>({name:'退款核对',settings:{video_engine:'happywan',happywan_mode:'audio_track',effects_style:style},scenes:[
  {id:'s1',actor_id:'owner',text:'小都，月底对账怎么总差一笔？',prompt:'店主坐在柜台边询问。',duration:4},
  {id:'s2',actor_id:'xiaodu',text:'先别急，按每笔订单核对退款和到账记录。',prompt:'小都展示对账表。',duration:6},
  {id:'s3',actor_id:'owner',text:'找到了，退款凭据在这里！',prompt:'店主找到遗漏的凭据。',duration:4},
]});

test('ordinary dialogue retains the full composition without automatic zooms, labels or sounds',()=>{
  const p=project(),before=JSON.stringify(p.scenes);CloudEffects.apply(p);
  assert.equal(JSON.stringify(p.scenes),before);
  assert.equal(p.settings.effects_plan.duration,14);
  assert.deepEqual(p.settings.effects_plan.scenes.map(s=>s.start),[0,4,10]);
  const events=p.settings.effects_plan.scenes.flatMap(s=>s.effects);
  assert(!events.some(e=>e.delivery==='export'));
  assert(!events.some(e=>['outfit','portal','clone','voice_character','reverse','whoosh'].includes(e.kind)));
  assert.equal(p.settings.effects_plan.timing,'script_estimate');
  assert.equal(p.settings.effects_plan.version,2);assert.equal(p.settings.effects_plan.presentation_version,4);
});

test('expressions and real desk props do not trigger beauty filters, transitions or typography',()=>{
  const p=project('story'),scene=p.scenes[0];
  const d=scene.direction={setting:'子都财税咨询室',action:'老板瞪大眼睛，手掌盖住红章，看着电脑上催款弹窗',
    camera:'平视双人中景',continuity:'承接上一次柔光过渡后的位置',visible_actor_ids:['owner','xiaodu']};
  const cached=CloudStoryCraft.directionPrompt(d);
  const custom='导演要求：玻璃里的暖光保留。';
  for(const prefix of [cached,[d.setting,d.action,d.camera,cached].join('。')]){
    scene.prompt=prefix+'\n'+custom;
    assert.equal(CloudEffects.visualNote(scene),custom);
    assert.deepEqual(CloudEffects.plan(p).scenes[0].effects.map(effect=>effect.kind),['color_grade']);
  }
  scene.prompt=custom;
  assert.equal(CloudEffects.visualNote(scene),custom);
  scene.direction.effect_hint='遮挡转场，搜索框显示「对照回单」';
  const effects=CloudEffects.plan(p).scenes[0].effects;
  assert.ok(effects.some(e=>e.kind==='occlusion'));
  assert.ok(effects.some(e=>e.kind==='search_box'&&e.text==='对照回单'));
});

test('explicit scene actions become model directions; concrete packaging remains separate',()=>{
  const p=project('story');p.scenes[1].direction={action:'走进门下一秒出现在海边，通过传送门完成瞬移。',effect_hint:'转场节点使用一次轻气流音效'};
  p.scenes[2].direction={effect_hint:'搜索框显示「退款凭据」'};
  CloudEffects.apply(p);
  assert(p.settings.effects_plan.scenes[1].effects.some(e=>e.kind==='portal'&&e.delivery==='model'));
  assert(p.settings.effects_plan.scenes[1].effects.some(e=>e.kind==='whoosh'&&e.delivery==='export'));
  assert(p.settings.effects_plan.scenes[2].effects.some(e=>e.kind==='search_box'&&e.delivery==='export'));
  const prompt=CloudEffects.generationInstructions(p);
  assert(prompt.includes('烟雾')&&prompt.includes('不改变人声音轨的速度和方向'));
  assert(prompt.includes('只有明确要求的文字和独立音效由工作台导出时添加'));
  assert(!prompt.includes('已经完成')&&!prompt.includes('验收通过'));
});

test('spoken effect names are not stage instructions and shared shots are never cropped in post',()=>{
  const p=project('story');p.scenes[0].text='原来系统报错了，别急，搜索框里找到了退款提示。';
  p.scenes[1].text='传送门、机器人音和闪光都是对方提出的要求。';
  p.scenes[0].visible_actor_ids=['owner','xiaodu'];p.scenes[0].direction={camera:'明确安排轻推镜，观察两人的反应'};
  const planned=CloudEffects.plan(p),events=planned.scenes.flatMap(scene=>scene.effects);
  assert(!events.some(event=>event.delivery==='export'));
  assert(!events.some(event=>['portal','voice_character','glitch'].includes(event.kind)));
  const move=planned.scenes[0].effects.find(event=>event.kind==='push_in');
  assert.equal(move.delivery,'model');assert.equal(move.explicit,true);assert.match(move.description,/不裁掉任何同镜人物/);
  assert.match(CloudEffects.generationInstructions(p),/保留全部可见演员和关键道具/);
});

test('explicit typography, transition and sound requests use a whole-film budget',()=>{
  const p=project('story');
  for(const scene of p.scenes)scene.direction={effect_hint:'关键词提示「核对日期」，一次轻提示音，柔光过渡'};
  const events=CloudEffects.plan(p).scenes.flatMap(scene=>scene.effects).filter(event=>event.delivery==='export');
  assert.equal(events.filter(event=>event.kind==='keyword').length,2);
  assert.equal(events.filter(event=>event.kind==='chime').length,1);
  assert.equal(events.filter(event=>event.kind==='light_flash').length,1);
  assert(events.every(event=>event.explicit===true));
  assert(events.filter(event=>event.gain).every(event=>event.gain<=.012));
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

test('fixed bookends retain acting and speech without adding an export overlay',()=>{
  const p=brandedProject(),plan=p.settings.effects_plan;
  assert.equal(plan.brand_policy,'fixed_bookends');
  assert.deepEqual(plan.scenes.flatMap(s=>s.effects.filter(e=>e.delivery==='export')),[]);
  assert.deepEqual(plan.scenes.flatMap(s=>s.effects.map(e=>e.kind)),['brand_entrance','brand_farewell']);
  assert.doesNotMatch(JSON.stringify(plan),/Logo|小署名|水印/i);
  assert.deepEqual(plan.scenes[0].effects[0].start,0);
  assert.equal(plan.scenes.at(-1).effects[0].start+plan.scenes.at(-1).effects[0].duration,20);
  const prompt=CloudEffects.generationInstructions(p);
  assert(prompt.includes('大家好，我是小都。')&&prompt.includes('关注小都，企业经营不迷路。'));
  assert(prompt.includes('保留小都两句完整对白'));
  assert.doesNotMatch(prompt,/蓝色 Logo|小署名|署名留白/);
  assert(prompt.includes('不使用变声'));
  const once=JSON.stringify(p);CloudEffects.apply(p);assert.equal(JSON.stringify(p),once,'Planning is idempotent and does not insert dialogue');
});

test('legacy brand overlays retire without changing dialogue or the timing of intentional story cues',()=>{
  const p=brandedProject('story'),runtime=effectsRuntime();
  p.settings.effects_plan.scenes[0].effects.push(
    {kind:'brand_intro',scope:'brand',delivery:'export',start:0,duration:2,explicit:true},
    {kind:'brand_outro',scope:'brand',delivery:'export',start:16,duration:4,explicit:true},
    {kind:'keyword',scope:'brand',delivery:'export',start:0,duration:2,explicit:true,text:'项目落款'},
    {kind:'keyword',delivery:'export',start:4,duration:2,explicit:true,text:'小票在哪儿？'}
  );
  const before=JSON.stringify(p),effects=runtime.prepare(p,{duration:30});
  assert.equal(effects.events.some(e=>e.scope==='brand'),false);
  const cue=effects.events.find(e=>e.text==='小票在哪儿？');
  assert.equal(cue.start,6);assert.equal(cue.duration,3);
  assert.equal(JSON.stringify(p),before);
  p.settings.effects_style='off';
  assert.equal(runtime.prepare(p,{duration:30}),null);
  delete p.settings.brand_bookends;delete p.settings.brand_bookends_version;
  assert.equal(runtime.prepare(p,{duration:30}),null,'Legacy off projects acquire no new packaging');
  const old=project('auto');old.scenes[0].brand_role='intro';old.scenes.at(-1).brand_role='outro';CloudEffects.apply(old);
  assert(!old.settings.effects_plan.scenes.flatMap(s=>s.effects).some(e=>e.scope==='brand'),'Markers alone cannot upgrade historic work');
});

test('old implicit sounds and missing brand events do not affect exports',()=>{
  const runtime=effectsRuntime(),p=brandedProject('story');
  // Deliberately fill each ordinary per-scene budget before the bookends.
  for(const scene of p.settings.effects_plan.scenes)scene.effects.unshift(...Array.from({length:12},(_,i)=>({kind:'tick',delivery:'export',start:scene.start+i*.01,duration:.06,gain:.02})));
  const effects=runtime.prepare(p,{duration:20}),starts=[],gains=[];
  const context={sampleRate:1000,destination:{},createBuffer:(_c,l)=>({getChannelData:()=>new Float32Array(l)}),createBufferSource:()=>({connect(){},start(t){starts.push(t);}}),createGain:()=>{const gain={gain:{value:0},connect(){}};gains.push(gain);return gain;}};
  assert.equal(effects.scheduleAudio(context),0,'Historical implicit sounds are retired');
  assert.deepEqual(starts,[]);
  assert.equal(effects.events.filter(e=>e.kind==='brand_intro'||e.kind==='brand_outro').length,0);
  assert.equal(gains.length,0);
  const broken=brandedProject();broken.settings.effects_plan.scenes.at(-1).effects=[];
  assert.equal(runtime.prepare(broken,{duration:20}),null);
  delete broken.settings.effects_plan;
  assert.equal(runtime.prepare(broken,{duration:20}),null);
});
