import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const encoderSource=readFileSync(new URL('../web/cloud-export.js',import.meta.url),'utf8');
const effectsSource=readFileSync(new URL('../web/effects.js',import.meta.url),'utf8');
class BrandImage{constructor(){this.kind='logo';this.naturalWidth=750;this.naturalHeight=750;}set src(value){this.url=value;queueMicrotask(()=>this.onload?.());}}
// Run the real recorder loop against a controlled 60 Hz clock, video and audio graph.
// This measures scheduling/work only; it deliberately makes no claim about encoded frame rate.
let renderClock=0,renderFrameId=0,measureCalls=0,gradientCreates=0,canvasPaints=0;
const cancelledFrames=new Set(),audioStarts=[],renderProgress=[],paintRects=[],paintTexts=[];
class FakeVideo {
  constructor(){this.listeners=new Map();this.paused=true;this.seeking=false;this.duration=2.4;this.videoWidth=720;this.videoHeight=1280;this.position=0;this.playedAt=0;}
  addEventListener(name,fn){this.listeners.set(name,fn);}
  removeEventListener(name,fn){if(this.listeners.get(name)===fn)this.listeners.delete(name);}
  get currentTime(){return this.paused?this.position:Math.min(this.duration,this.position+renderClock-this.playedAt);}
  set currentTime(value){this.position=value;this.playedAt=renderClock;queueMicrotask(()=>this.listeners.get('seeked')?.());}
  load(){if(this.src)queueMicrotask(()=>this.listeners.get('loadeddata')?.());}
  play(){if(this.paused){this.playedAt=renderClock;this.paused=false;}return Promise.resolve();}
  pause(){this.position=this.currentTime;this.paused=true;}
  removeAttribute(name){if(name==='src')this.src='';}
}
const fakeAudioNode=()=>({gain:{value:1},connect(){},start(...args){audioStarts.push(args);},stop(){},disconnect(){}});
class FakeAudioContext {
  constructor(){this.state='running';}
  get currentTime(){return renderClock;}
  async resume(){this.state='running';}
  async close(){this.state='closed';}
  createMediaStreamDestination(){return {stream:{getAudioTracks:()=>[{stop(){}}]}};}
  createOscillator(){return {connect(){},start(){},stop(){},disconnect(){}};}
  createGain(){return fakeAudioNode();}
  createBufferSource(){return fakeAudioNode();}
  async decodeAudioData(){return {duration:2.4,numberOfChannels:1};}
}
class FakeRecorder {
  static isTypeSupported(mime){return mime==='video/mp4';}
  constructor(){this.mimeType='video/mp4;codecs=vp09.00.10.08,opus';this.state='inactive';}
  start(){this.state='recording';}
  stop(){this.state='inactive';queueMicrotask(()=>{this.ondataavailable({data:new Blob([new Uint8Array(2048)],{type:this.mimeType})});this.onstop();});}
}
const fakeCanvasContext={font:'',save(){},restore(){},fillRect(...args){paintRects.push({style:this.fillStyle,args});},fillText(value){paintTexts.push(value);},drawImage(image){if(image.kind!=='logo')canvasPaints++;},measureText(value){measureCalls++;return {width:value.length*18};},createLinearGradient(){gradientCreates++;return {addColorStop(){}};}};
const fakeCanvas={getContext:()=>fakeCanvasContext,captureStream:()=>({addTrack(){},getTracks:()=>[{stop(){}}]})};
const renderBox={window:{Image:BrandImage,isSecureContext:true,MediaRecorder:FakeRecorder,AudioContext:FakeAudioContext},MediaRecorder:FakeRecorder,HTMLCanvasElement:{prototype:{captureStream(){}}},Blob,AbortController,DOMException,performance:{now:()=>renderClock*1000},setTimeout,clearTimeout,
  document:{hidden:false,fonts:{ready:Promise.resolve()},addEventListener(){},removeEventListener(){},createElement:kind=>kind==='canvas'?fakeCanvas:new FakeVideo()},
  fetch:async()=>({ok:true,arrayBuffer:async()=>new ArrayBuffer(8)}),
  requestAnimationFrame:callback=>{const id=++renderFrameId;queueMicrotask(()=>{if(!cancelledFrames.has(id)){renderClock+=1/60;callback(renderClock*1000);}});return id;},cancelAnimationFrame:id=>cancelledFrames.add(id)};
