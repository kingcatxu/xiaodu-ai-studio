import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
runInNewContext(readFileSync(new URL('../web/replay-sync.js',import.meta.url),'utf8'),{window});
const {estimate,pairedVoice}=window.ReplaySync;

// Repeatable speech-like bursts and rests at a known offset in 10 ms steps.
function take(delay=0,seed=7,period=0){
  const sampleRate=16000,duration=8,data=new Float32Array(duration*sampleRate);
  const noise=()=>((seed=seed*16807%2147483647)/2147483647);
  const levels=Array.from({length:800},()=>noise());
  for(let i=0;i<800;i++){
    const t=i-delay;
    const v=period?(Math.floor(t/period)%2===0?.2:0):t<36||t>750?0:levels[Math.floor(t/7)]>.32?.03+.2*levels[Math.floor(t/3)]:0;
    for(let j=i*160;j<(i+1)*160;j++)data[j]=v*Math.sin(j*.3);
  }
  return {sampleRate,duration,getChannelData:()=>data};
}
function fixture(){
  const clip={id:'clip1',track:'video',asset_id:'v1',scene_id:'s1',native_audio:true,volume:0,start:0,duration:8};
  const ref={id:'refvoice_a',track:'audio',asset_id:'a1',scene_id:'s1',volume:1,start:0,duration:8};
  const scene={id:'s1',generated_video:true,actor_id:'actor1',video_asset_id:'v1',reference_audio_asset_id:'a1',text:'校对音轨'};
  const assets=[{id:'v1',kind:'video',url:'/media/actors/01.mp4',duration:8},
    {id:'a1',kind:'audio',url:'/media/speech/01.wav',origin:'ai-voice',actor_id:'actor1',text:scene.text,duration:8}];
  const project={width:240,height:426,fps:24,scenes:[scene],script:{replay:{version:1,spans:[[0,8]]}},clips:[clip,ref]};
  return {project,assets};
}

test('Replay picture samples follow late and early speech while the timeline stays fixed',()=>{
  for(const lag of [-21,12,37]){
    const fixed=take(),copy=fixed.getChannelData().slice();
    const match=estimate(fixed,take(lag),8);
    assert.ok(match&&match.after>.9&&match.after>match.before+.2);
    assert.equal(match.map(0),0);
    assert.equal(match.map(8),8);
    assert.ok(Math.abs(match.map(4)-4-lag/100)<.011);
    for(let i=1;i<=192;i++)assert.ok(match.map(i/24)>match.map((i-1)/24));
    assert.deepEqual(fixed.getChannelData(),copy);
  }
});

test('No retiming for good sync, silence, repeats, unrelated takes or excessive drift',()=>{
  const fixed=take();
  for(const source of [null,take(),take(2),take(5),take(67),take(0,456),{...take(),duration:12}]){
    assert.equal(estimate(fixed,source,8),null);
  }
  const silent=take();silent.getChannelData().fill(0);
  assert.equal(estimate(fixed,silent,8),null);
  assert.equal(estimate(take(0,1,11),take(7,1,11),8),null);
});

test('Only a full uncut replay take paired with its own fixed voice can opt in',()=>{
  const pair=({project,assets})=>pairedVoice(project,project.clips[0],project.scenes[0],new Map(assets.map(a=>[a.id,a])));
  const snapshot=fixture();
  assert.equal(pair(snapshot),snapshot.assets[1]);
  for(const change of [
    s=>delete s.project.script.replay,
    s=>s.project.clips[0].trim_start=.2,
    s=>s.project.clips[0].duration=6,
    s=>s.project.clips[0].volume=1,
    s=>s.project.clips[1].volume=0,
    s=>s.project.clips[1].start=.2,
    s=>s.project.clips[1].id='voice_edited',
    s=>s.project.clips[1].enabled=false,
    s=>s.assets[1].actor_id='other',
    s=>s.project.scenes[0].text='另一次配音',
    s=>s.project.clips.push({...s.project.clips[0],id:'cut2',start:8}),
    s=>s.project.clips.push({...s.project.clips[0],scene_id:'other',asset_id:'v2',id:'overlap',start:6}),
    s=>s.project.clips.push({...s.project.clips[1],id:'voice2'})
  ]){
    const next=fixture();change(next);
    assert.equal(pair(next),null,String(change));
  }
});
