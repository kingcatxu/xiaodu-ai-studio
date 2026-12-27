import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const window={};
const ctx=vm.createContext({window});
for(const name of ['pace-map','caption-lab','transcript-cut']){
  vm.runInContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),ctx,{filename:name+'.js'});
}
const {create,preset,silences,retime}=window.PaceMap;
const close=(x,y,epsilon=1e-9)=>assert.ok(Math.abs(x-y)<epsilon,x+' should be near '+y);
const points=[{t:0,rate:.5},{t:2,rate:2.5},{t:6,rate:1.3},{t:9,rate:1.3},{t:10,rate:.5}];

test('piecewise clock follows the specified source speeds with exact endpoints',()=>{
  const m=create(10,points);
  close(m.length,2/Math.sqrt(.5*2.5)+4/Math.sqrt(2.5*1.3)+3/1.3+1/Math.sqrt(1.3*.5));
  for(const {t,rate} of points)assert.equal(m.speedAt(t),rate);
  close(m.speedAt(1),1.5);
  close(m.outputAt(8)-m.outputAt(6),2/1.3);
  for(const t of [-.01,0])assert.equal(m.outputAt(t)+m.sourceAt(t),0);
  assert.equal(m.outputAt(12),m.length);
  assert.equal(m.sourceAt(m.length+.08),10);
  for(const method of [m.speedAt,m.outputAt,m.sourceAt])assert.throws(()=>method(NaN));
  // Changing one's edit after taking a snapshot must not retime the export.
  const oldRate=points[1].rate;
  m.points[1].rate=1;
  assert.equal(points[1].rate,oldRate);
  assert.equal(m.speedAt(2),oldRate);
});

test('rate equals the derivative of the video and audio clock in both time domains',()=>{
  const m=create(10,points);
  const delta=.00001;
  for(let i=1;i<1000;i++){
    const x=i/100,y=m.outputAt(x);
    close(m.sourceAt(y),x);
    close((m.sourceAt(y+delta)-m.sourceAt(y-delta))/(2*delta),m.speedAt(x),1e-7);
    close((m.outputAt(x+delta)-m.outputAt(x-delta))/(2*delta),1/m.speedAt(x),1e-7);
  }
});

test('256 alternating ramps are reversible, monotone and bounded at frame timestamps',()=>{
  const list=Array.from({length:256},(_,i)=>({t:120*i/255,rate:i%2?2.5:.5}));
  const m=create(120,list);
  for(let i=1;i/25<m.length;i++){
    const t=i/25,src=m.sourceAt(t),rate=(src-m.sourceAt((i-1)/25))*25;
    close(m.outputAt(src),t);
    assert.ok(rate>=.5-1e-9&&rate<=2.5+1e-9);
  }
});

test('boundaries, point ordering and all untrusted rates are validated before export',()=>{
  for(const duration of [.49,120.01,NaN,Infinity,'8'])assert.throws(()=>preset('normal',duration));
  assert.throws(()=>preset('unknown',8));
  const p=(t,rate=1)=>({t,rate});
  for(const list of [[],null,[p(0)],[p(1),p(8)],[p(0),p(7.99)],[p(0),p(6),p(3),p(8)],
    [p(0),p(0),p(8)],[p(0),p(8.01)],[p(0),p(NaN),p(8)],[p(0,.49),p(8)],[p(0),p(8,2.5001)],
    [p(0,'1'),p(8)],[p(0),p(8,Infinity)],Array.from({length:257},(_,i)=>p(i/32))]){
    assert.throws(()=>create(8,list));
  }
  assert.equal(create(120,[p(0,.5),p(120,.5)]).length,240);
  assert.equal(create(.5,[p(0,2.5),p(.5,2.5)]).length,.2);
});

test('measured stereo pauses exclude speech, low level noise and short breaths',()=>{
  const audio=(a,b)=>({numberOfChannels:b?2:1,length:a.length,sampleRate:8000,getChannelData:i=>i?b:a});
  const left=new Float32Array(8000*4),right=left.slice();
  assert.equal(silences(null).length,0);
  assert.equal(silences(audio(left)).length,0);
  left.fill(.0001);right.fill(.0001);
  right.fill(.05,3200,8000);
  left.fill(.09,12800,16000);
  right.fill(.13,17600,28000);
  left.fill(-.13,17600,28000);
  const pauses=silences(audio(left,right));
  assert.deepEqual(structuredClone(pauses),[{start:0,end:.4},{start:1,end:1.6},{start:3.5,end:4}]);
  const m=create(4,preset('talk',4,[],pauses));
  assert.ok(m.speedAt(1.3)>m.speedAt(1.6));
  assert.equal(m.speedAt(1.6),m.speedAt(2.5));
});

test('dialogue eases at amounts, dense text and questions and does not infer silence in caption gaps',()=>{
  const cues=[{start:0,end:2,text:'大家早上好'},{start:3,end:5,text:'五百万元'},
    {start:5,end:6,text:'有一件事始终没说清楚'},{start:7,end:9,text:'到底是谁？'}];
  const m=create(10,preset('talk',10,cues)),p=create(10,preset('punch',10,cues));
  assert.ok(p.length<m.length&&m.length<10);
  for(const t of [4,5.5,8])assert.ok(m.speedAt(t)<m.speedAt(1));
  assert.ok(m.speedAt(2.5)<1.3);
  const quiet=create(10,preset('talk',10,cues,[{start:2,end:3}]));
  assert.ok(quiet.speedAt(2.5)>1.5);
  assert.ok(quiet.speedAt(2)<1.3&&quiet.speedAt(3)<1.3);
});

test('presets give editable bounded timelines for dense 500-cue captions and short clips',()=>{
  const cues=Array.from({length:500},(_,i)=>({start:i*.23,end:i*.23+.22,text:i%2?'什么？':'快！'}));
  const gaps=Array.from({length:119},(_,i)=>({start:i+.3,end:i+.8}));
  for(const id of ['normal','talk','punch','focus','montage']){
    for(const d of [.5,1.87,58.8841,120]){
      const list=preset(id,d,cues,gaps);
      assert.ok(list.length<=24);
      const m=create(d,list);
      assert.equal(m.sourceAt(m.length),d);
      if(id==='normal')assert.equal(m.length,d);
    }
  }
});

test('retimed cues share exact millisecond boundaries and remain valid after SRT round trip',()=>{
  const cues=[{start:0,end:2,text:'这账不对。'},{start:2,end:5,text:'那张票呢？\n我没开。'},
    {start:5.45,end:10.02,text:'还有别的吗？'}];
  const m=create(10,points),out=retime(m,cues);
  assert.equal(out[0].end,out[1].start);
  assert.equal(out[2].end,Math.round(m.length*1000)/1000);
  assert.equal(cues[2].end,10.02);
  const srt=window.CaptionLab.encode(out.map(({start,end,text})=>({start:Math.round(start*1000),end:Math.round(end*1000),text})));
  assert.deepEqual(structuredClone(window.TranscriptCut.parse(srt)),structuredClone(out));
  assert.throws(()=>retime(m,[...cues,cues[0]]));
  assert.throws(()=>retime(m,[{...cues[2],end:10.1}]));
  assert.throws(()=>retime(create(2,[{t:0,rate:2.5},{t:2,rate:2.5}]),[{start:0,end:.001,text:'短'}]));
});
