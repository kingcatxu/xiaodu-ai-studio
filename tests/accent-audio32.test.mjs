import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const rate=48000;
class PCM {
  constructor({length,sampleRate,numberOfChannels}){
    Object.assign(this,{length,sampleRate,numberOfChannels});
    this.samples=Array.from({length:numberOfChannels},()=>new Float32Array(length));
  }
  getChannelData(ch){return this.samples[ch];}
}
function setup(lib,offline){
  const window={Mediabunny:lib};
  for(const script of ['pace-map','accent-audio']){
    const src=readFileSync(new URL('../web/'+script+'.js',import.meta.url),'utf8');
    runInNewContext(src,{window,AudioBuffer:PCM,OfflineAudioContext:offline,AbortController,setTimeout});
  }
  return {api:window.AccentAudio,curve:window.PaceMap.create};
}
function audio(duration,...levels){
  const pcm=new PCM({length:Math.round(duration*rate),sampleRate:rate,numberOfChannels:levels.length});
  for(let i=0;i<levels.length;i++)pcm.samples[i].fill(levels[i]);
  return pcm;
}
const {api,curve}=setup();
const fixed=(d=2,rate=1)=>curve(d,[{t:0,rate},{t:d,rate}]);
const mark=(kind,t,gain=100)=>({kind,t,gain,power:50});
const render=(map,options,pcm=null)=>api.mix(pcm,map,undefined,options);
const near=(a,b,error=1e-6)=>assert.ok(Math.abs(a-b)<error,a+' ≠ '+b);

test('six foley sounds follow eased source time and retain their own speed on silent movies',async()=>{
  const map=curve(3,[{t:0,rate:2.3},{t:2,rate:.7},{t:3,rate:.55}]);
  const at=Math.round(rate*map.outputAt(1.9)),signatures=new Set();
  for(const kind of ['hit','sweep','click','pop','flick','pulse']){
    const {samples:[data]}=await render(map,{marks:[mark(kind,1.9)]});
    assert.equal(data.length,Math.round(map.length*rate));
    assert.ok(data.subarray(0,at).every(x=>x===0));
    assert.ok(data.subarray(at,at+3600).some(x=>Math.abs(x)>.035));
    const check=await render(fixed(),{marks:[mark(kind,0)]});
    assert.deepEqual(data.subarray(at,at+rate*.6),check.samples[0].subarray(0,rate*.6));
    signatures.add(data[at+958]);
  }
  assert.equal(signatures.size,6);
});

test('gain zero keeps a visual-only accent silent, repeats remain deterministic and stacked hits stay bounded',async()=>{
  const map=fixed();
  const muted=await render(map,{marks:[mark('hit',.2,0),mark('constructor',0),mark('pop',-1),mark('click',2)]});
  assert.ok(muted.samples[0].every(x=>x===0));
  const marks=[mark('hit',.2)];
  const data=await render(map,{marks});
  const stacked=await render(map,{marks:Array(32).fill(marks[0])});
  for(let i=0;i<data.length;i++)assert.ok(Math.abs(stacked.samples[0][i]-data.samples[0][i])<1e-6);
  const half=await render(map,{marks:[mark('hit',.2,50)]});
  assert.ok(data.samples[0].every((v,i)=>v===half.samples[0][i]*2));
});

test('imported stereo audio plays once on the output clock, with trim, edge fades and volume',async()=>{
  const bed=audio(1,.32,-.12);
  bed.samples[0].fill(0,0,.3*rate);
  const map=fixed(3,2);
  const {samples:[a,b]}=await render(map,{bed,offset:.2,volume:50});
  near(a[0],0);near(a[.09*rate],0);near(a[.1*rate],.16);near(b[.02*rate],-.048);
  near(a[.3*rate],.16);near(b[.3*rate],-.06);
  assert.ok(a[.75*rate]>.01&&a[.75*rate]<.16);
  assert.ok(a.subarray(.8*rate).every(x=>x===0)&&b.subarray(.8*rate).every(x=>x===0));
  assert.equal(a.length,72000);
});

test('speech on the right side ducks the bed in advance, holds over a breath, then releases',async()=>{
  const bed=audio(2,.2),pcm=audio(2,0,0);
  pcm.samples[1].fill(-.15,rate*.4,rate*.76);
  pcm.samples[1].fill(-.15,rate*.8,rate*.9);
  const opts={bed,volume:100,duck:true};
  const {samples:[a,b]}=await render(fixed(),opts,pcm);
  near(a[.15*rate],.2);
  assert.ok(a[.37*rate]<.19&&a[.37*rate]>.04);
  const when=Math.round(.58*rate);
  near(a[when],.042);near(b[when],-.108);near(a[.78*rate],.042);
  near(a[1.78*rate],.2,.001);
  const dry=await render(fixed(),{...opts,duck:false},pcm);
  near(dry.samples[0][when],.2);
  const muted=await render(fixed(),{...opts,original:0},pcm);
  near(muted.samples[1][when],.2);
});