vm.createContext(renderBox);vm.runInContext(effectsSource,renderBox);vm.runInContext(encoderSource,renderBox);
const simulated=await renderBox.window.CloudExport.record({project:{name:'测试片',width:1080,height:1920,fps:25,script:{title:'核对凭证'},settings:{brand_mark:true},scenes:[{id:'scene_render'}],clips:[{id:'video_render',track:'video',asset_id:'video_source',scene_id:'scene_render',start:0,duration:2.4},{id:'voice_render',track:'audio',asset_id:'voice_source',start:0,duration:2.4,volume:1},{id:'caption_render',track:'text',text:'核对银行流水和发票信息，保留完整凭证。',start:0,duration:2.4}]},assets:[{id:'video_source',kind:'video',url:'/media/source.mp4'},{id:'voice_source',kind:'audio',url:'/media/voice.mp3'}]}, {engine:'realtime',onProgress:detail=>renderProgress.push(detail)});
assert.equal(simulated.target_fps,25);
assert(simulated.render_stats.canvas_draws>=59&&simulated.render_stats.canvas_draws<=62,'60 Hz callbacks must preserve a 25 FPS drawing grid, not quantize it to 20 FPS');
assert.equal(canvasPaints,simulated.render_stats.canvas_draws+1,'Diagnostics count recording draws separately from the prepared first frame');
assert.equal(gradientCreates,0,'Default subtitles and signatures do not darken the scene with a full-frame gradient');
assert(measureCalls<100,'Repeated static captions/title must reuse measured text layouts');
assert(simulated.render_stats.progress_updates<=12,'Recording progress updates should remain approximately 4 Hz including final update');
assert.equal(simulated.render_stats.progress_updates,renderProgress.filter(p=>p.stage==='recording').length);
assert.equal(simulated.render_stats.seek_count,0,'Stable video playback must not incur additional seeking');
assert.deepEqual(audioStarts,[[0,0,2.4]],'Audio scheduling stays on the original AudioContext timeline');
assert(!('actual_fps' in simulated)&&!('actual_fps' in simulated.render_stats),'Drawing diagnostics must not masquerade as actual encoded FPS');


// Simulate a decoder that needs 120 ms to start: voice must wait for video readiness,
// while original TTS sample offset, duration and playback speed stay unchanged.
const originalVideoPlay=FakeVideo.prototype.play,originalRecorderStart=FakeRecorder.prototype.start;
const readyTimes=[],captureStarts=[];
FakeVideo.prototype.play=function(){return new Promise(resolve=>queueMicrotask(()=>{renderClock+=.12;originalVideoPlay.call(this).then(()=>{readyTimes.push(renderClock);resolve();});}));};
FakeRecorder.prototype.start=function(){captureStarts.push(renderClock);originalRecorderStart.call(this);};
renderClock=0;renderFrameId=0;cancelledFrames.clear();audioStarts.length=0;
const syncOutput=await renderBox.window.CloudExport.record({project:{name:'启动同步测试',width:1080,height:1920,fps:25,script:{title:'声音与画面'},settings:{},scenes:[{id:'sync_scene'}],clips:[{id:'sync_video',track:'video',asset_id:'sync_source',scene_id:'sync_scene',start:0,duration:2.4},{id:'sync_voice',track:'audio',asset_id:'sync_tts',start:0,duration:2.4,volume:1}]},assets:[{id:'sync_source',kind:'video',url:'/media/sync.mp4'},{id:'sync_tts',kind:'audio',url:'/media/sync.mp3'}]}, {engine:'realtime'});
FakeVideo.prototype.play=originalVideoPlay;FakeRecorder.prototype.start=originalRecorderStart;
assert.equal(readyTimes.length,2,'The decoder is prewarmed and first-shot playback readiness is awaited');
assert(audioStarts[0][0]>=readyTimes[1],'The common audio origin must follow first-video readiness');
assert(audioStarts[0][0]>=captureStarts[0],'TTS must not be scheduled before recorder.start is invoked');
assert.deepEqual(audioStarts[0].slice(1),[0,2.4],'The correction must not trim TTS or alter its playback length');
assert.equal(syncOutput.render_stats.sync_threshold_ms,280,'Explicit compatibility capture must not retain the costly 80 ms seek loop');
assert.equal(syncOutput.render_stats.first_video_start_wait_ms,120);
assert.equal(syncOutput.render_stats.video_warmup_ms,120);
assert.equal(syncOutput.render_stats.presented_frame_samples,0,'Absent frame callbacks must not invent presentation measurements');
console.log('Playback sync checks passed: decoder prewarm and unchanged source timing.');

