import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {CloudEffects} from '../worker/effects.js';

// Run the real two exporter loops with deterministic media/encoder boundaries.
// This verifies canvas/audio integration, not a real codec or subjective voice.
function harness({effectsLoaded=true,logoMode='ready'}={}){
  let clock=3,frameId=0;
  const cancelled=new Set(),texts=[],textDraws=[],rects=[],imageDraws=[],logoRequests=[],audioStarts=[],gains=[],videoPackets=[];let pendingLogo;
  class LogoImage {
    constructor(){this.kind='logo';this.naturalWidth=750;this.naturalHeight=750;}
    set src(value){this.url=value;logoRequests.push(value);pendingLogo=this;if(logoMode!=='deferred')queueMicrotask(()=>logoMode==='error'?this.onerror?.():this.onload?.());}
  }
  const context={save(){},restore(){},fillRect(...args){rects.push({style:this.fillStyle,args});},fillText(value,...args){texts.push(value);textDraws.push({value,args,font:this.font});},strokeText(){},drawImage(image,...args){imageDraws.push({kind:image.kind,args});},measureText(value){return {width:value.length*24};},createLinearGradient(){return {addColorStop(){}};}};
  const canvas={getContext:()=>context,captureStream:()=>({addTrack(){},getTracks:()=>[{stop(){}}]})};
  class Video{
    constructor(){this.listeners=new Map();this.position=0;this.paused=true;this.duration=6.2;this.videoWidth=720;this.videoHeight=1280;this.seeking=false;this.started=clock;}
    addEventListener(name,fn){this.listeners.set(name,fn);}
    removeEventListener(name,fn){if(this.listeners.get(name)===fn)this.listeners.delete(name);}
    get currentTime(){return this.paused?this.position:Math.min(this.duration,this.position+clock-this.started);}
    set currentTime(value){this.position=value;this.started=clock;queueMicrotask(()=>this.listeners.get('seeked')?.());}
    load(){if(this.src)queueMicrotask(()=>this.listeners.get('loadeddata')?.());}
    play(){if(this.paused){this.started=clock;this.paused=false;}return Promise.resolve();}
    pause(){this.position=this.currentTime;this.paused=true;}
    removeAttribute(name){if(name==='src')delete this.src;}
  }
  class Audio{
    constructor(){this.state='running';this.sampleRate=48000;this.destination={kind:'speaker'};}
    get currentTime(){return clock;}
    async resume(){}
    async close(){this.state='closed';}
    async decodeAudioData(){return {kind:'native',duration:6.2,numberOfChannels:2};}
    createBuffer(channels,length,sampleRate){const data=new Float32Array(length);return {kind:'effect',length,sampleRate,numberOfChannels:channels,getChannelData:()=>data};}
    createBufferSource(){return {buffer:null,connect(){},start(...args){audioStarts.push({kind:this.buffer.kind,args});},stop(){},disconnect(){}};}
    createGain(){const node={gain:{value:1},connect(){}};gains.push(node);return node;}
    createOscillator(){return {connect(){},start(){},stop(){},disconnect(){}};}
    createMediaStreamDestination(){return {kind:'capture',stream:{getAudioTracks:()=>[{stop(){}}]}};}
  }
  class Offline extends Audio{
    constructor(channels,length,sampleRate){super();this.numberOfChannels=channels;this.length=length;this.sampleRate=sampleRate;}
    async startRendering(){return {length:this.length,sampleRate:this.sampleRate,numberOfChannels:this.numberOfChannels};}
  }
  class Recorder{
    static isTypeSupported(mime){return mime==='video/mp4';}
    constructor(){this.state='inactive';this.mimeType='video/mp4;codecs=avc1.42001e,mp4a.40.2';}
    start(){this.state='recording';}
    stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable({data:new Blob([new Uint8Array(2048)],{type:this.mimeType})});this.onstop();});}
  }
  class Input{
    async getPrimaryVideoTrack(){return {canDecode:async()=>true,getFirstTimestamp:async()=>0,computeDuration:async()=>6.2};}
    dispose(){}
  }
  class Sink{
    async *samplesAtTimestamps(times){for(const timestamp of times)yield {timestamp,displayWidth:720,displayHeight:1280,draw(){},close(){}};}
  }
  class VideoSource{
    constructor(_canvas,config){this.config=config;}
    async add(timestamp,duration){videoPackets.push({timestamp,duration});this.config.onEncodedPacket({timestamp});}
    close(){}
  }
  class AudioSource{
    constructor(config){this.config=config;}
    async add(){this.config.onEncodedPacket({timestamp:0});}
    close(){}
  }
  class Output{
    constructor({target}){this.target=target;}
    addVideoTrack(){} addAudioTrack(){} async start(){} async cancel(){}
    async finalize(){const bytes=new Uint8Array(2048);bytes.set([102,116,121,112],4);this.target.buffer=bytes.buffer;}
    async getMimeType(){return 'video/mp4;codecs=avc1.42001e,mp4a.40.2';}
  }
  const library={canEncodeVideo:async c=>c==='avc',canEncodeAudio:async c=>c==='aac',Input,BlobSource:class{},ALL_FORMATS:[],VideoSampleSink:Sink,BufferTarget:class{},Output,Mp4OutputFormat:class{},CanvasSource:VideoSource,AudioBufferSource:AudioSource};
  const box={window:{Image:LogoImage,isSecureContext:true,VideoEncoder:class{},VideoDecoder:class{},AudioEncoder:class{},OfflineAudioContext:Offline,AudioContext:Audio,MediaRecorder:Recorder,Mediabunny:library},MediaRecorder:Recorder,HTMLCanvasElement:{prototype:{captureStream(){}}},Blob,AbortController,DOMException,setTimeout,clearTimeout,performance:{now:()=>clock*1000},
    document:{hidden:false,fonts:{ready:Promise.resolve()},addEventListener(){},removeEventListener(){},createElement:kind=>kind==='canvas'?canvas:new Video()},
    fetch:async()=>({ok:true,blob:async()=>new Blob([new Uint8Array(8)]),arrayBuffer:async()=>new ArrayBuffer(8)}),
    requestAnimationFrame:callback=>{const id=++frameId;queueMicrotask(()=>{if(!cancelled.has(id)){clock+=1/60;callback(clock*1000);}});return id;},cancelAnimationFrame:id=>cancelled.add(id)};
  vm.createContext(box);
  for(const name of [...(effectsLoaded?['effects']:[]),'cloud-export'])vm.runInContext(readFileSync(new URL(`../web/${name}.js`,import.meta.url),'utf8'),box);
  return {record:box.window.CloudExport.record,presentation:box.window.StudioEffects,texts,textDraws,rects,imageDraws,logoRequests,audioStarts,gains,videoPackets,resolveLogo:()=>pendingLogo?.onload?.()};
}

