import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const window={};
for(const name of ['caption-lab','delivery-kit'])runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),{window});
const lab=window.CaptionLab;
const sample='\ufeff1\r\n00:00:00,599 --> 00:00:03,199\r\n别急，\r\n咱们先看看凭证。\r\n\r\n2\r\n00:00:03,199 --> 00:00:05,000\r\n钱去了哪里？\r\n';
const cues=lab.parse(sample);
test('Auto-segmentation preserves text, decimal amounts, original time and manually broken lines',()=>{
  const row={start:1050,end:9800,text:'接个外地工程不稀奇，可这笔 12345.78 元的款是谁收走的？先别急着下结论。'};
  const next=lab.segment([row]);
  assert.ok(next.length>1);
  assert.ok(next.some(r=>r.text.includes('12345.78')));
  assert.equal(next.map(r=>r.text).join('').replaceAll(' ',''),row.text.replaceAll(' ',''));
  assert.equal(next[0].start,row.start);assert.equal(next.at(-1).end,row.end);
  next.slice(1).forEach((r,i)=>assert.equal(r.start,next[i].end));
  const manual={...row,text:row.text+'\n你说呢？'};
  assert.equal(lab.segment([manual])[0],manual);
});

test('Chinese SRT with BOM, CRLF, multi-line cues and precise milliseconds',()=>{
  assert.equal(cues.length,2);
  assert.equal(cues[0].text,'别急，\n咱们先看看凭证。');
  assert.equal(cues[0].start,599);
  assert.deepEqual(lab.parse(lab.encode(cues)),cues);
  assert.match(lab.encode(cues,true),/^WEBVTT\n\n1\n00:00:00\.599 --> 00:00:03\.199/);
});

test('Accept elapsed seconds and minute clocks, reject mixed clock errors',()=>{
  assert.equal(lab.time('12,6'),12600);
  assert.equal(lab.time('1:12.65'),72650);
  assert.equal(lab.time('01:12:00.005'),4320005);
  for(const s of ['1:60','25:11:00','0.1111','-1','+1','NaN',''])assert.ok(Number.isNaN(lab.time(s)));
});

test('Reject malformed or partial imports without silently dropping rows',()=>{
  for(const s of ['','<html>','1 --> 2','1 --> 2\nhello\n3 --> 4\nworld',sample+'\nmalformed',('1 --> 2\nok\n\n').repeat(501)])assert.throws(()=>lab.parse(s));
});

test('Warn on dense Chinese, long lines and end past media, but allow download',()=>{
  const rows=[{start:0,end:1000,text:'一秒讲这么多肯定来不及。'},{start:1200,end:10000,text:'这是一行超长的字幕，手机上看起来可能不舒服。'}];
  assert.equal(lab.inspect(rows)[0].tip,'读得太快');
  assert.equal(lab.inspect(rows)[1].tip,'一屏字多');
  assert.equal(lab.inspect(rows,8000)[1].tip,'超过视频结尾');
  assert.doesNotThrow(()=>lab.encode(rows));
});

test('Reject invalid times, empty subtitles and overlaps before exporting',()=>{
  for(const edit of [{text:' '},{text:'A\n\nB'},{start:NaN},{end:-1},{start:3000},{end:90000000}]){
    const rows=[cues[0],{...cues[1],...edit}];
    assert.ok(lab.inspect(rows)[1].invalid);
    assert.throws(()=>lab.encode(rows));
  }
});

test('Split at cursor, keep duration and preserve Unicode',()=>{
  const e={start:100,end:3100,text:'甲🎬乙'};
  const [a,b]=lab.split(e,2);
  assert.equal(a.text,'甲🎬');assert.equal(b.text,'乙');
  assert.equal(a.start,100);assert.equal(a.end,2100);assert.equal(b.start,a.end);assert.equal(b.end,3100);
  assert.equal(lab.merge(a,b).text,'甲🎬\n乙');
  assert.throws(()=>lab.split({...e,end:101},1));
});

test('Whole-track shift is immutable and never clips negative timestamps',()=>{
  assert.equal(lab.shift(cues,100)[1].start,3299);
  assert.throws(()=>lab.shift(cues,-600));
  assert.equal(cues[0].start,599);
});

test('Use actual timeline when available, strip metadata, escape literal VTT tags',()=>{
  const {cues,estimated}=window.XiaoduDeliveryKit.prepare({
    project:{id:'source',revision:3,clips:[{id:'secret',track:'text',start:5,duration:4,text:'<问> 你 & 我'}]},
    output:{project_id:'source',result:{output_revision:3}}
  });
  assert.equal(estimated,false);assert.equal(cues[0].start,5000);
  const value=lab.encode(cues,true);
  assert.match(value,/&lt;问&gt; 你 &amp; 我/);assert.doesNotMatch(value,/secret|source/);
});
