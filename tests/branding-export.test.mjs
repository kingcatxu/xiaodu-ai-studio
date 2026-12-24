import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {CloudEffects} from '../worker/effects.js';

// Run the real two exporter loops with deterministic media/encoder boundaries.
// This verifies canvas/audio integration, not a real codec or subjective voice.
function harness({effectsLoaded=true}={}){
  let clock=3,frameId=0;
  const cancelled=new Set(),texts=[],textDraws=[],rects=[],imageDraws=[],logoRequests=[],audioStarts=[],gains=[],videoPackets=[];
  class LogoImage {
    constructor(){this.kind='logo';this.naturalWidth=750;this.naturalHeight=750;}
    set src(value){this.url=value;logoRequests.push(value);queueMicrotask(()=>this.onerror?.());}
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
    async getPrimaryAudioTrack(){return null;}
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
  for(const name of [...(effectsLoaded?['effects']:[]),'cloud-export','presentation-preview'])vm.runInContext(readFileSync(new URL(`../web/${name}.js`,import.meta.url),'utf8'),box);
  const elements={canvas,source:new Video(),seek:new EventTarget(),play:Object.assign(new EventTarget(),{setAttribute(){}}),clock:{},status:{dataset:{}}};
  const root={querySelector:key=>elements[key.slice(19,-1)],querySelectorAll:()=>[]};
  const preview=project=>box.window.StudioPresentationPreview.mount(root,{project});
  return {record:box.window.CloudExport.record,presentation:box.window.StudioEffects,preview,elements,texts,textDraws,rects,imageDraws,logoRequests,audioStarts,gains,videoPackets};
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

for(const engine of ['frame','realtime'])test(`${engine} preserves native voice and never adds a signature or a logo to old bookended films`,async()=>{
  const h=harness(),data=snapshot(),before=JSON.stringify(data),result=await h.record(data,{engine});
  assert.equal(result.duration,6);assert.equal(result.presentation_version,4);assert.equal(result.render_stats.presentation_version,4);assert.equal(result.render_stats.effects_video_events,0);assert.equal(result.render_stats.effects_sound_events,0);
  assert.deepEqual(h.texts,[]);
  assert.deepEqual(h.logoRequests,[]);
  assert(!h.imageDraws.some(draw=>draw.kind==='logo'));
  assert(!h.rects.some(rect=>String(rect.style).startsWith('rgba(0,0,0')||String(rect.style).startsWith('rgba(12,24,29')||String(rect.style).startsWith('rgba(11,17,26')),'No black subtitle strip, card or disclosure box');
  const native=h.audioStarts.filter(s=>s.kind==='native');assert.equal(native.length,1);assert.deepEqual(native[0].args.slice(1),[.2,6]);
  assert.equal(h.audioStarts.filter(s=>s.kind==='effect').length,0,'Brand identity adds no stock beep or whoosh');
  assert.equal(h.gains.filter(g=>g.gain.value===.8).length,1);
  assert.equal(JSON.stringify(data),before,'Presentation does not rewrite the stored project or source dialogue');
  if(engine==='frame')assert.equal(h.videoPackets.length,150);
});

for(const engine of ['frame','realtime'])test(`${engine} ignores obsolete disclosure and card fields in a saved brand snapshot`,async()=>{
  const h=harness(),data=snapshot();
  Object.assign(data.project.settings,{brand_motto:true,brand_ai_label:true,brand_mark:true,effects_style:'story'});
  data.project.settings.brand_profile={label:'AI 动漫演绎',motto:'先说条件，再说财税',logo_url:'/not-the-brand.svg'};
  Object.assign(data.project.settings.effects_plan,{version:1,style:'story'});
  const base={start:0,duration:6,delivery:'export',explicit:true};
  data.project.settings.effects_plan.scenes[0].effects.push(
    {...base,kind:'brand_intro',scope:'brand'}, {...base,kind:'brand_outro',scope:'brand'},
    {...base,kind:'keyword',scope:'brand',text:'小都说财税'},
    {...base,kind:'keyword',text:'AI情景演绎'}, {...base,kind:'typewriter',text:'AI 生成'},
    {...base,kind:'search_box',text:'【ＡＩ 动漫演绎】'}
  );
  for(const scene of data.project.settings.effects_plan.scenes){scene.effects.push({kind:'glitch',delivery:'export',start:scene.start,duration:.3},{kind:'whoosh',scope:'brand',delivery:'export',brand_role:scene.brand_role,start:scene.start,duration:.3,gain:.02});}
  const before=JSON.stringify(data),result=await h.record(data,{engine});
  assert.equal(result.render_stats.effects_video_events,0);
  assert.deepEqual(h.texts,[]);assert(!h.imageDraws.some(draw=>draw.kind==='logo'));
  assert.deepEqual(h.logoRequests,[]);assert.equal(h.audioStarts.filter(item=>item.kind==='effect').length,0);
  assert.equal(JSON.stringify(data),before,'Retiring obsolete presentation does not mutate history');
});

for(const engine of ['frame','realtime'])test(`${engine} retains user subtitles and titles when old labels overlap the dialogue`,async()=>{
  const h=harness(),data=snapshot(),p=data.project;
  p.settings={auto_caption:true,show_title:true};
  p.name='新技术是什么？';
  const caption={start:0,duration:6,track:'text'};
  p.clips.push({...caption,id:'spoken',text:'AI生成图片要花多少钱？'},{...caption,id:'badge',scope:'watermark',text:'栏目名'},
    {...caption,id:'label',start:.2,text:'AI 情景演绎'});
  const result=await h.record(data,{engine});
  assert.equal(result.duration,6);
  assert.deepEqual(new Set(h.texts),new Set([p.name,'AI生成图片要花多少钱？']));
  assert.deepEqual(h.logoRequests,[]);
  assert(!h.imageDraws.some(draw=>draw.kind==='logo'));
});

for(const engine of ['frame','realtime'])test(`${engine} refuses export when the shared presentation renderer did not load`,async()=>{
  const h=harness({effectsLoaded:false});
  await assert.rejects(()=>h.record(snapshot(),{engine}),/视频包装组件未加载，已停止导出/);
  assert.equal(h.videoPackets.length,0);assert.equal(h.audioStarts.length,0);
});

test('a cancelled preview does not abort another presentation',async()=>{
  const h=harness(),controller=new AbortController(),project=snapshot().project;
  const first=h.presentation.createPresentation(project,{duration:6,signal:controller.signal});
  const second=h.presentation.createPresentation(project,{duration:6});
  controller.abort();await assert.rejects(first,error=>error.name==='AbortError');
  const ready=await second;assert.equal(ready.version,4);assert.deepEqual(h.logoRequests,[]);
});

test('the preview and encoders ignore overlapping labels consistently, including after seeking',async()=>{
  const h=harness(),p=snapshot().project;
  Object.assign(p.settings,{brand_mark:true,brand_ai_label:true,auto_caption:true});
  p.clips=[{id:'caption',track:'text',text:'这笔钱转给谁了？',start:0,duration:4},
    {id:'old',track:'text',text:'AI 情景演绎',start:1,duration:8}];
  const viewer=h.preview(p);await viewer.ready;
  assert.equal(h.elements.status.dataset.state,'ready');
  assert.equal(h.elements.seek.max,'4');
  await viewer.seek(2.5);viewer.dispose();
  assert.deepEqual(h.texts,['这笔钱转给谁了？','这笔钱转给谁了？']);
  assert.deepEqual(h.logoRequests,[]);
  h.presentation.version=3;
  const stale=h.preview(p);await stale.ready;
  assert.equal(h.elements.status.dataset.state,'error');
  assert.match(h.elements.status.textContent,/请刷新工作台/);stale.dispose();
});

for(const engine of ['frame','realtime'])test(`${engine} refuses to use an outdated mixed-cache renderer`,async()=>{
  const h=harness();
  h.presentation.version=3;
  await assert.rejects(()=>h.record(snapshot(),{engine}),/请刷新工作台/);
  assert.equal(h.videoPackets.length,0);assert.equal(h.audioStarts.length,0);
});

test('the local cut fails if a clip expected to contain original dialogue has no decodable track',async()=>{
  const h=harness(),data=snapshot();
  data.assets[0].has_audio=true;
  await assert.rejects(()=>h.record(data,{engine:'frame',localCut:true}),/缺少已记录的音轨/);
  assert.equal(h.videoPackets.length,0);
  assert.equal(h.audioStarts.length,0);
});

test('the same paused-frame renderer uses safe two-line subtitles without a dark rectangle',async()=>{
  const h=harness(),project=snapshot().project;project.settings.auto_caption=true;project.settings.brand_mark=true;
  const presentation=await h.presentation.createPresentation(project,{duration:6});
  const canvas={save(){},restore(){},fillRect(...args){h.rects.push({style:this.fillStyle,args});},drawImage(image,...args){h.imageDraws.push({kind:image.kind,args});},strokeText(){},fillText(value,x,y){h.textDraws.push({value,args:[x,y],font:this.font});},measureText(value){return {width:value.length*35};}};
  presentation.draw(canvas,3,1080,1920,{caption:{text:'把每一笔记录核对清楚，钱和凭据都要对得上。',start:2,duration:2}});
  const subtitles=h.textDraws;assert(subtitles.length>=1&&subtitles.length<=2);assert(subtitles.every(draw=>draw.args[1]>1920*.7&&draw.args[1]<1920*.89));
  assert(!h.rects.some(rect=>String(rect.style).includes('0,0,0')));
  assert.equal(presentation.camera(3).scale,1);
  h.textDraws.length=0;h.rects.length=0;
  for(const t of [.25,3,5.7])for(const [w,h] of [[360,640],[1920,1080]]){
    presentation.draw(canvas,t,w,h,{showTitle:true,title:'AI 情景演绎',caption:{text:'本片由AI生成'},fx:{label:'小都说财税'}});
  }
  assert.deepEqual(h.textDraws,[]);assert.deepEqual(h.imageDraws,[]);assert.deepEqual(h.rects,[]);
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
