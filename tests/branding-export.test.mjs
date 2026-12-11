import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {CloudEffects} from '../worker/effects.js';

// Run the real two exporter loops with deterministic media/encoder boundaries.
// This verifies canvas/audio integration, not a real codec or subjective voice.
function harness({effectsLoaded=true}={}){
  let clock=3,frameId=0;
  const cancelled=new Set(),texts=[],audioStarts=[],gains=[],videoPackets=[];
  const context={save(){},restore(){},fillRect(){},fillText(value){texts.push(value);},drawImage(){},measureText(value){return {width:value.length*24};},createLinearGradient(){return {addColorStop(){}};}};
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
  const box={window:{isSecureContext:true,VideoEncoder:class{},VideoDecoder:class{},AudioEncoder:class{},OfflineAudioContext:Offline,AudioContext:Audio,MediaRecorder:Recorder,Mediabunny:library},MediaRecorder:Recorder,HTMLCanvasElement:{prototype:{captureStream(){}}},Blob,AbortController,DOMException,setTimeout,clearTimeout,performance:{now:()=>clock*1000},
    document:{hidden:false,fonts:{ready:Promise.resolve()},addEventListener(){},removeEventListener(){},createElement:kind=>kind==='canvas'?canvas:new Video()},
    fetch:async()=>({ok:true,blob:async()=>new Blob([new Uint8Array(8)]),arrayBuffer:async()=>new ArrayBuffer(8)}),
    requestAnimationFrame:callback=>{const id=++frameId;queueMicrotask(()=>{if(!cancelled.has(id)){clock+=1/60;callback(clock*1000);}});return id;},cancelAnimationFrame:id=>cancelled.add(id)};
  vm.createContext(box);
  for(const name of [...(effectsLoaded?['effects']:[]),'cloud-export'])vm.runInContext(readFileSync(new URL(`../web/${name}.js`,import.meta.url),'utf8'),box);
  return {record:box.window.CloudExport.record,texts,audioStarts,gains,videoPackets};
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

for(const engine of ['frame','realtime'])test(`${engine} exports draw both brand cards and preserve native voice timing with only two separate accents`,async()=>{
  const h=harness(),data=snapshot(),before=JSON.stringify(data),result=await h.record(data,{engine});
  assert.equal(result.duration,6);
  assert.equal(result.render_stats.effects_video_events,2);
  assert.equal(result.render_stats.effects_sound_events,2);
  assert(h.texts.includes('大家好，我是小都'));
  assert(h.texts.includes('关注小都')&&h.texts.includes('企业经营不迷路'));
  assert(!h.texts.includes('先说条件，再说财税')&&!h.texts.includes('AI 动漫演绎'),'Historical projects keep their saved packaging');
  const native=h.audioStarts.filter(s=>s.kind==='native'),accents=h.audioStarts.filter(s=>s.kind==='effect');
  assert.equal(native.length,1,'The same original voice is mixed exactly once');
  assert.deepEqual(native[0].args.slice(1),[.2,6],'No voice offset, length, speed or pitch edits');
  assert.equal(accents.length,2);
  assert.equal(h.gains.filter(g=>g.gain.value===.8).length,1,'Original voice gain is retained');
  assert.equal(h.gains.filter(g=>g.gain.value===.016).length,2,'Both accents stay below voice gain');
  const origin=native[0].args[0];
  assert(Math.abs(accents[0].args[0]-(origin+.08))<1e-9);
  assert(Math.abs(accents[1].args[0]-(origin+4.12))<1e-9);
  assert.equal(JSON.stringify(data),before,'Export does not mutate the saved project');
  if(engine==='frame')assert.equal(h.videoPackets.length,150);
});

for(const engine of ['frame','realtime'])test(`${engine} paints comic identity disclosure and motto without changing the native voice`,async()=>{
  const h=harness(),data=snapshot();
  data.project.settings.brand_motto=true;data.project.settings.brand_ai_label=true;
  const before=JSON.stringify(data),result=await h.record(data,{engine});
  assert(h.texts.includes('AI 动漫演绎'),'The disclosure must be in the exported pixels, not just the UI');
  assert(h.texts.includes('先说条件，再说财税'));
  assert(h.texts.includes('大家好，我是小都')&&h.texts.includes('关注小都')&&h.texts.includes('企业经营不迷路'));
  assert.equal(result.duration,6);
  const native=h.audioStarts.filter(item=>item.kind==='native');
  assert.equal(native.length,1);assert.deepEqual(native[0].args.slice(1),[.2,6]);
  assert.equal(JSON.stringify(data),before);
});

for(const engine of ['frame','realtime'])test(`${engine} refuses a branded export before encoding when the required effects runtime did not load`,async()=>{
  const h=harness({effectsLoaded:false});
  await assert.rejects(()=>h.record(snapshot(),{engine}),/特效组件未加载，已停止导出/);
  assert.equal(h.videoPackets.length,0);
  assert.equal(h.audioStarts.length,0);
  assert.equal(h.texts.length,0);
});
