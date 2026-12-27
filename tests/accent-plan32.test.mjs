import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const window={},context=vm.createContext({window,setTimeout});
for(const name of ['pace-map','accent-plan']){
  vm.runInContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),context);
}
const {PaceMap,AccentPlan:plan}=window;
const mapFor=(d,id='normal')=>PaceMap.create(d,PaceMap.preset(id,d));
const beat=(time,strength=1)=>({time,strength});
const cue=(start,text,end=start+1)=>({start,text,end});
const mark=(t,extra={})=>({t,kind:'pop',power:40,gain:22,...extra});

// Deterministic, sparse noise bursts with unequal strengths. The stereo
// fixture would be silent if channels were summed instead of measured.
function recording(times,sr=48000,channels=1,noise=.01,seconds=4){
  const length=sr*seconds,a=new Float32Array(length);
  let seed=319987;
  const rand=()=>(seed=(Math.imul(seed,1664525)+1013904223)>>>0)/2147483648-1;
  for(let i=0;i<a.length;i++)a[i]=noise*rand();
  times.forEach((t,j)=>{
    const start=Math.round(t*sr);
    for(let i=0;i<sr*.05;i++)a[start+i]+=rand()*(j%2?.3:.55)*Math.exp(-150*i/sr);
  });
  const b=channels===2?a.map(x=>-x):null;
  return {length,sampleRate:sr,numberOfChannels:channels,getChannelData:k=>k?b:a};
}

test('sparse attacks remain aligned across sample rates, stereo polarity and noise',async()=>{
  const times=[.001,.214,.733,1.83,2.991,3.712];
  for(const rate of [8000,22050,44100,48000,96000]){
    const audio=recording(times,rate,rate===48000?2:1);
    const original=audio.getChannelData(0).slice();
    const peaks=await plan.detect(audio);
    assert.equal(peaks.length,times.length,rate+' Hz');
    peaks.forEach(({time,strength},i)=>{
      assert.ok(Math.abs(time-times[i])<=.009,rate+' Hz at '+time);
      assert.ok(strength>0&&strength<=1);
    });
    assert.equal(Math.max(...peaks.map(x=>x.strength)),1);
    assert.deepEqual(audio.getChannelData(0),original);
  }
});

test('no fake rhythm from a missing track, silence, DC or stationary noise',async()=>{
  const dc=recording([]);dc.getChannelData(0).fill(.35);
  for(const audio of [null,recording([],8000,1,0),dc,recording([],8000),recording([],48000)]){
    assert.equal((await plan.detect(audio)).length,0);
  }
  const input=recording([.36,.41,2.63,2.69]);
  const peaks=await plan.detect(input);
  assert.equal(peaks.length,2);
  assert.ok(peaks.every((p,i)=>!i||p.time-peaks[i-1].time>=.105));
});

test('detector rejects bad PCM and yields for cancellation on longer media',async()=>{
  const bad=recording([]);bad.getChannelData(0)[1024]=NaN;
  await assert.rejects(plan.detect(bad),/读不出/);
  for(const patch of [{length:48000*320},{numberOfChannels:9},{sampleRate:0},{length:300}]){
    await assert.rejects(plan.detect({...bad,...patch}));
  }
  const job=new AbortController();
  const pending=plan.detect(recording([],8000,1,0,10),job.signal);
  job.abort();
  await assert.rejects(pending,{name:'AbortError'});
  await assert.rejects(plan.detect(null,job.signal),{name:'AbortError'});
});

test('bed onsets subtract trim on the output clock, original sound stays on source time',()=>{
  const map=mapFor(20,'montage'),offset=3.25;
  const times=[.48,map.length*.46,map.length-1];
  const beats=[beat(offset-.01),...times.map(t=>beat(t+offset)),beat(offset+map.length+.001)];
  const matches=plan.arrange({map,source:'bed',beats,offset,mode:'beat',density:'high'});
  assert.equal(matches.length,3);
  matches.forEach((m,i)=>assert.ok(Math.abs(map.outputAt(m.t)-times[i])<1e-9));
  const original=plan.arrange({map,source:'video',beats:[beat(4.18)],offset,mode:'beat'});
  assert.equal(original[0].t,4.18);
});