// Deterministic export feeds the encoder an explicit time grid even when decoding/encoding is slow.
let fixedWall=0,closedFrameSamples=0,disposedInputs=0,frameFallbackCalls=0,cancelledOutputs=0;
const fixedVideoCalls=[],fixedAudioStarts=[],fixedAudioBuffers=[],fixedVideoConfigs=[],fixedGains=[],fixedDrawSizes=[];
const fixedFlags={dropFrame:false,noEncoder:false};
class FixedOfflineAudio {
  constructor(channels,length,sampleRate){this.numberOfChannels=channels;this.length=length;this.sampleRate=sampleRate;this.destination={};}
  async decodeAudioData(){return {duration:.6};}
  createBuffer(channels,length,sampleRate){const samples=new Float32Array(length);return {numberOfChannels:channels,length,sampleRate,getChannelData:()=>samples};}
  createBufferSource(){return {connect(){},start(...args){fixedAudioStarts.push(args);}};}
  createGain(){const node={gain:{value:1},connect(){}};fixedGains.push(node);return node;}
  async startRendering(){return {length:this.length,sampleRate:this.sampleRate,numberOfChannels:this.numberOfChannels};}
}
class FixedInput {
  async getPrimaryVideoTrack(){return {canDecode:async()=>true,getFirstTimestamp:async()=>0,computeDuration:async()=>1.2};}
  dispose(){disposedInputs++;}
}
class FixedSink {
  async *samplesAtTimestamps(timestamps){for(const timestamp of timestamps){fixedWall+=47;yield {timestamp:Math.floor((timestamp+1e-8)*24)/24,displayWidth:720,displayHeight:1280,draw(ctx,x,y,w,h){fixedDrawSizes.push(w);},close(){closedFrameSamples++;}};}}
}
class FixedCanvasSource {
  constructor(canvas,config){this.config=config;fixedVideoConfigs.push(config);}
  async add(timestamp,duration){const index=fixedVideoCalls.length;fixedVideoCalls.push({timestamp,duration});fixedWall+=91;await Promise.resolve();if(!fixedFlags.dropFrame||index!==7)this.config.onEncodedPacket({timestamp:Math.trunc(timestamp*1e6)/1e6});}
  close(){}
}
class FixedAudioSource {
  constructor(config){this.config=config;}
  async add(buffer){fixedAudioBuffers.push(buffer);this.config.onEncodedPacket({timestamp:0});}
  close(){}
}
class FixedOutput {
  constructor(options){this.target=options.target;}
  addVideoTrack(source,metadata){this.video=source;this.metadata=metadata;}
  addAudioTrack(source){this.audio=source;}
  async start(){}
  async finalize(){const data=new Uint8Array(2048);data.set([102,116,121,112],4);this.target.buffer=data.buffer;}
  async getMimeType(){return 'video/mp4;codecs=vp09.00.10.08,opus';}
  async cancel(){cancelledOutputs++;}
}
const fixedLibrary={canEncodeVideo:async codec=>!fixedFlags.noEncoder&&codec==='vp9',canEncodeAudio:async codec=>!fixedFlags.noEncoder&&codec==='opus',Input:FixedInput,BlobSource:class{},ALL_FORMATS:[],VideoSampleSink:FixedSink,BufferTarget:class{constructor(){this.buffer=null;}},Output:FixedOutput,Mp4OutputFormat:class{},CanvasSource:FixedCanvasSource,AudioBufferSource:FixedAudioSource};
class CountedRealtimeRecorder extends FakeRecorder {constructor(...args){super(...args);frameFallbackCalls++;}}
const fixedBox={...renderBox,window:{Image:BrandImage,isSecureContext:true,VideoEncoder:function(){},VideoDecoder:function(){},AudioEncoder:function(){},OfflineAudioContext:FixedOfflineAudio,AudioContext:FakeAudioContext,MediaRecorder:CountedRealtimeRecorder,Mediabunny:fixedLibrary},MediaRecorder:CountedRealtimeRecorder,performance:{now:()=>fixedWall},fetch:async()=>({ok:true,blob:async()=>new Blob([new Uint8Array(8)]),arrayBuffer:async()=>new ArrayBuffer(8)})};
vm.createContext(fixedBox);vm.runInContext(effectsSource,fixedBox);vm.runInContext(encoderSource,fixedBox);
const fixedSnapshot={project:{name:'确定性时间轴',width:1080,height:1920,fps:25,settings:{show_title:true},script:{title:'固定采样测试'},scenes:[{id:'fixed_scene'}],clips:[{id:'fixed_video',track:'video',asset_id:'fixed_source',scene_id:'fixed_scene',start:0,duration:1.2},{id:'fixed_tts_1',track:'audio',asset_id:'fixed_tts',start:0,duration:.48,in:.02},{id:'fixed_tts_2',track:'audio',asset_id:'fixed_tts',start:.6,duration:.6},{id:'fixed_text',track:'text',start:0,duration:1.2,text:'保留原配音'}]},assets:[{id:'fixed_source',kind:'video',url:'/media/fixed.mp4'},{id:'fixed_tts',kind:'audio',url:'/media/fixed.mp3'}]};
assert.equal(fixedBox.window.CloudExport.support().engine,'frame');
assert.equal(fixedBox.window.CloudExport.support({engine:'realtime'}).engine,'realtime');
assert.equal(renderBox.window.CloudExport.support().ok,false,'Missing frame APIs must not silently select realtime recording');
await assert.rejects(renderBox.window.CloudExport.record(fixedSnapshot),/新版 Chrome 或 Edge/);
const fixedOutput=await fixedBox.window.CloudExport.record(fixedSnapshot);
assert.equal(fixedOutput.renderer,'browser-frame-mp4');
assert(paintTexts.includes('固定采样测试'),'An explicitly requested title is drawn by the shared presentation renderer');
assert.equal(fixedOutput.export_engine,'frame');
assert.equal(fixedOutput.label,'MP4 / VP9 + Opus');
assert.equal(fixedOutput.render_stats.encoded_video_frames,30);
assert.equal(fixedOutput.render_stats.audio_sample_frames,57600);
assert.equal(fixedOutput.render_stats.audio_sample_rate,48000);
assert.equal(fixedVideoConfigs[0].latencyMode,'quality','Encoder quality mode must not drop frames to follow wall time');
assert.equal(fixedVideoCalls.length,30);
for(let index=0;index<30;index++){assert.equal(fixedVideoCalls[index].timestamp,index/25);assert.equal(fixedVideoCalls[index].duration,1/25);}
assert(fixedWall>1200,'The simulated encoder is slower than the video duration');
assert.equal(fixedOutput.duration,1.2,'Slow processing cannot stretch the output timeline');
assert.deepEqual(fixedAudioStarts,[[0,.02,.48],[.6,0,.6]],'Original TTS positions and trims are preserved on the offline clock');
assert.equal(fixedAudioBuffers[0].length,57600);
assert.equal(closedFrameSamples,30,'Every decoded frame must be released');
assert.equal(disposedInputs,1);
assert.equal(frameFallbackCalls,0,'The default path must never construct a realtime recorder');
fixedFlags.dropFrame=true;fixedVideoCalls.length=0;
await assert.rejects(fixedBox.window.CloudExport.record(fixedSnapshot),/编码帧数不完整/);
assert.equal(frameFallbackCalls,0,'A missing frame must fail instead of silently switching to realtime');
assert(cancelledOutputs>0);
fixedFlags.noEncoder=true;fixedFlags.dropFrame=false;
await assert.rejects(fixedBox.window.CloudExport.record(fixedSnapshot),/没有可用的逐帧 MP4 编码组合/);
assert.equal(frameFallbackCalls,0);
console.log('Deterministic export checks passed: slow encoding, exact frame/sample clocks, actual codec reporting, frame release and explicit failure.');

