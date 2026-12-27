import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const source=readFileSync(new URL('../web/motion-track.js',import.meta.url),'utf8');
const target={size:2000};
const options={start:1,end:2,x:50,y:50};
function load({cut=Infinity,reframe=Infinity,fixed=false,flat=false,blocked=false,corrupt=false,lost=Infinity}={}){
  const resources={samples:0,closed:0,disposed:0,opened:0};
  const W=161,H=101;
  function frame(t){
    const pixels=new Uint8ClampedArray(W*H*4);
    const shift=fixed?0:Math.round((t-1)*24);
    if(t<cut){
      for(let i=0;i<W*H;i++){
        const x=i%W-80-shift,y=Math.floor(i/W)-50;
        const patch=!flat&&t<lost&&Math.abs(x)<8&&Math.abs(y)<8;
        const value=patch?(x*x+y*y<16||x+y===3?240:21):t>=reframe&&i%W<60?85:155;
        pixels[4*i]=pixels[4*i+1]=pixels[4*i+2]=value;pixels[4*i+3]=255;
      }
    }
    return pixels;
  }
  const ctx={getImageData(){if(corrupt)throw Error('decoder failure');return {data:this.pixels};}};
  const canvas={getContext(){return ctx;}};
  const window={Mediabunny:{
    BlobSource:class {},
    Input:class {
      constructor(){resources.opened++;}
      getPrimaryVideoTrack(){return {canDecode:()=>!blocked,getFirstTimestamp:()=>0,computeDuration:()=>30};}
      dispose(){resources.disposed++;}
    },
    VideoSampleSink:class {
      async *samplesAtTimestamps(times){
        for(const t of times){
          resources.samples++;
          yield {timestamp:t,displayWidth:W,displayHeight:H,draw(ctx){ctx.pixels=frame(t);},close(){resources.closed++;}};
        }
      }
    }
  }};
  runInNewContext(source,{window,AbortController,setTimeout,document:{createElement:()=>canvas}});
  return {...window.MotionTrack,resources};
}

test('interpolate in absolute source time without mutating a tracked layer',()=>{
  const {at}=load(),points=[{t:2,x:10,y:60},{t:3,x:20,y:50},{t:6,x:50,y:80}];
  for(const [t,x,y] of [[-1,10,60],[2.5,15,55],[3,20,50],[5,40,70],[8,50,80]]){
    const value=at(points,t);assert.deepEqual([value.x,value.y],[x,y]);
    value.x=0;
  }
  assert.equal(points[0].x,10);
  assert.equal(at(points.slice(0,1),2.5).y,60);
  assert.throws(()=>at([],1));assert.throws(()=>at(points,NaN));
});

test('follow a moving detail through real pixel samples and reach the layer boundary',async()=>{
  const {follow,resources}=load(),report=[];
  const {points,stopped}=await follow(target,{...options,progress:n=>report.push(n)});
  assert.equal(stopped,false);assert.equal(points[0].t,options.start);
  assert.equal(points.at(-1).t,options.end);
  assert.ok(points.length>=12&&points.length<=160);
  for(const [i,p] of points.entries()){
    if(i)assert.ok(p.t>points[i-1].t);
    assert.ok(Math.abs(p.x-(50+(p.t-options.start)*15))<.1);
    assert.equal(p.y,50);
  }
  assert.equal(report[0],0);assert.equal(report.at(-1),100);
  assert.deepEqual(report,report.slice().sort((a,b)=>a-b));
  assert.equal(resources.samples,resources.closed);assert.equal(resources.disposed,1);
});

test('a hard cut or a vanished patch truncates the track at the last reliable sample',async()=>{
  for(const change of [{cut:1.6},{lost:1.6},{reframe:1.6}]){
    const {follow,resources}=load(change);
    const {points,stopped}=await follow(target,options);
    assert.equal(stopped,true);assert.ok(points.at(-1).t>=1.5&&points.at(-1).t<1.6);
    assert.equal(resources.samples,resources.closed);assert.equal(resources.disposed,1);
  }
});

test('reject unreliable or undecodable frames and release each sample once',async()=>{
  for(const [config,reason] of [[{flat:true},/纹理/],[{fixed:true},/明显移动/],[{cut:1.08},/跟丢/],[{corrupt:true},/跟随失败/],[{blocked:true},/解码/]]){
    const {follow,resources}=load(config);
    await assert.rejects(follow(target,options),reason);
    assert.equal(resources.samples,resources.closed);assert.equal(resources.disposed,1);
  }
});

test('reject invalid positions and excessive durations before opening any video',async()=>{
  const {follow,resources}=load();
  for(const bad of [{start:NaN},{start:-.1},{end:1.19},{end:13.1},{end:Infinity},{x:101},{y:-2},{x:'50'}])
    await assert.rejects(follow(target,{...options,...bad}));
  await assert.rejects(follow({size:240*1048576+1},options),/240 MB/);
  assert.equal(resources.opened,0);
});

test('signal cancellation before, during and after sampling keeps AbortError and closes resources',async()=>{
  for(const at of [-1,30,100]){
    const {follow,resources}=load(),ctl=new AbortController();
    if(at<0)ctl.abort();
    await assert.rejects(follow(target,{...options,signal:ctl.signal,progress:n=>{if(n>=at)ctl.abort();}}),{name:'AbortError'});
    assert.equal(resources.disposed,at<0?0:1);
    assert.equal(resources.samples,resources.closed);
  }
});