function snapshot(){
  const project={name:'固定片头片尾实测',width:1080,height:1920,fps:25,settings:{video_engine:'happywan',happywan_mode:'audio_track',brand_bookends:true,brand_bookends_version:1,effects_style:'off',brand_mark:false,show_title:false,auto_caption:false},scenes:[
    {id:'intro',actor_id:'xiaodu',brand_role:'intro',text:'大家好，我是小都。',duration:1},
    {id:'body',actor_id:'xiaodu',text:'咱们把每一笔记录核对清楚。',duration:3},
    {id:'outro',actor_id:'xiaodu',brand_role:'outro',text:'关注小都，企业经营不迷路。',duration:2},
  ],clips:[{id:'full',track:'video',asset_id:'native',scene_id:'body',start:0,duration:6,in:.2,volume:.8,native_audio:true}]};
  CloudEffects.apply(project);
  return {project,assets:[{id:'native',kind:'video',url:'/media/full.mp4',pipeline_audio:'native_happywan'}]};
}

for(const engine of ['frame','realtime'])test(engine+' plays a continuous comedy take once and preserves a deliberate gain edit',async()=>{
  for(const edited of [false,true]){
    const h=harness(),data=snapshot(),p=data.project;
    p.settings.comedy_mode='duo';
    p.clips=[0,1,2].map(i=>({...p.clips[0],id:'line_'+i,start:i*2,duration:2,in:.2+i*2,volume:edited&&i===2?.5:.8}));
    const before=JSON.stringify(data),result=await h.record(data,{engine});
    assert.equal(result.duration,6);assert.equal(JSON.stringify(data),before);
    const native=h.audioStarts.filter(s=>s.kind==='native');
    assert.equal(native.length,edited?2:1);assert.deepEqual(native[0].args.slice(1),[.2,edited?4:6]);
    if(edited)assert.deepEqual(native[1].args.slice(1),[4.2,2]);
  }
});

