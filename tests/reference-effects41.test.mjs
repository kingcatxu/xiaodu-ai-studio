import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {CloudEffects} from '../worker/effects.js';

const window={};
test('reference assembly uses the actual bound speech once, retaining native sound for short or mismatched takes',async()=>{
  const {CloudJobs}=await import('../worker/jobs.js');
  const draft=make();
  draft.script={replay:{version:1,spans:draft.scenes.map((s,i)=>[2*i,2*i+2])}};
  draft.clips=[];
  const assets=[];
  for(const [i,s] of draft.scenes.entries()){
    Object.assign(s,{title:'镜头 '+i,generated_video:true,video_asset_id:'video'+i,reference_audio_asset_id:'voice'+i});
    assets.push({id:s.video_asset_id,kind:'video',duration:2},
      {id:s.reference_audio_asset_id,kind:'audio',origin:'ai-voice',actor_id:i===1?'other':s.actor_id,text:i===2?'另一个稿子':s.text,duration:i===3?3:1.8});
  }
  const ids=new Set(draft.scenes.map(s=>s.id));
  for(let n=0;n<2;n++){
    CloudJobs.assembleShots(draft,{assets},ids);
    assert.deepEqual(draft.clips.filter(c=>c.track==='audio').map(c=>c.asset_id),['voice0','voice4','voice5']);
    assert.deepEqual(draft.clips.filter(c=>c.track==='video').map(c=>c.volume),[0,1,1,1,0,0]);
  }
  draft.scenes[0].reference_audio_asset_id='new';
  CloudJobs.assembleShots(draft,{assets},new Set(['s0']));
  assert.equal(draft.clips.find(c=>c.track==='video'&&c.scene_id==='s0').volume,1);
  assert.ok(!draft.clips.some(c=>c.asset_id==='voice0'));
});

runInNewContext(readFileSync(new URL('../web/effects.js',import.meta.url),'utf8'),{window});
const visuals=['push_in','punch_zoom','light_flash','glitch','spotlight','sweep'];
const sounds=['whoosh','chime','tick','impact','paper','shutter'];
const scene=(visual,i)=>({
  id:'s'+i,duration:2,actor_id:'xiaodu',text:'按原来这句讲。',
  direction:{reference_fx:{visual,sound:sounds[i],at:.5}}
});
function make(){
  const scenes=visuals.map(scene);
  const clips=scenes.map(({id},i)=>({id:'c'+i,track:'video',scene_id:id,asset_id:'take'+i,start:i*2,duration:2}));
  return {scenes,clips,settings:{video_engine:'happywan',happywan_mode:'audio_track',effects_style:'subtle'}};
}
function audio(){
  const rows=[];
  const context={destination:{},sampleRate:48000,
    createBuffer(_,length){const pcm=new Float32Array(length);return {getChannelData:()=>pcm};},
    createBufferSource(){return {connect(v){this.target=v;},start(t){rows.push({pcm:this.buffer.getChannelData(0),gain:this.target.gain.value,t});}};},
    createGain(){return {gain:{value:0},connect(){}};}
  };
  return {rows,context};
}
const prepare=project=>window.StudioEffects.prepare(CloudEffects.apply(project),{duration:12});
test('参考镜头独立控制六种画面与六种拟音，原演员对白不变，预览和导出一致',()=>{
  const project=make(),before=structuredClone(project.scenes);
  const fx=prepare(project);
  assert.deepEqual(project.scenes,before);
  assert.equal(fx.visualCount,6);
  assert.equal(fx.soundCount,6);
  assert.ok(fx.events.every(e=>e.scope==='reference'&&!e.text&&e.explicit));
  assert.ok(fx.camera(1).scale>1.05);
  assert.ok(fx.camera(3).scale>1.04);
  const gradient={addColorStop(){}},fills=[];
  const ctx={save(){},restore(){},createLinearGradient:()=>gradient,createRadialGradient:()=>gradient,fillRect(){fills.push(this.globalAlpha);}};
  for(const time of [5,7,9,11]){
    const n=fills.length;
    fx.draw(ctx,time,720,1280);
    assert.ok(fills.length>n&&fills.at(-1)>0&&fills.at(-1)<.6);
  }
  const all=audio(),one=audio();
  assert.equal(fx.scheduleAudio(all.context),6);
  assert.equal(fx.scheduleAudio(one.context,{from:6,to:8,origin:15,referenceOnly:true}),1);
  assert.equal(one.rows[0].t,16);
  assert.deepEqual(one.rows[0].pcm,all.rows[3].pcm);
  for(const [i,{t,pcm,gain}] of all.rows.entries()){
    assert.ok(t>=2*i&&t+pcm.length/48000<=(i+1)*2);
    assert.ok(gain>0&&gain<=.15);
    assert.ok(pcm.every(v=>Number.isFinite(v)&&Math.abs(v)<=1));
    assert.ok(pcm.some(v=>Math.abs(v)>.1));
    assert.equal(Math.abs(pcm[0]),0);
    assert.equal(Math.abs(pcm.at(-1)),0);
  }
});

test('整段生成的同一视频里，各镜仍有各自的效果时点',()=>{
  const project=make();
  project.settings.happywan_output_asset_id='full';
  project.clips=[{track:'video',start:0,duration:12,scene_id:'s0',asset_id:'full'}];
  const fx=prepare(project);
  assert.equal(fx.events.length,12);
  assert.equal(fx.events.find(e=>e.kind==='shutter').start,11);
  project.clips[0].trim_start=2;
  project.clips[0].duration=10;
  const trimmed=prepare(project);
  assert.equal(trimmed.events.length,10);
  assert.equal(trimmed.events.find(e=>e.kind==='shutter').start,9);
});

test('剪掉标记、移位、分段连拍或禁用镜头都不会在无关镜头留下声音',()=>{
  const p=make();
  p.clips[0].enabled=false;
  p.clips[1].trim_start=1.2;p.clips[1].duration=.8;
  p.clips[2].source_start=4;p.clips[2].trim_start=4.4;p.clips[2].duration=1.6;
  p.clips[3].start=1;
  p.clips[4].duration=.5;
  p.clips.push({...p.clips[4],start:8.5,duration:1.5,trim_start:.5});
  const fx=prepare(p);
  assert.equal(fx.events.length,8);
  assert.equal(fx.events.find(e=>e.kind==='tick').start,4.6);
  assert.equal(fx.events.find(e=>e.kind==='impact').start,2);
  assert.equal(fx.events.find(e=>e.kind==='paper').start,9);
  assert.ok(!fx.events.some(e=>e.scene_id==='s0'||e.scene_id==='s1'));
});

test('多人画面保留完整构图，关闭效果、无效枚举和台词都不触发额外叠字或音效',()=>{
  const p=make();
  p.scenes[0].direction.visible_actor_ids=['xiaodu','owner'];
  p.settings.effects_brief='打字机「AI情景演绎」加提示音';
  p.scenes[0].text='打字机「文字」轻提示音。';
  p.scenes[1].direction.reference_fx={visual:'none',sound:'none'};
  p.scenes[2].direction.reference_fx={visual:'keyword',sound:'voice_character',text:'AI情景演绎'};
  const fx=prepare(p);
  assert.equal(fx.camera(1).scale,1);
  assert.ok(fx.events.some(e=>e.scene_id==='s0'&&e.kind==='spotlight'));
  assert.ok(!fx.events.some(e=>e.text||['s1','s2'].includes(e.scene_id)));
  p.settings.effects_style='off';
  assert.equal(prepare(p),null);
});
