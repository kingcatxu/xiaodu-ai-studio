import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';

const window={},context=vm.createContext({window,TextEncoder,TextDecoder});
for(const f of ['pace-map','pace-plan','pace-paint','pace-studio','caption-lab','transcript-cut','launchpad']){
  vm.runInContext(readFileSync(new URL('../web/'+f+'.js',import.meta.url),'utf8'),context,{filename:f+'.js'});
}
const {PaceMap:pm,PacePlan:plan,PaceStudio:ui}=window;
const make=(id='montage',duration=58.88)=>pm.create(duration,pm.preset(id,duration));

test('target length solves the actual eased curve across both speed limits',()=>{
  for(const [id] of plan.presets)for(const seconds of [23.552,30,48,55,60,117.76]){
    const base=make(id),len=base.length;
    const result=pm.create(base.duration,plan.fit(base,seconds));
    assert.ok(Math.abs(result.length-seconds)<.0002,result.length+' != '+seconds);
    assert.ok(result.points.every(p=>p.rate>=.5&&p.rate<=2.5));
    assert.equal(base.length,len);assert.equal(base.points.length,result.points.length);
  }
  for(const goal of [0,23,118,Infinity,NaN,-1])assert.throws(()=>plan.fit(make(),goal));
  assert.throws(()=>plan.fit(make('normal',120),151));
});
test('exact duration boundaries produce no trailing micro-frame or invalid final caption',()=>{
  const points=plan.fit(make('normal',90),150);
  const m=pm.create(90,points);
  assert.equal(Math.round(m.length*1e6),150000000);
  const miniature=make('normal',.5);
  for(const end of [.47,.46999,.47001,.36]){
    const p=plan.phrase(miniature,.2,end,1.12);
    assert.equal(p.at(-1).t,.5);
    assert.doesNotThrow(()=>pm.create(.5,p));
  }
});
test('cue edit covers the sentence, smooths edges and preserves the original endpoints',()=>{
  const base=make('focus',10);
  for(const [start,end] of [[0,1],[1.04,1.32],[.05,9.85],[3.1,10],[0,10],[.165,9.833]]){
    const points=plan.phrase(base,start,end,1.33);
    const map=pm.create(10,points);
    assert.equal(map.speedAt((start+end)/2),1.33);
    assert.equal(map.points[0].t,0);assert.equal(map.points.at(-1).t,10);
    assert.ok(Math.abs(map.outputAt(end)-map.outputAt(start)-(end-start)/1.33)<1e-7);
  }
  assert.throws(()=>plan.phrase(base,1,1.12,1));
});
test('key insertion respects neighbouring knots and does not edit a saved state',()=>{
  const map=make('normal',10),k=plan.key(map,4.34543,1.4);
  assert.equal(k.index,1);assert.equal(k.points[1].t,4.345);assert.equal(map.points.length,2);
  const other=pm.create(10,k.points);
  const same=plan.key(other,4.35,1.7);assert.equal(same.points.length,3);
  assert.equal(other.points[1].rate,1.4);assert.equal(same.points[1].rate,1.7);
  assert.equal(plan.key(other,10).index,2);
});
test('saved curves are media-free, time-scaled and validate data on import',()=>{
  const map=make(),raw=plan.pack(map,{cues:[{text:'私密原文'}],file:'private.mp4',subtitle:'highlight',fx:'focus',intensity:70,position:76,color:'#ffd410'});
  assert.doesNotMatch(raw,/private|私密|highlight/);
  const cfg=plan.read(raw,20);
  assert.equal(cfg.fx,'focus');assert.equal(cfg.points.at(-1).t,20);
  assert.ok(Math.abs(pm.create(20,cfg.points).length/map.length-20/map.duration)<.00001);
  for(const p of [{points:[[0,1],[2,2]]},{points:[[0,1],[58.88,2.55]]},{fx:'else'},{position:0},{duration:'12'},{color:'red'}]){
    assert.throws(()=>plan.read(JSON.stringify({...JSON.parse(raw),...p}),10));
  }
});
test('re-timed sidecars correspond to the new video clock and remain plain text',()=>{
  const map=make('montage',12),rows=[{start:0,end:1.4,text:'多少？'},{start:1.4,end:8,text:'钱去哪儿了'},{start:10,end:12,text:'明白了'}];
  const cues=window.TranscriptCut.parse(plan.srt(map,rows));
  assert.equal(cues.length,3);assert.equal(cues[1].text,rows[1].text);
  for(let i=0;i<cues.length;i++)assert.ok(Math.abs(cues[i].end-map.outputAt(rows[i].end))<=.000501);
  assert.equal(ui.stamp(59.999),'1:00.00');
});
test('the rhythm tool is reachable with or without a companion subtitle',async()=>{
  const video={name:'原片.mp4',size:11000};
  const sub={name:'台词.srt',size:60,arrayBuffer:async()=>Buffer.from('1\n00:00:00,000 --> 00:00:01,234\n钱去哪儿了')};
  for(const files of [[video],[sub,video],[video,sub]]){
    const [,o]=(await window.LaunchPad.plan(files)).find(([k])=>k==='pace-studio');
    assert.equal(o.file,video);assert.equal(o.subtitleFile,files.length===1?undefined:sub);
  }
});