for(const engine of ['frame','realtime'])test(`${engine} exports the original blue logo as a restrained signature, with unchanged native voice`,async()=>{
  const h=harness(),data=snapshot(),before=JSON.stringify(data),result=await h.record(data,{engine});
  assert.equal(result.duration,6);assert.equal(result.presentation_version,3);assert.equal(result.render_stats.presentation_version,3);assert.equal(result.render_stats.effects_video_events,2);assert.equal(result.render_stats.effects_sound_events,0);
  assert(h.texts.includes('小都说财税'));
  assert(!h.texts.some(value=>/AI|关注|先说条件|企业经营不迷路|大家好/.test(value)),'Brand rendering must not restore the old labels, greeting card or follow card');
  assert.deepEqual(h.logoRequests,['/brand/logo.webp']);
  const logos=h.imageDraws.filter(draw=>draw.kind==='logo');assert(logos.length>0,'The real logo reaches exported pixels');
  for(const draw of logos){assert.deepEqual(draw.args.slice(0,4),[196,196,358,358]);assert(draw.args[6]<1080*.07&&draw.args[7]<1080*.07,'Logo remains small');}
  assert(!h.rects.some(rect=>String(rect.style).startsWith('rgba(0,0,0')||String(rect.style).startsWith('rgba(12,24,29')||String(rect.style).startsWith('rgba(11,17,26')),'No black subtitle strip, card or disclosure box');
  const native=h.audioStarts.filter(s=>s.kind==='native');assert.equal(native.length,1);assert.deepEqual(native[0].args.slice(1),[.2,6]);
  assert.equal(h.audioStarts.filter(s=>s.kind==='effect').length,0,'Brand identity adds no stock beep or whoosh');
  assert.equal(h.gains.filter(g=>g.gain.value===.8).length,1);
  assert.equal(JSON.stringify(data),before,'Presentation does not rewrite the stored project or source dialogue');
  if(engine==='frame')assert.equal(h.videoPackets.length,150);
});

for(const engine of ['frame','realtime'])test(`${engine} ignores obsolete disclosure and card fields in a saved brand snapshot`,async()=>{
  const h=harness(),data=snapshot();
  data.project.settings.brand_motto=true;data.project.settings.brand_ai_label=true;
  data.project.settings.brand_profile={label:'AI 动漫演绎',motto:'先说条件，再说财税',logo_url:'/not-the-brand.svg'};
  data.project.settings.effects_plan.version=1;
  for(const scene of data.project.settings.effects_plan.scenes){scene.effects.push({kind:'glitch',delivery:'export',start:scene.start,duration:.3},{kind:'whoosh',scope:'brand',delivery:'export',brand_role:scene.brand_role,start:scene.start,duration:.3,gain:.02});}
  const before=JSON.stringify(data);await h.record(data,{engine});
  assert(h.texts.includes('小都说财税'));assert(!h.texts.some(value=>/AI|关注|先说条件|企业经营不迷路/.test(value)));
  assert.deepEqual(h.logoRequests,['/brand/logo.webp']);assert.equal(h.audioStarts.filter(item=>item.kind==='effect').length,0);
  assert.equal(JSON.stringify(data),before,'Retiring obsolete presentation does not mutate history');
});

for(const engine of ['frame','realtime'])test(`${engine} waits for logo decode and fails before media work if the logo is unavailable`,async()=>{
  const h=harness({logoMode:'error'});
  await assert.rejects(()=>h.record(snapshot(),{engine}),/Logo 加载失败/);
  assert.equal(h.videoPackets.length,0);assert.equal(h.audioStarts.length,0);
  const pending=harness({logoMode:'deferred'}),promise=pending.record(snapshot(),{engine});
  await Promise.resolve();assert.equal(pending.videoPackets.length,0);assert.equal(pending.audioStarts.length,0);
  pending.resolveLogo();await promise;assert(pending.imageDraws.some(draw=>draw.kind==='logo'));
});

