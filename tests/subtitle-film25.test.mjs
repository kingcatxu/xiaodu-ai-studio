import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
for(const file of ['caption-lab','subtitle-film','reframe']){
  runInNewContext(readFileSync(new URL('../web/'+file+'.js',import.meta.url),'utf8'),{window});
}
const {dimensions,active,validate,layout,wrap}=window.SubtitleFilm;
const cues=window.CaptionLab.parse('1\n00:00:00,200 --> 00:00:02,500\n这是第一句。\n\n2\n00:00:02,500 --> 00:00:05,000\n带上整段字幕。');
test('Subtitle MP4 scales to even dimensions without enlarging regular HD footage',()=>{
  assert.deepEqual([...dimensions(2160,3840)],[1080,1920]);
  assert.deepEqual([...dimensions(720,480)],[720,480]);
  assert.throws(()=>dimensions(0,NaN));
});
test('Subtitle track uses integer ms half-open intervals',()=>{
  assert.deepEqual([0,199,200,2499,2500,4999,5000].map(t=>active(cues,t)),[-1,-1,0,0,1,1,-1]);
});
test('No silent truncation for overlap, short cues or mismatch with picture',()=>{
  assert.equal(validate(cues,5).length,2);
  assert.throws(()=>validate(cues,4.5),/第 2 条/);
  assert.throws(()=>validate([cues[0],{...cues[1],start:2200}]),/重叠/);
  assert.throws(()=>validate([{...cues[0],start:2490}]),/一帧/);
});
test('Wrapping preserves punctuation, long Chinese numbers and manual breaks',()=>{
  assert.deepEqual([...wrap('三家卡在500万，怎么回事？',s=>s.length,9)],['三家卡在500万，','怎么回事？']);
  assert.deepEqual([...wrap('原文\n另起一行',s=>s.length,9)],['原文','另起一行']);
  assert.equal(wrap('字'.repeat(49),s=>s.length,12),null);
});
test('Preflight keeps every visible line inside the frame, refuses overlong text',()=>{
  const fake={measureText(t){return {width:parseInt(this.font.split(' ')[1])*Array.from(t).length}}};
  for(const [w,h] of [[720,1280],[1280,720]]){
    const {blocks}=layout(fake,w,h,cues,{size:9,position:90});
    for(const block of blocks){
      assert.ok(block.top+block.step*block.lines.length<h);
      assert.ok(block.lines.every(([,width])=>width<=w*.86));
    }
  }
  assert.throws(()=>layout(fake,720,1280,[{text:'字'.repeat(160)}],{size:9,position:90}),/太长/);
});
test('Reframing stays at 60 seconds; caption jobs permit 120',()=>{
  assert.throws(()=>window.Reframe.range(0,75,75),/60 秒/);
  assert.equal(window.Reframe.range(0,100,100,120),100);
});
