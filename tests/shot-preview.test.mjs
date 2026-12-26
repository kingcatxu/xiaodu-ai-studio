import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harness} from './creative-ui-harness.mjs';

const source=readFileSync(new URL('../web/shot-preview.js',import.meta.url),'utf8');
const actors=[{id:'a',name:'林晓（会计）',preview_url:'/media/seed/%E6%9E%97.webp'},{id:'b',name:'王叔'}];
const shots=[
  {id:'one',actor_id:'a',text:'叔，怎么还没回家？',duration:2.5},
  {id:'two',actor_id:'b',text:'我再等等。',duration:1.5}
];
const picture={id:'poster',kind:'image',url:'/media/poster.png'};
const video={id:'v',kind:'video',url:'/media/film.mp4',has_audio:true,pipeline_audio:'native_happywan'};
const voice={id:'voice',kind:'audio',url:'/media/voice.mp3',text:shots[0].text};

function screen(scenes=shots,project={},options={}){
  const h=harness(),doc=h.box.document;
  const make=doc.createElement;
  doc.createElement=tag=>{
    const el=make(tag);
    if(['video','audio'].includes(tag)){
      el.load=()=>{el.released=true;};
      el.play=async()=>{el.paused=false;el.readyState=4;};
    }
    return el;
  };
  h.run(source);
  const input={actors,assets:[picture,video,voice],project:{name:'末班车',scenes,...project},...options};
  const before=structuredClone(input);
  const api=h.box.window.XiaoduShotPreview,handle=api.open(input);
  const $=selector=>doc.body.querySelector(selector);
  const dialog=$('.xd-shot-preview');
  const emit=(element,event,details={})=>h.events.get(element.key+':'+event)({target:element,preventDefault(){},stopPropagation(){},...details});
  const key=key=>emit(dialog,'keydown',{key});
  const click=name=>emit($('[data-sp="'+name+'"]'),'click');
  return {h,$,api,handle,dialog,key,click,emit,verify(){
    assert.equal(h.requests.length,0);
    assert.deepEqual(input,before);
  }};
}

test('storyboard opens paused and static, follows its own timings and cleans up at close',async()=>{
  const {h,$,key,emit,click,verify}=screen();
  assert.equal($('input').max,'4');
  assert.equal($('img').src,actors[0].preview_url);
  assert.equal($('.sp-subtitles b').textContent,'林晓');
  assert.match($('.sp-stamp span').textContent,/静态预演/);
  await h.tick(3200);
  assert.equal($('input').value,'0');
  key(' ');
  await h.tick(2512);
  assert.equal($('.sp-subtitles p').textContent,shots[1].text);
  assert.equal($('img'),null);
  await h.tick(1600);
  assert.equal($('input').value,'4');
  assert.equal($('[data-sp="play"]').getAttribute('aria-label'),'从头播放');
  click('play');
  await h.tick(80);
  key(' ');
  const at=$('input').value;
  await h.tick(500);
  assert.equal($('input').value,at);
  key('ArrowRight');
  assert.equal($('input').value,'2.5');
  key('ArrowLeft');
  assert.equal($('input').value,'0');
  $('input').value='3';
  emit($('input'),'input');
  assert.equal($('[aria-current] b').textContent,'王叔');
  emit($('.sp-list').children[0],'click');
  assert.equal($('[aria-current] b').textContent,'林晓');
  click('play');
  key('Escape');
  assert.equal($('.xd-shot-preview'),null);
  assert.equal(h.timers.size,0);
  verify();
});

test('frozen roles and faces survive script markup, blocked paths and stale or mismatched assets',()=>{
  const title='<img onerror=alert(1)>',role='<b>检查员</b>';
  const {h,$,click,api,verify}=screen([
    {...shots[0],media_stale:true,video_asset_id:'v',audio_asset_id:'voice'},
    {...shots[1],asset_id:'bad',reference_audio_asset_id:'voice'}
  ],{name:title,script:{case_drama:{roles:{a:role}}},settings:{actor_visual_snapshots:{a:{portrait_asset_id:'poster'}}}},
  {assets:[picture,voice,video,{kind:'image',id:'bad',url:'/media/%2E%2E/api/jobs'}],actors:[actors[0],{...actors[1],preview_url:'https://elsewhere.invalid/file.jpg'}]});
  assert.equal($('.sp-title').textContent,title);
  assert.equal($('.sp-title img'),null);
  assert.equal($('.sp-subtitles b').textContent,role);
  assert.equal($('img').src,picture.url);
  assert.equal($('video,audio'),null);
  click('next');
  assert.equal($('img,video,audio'),null);
  h.events.get('window:pagehide')();
  assert.equal($('.xd-shot-preview'),null);
  assert.equal(api.open({project:{scenes:[]}}),null);
  verify();
});

