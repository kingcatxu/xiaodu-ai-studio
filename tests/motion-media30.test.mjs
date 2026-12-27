import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const src=file=>readFileSync(new URL('../web/'+file+'.js',import.meta.url),'utf8');
function setup({first=0,last=1,broken=false,allFail=false}={}){
  const stats={disposals:0,closed:0,returned:0,times:[],videos:[],revoked:0};
  const window={Mediabunny:{
    BlobSource:class {},
    Input:class {
      getPrimaryVideoTrack(){
        return {canDecode:()=>!allFail,getFirstTimestamp:()=>first,computeDuration:()=>last,
          getDisplayWidth:()=>640,getDisplayHeight:()=>360};
      }
      getPrimaryAudioTrack(){assert.fail('不得解码叠加视频的音轨');}
      dispose(){stats.disposals++;}
    },
    VideoSampleSink:class {
      samplesAtTimestamps(times){
        stats.times.push([...times]);
        let pos=0;
        return {
          next(){
            if(broken||pos>=times.length)return {value:null};
            const at=times[pos++];
            return {value:{draw(ctx){ctx.time=at;},close(){stats.closed++;}}};
          },
          return(){stats.returned++;}
        };
      }
    }
  }};
  class Video extends EventTarget {
    constructor(){
      super();Object.assign(this,{duration:1,videoWidth:640,videoHeight:360,paused:true,seeking:false,currentTime:0,readyState:0});
    }
    set src(_){queueMicrotask(()=>{this.readyState=2;this.dispatchEvent(new Event('loadeddata'));this.onloadeddata?.();});}
    async play(){this.paused=false;}
    pause(){this.paused=true;}
    load(){}
    removeAttribute(){}
  }
  const document={createElement(tag){
    if(tag==='video'){const v=new Video();stats.videos.push(v);return v;}
    const ctx={clearRect(){},drawImage(){}};
    return {getContext:()=>ctx,ctx};
  }};
  const URL={createObjectURL:()=>'blob:test',revokeObjectURL(){stats.revoked++;}};
  const ctx={window,AbortController,document,Blob,URL,setTimeout,clearTimeout};
  runInNewContext(src('motion-media'),ctx);
  runInNewContext(src('motion-export'),ctx);
  return {api:window.MotionMedia,window,stats};
}
const media={duration:1,file:new Blob(['a']),width:640,height:360};
const layer={id:'overlay',media,start:1,end:2,offset:.2,rate:1,loop:false};

test('小窗按主片的绝对时刻取帧，循环回素材起点，精确到微秒',()=>{
  const {api:{frameTime:at}}=setup();
  assert.equal(at(layer,1),.2);
  assert.equal(at(layer,1.6),.8);
  assert.equal(at(layer,1.95),.9999);
  assert.equal(at({...layer,loop:true},1.8),.2);
  assert.equal(at({...layer,rate:.5},1.5),.45);
  assert.equal(at({...layer,rate:2,loop:true},1.5),.4);
  assert.equal(at({...layer,media:{duration:2},start:.4,rate:2,loop:true,offset:1.2},2.26),1.72);
});

test('同一素材的重叠图层独立预览，暂停时只重绘一次，隐藏后不继续播放',async()=>{
  const {api,stats}=setup(),m=await api.open(media.file);
  const a={...layer,media:m,offset:0},b={...a,offset:.4,rate:1.5};
  let changes=0;
  const refresh=()=>changes++;
  assert.equal(m.poster.width,192);
  const first=api.preview([a,b],1,false,refresh);
  assert.equal(first.size,1);
  await Promise.resolve();
  const second=api.preview([a,b],1,false,refresh);
  assert.equal(second.size,1);
  const [one,two]=stats.videos;
  assert.equal(two.currentTime,.4);
  two.onseeked();two.onseeked();
  assert.equal(changes,2);
  const ready=api.preview([a,b],1,true,refresh);
  assert.equal(ready.get(a),one);assert.equal(ready.get(b),two);
  assert.equal(two.playbackRate,1.5);
  for(const v of stats.videos){assert.ok(v.muted);assert.equal(v.volume,0);assert.ok(!v.paused);}
  b.hidden=true;api.preview([a,b],1,true,refresh);
  assert.ok(!one.paused&&two.paused);
  assert.equal(api.preview([a,b],2,true,refresh).size,0);
  assert.ok(one.paused);
  api.pause(m);
  m.dispose();m.dispose();
  assert.equal(stats.revoked,1);
  assert.equal(api.preview([a],1,false,refresh).size,0);
});

