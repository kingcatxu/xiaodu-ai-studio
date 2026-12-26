import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
runInNewContext(readFileSync(new URL('../web/paper-cut.js',import.meta.url),'utf8'),{window});
const {source,editor,sheet,subtitles,span,matches,timedEnd,clock}=window.XiaoduPaperCut;

const project={id:'clip',revision:1,scenes:Array.from({length:24},(_,i)=>({
  id:'shot'+(1+i),text:i===14?'手续费去哪了？':'这是第 '+(i+1)+' 句台词',speaker:i%2?'小都':'A 组老板',duration:i?2.5:3.5
}))};
const indices=rows=>Array.from(rows,r=>r.index);

test('literal search matches full-width terms, names and exact shot numbers, including excluded rows',()=>{
  const ed=editor(source({project}));ed.change('keep',14);ed.change('up',14);
  const {rows}=ed.snapshot();
  assert.deepEqual(indices(matches(rows,'老板 手续费 Ａ')),[14]);
  assert.deepEqual(indices(matches(rows,'#１５')),[14]);
  assert.deepEqual(indices(matches(rows,'第2句 小都')),[1]);
  assert.deepEqual(indices(matches(rows,'第1镜')),[0]);
  assert.deepEqual(indices(matches(rows,'第0镜')),[]);
  assert.deepEqual(indices(matches(rows,'(')),[]);
  assert.deepEqual(indices(matches(rows,'  ')),[]);
  assert.equal(ed.snapshot().kept.length,23);
});

test('timed selection uses whole shots in the edited order and can undo and redo in a single step',()=>{
  const before=structuredClone(project),data=source({project}),ed=editor(data);
  ed.change('keep',16);
  const {rows}=ed.snapshot();
  assert.equal(timedEnd(rows,14,15),19);
  assert.equal(timedEnd(rows,14,30),23);
  assert.equal(timedEnd(rows,0,2),0);
  assert.equal(timedEnd(rows,7,0),null);
  assert.equal(timedEnd(rows,24,30),null);
  assert.equal(ed.change('extract',14,19),true);
  let view=ed.snapshot();
  assert.deepEqual(indices(view.kept),[14,15,16,17,18,19]);
  assert.equal(view.duration,15);
  assert.equal(view.exportable,false);
  assert.equal(view.kept[0].start,36);assert.equal(view.kept[0].dest,0);
  assert.equal(JSON.parse(sheet(data,view)).segments[0].number,15);
  assert.match(subtitles(view),/^1\r\n00:00:00,000 --> 00:00:02,500\r\n手续费/);
  ed.change('undo');assert.deepEqual(indices(ed.snapshot().kept),indices(rows.filter(r=>r.keep)));
  ed.change('redo');assert.equal(ed.snapshot().duration,15);
  assert.equal(ed.change('include',21,23),true);
  assert.deepEqual(indices(ed.snapshot().kept),[14,15,16,17,18,19,21,22,23]);
  assert.equal(ed.change('include',21,23),false);
  ed.change('reset');assert.equal(ed.snapshot().duration,61);
  assert.deepEqual(before,project);
});

test('trimmed source timestamps survive a reorder and a range spanning nonconsecutive shot IDs',()=>{
  const ed=editor(source({project}));ed.change('up',2);ed.change('head-in',2);ed.change('tail-in',1);
  const {rows}=ed.snapshot();
  assert.deepEqual(indices(span(rows,2,1)),[2,1]);
  assert.equal(timedEnd(rows,2,4.6),1);
  assert.equal(timedEnd(rows,2,4.599),2);
  assert.equal(ed.change('extract',2,1),true);
  assert.deepEqual(Array.from(ed.snapshot().segments,r=>[r.sceneId,r.start,r.duration]),[['shot3',6.2,2.3],['shot2',3.5,2.3]]);
  assert.equal(ed.snapshot().kept[1].dest,2.3);
  for(const [a,b] of [[1,2],[24,2],[2,null],[1,'3'],[-1,0]]){
    assert.equal(span(rows,a,b),null);assert.equal(ed.change('extract',a,b),false);
  }
  assert.equal(ed.snapshot().duration,4.6);
});

test('a missing source only blocks exports that include it and no data leaks into new cuts',()=>{
  const output={project_id:project.id,status:'completed',result:{output_revision:1,presentation_version:4,video_url:'/media/outputs/demo.mp4'}};
  const clone=structuredClone(project);clone.scenes[0].media_stale=true;
  const ed=editor(source({project:clone,output}));
  assert.equal(ed.snapshot().exportable,false);
  ed.change('extract',1,2);assert.equal(ed.snapshot().exportable,true);
  assert.ok(ed.snapshot().segments.every(s=>s.source==='output'));
  ed.change('include',0,0);assert.equal(ed.snapshot().exportable,false);
});

test('timestamp text preserves millisecond boundaries across minute changes',()=>{
  assert.equal(clock(59.999),'00:59.999');
  assert.equal(clock(60),'01:00.0');
  assert.equal(clock(62.05),'01:02.05');
  assert.equal(clock(65.125),'01:05.125');
});