// HappyWan's native audio is opt-in. Legacy video clips also store volume=1,
// so volume alone must never turn a Seedance source into a second dialogue track.
fixedFlags.noEncoder=false;fixedFlags.dropFrame=false;fixedVideoCalls.length=0;fixedAudioStarts.length=0;paintRects.length=0;paintTexts.length=0;
const nativeSnapshot={project:{name:'HappyWan 原声',width:1080,height:1920,fps:25,settings:{auto_caption:false,show_title:false,brand_mark:true},scenes:[],clips:[{id:'native_clip',track:'video',asset_id:'native_video',start:.08,duration:.4,in:.2,volume:.5},{id:'disabled_tts',track:'audio',asset_id:'unused_tts',start:0,duration:.48,enabled:false}]},assets:[{id:'native_video',kind:'video',url:'/media/native.mp4',has_audio:true,pipeline_audio:'native_happywan'}]};
const nativeOutput=await fixedBox.window.CloudExport.record(nativeSnapshot);
assert.equal(nativeOutput.duration,.48);
assert.equal(paintTexts.length,0,'A legacy brand_mark flag cannot add text when captions and titles are off');
assert(!paintTexts.includes('HappyWan 原声'),'B export does not add a large persistent title');
assert(paintRects.every(paint=>typeof paint.style==='string'),'B with titles and captions disabled never paints the darkening gradient');
assert.equal(fixedAudioStarts.length,1,'Native video contributes exactly one dialogue track, with no disabled TTS overlay');
assert.equal(fixedAudioStarts[0][0],.08);assert.equal(fixedAudioStarts[0][1],.2);assert(Math.abs(fixedAudioStarts[0][2]-.4)<1e-8,'Native audio uses the same trim/start as the picture');
const baselineNativeStart=structuredClone(fixedAudioStarts[0]);
fixedVideoCalls.length=0;fixedAudioStarts.length=0;
const legacyVolumeSnapshot=structuredClone(fixedSnapshot);legacyVolumeSnapshot.project.clips[0].volume=1;
await fixedBox.window.CloudExport.record(legacyVolumeSnapshot);
assert.equal(fixedAudioStarts.length,2,'Legacy Seedance source stays silent despite its historical volume=1 field');
const nativeRealtimeSnapshot=structuredClone(nativeSnapshot);nativeRealtimeSnapshot.project.clips[0].start=0;nativeRealtimeSnapshot.project.clips[0].duration=.4;
const audioCountBefore=audioStarts.length;
await renderBox.window.CloudExport.record(nativeRealtimeSnapshot,{engine:'realtime'});
assert.equal(audioStarts.length,audioCountBefore+1,'The explicit compatibility exporter also retains native video dialogue');
assert.equal(audioStarts.at(-1)[1],.2,'Compatibility recording retains source trim');
console.log('HappyWan export checks passed: native dialogue retained in both exporters, exact trim/start mapping, disabled TTS excluded and legacy Seedance audio remains muted.');