test('story finds quantities, questions and turns without copying private text',()=>{
  const cues=[cue(1,'到底是谁？'),cue(6,'这五百万去哪了'),cue(12,'谁签的字？'),cue(17,'下一张回单')];
  const map=mapFor(20);
  const marks=plan.arrange({map,cues,mode:'story'});
  assert.deepEqual(Array.from(marks,m=>m.kind),['hit','click','pulse','flick']);
  assert.ok(marks[1].t>6&&marks[1].t<7);
  assert.doesNotMatch(JSON.stringify(marks),/签的字|五百万|回单/);
  const nearby=plan.arrange({map,cues,beats:[beat(12.15)],mode:'mix'});
  assert.equal(nearby.find(x=>x.kind==='pulse').t,12.15);
  assert.equal(plan.arrange({map,cues,beats:[beat(9.15)],mode:'beat'})[0].t,9.15);
  assert.equal(plan.arrange({map,cues:[cue(3,'千万别点！')],mode:'story'})[0].kind,'pop');
});

test('density and collision checks respect elapsed time through a speed ramp',()=>{
  const map=mapFor(120,'montage');
  const beats=Array.from({length:1200},(_,i)=>beat(i/10,.4+(i%10)/20));
  const copy=JSON.stringify(beats);
  let previous=0;
  for(const [density,gap] of [['low',4],['mid',2.4],['high',1.15]]){
    const marks=plan.arrange({map,beats,density,mode:'beat'});
    assert.ok(marks.length>=previous&&marks.length<=32);
    assert.equal(new Set(marks.map(m=>m.kind)).size,6);
    assert.ok(marks[0].t<20&&marks.at(-1).t>100);
    marks.forEach((m,i)=>{
      assert.ok(m.t>=0&&m.t<map.duration&&m.gain>0&&m.gain<=100&&m.power>0&&m.power<=100);
      if(i)assert.ok(map.outputAt(m.t)-map.outputAt(marks[i-1].t)>=gap-1e-8);
    });
    previous=marks.length;
  }
  assert.equal(previous,32);
  assert.equal(JSON.stringify(beats),copy);
});

test('never invent beats from missing data or out-of-window events',()=>{
  const map=mapFor(10);
  for(const p of [{},{cues:[cue(1,'问句？')],mode:'beat'},{beats:[beat(-.01),beat(NaN),beat(11)]},
    {source:'bed',offset:2.2,beats:[beat(.02),beat(12.3)]},{cues:[cue(20,'太晚了'),cue(0,' ')]}]){
    assert.throws(()=>plan.arrange({map,...p}),/没找到/);
  }
  assert.equal(plan.arrange({map:mapFor(.5),beats:[beat(0)]})[0].t,0);
});

test('shared plans copy only editorial fields, scale times and retain disabled channels',()=>{
  const row=mark(0,{reason:'<img src=x>',gain:0,power:100,private:'客户姓名'});
  const data=plan.pack([row,mark(.08,{gain:100,power:0,reason:'手动调整'})],10);
  row.t=3;
  const raw=JSON.stringify(data);
  assert.doesNotMatch(raw,/img|客户|private/);
  const marks=plan.read(JSON.parse(raw),20);
  assert.equal(marks[0].t,0);assert.equal(marks[0].gain,0);
  assert.equal(marks[1].t,.16);assert.equal(marks[1].power,0);
  assert.equal(marks[1].reason,'手动调整');
  assert.throws(()=>plan.read(data,5),/太近/);
  assert.equal(plan.read(plan.pack([],10),1).length,0);
});

test('invalid marks and out-of-range times cannot enter from saved JSON',()=>{
  const invalid=[[mark(10)],[mark(-.001)],[mark(1),mark(1.0799)],[mark(2),mark(1)],
    Array.from({length:33},(_,i)=>mark(i/10)),[null],{},null];
  for(const patch of [{kind:'__proto__'},{kind:'else'},{t:NaN},{t:'1'},{gain:101},{gain:'88'},{power:-1},{power:Infinity}]){
    invalid.push([mark(2,patch)]);
  }
  for(const marks of invalid){
    assert.throws(()=>plan.pack(marks,10));
    assert.throws(()=>plan.read({duration:10,marks},10));
  }
  assert.throws(()=>plan.read(null,10));
  assert.throws(()=>plan.read({duration:0,marks:[]},10));
  assert.throws(()=>plan.read({duration:10,marks:[]},121));
});
