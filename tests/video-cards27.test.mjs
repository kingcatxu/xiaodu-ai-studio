import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const window={};
for(const name of ['caption-lab','transcript-cut','video-cards']){
  vm.runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),{window,TextEncoder});
}
const {parse,match,titleOf,plan,crop,layout}=window.VideoCards;
const srt='1\n00:00:00,500 --> 00:00:02,800\n谁开的票？\n\n2\n00:00:03,000 --> 00:00:04,100\n有合同。\n';
test('video cards sample at the midpoint in input order, without silently dropping selected scenes',()=>{
  assert.deepEqual([...plan(60)],[5,15,25,35,45,55]);
  assert.deepEqual([...plan(.2)],[.1]);
  assert.deepEqual([...plan(60,[{start:50,end:52},{start:5,end:9}])],[51,7]);
  assert.throws(()=>plan(60,Array(13).fill({start:0,end:4})),/12/);
  assert.throws(()=>plan(60,[{start:3,end:61}]),/范围/);
  assert.throws(()=>plan(60,[{start:NaN,end:61}]),/范围/);
  assert.throws(()=>plan(301),/5/);
});
test('cards never guess an absent, adjacent, or incomplete caption',()=>{
  const cues=parse(srt,4.2);
  assert.equal(match(cues,.5),'谁开的票？');
  assert.equal(match(cues,2.8),'');
  assert.equal(match(cues,3),'有合同。');
  assert.equal(match([{start:0,end:1,text:'音'.repeat(49)}],.5),'');
  assert.throws(()=>parse(srt,.4),/重合/);
  assert.throws(()=>parse('bad',20));
});
test('manual card titles, including explicitly erased titles, survive a new frame and different subtitles',()=>{
  const cues=parse(srt,5);
  assert.equal(titleOf({manual:true,t:3,text:'手写的'},cues),'手写的');
  assert.equal(titleOf({manual:true,t:3,text:''},cues),'');
  assert.equal(titleOf({manual:false,t:3,text:'手写的'},cues),'有合同。');
});
test('video cards use the shared VTT reader, retaining readable cue text',()=>{
  const cues=parse('WEBVTT\n\nid\n00:01.000 --> 00:02.000 align:center\n<i>谁</i> &amp; 你\n说过什么？',2);
  assert.equal(match(cues,1.5),'谁 & 你 说过什么？');
});
test('frame reposition stays inside the video at both ends for landscape and portrait sources',()=>{
  for(const [w,h] of [[1920,1080],[720,1280],[1080,1440]])for(const ratio of [0,.4,1]){
    const [x,y,cw,ch]=crop(w,h,1080,1440,ratio);
    assert.ok(x>=0&&y>=0&&cw+x<=w+.001&&ch+y<=h+.001);
    assert.equal(cw/ch,.75);
  }
});
test('card labels fit the page and keep final punctuation attached without truncation',()=>{
  const measure=(s,n)=>Array.from(s).length*n;
  for(const text of ['去外省接活也犯法？','他说这都是客户的需求，我只是做个合理筹划。','台'.repeat(48)]){
    const {lines,height,size}=layout(measure,text,926,345);
    assert.equal(lines.join(''),text);
    assert.ok(lines.every(s=>measure(s,size)<=926&&!/^[，。？]/.test(s)));
    assert.ok(height*lines.length<=345);
  }
});