test('stereo limiting protects peaks, preserves the channel balance and leaves inputs unchanged',async()=>{
  const pcm=audio(2,.1,-.2),bed=audio(2,.1,-.2);
  pcm.samples[0][22222]=.5;pcm.samples[1][22222]=-1;
  const {samples:[a,b]}=await render(fixed(),{bed,volume:100,original:150,duck:false},pcm);
  assert.ok(b.every((v,i)=>Math.abs(v)<=.930001&&v===-2*a[i]));
  near(a[2000],.25);near(b[22222],-.93);
  near(pcm.samples[1][22222],-1);near(bed.samples[1][22222],-.2);
});

test('mix rejects invalid lengths, sample rates and multichannel inputs, and honors cancellation',async()=>{
  await assert.rejects(render({length:151},{}),/成片时长/);
  await assert.rejects(render(fixed(),{},audio(1,.01)),/不一致/);
  await assert.rejects(render(fixed(),{bed:audio(1,0,0,0)}),/双声道/);
  const bed=audio(2,.01);bed.sampleRate=24000;
  await assert.rejects(render(fixed(),{bed}),/双声道/);
  const c=new AbortController();
  const task=api.mix(null,fixed(),c.signal,{marks:[mark('hit',1.2)]});
  c.abort();
  await assert.rejects(task,{name:'AbortError'});
  await assert.rejects(api.mix(null,fixed(),c.signal),{name:'AbortError'});
});

function rig(){
  const sources=[];
  const ctx={
    currentTime:10,destination:{},
    createGain(){
      return {connect(){},disconnect(){},gain:{setValueAtTime(){},linearRampToValueAtTime(){},setValueCurveAtTime(){}}};
    },
    createBufferSource(){
      const src={connect(){},disconnect(){this.disconnected=true;},start(...args){this.args=args;},stop(){this.stopped=true;}};
      sources.push(src);return src;
    }
  };
  return {ctx,sources};
}
test('preview starts inside an impulse, skips expired ones, reschedules on drift and releases every source',()=>{
  const {ctx,sources}=rig();
  const preview=api.preview(ctx,fixed(4,2),{marks:[mark('click',0),mark('hit',1),mark('pulse',3)],bed:audio(2,.1),offset:.2});
  preview.start(.6);
  assert.equal(sources.length,3);
  near(sources[0].args[0],10);near(sources[0].args[1],.8);near(sources[0].args[2],1.2);
  near(sources[1].args[1],.1);near(sources[2].args[0],10.9);
  ctx.currentTime+=.1;preview.sync(.702);assert.equal(sources.length,3);
  preview.sync(1.3);assert.equal(sources.length,5);
  assert.ok(sources.slice(0,3).every(t=>t.stopped&&t.disconnected));
  preview.stop();preview.sync(1.6);assert.equal(sources.length,5);
  preview.start(1.6);assert.equal(sources.length,7);
  preview.dispose();preview.start(0);assert.equal(sources.length,7);
  assert.ok(sources.every(t=>t.stopped&&t.disconnected));
});

test('decode checks file and track limits before expanding, releases the input and validates decoded duration',async()=>{
  let channels=2,duration=3,calls=0,closed=0,decoded=audio(3,.12);
  const lib={
    ALL_FORMATS:['wav','hls'],HLS:'hls',BlobSource:class{},
    Input:class{
      constructor({formats}){assert.deepEqual(formats,['wav']);}
      getPrimaryAudioTrack(){return {computeDuration:()=>duration,getNumberOfChannels:()=>channels};}
      dispose(){closed++;}
    }
  };
  const {api}=setup(lib,class{
    constructor(c,n,sr){assert.equal(sr,rate);}
    async decodeAudioData(){calls++;return decoded;}
  });
  await assert.rejects(api.decode({size:30*1048576+1}),/30 MB/);
  const file=new Blob(['wav']);
  const c=new AbortController();c.abort();
  await assert.rejects(api.decode(file,c.signal),{name:'AbortError'});
  channels=6;await assert.rejects(api.decode(file),/双声道/);
  channels=1;duration=301;await assert.rejects(api.decode(file),/5 分钟/);
  assert.equal(calls,0);
  duration=3;
  assert.equal(await api.decode(file),decoded);
  decoded={...decoded,length:301*rate};
  await assert.rejects(api.decode(file),/5 分钟/);
  assert.equal(closed,4);
});