// The production effects runtime is used by the real exporter. Keep the native
// audio schedule intact and add only the explicitly planned small accent.
vm.runInContext(effectsSource,fixedBox);
const fxSnapshot=structuredClone(nativeSnapshot);
fxSnapshot.project.settings.effects_style='auto';
fxSnapshot.project.settings.effects_plan={version:2,style:'auto',scenes:[{scene_id:'native_scene',effects:[
  {kind:'push_in',explicit:true,delivery:'export',start:.08,duration:.24,amount:.03},
  {kind:'keyword',explicit:true,delivery:'export',start:.12,duration:.2,text:'核对记录'},
  {kind:'tick',explicit:true,delivery:'export',start:.2,duration:.08,gain:.02},
  {kind:'glitch',delivery:'generation',start:0,duration:.2}
]}]};
const unchangedFxInput=JSON.stringify(fxSnapshot);
fixedVideoCalls.length=0;fixedAudioStarts.length=0;fixedGains.length=0;fixedDrawSizes.length=0;paintTexts.length=0;
const effectsOutput=await fixedBox.window.CloudExport.record(fxSnapshot);
assert.equal(effectsOutput.render_stats.effects_video_events,2);
assert.equal(effectsOutput.render_stats.effects_sound_events,1);
assert.deepEqual(fixedAudioStarts,[baselineNativeStart,[.2]],'Native audio retains exact offset/trim; one separate scheduled accent is added');
assert.equal(fixedGains[0].gain.value,.5,'Effects do not change source voice volume');
assert.equal(fixedGains[1].gain.value,.02,'Accent keeps its deliberately low gain');
assert(paintTexts.includes('核对记录'),'Planned keyword is actually drawn');
assert(Math.max(...fixedDrawSizes)>1080,'Planned camera emphasis reaches the video draw');
assert.equal(JSON.stringify(fxSnapshot),unchangedFxInput,'Export must not modify saved project or source assets');
fxSnapshot.project.settings.effects_style='off';
fixedVideoCalls.length=0;fixedAudioStarts.length=0;fixedDrawSizes.length=0;paintTexts.length=0;
const effectsOffOutput=await fixedBox.window.CloudExport.record(fxSnapshot);
assert.equal(effectsOffOutput.render_stats.effects_video_events,0);
assert.equal(effectsOffOutput.render_stats.effects_sound_events,0);
assert.deepEqual(fixedAudioStarts,[baselineNativeStart],'Off retains only the same native dialogue');
assert(!paintTexts.includes('核对记录'));
assert(fixedDrawSizes.every(width=>width===1080),'Off removes camera emphasis');
console.log('Scene effects checks passed: scheduled visual/camera accents, one quiet extra sound, unchanged native audio and complete off behavior.');