test('空素材、过大的视频和取消操作不创建播放器，读取中取消会释放地址',async()=>{
  const {api,stats}=setup(),ctl=new AbortController();
  const oversized=new Blob(['s']);Object.defineProperty(oversized,'size',{value:120*1048576+1});
  for(const bad of [null,new Blob([]),oversized])await assert.rejects(api.open(bad),/120 MB/);
  assert.equal(stats.videos.length,0);
  const task=api.open(media.file,ctl.signal);ctl.abort();
  await assert.rejects(task,{name:'AbortError'});
  assert.equal(stats.revoked,1);
  await assert.rejects(api.open(media.file,ctl.signal),{name:'AbortError'});
  assert.equal(stats.videos.length,1);
});

test('主片时钟在小窗定位期间推进时，避免一帧接一帧地重新定位',async()=>{
  const {api,stats}=setup(),m=await api.open(media.file),l={...layer,media:m};
  assert.equal(api.preview([l],1,true).size,0);
  const video=stats.videos[0];
  video.onseeked();
  const next=api.preview([l],1.016,true);
  assert.equal(next.get(l),video);
  assert.equal(video.currentTime,.2);
  assert.equal(video.paused,false);
  m.dispose();
});

test('错时开始、停在尾帧和重复播放可共用输入，不解码隐藏层或副轨声音',async()=>{
  const {api,stats}=setup({first:.32,last:.76}),signal=new AbortController().signal;
  const looping={...layer,start:1.2,end:1.6,offset:.6,rate:2,loop:true};
  const r=api.reader([layer,{...layer,hidden:true},looping],1,{fps:10,count:11,width:640,height:360,signal});
  const a=[],b=[];
  for(let i=0;i<11;i++){
    const map=await r.frames(i);
    if(i===10)assert.equal(map.size,0);
    if(map.has(layer))a.push(map.get(layer).ctx.time);
    if(map.has(looping))b.push(map.get(looping).ctx.time);
  }
  assert.deepEqual(a,[.32,.32,.4,.5,.6,.7,.759999,.759999,.759999,.759999]);
  assert.deepEqual(b,[.6,.759999,.6,.759999]);
  assert.equal(stats.closed,10);assert.equal(stats.returned,2);
  await r.close();
  assert.equal(stats.disposals,1);
});

test('导出自动对齐裁剪时间，传给绘图的是同一个图层对象和已经解码的画面',async()=>{
  const {window,stats}=setup();
  const seen=[];
  window.Reframe={async encode(_,opts){
    assert.ok(opts.include);
    for(let i=0;i<3;i++)await opts.burn.paint({save(){},restore(){}},40*i,i,25,3);
  }};
  await window.MotionExport.encode(media.file,{duration:3,start:1.12,end:1.5,overlays:[layer],
    paint(ctx,base,t,frames){seen.push([Number(t.toFixed(2)),frames.get(layer).ctx.time]);}});
  assert.deepEqual(seen,[[1.12,.32],[1.16,.36],[1.2,.4]]);
  assert.equal(stats.disposals,2);assert.equal(stats.closed,3);assert.equal(stats.returned,1);
});

test('解码失败或取消时不漏画面、不保留输入和迭代器',async()=>{
  for(const mode of ['broken','allFail','cancel']){
    const {api,stats}=setup({[mode]:true}),ctl=new AbortController();
    const r=api.reader([layer],1,{fps:25,count:8,width:640,height:360,signal:ctl.signal});
    if(mode==='cancel'){
      await r.frames(0);ctl.abort();
      await assert.rejects(r.frames(1),{name:'AbortError'});
    }else await assert.rejects(r.frames(0),/小窗视频/);
    await r.close();
    assert.equal(stats.disposals,1);
    assert.equal(stats.returned,mode==='allFail'?0:1);
  }
});
