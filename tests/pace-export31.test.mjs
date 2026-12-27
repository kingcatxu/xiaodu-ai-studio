import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

class PCM{
  constructor({numberOfChannels,sampleRate,length}){
    Object.assign(this,{numberOfChannels,sampleRate,length});
    this.data=Array.from({length:numberOfChannels},()=>new Float32Array(length));
  }
  getChannelData(ch){return this.data[ch];}
  copyToChannel(samples,ch,offset=0){this.data[ch].set(samples,offset);}
}

function setup(lib,document){
  const window={Mediabunny:lib};
  for(const name of ['motion-export','pace-map','pace-export']){
    const js=readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8');
    runInNewContext(js,{window,document,AbortController,AudioBuffer:PCM,Blob,setTimeout});
  }
  return {api:window.PaceExport,curve:window.PaceMap.create};
}
const {api,curve}=setup();
const constant=(duration,rate)=>curve(duration,[{t:0,rate},{t:duration,rate}]);
function testSource(sr,duration,fn){
  const pcm=new PCM({numberOfChannels:2,sampleRate:sr,length:Math.round(sr*duration)});
  for(let i=0;i<pcm.length;i++){
    const [a,b]=fn(i/sr,i);
    pcm.data[0][i]=a;
    pcm.data[1][i]=b;
  }
  return pcm;
}
function hz(channel,sr){
  let periods=0;
  for(let i=1;i<channel.length;i++)if(channel[i]>=0&&channel[i-1]<0)periods++;
  return periods*sr/channel.length;
}
const dummy=new Blob(['mp4']);

test('neutral mapping preserves every PCM sample and returns separate stereo channels',async()=>{
  const source=testSource(44100,1.079,(t,i)=>[i%701/701-.5,Math.sin(t*19)]);
  const actual=await api.timeStretch(source,constant(1.079,1));
  assert.notEqual(source,actual);
  assert.equal(actual.sampleRate,44100);
  assert.deepEqual(actual.data,source.data);
  assert.equal(await api.timeStretch(null,constant(.5,1)),null);
});

test('time scaling preserves pitch at both limits without silent edges or stereo phase errors',async()=>{
  const sr=24000;
  const source=testSource(sr,2.103,t=>{
    const wave=Math.cos(2*Math.PI*243*t);
    return [wave*.25,-wave];
  });
  for(const rate of [.5,1.17,2.5]){
    const map=constant(2.103,rate);
    const out=await api.timeStretch(source,map),[a,b]=out.data;
    assert.equal(out.length,Math.round(map.length*sr));
    assert.equal(a[0],source.data[0][0]);
    assert.equal(b.at(-1),source.data[1].at(-1));
    assert.ok(Math.abs(hz(b,sr)-243)<1.5);
    for(let i=0;i<b.length;i++)assert.ok(Math.abs(a[i]*4+b[i])<1e-6);
  }
});

test('the active channel determines speech alignment across slow and fast parts without accumulating drift',async()=>{
  const sr=16000,markers=[.27,1.27,2.27,3.27,4.27,5.27];
  const source=testSource(sr,6,t=>[0,Math.cos(2*Math.PI*171*t)*Math.max(0,1-Math.abs(t%1-.27)/.075)]);
  const map=curve(6,[{t:0,rate:1.26},{t:1,rate:.5},{t:2,rate:1.4},{t:3,rate:2.5},{t:4,rate:2},{t:6,rate:1}]);
  const [left,right]=(await api.timeStretch(source,map)).data;
  assert.ok(!left.some(x=>x!==0));
  for(const t of markers){
    const at=Math.round(map.outputAt(t)*sr);
    let mass=0,offset=0;
    for(let i=at-sr*.18;i<at+sr*.18;i++){
      mass+=right[i]**2;offset+=(i-at)*right[i]**2;
    }
    assert.ok(mass>1&&Math.abs(offset/mass/sr)<.028);
  }
});

test('invalid speed, duration, source and clock fail before video or audio encoding',async()=>{
  const map=constant(1,1);
  for(const invalid of [null,{...map,length:0},{...map,length:150.1},{...map,duration:120.2},
    {...map,sourceAt:t=>t>.3&&t<.6?.2:t},{...map,sourceAt:t=>t*.8},
    {...map,sourceAt:t=>t===1?1:NaN},{...map,sourceAt:t=>t**2}]){
    await assert.rejects(api.encode(dummy,{map:invalid}),/视频|曲线/);
  }
  for(const file of [new Blob(),{size:240*1048576+1}]){
    await assert.rejects(api.encode(file,{map}),/240 MB/);
    await assert.rejects(api.readAudio(file),/240 MB/);
  }
  await assert.rejects(api.timeStretch(testSource(8000,.5,()=>[0,0]),map),/对不上/);
  const ctrl=new AbortController(),signal=ctrl.signal;
  ctrl.abort();
  await assert.rejects(api.readAudio(dummy,signal),{name:'AbortError'});
  await assert.rejects(api.encode(dummy,{map,signal}),{name:'AbortError'});
});

