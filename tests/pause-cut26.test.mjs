import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const ctx={window:{}};
for(const module of ['pause-cut','range-export']){
  vm.runInNewContext(readFileSync(new URL('../web/'+module+'.js',import.meta.url),'utf8'),ctx);
}
const {detect,retain,time}=ctx.window.PauseCut;
const {timeline,dimensions}=ctx.window.RangeExport;
const spans=rows=>Array.from(rows,r=>[r.start,r.end]);
const run=(n,amplitude=.2)=>new Array(n).fill(amplitude);

test('quiet detection keeps room around both words, head and tail',()=>{
  const levels=[...run(100,0),...run(100),...run(100,.0001),...run(100),...run(100,0)];
  const cuts=detect(levels,5);
  assert.deepEqual(spans(cuts),[[0,.7],[2.15,2.85],[4.3,5]]);
  assert.deepEqual(spans(retain(cuts,5)),[[.7,2.15],[2.85,4.3]]);
  cuts[1].checked=false;
  assert.deepEqual(spans(retain(cuts,5)),[[.7,4.3]]);
  assert.equal(time(59.999),'1:00.00');
});
test('short breaths, a silent recording and missing packets are preserved',()=>{
  for(const levels of [run(600,0),run(400,.0001),run(400,.12),[...run(70),...run(55,0),...run(100,-1),...run(75)]]){
    assert.equal(detect(levels,levels.length/100).length,0);
  }
});
test('sensitivity and minimum length affect the selected regions',()=>{
  const levels=[...run(100),...run(80,.008),...run(120)];
  assert.equal(detect(levels,3,{sensitivity:0}).length,0);
  assert.equal(detect(levels,3,{sensitivity:2,minimum:1}).length,0);
  assert.deepEqual(spans(detect(levels,3,{sensitivity:2,minimum:.5,keep:.4})),[[1.2,1.6]]);
});
test('shared range export keeps the original aspect ratio and restricts the long edge',()=>{
  assert.deepEqual([...dimensions(2160,3840)],[1080,1920]);
  assert.deepEqual([...dimensions(1280,720)],[1280,720]);
  assert.throws(()=>dimensions(0,1920));
});
test('ordered frame sampling follows reordered and repeated ranges using one clock',()=>{
  const clip={start:2,end:2.125};
  const plan=timeline([clip,{start:0,end:.12},clip],4);
  assert.equal(plan.times.length,10);
  assert.equal(plan.times[0],2);
  assert.ok(Math.abs(plan.times[4]-.035)<1e-6);
  assert.ok(Math.abs(plan.times[7]-2.035)<1e-6);
  assert.equal(timeline(Array(100).fill(clip),4).times.length,313);
});
test('shared render rejects inconsistent ranges and duration limits',()=>{
  const r=(start,end)=>({start,end});
  for(const spans of [[],[r(0,120.1)],[r(-1,2)],[r(1,1.01)],[r(NaN,1)],[r(199,201)],Array(101).fill(r(0,1))]){
    assert.throws(()=>timeline(spans,200));
  }
  assert.throws(()=>timeline([r(0,1)],301));
  assert.equal(timeline([r(0,60),r(60,120)],120).seconds,120);
});