// Export all five parts on a single clock. The mock decoder supplies one
// native recording per shot and a planned effect after the old 180s cutoff.
const drama=structuredClone(fxSnapshot);
const shotTimes=Array.from({length:50},(_,i)=>i%2?4:5);
const dramaParts=Array.from({length:5},(_,i)=>({first_line:1+10*i,last_line:10*(i+1),duration_seconds:45}));
let nextStart=0;
const shots=shotTimes.map((duration,i)=>{
  const start=nextStart;nextStart+=duration;
  return {track:'video',id:'clip_'+i,scene_id:'shot_'+i,asset_id:'video_'+i,start,duration,volume:1};
});
Object.assign(drama.project,{format:'短剧',fps:12,scenes:shots.map(s=>({id:s.scene_id})),clips:shots,
  script:{drama_plan:{line_seconds:shotTimes,duration_seconds:nextStart,parts:dramaParts}},
  settings:{creator_mode:'simple',story_workflow_version:2,content_type:'business_story',effects_style:'auto',
    effects_plan:{version:2,style:'auto',scenes:[{scene_id:'shot_49',effects:[
      {kind:'keyword',explicit:true,delivery:'export',start:223,duration:1,text:'结尾的最后一张小票'}
    ]}]}}});
drama.assets=shots.map(s=>({id:s.asset_id,url:'/media/'+s.id+'.mp4',kind:'video',pipeline_audio:'native_happywan'}));
fixedLibrary.Input=class extends FixedInput {
  async getPrimaryVideoTrack(){return {...await super.getPrimaryVideoTrack(),computeDuration:async()=>5};}
};
fixedBox.window.OfflineAudioContext=class extends FixedOfflineAudio {async decodeAudioData(){return {duration:5};}};
fixedVideoCalls.length=0;fixedAudioStarts.length=0;paintTexts.length=0;
const dramaOutput=await fixedBox.window.CloudExport.record(drama);
assert.equal(dramaOutput.duration,225);
assert.equal(dramaOutput.render_stats.encoded_video_frames,225*12);
assert.equal(dramaOutput.render_stats.audio_sample_frames,225*48000);
assert.deepEqual(fixedAudioStarts,shots.map(s=>[s.start,0,s.duration]));
assert.equal(fixedVideoConfigs.at(-1).bitrate,Math.floor(86*1024*1024*8/225)-128000);
assert.ok(paintTexts.includes('结尾的最后一张小票'));
drama.project.format='口播';
for(const engine of ['frame','realtime'])await assert.rejects(fixedBox.window.CloudExport.record(drama,{engine}),/180 秒/);
drama.project.format='短剧';drama.project.clips.at(-1).duration=401;
for(const engine of ['frame','realtime'])await assert.rejects(fixedBox.window.CloudExport.record(drama,{engine}),/600 秒/);
console.log('Multipart drama export passed: 50 native clips, 5 parts, 225 seconds, 1 MP4 with final effects.');
