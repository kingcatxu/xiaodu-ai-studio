import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
runInNewContext(readFileSync(new URL('../web/paper-cut.js',import.meta.url),'utf8'),{window});
const {source,editor,quietEdges,scanGroups,sheet,subtitles}=window.XiaoduPaperCut;
const sampleRate=24000;
function audio(seconds,ranges=[]){
  const length=Math.round(seconds*sampleRate),channels=[new Float32Array(length),new Float32Array(length)];
  for(const [from,to,c=0,amplitude=.2] of ranges)
    channels[c].fill(amplitude,Math.round(from*sampleRate),Math.round(to*sampleRate));
  return {sampleRate,length,numberOfChannels:2,getChannelData:i=>channels[i]};
}
const scene={offset:0,duration:4};
const film=()=>source({
  project:{id:'demo',revision:1,scenes:['开场','缘由','结尾'].map((text,i)=>({id:'s'+i,text,duration:4}))},
  output:{project_id:'demo',status:'completed',result:{video_url:'/media/outputs/film.mp4',output_revision:1}}
});

test('leave a safety margin and keep all inner pauses in one segment',()=>{
  const samples=audio(4,[[.93,1.1],[2.6,2.9]]);
  const {head,tail,peaks}=quietEdges(samples,scene);
  assert.equal(head,.6);assert.equal(tail,.8);
  assert.ok(peaks[20]>.1);assert.equal(peaks[33],0);
  assert.equal(quietEdges(audio(4,[[.4,.8],[3.2,3.8]]),scene).reason,'头尾没有长空白');
});
test('any channel and existing source trims protect soft speech',()=>{
  const samples=audio(10,[[0,2],[4.2,4.8],[3.1,3.2,1,.002],[5.8,5.9,1,.0011],[7.2,9]]);
  const {head,tail}=quietEdges(samples,{offset:2,duration:4});
  assert.equal(head,.8);assert.equal(tail,0);
});
test('silent, short, incomplete and non-finite audio never recommend a trim',()=>{
  for(const samples of [audio(4),audio(4,[[2,2.02]]),audio(4,[[1.85,1.91]]),audio(3,[[1,2]]),audio(4,[[.6,2],[2,3,1,NaN]])]){
    const result=quietEdges(samples,scene);
    assert.ok(result.reason);assert.ok(!result.head&&!result.tail);
  }
});
test('group a repeated movie once, skip unchecked and unplayable rows',()=>{
  const edit=editor(film());
  const groups=scanGroups(edit.snapshot(),true).groups;
  assert.equal(groups.size,1);assert.equal([...groups.values()][0].length,3);
  edit.change('keep',1);
  const view=edit.snapshot();
  view.kept[0].url='';view.kept[1].sound=false;
  const skipped=scanGroups(view,true);
  assert.equal(skipped.groups.size,0);
  assert.equal(skipped.results.size,2);
  assert.match(skipped.results.get(0).reason,/视频/);
  assert.match(skipped.results.get(2).reason,/原声/);
});
test('do not analyze raw video over a separate narration, but allow a final mix',()=>{
  const view=editor(film()).snapshot();
  const clips=[{track:'audio',start:4,duration:4},{track:'audio',start:0,duration:4,enabled:false},
    {track:'audio',start:8,duration:4,volume:0}];
  const raw=scanGroups(view,false,clips);
  assert.deepEqual(Array.from(raw.results.keys()),[1]);
  assert.equal(scanGroups(view,true,clips).results.size,0);
});
test('apply only confirmed proposals as one reversible edit over existing cuts',()=>{
  const data=film(),edit=editor(data);
  edit.change('head-in',2);edit.change('up',2);edit.change('keep',1);
  const old=edit.snapshot();
  assert.ok(edit.change('quiet',[{index:2,head:.8,tail:.4},{index:0,head:.6,tail:0}]));
  const next=edit.snapshot();
  assert.equal(next.kept.length,2);assert.equal(next.duration,6);
  assert.equal(next.kept[1].start,9);assert.equal(next.kept[1].offset,9);
  assert.equal(next.kept[1].dest,3.4);
  assert.equal(next.kept[1].duration,2.6);
  assert.equal(JSON.parse(sheet(data,next)).segments[1].start,9);
  assert.match(subtitles(next),/00:00:03,400 --> 00:00:06,000/);
  assert.ok(edit.change('undo'));assert.deepEqual(edit.snapshot().segments,old.segments);
  assert.ok(edit.change('redo'));assert.deepEqual(edit.snapshot().segments,next.segments);
  assert.equal(data.rows[2].duration,4);
});
test('reject invalid, duplicate or deselected proposals atomically',()=>{
  const edit=editor(film());
  edit.change('keep',2);
  const old=edit.snapshot(),good={index:0,head:.2,tail:0};
  for(const bad of [{index:2},{index:0},{head:Infinity},{head:.41},{head:3.4},{tail:-.6},{tail:NaN}]){
    assert.equal(edit.change('quiet',[good,{...good,index:1,...bad}]),false);
    assert.deepEqual(edit.snapshot().segments,old.segments);
  }
  assert.equal(edit.change('quiet',[]),false);
});