for(const engine of ['frame','realtime'])test(`${engine} refuses export when the shared presentation renderer did not load`,async()=>{
  const h=harness({effectsLoaded:false});
  await assert.rejects(()=>h.record(snapshot(),{engine}),/视频包装组件未加载，已停止导出/);
  assert.equal(h.videoPackets.length,0);assert.equal(h.audioStarts.length,0);
});

test('a cancelled preview does not abort another consumer sharing the logo load',async()=>{
  const h=harness({logoMode:'deferred'}),controller=new AbortController(),project=snapshot().project;
  const first=h.presentation.createPresentation(project,{duration:6,signal:controller.signal});
  const second=h.presentation.createPresentation(project,{duration:6});
  controller.abort();await assert.rejects(first,error=>error.name==='AbortError');
  h.resolveLogo();const ready=await second;assert.equal(ready.logoReady,true);assert.deepEqual(h.logoRequests,['/brand/logo.webp']);
});

test('the same paused-frame renderer uses safe two-line subtitles without a dark rectangle',async()=>{
  const h=harness(),project=snapshot().project;project.settings.auto_caption=true;project.settings.brand_mark=true;
  const presentation=await h.presentation.createPresentation(project,{duration:6});
  const canvas={save(){},restore(){},fillRect(...args){h.rects.push({style:this.fillStyle,args});},drawImage(image,...args){h.imageDraws.push({kind:image.kind,args});},strokeText(){},fillText(value,x,y){h.textDraws.push({value,args:[x,y],font:this.font});},measureText(value){return {width:value.length*35};}};
  presentation.draw(canvas,3,1080,1920,{caption:{text:'把每一笔记录核对清楚，钱和凭据都要对得上。',start:2,duration:2}});
  const subtitles=h.textDraws.filter(draw=>draw.value!=='小都说财税');assert(subtitles.length>=1&&subtitles.length<=2);assert(subtitles.every(draw=>draw.args[1]>1920*.7&&draw.args[1]<1920*.89));
  assert(!h.rects.some(rect=>String(rect.style).includes('0,0,0')));
  assert.equal(presentation.camera(3).scale,1);
  h.textDraws.length=0;h.rects.length=0;
  presentation.draw(canvas,3,360,640);
  const signature=h.textDraws.find(draw=>draw.value==='小都说财税'),phoneSize=Number(signature.font.match(/^500 ([\d.]+)px/)[1]);
  assert(phoneSize>=12&&phoneSize<=13,'The brand signature stays readable at a 360px phone viewing width');
  const badge=h.rects.find(rect=>rect.style==='rgba(255,255,255,.91)');
  assert(badge.args[2]>=28&&badge.args[2]<=29,'The logo uses only an approximately 8% wide badge at phone size');
});

test('conversation subtitle size and placement reach preview and export pixels',async()=>{
  const h=harness(),project=snapshot().project;
  Object.assign(project.settings,{brand_bookends:false,brand_mark:false,auto_caption:true,subtitle_size:24,subtitle_y:75,subtitle_color:'#D9E7FF'});
  const p=await h.presentation.createPresentation(project,{duration:6}),draws=[];
  const canvas={save(){},restore(){},strokeText(){},fillText(value,x,y){draws.push({value,x,y,font:this.font,color:this.fillStyle});},measureText(value){return {width:value.length*16};}};
  p.draw(canvas,1,1080,1920,{caption:{text:'问清服务范围',start:0,duration:3}});
  assert.equal(draws.length,1);
  assert.equal(draws[0].font.split(' ')[1],'24px');
  assert.equal(draws[0].color,'#D9E7FF');
  assert.equal(draws[0].y,1920*.818+75,'A new caption inherits the project position');
  draws.length=0;
  p.draw(canvas,1,1080,1920,{caption:{text:'问清服务范围',start:0,duration:3,font_size:60,y:0,color:'#FFFFFF'}});
  assert.equal(draws[0].font.split(' ')[1],'60px');
  assert.equal(draws[0].y,1920*.818,'An explicit per-caption zero offset remains authoritative');
  assert.equal(draws[0].color,'#FFFFFF');
  draws.length=0;
  p.draw(canvas,1,360,640,{caption:{text:'问清服务范围',start:0,duration:3}});
  assert.equal(draws[0].font.split(' ')[1],'8px');
  assert.equal(draws[0].y,640*.818+25,'Preview scales the same project geometry');
});
