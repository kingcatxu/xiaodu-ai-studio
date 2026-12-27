import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

function load(globals={}){
  const context=vm.createContext({window:{},AbortController,setTimeout,...globals});
  for(const name of ['scene-split','motion-render','motion-studio','motion-director']){
    const file=new URL('../web/'+name+'.js',import.meta.url);
    vm.runInContext(readFileSync(file,'utf8'),context,{filename:name+'.js'});
  }
  return context.window;
}
const {MotionDirector:{plan,analyze},MotionStudio,MotionRender}=load();
const duration=58.88;
const cuts=[4.28,8.8,11.8,16.12,20.6,24.84,28.32,31.56,34.64,38.28,42.44,46.96,51.68,54.68];
const analysis={cuts,soft:[11.8,24.84,51.68]};
const cues=Array.from({length:120},(_,i)=>({start:i*.48,end:(i+1)*.48,text:'这么多问句怎么办？'}));

test('every combination generates a portable recipe and protects cuts and transition handles',()=>{
  for(const style of ['story','talk','vlog'])for(const density of ['low','mid','high']){
    const {beats}=plan({analysis,duration,cues,style,density});
    const grade=beats[0];
    assert.equal(grade.id,{story:'cinema',talk:'paper',vlog:'amber'}[style]);
    assert.equal(grade.start,0);assert.equal(grade.end,duration);
    assert.ok(beats.length>=4&&beats.length<=24);
    const edited=beats.map(b=>({...MotionStudio.layer(b.id,duration,b.start),...b}));
    const saved=MotionStudio.pack(edited,duration);
    assert.equal(MotionStudio.unpack(saved,duration).length,beats.length);
    assert.doesNotMatch(saved,/问句/);
    for(const [i,b] of beats.entries()){
      const effect=MotionRender.catalog.find(r=>r.id===b.id);
      assert.ok(b.reason&&effect&&effect.group!=='title');
      assert.ok(b.strength>0&&b.strength<=100&&b.x>=0&&b.x<=100&&b.y>=0&&b.y<=100);
      assert.ok(b.start>=0&&b.end<=duration&&b.end-b.start>=.2);
      if(i===0)continue;
      assert.ok(!cuts.some(t=>t>b.start&&t<b.end));
      assert.ok(!analysis.soft.some(t=>t>b.start-.35&&t<b.end+.35));
      if(b.id==='push')assert.ok(cuts.includes(b.end)||b.end===duration);
      if(b.id==='pull')assert.ok(cuts.includes(b.start));
      if(i>=2)assert.ok(b.start-beats[i-1].end>=.24);
    }
  }
});

test('dense dialogue is rationed and numeric cues can drive a talk clip',()=>{
  const low=plan({analysis,duration,cues,density:'low'}).beats;
  const high=plan({analysis,duration,cues,density:'high'}).beats;
  assert.ok(low.length<high.length&&high.length<cues.length/4);
  const line={start:4.2,end:5.5,text:'一共花了 700 元'};
  const {beats}=plan({duration:7,cues:[line],style:'talk'});
  assert.match(beats[1].reason,/数字/);
  assert.ok(beats[1].start<line.end&&beats[1].end>line.start);
});

test('no transcript is required, tiny shots and fast or black footage retain breathing room',()=>{
  assert.equal(plan({duration:.2}).beats.length,1);
  assert.equal(plan({duration:3,analysis:{cuts:[1,2]}}).beats.length,1);
  const long=plan({duration:300,density:'high'}).beats;
  assert.ok(long.length>10&&long.length<=24);
  assert.ok(long.at(-1).end>270);
  for(const [motion,light] of [[.31,140],[.01,8]]){
    const samples=Array.from({length:100},(_,i)=>({t:i*.2,x:50,y:40,motion,light}));
    assert.equal(plan({duration:20,analysis:{samples}}).beats.length,1);
  }
  for(const d of [0,NaN,Infinity,301])assert.throws(()=>plan({duration:d}));
  assert.throws(()=>plan({duration,style:'__proto__'}));
  assert.throws(()=>plan({duration,density:'unknown'}));
});

function decoder(values){
  const state={disposals:0,closed:0};
  let frame;
  const document={createElement:()=>({getContext:()=>({getImageData:()=>({data:new Uint8ClampedArray(40*28*4).fill(frame)})})})};
  const w=load({document});
  w.Mediabunny={
    Input:class{getPrimaryVideoTrack(){return {canDecode:()=>true};}dispose(){state.disposals++;}},
    BlobSource:class{},
    VideoSampleSink:class{
      async *samples(){
        for(const [i,v] of values.entries())yield {timestamp:i/25,draw(){frame=v;},close(){state.closed++;}};
      }
    }
  };
  return {state,read:w.MotionDirector.analyze};
}
test('detect an edit, reject a one-frame flash and release each decoded frame',async()=>{
  const values=Array.from({length:100},(_,i)=>i===21||i>=50?220:40);
  const {read,state}=decoder(values),progress=[];
  const scan=await read({size:123},{duration:4,progress:p=>progress.push(p)});
  assert.deepEqual([...scan.cuts],[2]);
  assert.ok(scan.samples.length>0&&scan.samples.length<values.length);
  assert.equal(progress[0],0);assert.equal(progress.at(-1),100);
  assert.equal(state.closed,values.length);assert.equal(state.disposals,1);
});
test('cancellation interrupts decoding and no source is read after an earlier abort',async()=>{
  const {read,state}=decoder(Array(120).fill(100));
  const controller=new AbortController(),signal=controller.signal;
  await assert.rejects(read({size:1},{duration:4.8,signal,progress:n=>{if(n>0)controller.abort();}}),{name:'AbortError'});
  assert.ok(state.disposals>=1&&state.closed>0&&state.closed<120);
  await assert.rejects(analyze({}, {signal}),{name:'AbortError'});
  await assert.rejects(analyze({size:250*1048576},{duration:4}),/240 MB/);
});

test('protect a dissolve that has no hard frame change',async()=>{
  const values=Array.from({length:100},(_,i)=>i<46?60:i>=54?150:60+(i-46)*11.25);
  const {read}=decoder(values);
  const scan=await read({size:123},{duration:4});
  assert.equal(scan.soft.length,1);
  assert.ok(Math.abs(scan.soft[0]-2)<.1);
  for(const b of plan({analysis:scan,duration:4}).beats.slice(1)){
    assert.ok(b.end<1.7||b.start>2.3);
  }
});
