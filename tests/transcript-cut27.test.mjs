import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const window={};
for(const name of ['caption-lab','range-export','transcript-cut']){
  vm.runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),{window,TextEncoder});
}
const {parse,plan,validate,matches}=window.TranscriptCut;
const plain=value=>JSON.parse(JSON.stringify(value));
const transcript='\ufeff1\r\n00:00:00,400 --> 00:00:00,900\r\n小都！\r\n\r\n2\r\n00:00:00,930 --> 00:00:01,800\r\n小都，\r\n怎么回事？\r\n\r\n3\r\n00:00:02,400 --> 00:00:03,200\r\n往前查。\r\n';
const cues=parse(transcript);

test('UTF-8 captions and WebVTT with cue settings parse to seconds and plain text',()=>{
  assert.deepEqual(plain(cues[0]),{start:.4,end:.9,text:'小都！'});
  const vtt='WEBVTT movie\n\nNOTE draft\nnote body\n\ncue-name\n00:00.100 --> 00:00.900 align:start line:1\n<v A>查 <i>回单</i> &amp; 金额\n\n00:01.000 --> 00:01.720\n好。';
  assert.deepEqual(plain(parse(vtt)),[{start:.1,end:.9,text:'查 回单 & 金额'},{start:1,end:1.72,text:'好。'}]);
  assert.deepEqual(plain(parse(window.CaptionLab.encode(window.CaptionLab.parse(transcript),true))),plain(cues));
  assert.deepEqual(plain(matches(cues,'小 都')),[0,1]);
  assert.deepEqual(plain(matches(cues,'，怎么')),[1]);
});
test('wrong files, reversed cues, overlapping captions and mismatched durations are rejected',()=>{
  assert.throws(()=>parse('x'.repeat(1048577)),/1 MB/);
  assert.throws(()=>parse('1\n00:00:03,400 --> 00:00:02,800\n顺序'),/结束时间/);
  assert.throws(()=>parse(transcript.replace('00:00:00,930','00:00:00,880')),/重叠/);
  assert.throws(()=>parse('WEBVTT\n\n00:00.000 --> 00:01.000\n<b></b>'));
  assert.throws(()=>parse('1\n00:00:00,400 --> 00:00:01,000\n\ufffd'));
  assert.throws(()=>parse(Array(501).fill('0 --> 1\n好').join('\n\n')),/500/);
  assert.throws(()=>validate(cues,3.19),/第 3 句/);
  assert.throws(()=>validate(cues,301),/5 分钟/);
  assert.throws(()=>plan(cues,[1],4,-.2));
});
test('padded neighbours are merged without drifting captions or reordering selected dialogue',()=>{
  const cut=plan(cues,[1,0,1,2],3.25,.12);
  assert.deepEqual(plain(cut.ranges.map(r=>[r.start,r.end])),[[.28,1.92],[2.28,3.25]]);
  assert.equal(cut.seconds,2.61);
  const source=window.CaptionLab.parse(window.CaptionLab.encode(cut.subtitles));
  assert.deepEqual(plain(source.map(r=>[r.start,r.end])),[[120,620],[650,1520],[1760,2560]]);
  assert.equal(source[1].text,cues[1].text);
  assert.ok(Math.abs(window.RangeExport.timeline(cut.ranges,3.25).seconds-cut.seconds)<1e-6);
});
test('breath protection never leaks a neighbouring excluded line',()=>{
  const cut=plan(cues,[1],4,1);
  assert.equal(cut.ranges[0].start,.9);
  assert.equal(cut.ranges[0].end,2.4);
  assert.deepEqual(plain(cut.subtitles.map(r=>[r.start,r.end])),[[30,900]]);
  assert.equal(cut.joinable,true);
  assert.equal(plan(cues,[0,2],4,1).ranges.length,2);
  assert.equal(plan(cues,[0,1,2],4,0).ranges.length,3);
  assert.equal(plan(cues,[0,1,2],4,.5).ranges.length,1);
});
test('limits for rearranging and exporting apply to the merged ranges',()=>{
  const many=Array.from({length:101},(_,i)=>({start:i*2,end:i*2+1,text:String(i)}));
  const indexes=many.map((_,i)=>i);
  assert.match(plan(cues,[],4).problem,/勾选/);
  assert.match(plan(many,indexes,202).problem,/100 段/);
  assert.equal(plan(many,indexes.slice(0,8),202).joinable,true);
  assert.equal(plan(many,indexes.slice(0,9),202).joinable,false);
  assert.match(plan(many,indexes,202,.5).problem,/120 秒/);
  const tiny=[{start:0,end:.06,text:'嗯'}];
  assert.match(plan(tiny,[0],1,0).problem,/0.08/);
  assert.equal(plan(tiny,[0],1,.1).joinable,false);
  assert.equal(plan(tiny,[0],1,.1).problem,'');
});
test('many millisecond cuts round-trip to exact integer subtitle timestamps',()=>{
  const rows=Array.from({length:100},(_,i)=>({start:i+.123,end:i+.412,text:'第 '+i+' 句'}));
  const cut=plan(rows,rows.map((_,i)=>i),100,0);
  assert.equal(cut.seconds,28.9);
  assert.equal(cut.subtitles.at(-1).start,28611);
  assert.equal(cut.subtitles.at(-1).end,28900);
  assert.equal(cut.problem,'');
});