test('shared takes start at their own offsets, use video time, and do not double-play reference audio',async()=>{
  const scenes=shots.map((s,i)=>({...s,asset_id:'v',active_take_id:'take',takes:[{id:'take',asset_id:'v',slice_start:i?7.5:5}],reference_audio_asset_id:'voice'}));
  const {h,$,click,handle,verify}=screen(scenes);
  const media=$('video');
  assert.equal(media.currentTime,5);
  assert.equal($('audio'),null);
  assert.equal(media.paused,true);
  click('play');
  assert.equal(media.paused,false);
  media.currentTime=6;
  await h.tick(32);
  assert.equal($('input').value,'1');
  media.currentTime=7.55;
  await h.tick(16);
  assert.equal($('video'),media);
  assert.equal($('[aria-current] b').textContent,'王叔');
  click('volume');
  assert.equal(media.muted,true);
  handle.close();
  assert.equal(media.released,true);
  assert.equal(media.paused,true);
  verify();
});

test('legacy whole-film assets seek into the right line and media failure falls back without submitting anything',async()=>{
  const {h,$,click,emit,verify}=screen(shots.map(s=>({...s,asset_id:'v'})),{settings:{happywan_output_asset_id:'v'}},{startIndex:1});
  assert.equal($('video').currentTime,2.5);
  click('play');
  emit($('video'),'error');
  assert.equal($('video'),null);
  assert.match($('.sp-stamp span').textContent,/静态预演/);
  await h.tick(1600);
  assert.equal($('input').value,'4');
  verify();
});

test('static shots reuse matching voice, honor visibility pause and release the source when replaced',()=>{
  const {h,$,click,api,handle,verify}=screen([{...shots[0],audio_asset_id:'voice'}]);
  const media=$('audio');
  assert.equal(media.src,voice.url);
  click('play');
  assert.equal(media.paused,false);
  h.box.document.hidden=true;
  h.events.get('visibilitychange')();
  assert.equal(media.paused,true);
  api.open({project:{scenes:shots}});
  handle.close();
  assert.equal(media.released,true);
  assert.equal(h.box.document.body.querySelectorAll('.xd-shot-preview').length,1);
  api.close();
  verify();
});

test('a video that ignored its slice offset must not show the opening of the film instead',()=>{
  const {emit,$,verify}=screen(shots.map(s=>({...s,asset_id:'v'})),{settings:{happywan_output_asset_id:'v'}},{startIndex:1});
  const media=$('video');
  media.readyState=4;
  media.currentTime=0;
  emit(media,'loadeddata');
  assert.equal($('video'),null);
  assert.equal($('.sp-subtitles p').textContent,shots[1].text);
  assert.match($('.sp-stamp span').textContent,/静态预演/);
  verify();
});

test('landscape edits preview their own current clip offset and leave Space to focused buttons',()=>{
  const clip={track:'video',asset_id:'v',scene_id:'two',native_audio:true,enabled:true,duration:1.5,trim_start:3.25};
  const options={assets:[{...video,origin:'local-edit',duration:5}],startIndex:1};
  const {$,dialog,emit,verify}=screen(shots,{clips:[clip],width:1280,height:720},options);
  assert.equal($('.sp-frame').style.aspectRatio,String(1280/720));
  assert.equal($('video').currentTime,3.25);
  emit(dialog,'keydown',{key:' ',target:$('[data-sp="previous"]')});
  assert.equal($('video').paused,true);
  for(const extra of [{stale:true},{enabled:false},{duration:1.1},{trim_start:4}]){
    const invalid=screen(shots,{clips:[{...clip,...extra}]},options);
    assert.equal(invalid.$('video'),null);
  }
  verify();
});
