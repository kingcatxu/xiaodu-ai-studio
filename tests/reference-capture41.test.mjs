import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../web/reference-capture.js',import.meta.url),'utf8');

function harness({surface='browser',silent=false,delay=false,denied=false}={}){
  let resolve,recorder,chooser,observe;
  const events=new EventTarget(),root={dataset:{spaceId:'me'}};
  const track=new EventTarget();
  track.readyState='live';track.stop=()=>track.readyState='ended';track.getSettings=()=>({displaySurface:surface});
  const sound=new EventTarget();sound.readyState='live';sound.stop=()=>sound.readyState='ended';
  const stream={getVideoTracks:()=>[track],getAudioTracks:()=>silent?[]:[sound],getTracks:()=>silent?[track]:[track,sound]};
  const devices={getDisplayMedia:options=>{
    chooser=options;
    track.readyState=sound.readyState='live';
    if(denied)return Promise.reject(new DOMException('拒绝','NotAllowedError'));
    if(delay)return new Promise(done=>resolve=()=>done(stream));
    return Promise.resolve(stream);
  }};
  class MediaRecorder{
    static isTypeSupported(mime){return mime==='video/webm;codecs=vp8,opus';}
    constructor(input){assert.equal(input,stream);recorder=this;this.state='inactive';}
    start(){this.state='recording';}
    stop(){this.state='inactive';queueMicrotask(()=>this.onstop?.());}
  }
  const timer=new Map();
  const add=(fn,n)=>{timer.set(n,fn);return n;};
  Object.assign(events,{MediaRecorder,VideoDecoder:class{},AudioDecoder:class{},isSecureContext:true});
  vm.runInNewContext(src,{window:events,AbortController,DOMException,performance,MediaRecorder,
    document:{documentElement:root,body:{hasAttribute:()=>false}},navigator:{mediaDevices:devices},
    setInterval:add,setTimeout:add,clearTimeout:n=>timer.delete(n),clearInterval:n=>timer.delete(n),
    MutationObserver:class{constructor(fn){observe=fn;}observe(){}disconnect(){observe=null;}}});
  return {capture:events.ReferenceCapture,track,window:events,timer,devices,
    choose:()=>resolve(),settings:()=>chooser,getRec:()=>recorder,
    leave:()=>{root.dataset.spaceId='other';observe();},
    clean(){
      assert.ok(stream.getTracks().every(t=>t.readyState==='ended'));
      assert.equal(timer.size,0);assert.equal(observe,null);
      if(recorder)assert.equal(recorder.state,'inactive');
    }};
}

test('不支持标签页录入时不启动共享选择器',async()=>{
  const h=harness();
  assert.ok(h.capture.supported());h.window.isSecureContext=false;
  assert.equal(h.capture.supported(),false);
  await assert.rejects(h.capture.record(),/HTTPS/);assert.equal(h.settings(),undefined);
  h.window.isSecureContext=true;delete h.devices.getDisplayMedia;
  assert.equal(h.capture.supported(),false);
});
test('录入只接收带原声的单个浏览器标签，误选窗口、桌面或不带声音会释放共享',async()=>{
  for(const options of [{surface:'window'},{surface:'monitor'},{silent:true}]){
    const h=harness(options),p=h.capture.record();
    const args=h.settings();assert.equal(args.video.displaySurface,'browser');
    assert.equal(args.selfBrowserSurface,'exclude');assert.equal(args.monitorTypeSurfaces,'exclude');
    assert.equal(args.systemAudio,'exclude');assert.equal(args.surfaceSwitching,'exclude');
    assert.equal(args.audio,true);
    await assert.rejects(p,options.silent?/分享标签页音频/:/窗口/);
    assert.equal(h.getRec(),undefined);h.clean();
  }
});
test('选择器被拒绝或等待选择时取消，晚到的媒体流不启动录制',async()=>{
  await assert.rejects(harness({denied:true}).capture.record(),/没有共享标签页/);
  const h=harness({delay:true}),ctl=new AbortController();
  const p=h.capture.record({signal:ctl.signal});
  ctl.abort();await assert.rejects(p,{name:'AbortError'});
  h.choose();await Promise.resolve();assert.equal(h.getRec(),undefined);h.clean();
});
test('取消、换空间和离开页面都丢弃录入并释放视频、音轨和计时器',async()=>{
  for(const action of ['abort','space','leave']){
    const h=harness(),ctl=new AbortController();
    const p=h.capture.record({signal:ctl.signal,onReady:stop=>{
      assert.equal(typeof stop,'function');
      assert.equal(h.getRec().state,'recording');
      if(action==='abort')ctl.abort();
      if(action==='space')h.leave();
      if(action==='leave')h.window.dispatchEvent(new Event('pagehide'));
    }});
    await assert.rejects(p,{name:'AbortError'});h.clean();
  }
});
test('触及大小上限时停止，过期 stop 回调不操作其他录制',async()=>{
  const h=harness();
  let old;
  const p=h.capture.record({onReady:stop=>{
    old=stop;
    h.getRec().ondataavailable({data:{size:240*1048576+1}});
  }});
  await assert.rejects(p,/240 MB/);h.clean();
  const ctl=new AbortController();
  const other=h.capture.record({signal:ctl.signal,onReady:()=>{
    old();assert.equal(h.getRec().state,'recording');ctl.abort();
  }});
  await assert.rejects(other,{name:'AbortError'});h.clean();
});
test('正常结束、浏览器停止共享或计时满四分钟，均停止并等待最后一块数据',async()=>{
  for(const action of ['done','browser','deadline']){
    const h=harness();
    const p=h.capture.record({onReady:stop=>{
      if(action==='done')stop();
      if(action==='browser')h.track.dispatchEvent(new Event('ended'));
      if(action==='deadline')h.timer.get(240000)();
    }});
    await assert.rejects(p,/没有录到内容/);h.clean();
  }
});