test('time scaling can be interrupted after processing starts',async()=>{
  const ctl=new AbortController(),map=constant(4,.63);
  const task=api.timeStretch(testSource(8000,4,()=>[.01,.01]),map,ctl.signal);
  ctl.abort();
  await assert.rejects(task,{name:'AbortError'});
});

function videoRig(){
  const report={closed:0,disposals:0,final:0,cancel:0,samples:[],adds:[]};
  const document={createElement(){return {getContext(){return {canvas:this,save(){},restore(){}};}};}};
  const lib={
    ALL_FORMATS:[],canEncodeVideo:()=>true,
    Input:class {
      getPrimaryVideoTrack(){return {getFirstTimestamp:()=>0,computeDuration:()=>1,canDecode:()=>true,
        getDisplayWidth:()=>1920,getDisplayHeight:()=>1080};}
      getPrimaryAudioTrack(){return null;}
      dispose(){report.disposals++;}
    },
    VideoSampleSink:class {
      async *samplesAtTimestamps(stamps){
        report.samples=[...stamps];
        for(const t of stamps)yield {draw(ctx){ctx.canvas.at=t;},close(){report.closed++;}};
      }
    },
    BlobSource:class {},Mp4OutputFormat:class {},BufferTarget:class {buffer=new Uint8Array(10);},
    Output:class {
      addVideoTrack(source,meta){assert.equal(meta,undefined,'do not round the partial frame to 40 ms');}
      start(){}
      finalize(){report.final++;}
      async cancel(){report.cancel++;}
    },
    CanvasSource:class {
      constructor(canvas,opts){this.sent=opts.onEncodedPacket;}
      add(t,d){report.adds.push({t,d});this.sent();}
      close(){}
    }
  };
  return {...setup(lib,document),report};
}

test('video sampler follows nonlinear source time while output uses 25 fps and retains a partial last frame',async()=>{
  const {api,report}=videoRig();
  const map=curve(1,[{t:0,rate:1.2},{t:.5,rate:.5},{t:1,rate:2.2}]);
  const drawn=[],progress=[];
  const movie=await api.encode(dummy,{map,progress:n=>progress.push(n),paint(ctx,source,t,elapsed){
    assert.notEqual(ctx.canvas,source);
    assert.equal(source.at,t);
    assert.equal(source.width,1280);assert.equal(source.height,720);
    assert.equal(elapsed,drawn.length/25);
    assert.ok(Math.abs(map.sourceAt(elapsed)-t)<=.00000051);
    drawn.push(t);
  }});
  assert.equal(movie.type,'video/mp4');
  assert.equal(drawn.length,Math.ceil(map.length*25));
  assert.deepEqual(drawn,Array.from(report.samples));
  assert.equal(report.closed,drawn.length);
  assert.equal(report.disposals,1);assert.equal(report.cancel,0);
  assert.equal(report.adds.at(-1).t+report.adds.at(-1).d,map.length);
  assert.equal(progress[0],0);assert.equal(progress.at(-1),100);
  assert.deepEqual([...progress].sort((a,b)=>a-b),progress);
});

test('failed render and a mid-frame cancellation stop muxing and release the active sample',async()=>{
  for(const mode of ['abort','throw']){
    const {api,report}=videoRig();
    const controller=new AbortController();
    const task=api.encode(dummy,{map:constant(1,1),signal:controller.signal,paint(){
      if(mode==='abort')controller.abort();
      else throw Error('draw failed');
    }});
    await assert.rejects(task,mode==='abort'?{name:'AbortError'}:/draw failed/);
    assert.equal(report.cancel,1);assert.equal(report.closed,1);
    assert.equal(report.disposals,1);
    assert.equal(report.final,0);assert.equal(report.adds.length,0);
  }
});

test('readAudio applies signed timestamps at sample precision and retains genuine internal gaps',async()=>{
  const sr=48000;
  const slice=(n,v)=>{const pcm=new PCM({sampleRate:sr,length:n,numberOfChannels:1});pcm.data[0].fill(v);return pcm;};
  const lib={
    BlobSource:class {},
    Input:class {
      getPrimaryAudioTrack(){return {canDecode:()=>true,getSampleRate:()=>sr,getNumberOfChannels:()=>1};}
      getPrimaryVideoTrack(){return {computeDuration:()=>.5};}
      dispose(){}
    },
    AudioBufferSink:class {
      async *buffers(){
        yield {timestamp:-300/sr,buffer:slice(500,.25)};
        yield {timestamp:.49,buffer:slice(900,.75)};
      }
    }
  };
  const out=await setup(lib).api.readAudio(dummy);
  const x=out.data[0];
  assert.equal(x.length,24000);
  assert.equal(x[0],.25);assert.equal(x[199],.25);
  assert.equal(x[200],0);assert.equal(x[23519],0);
  assert.equal(x[23520],.75);assert.equal(x.at(-1),.75);
});
