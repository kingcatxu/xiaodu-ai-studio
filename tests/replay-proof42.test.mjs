import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
runInNewContext(readFileSync(new URL('../web/replay-proof.js',import.meta.url),'utf8'),{window,URL});
const {inspect,replacement,stamp,srt,boundURL,open}=window.ReplayProof;
const sample=Object.freeze([
  Object.freeze({start:0,end:2.16,text:'子都，许会计刚问了两次。'}),
  Object.freeze({start:2.16,end:5.603,text:'子都，子都，90 分够了吗？'}),
  Object.freeze({start:6,end:7,text:'这句［听不清］。'})
]);

test('Proof marks numbers, names and unclear speech without guessing corrections',()=>{
  const result=inspect(sample,['子都'],7);
  assert.equal(result.invalid,-1);
  assert.deepEqual(structuredClone(result.rows),sample);
  assert.deepEqual(structuredClone(result.issues.map(e=>e.labels)),[
    ['数字','人名'],['数字','人名'],['听不清']
  ]);
  assert.equal(result.size,sample.map(r=>r.text).join('').length);
  assert.ok(inspect(sample).issues[0].labels.includes('人名'));
  assert.ok(!inspect(sample).issues[1].labels.includes('人名'),'no previous workspace names');
});

test('Proof reports both adjacent rows for overlaps, permits a gap and exact end',()=>{
  const result=inspect([{...sample[0],end:'2.161'},...sample.slice(1)],[],7);
  assert.equal(result.invalid,0);
  assert.deepEqual(structuredClone(result.issues.map(e=>e.errors)),[['与下句重叠'],['与上句重叠'],[]]);
  assert.equal(inspect(sample,[],6.999).invalid,2);
  assert.equal(inspect(sample,[],7).invalid,-1);
  assert.equal(inspect([{...sample[0],end:600.001}]).invalid,0);
});

test('Proof requires positive time ranges and one plain line per row',()=>{
  for(const value of ['','-1','0.0001','NaN','0x10','1e2',null,NaN,-1,Infinity,false]){
    assert.equal(inspect([{...sample[0],start:value}]).invalid,0,String(value));
  }
  assert.equal(inspect([{...sample[0],start:2.16}]).invalid,0);
  assert.equal(inspect([{...sample[0],start:3}]).invalid,0);
  const corrected=inspect([{...sample[0],start:'0,031',end:'.108'}]);
  assert.equal(corrected.invalid,-1);
  assert.equal(corrected.rows[0].start,0.031);
  assert.equal(corrected.rows[0].end,0.108);
  for(const text of [' ','\n','看\n这里','→ https://example.test','00:01 --> 00:03','\0']){
    assert.equal(inspect([{...sample[0],text}]).invalid,0);
  }
});

test('Bulk replacement counts occurrences separately from rows and keeps rollback copy',()=>{
  const changed=replacement(sample,'子都','小都');
  assert.equal(changed.count,3);
  assert.equal(changed.changed,2);
  assert.equal(changed.rows[1].text,'小都，小都，90 分够了吗？');
  assert.equal(sample[1].text,'子都，子都，90 分够了吗？');
  assert.equal(changed.rows[1].start,sample[1].start);
  assert.equal(changed.rows[1].end,sample[1].end);
  assert.equal(changed.rows[2],sample[2]);
  const literal=replacement([{...sample[0],text:'[.*]换[.*]'}],'[.*]','$&');
  assert.equal(literal.rows[0].text,'$&换$&');
  assert.throws(()=>replacement(sample,'子都','字'.repeat(2000)),/6000/);
  for(const [a,b] of [['','新'],[' ','新'],['子都','子都']])assert.equal(replacement(sample,a,b).count,0);
  assert.equal(inspect(replacement([sample[0]],sample[0].text,'').rows).invalid,0);
});

test('SRT timing preserves milliseconds, names and ordering across minute boundaries',()=>{
  assert.equal(stamp(59.9996),'01:00.000');
  assert.equal(stamp(3600.034,true),'01:00:00,034');
  assert.equal(stamp(NaN),'—');
  assert.equal(srt(sample.slice(0,2)),
    '1\r\n00:00:00,000 --> 00:00:02,160\r\n子都，许会计刚问了两次。\r\n\r\n'+
    '2\r\n00:00:02,160 --> 00:00:05,603\r\n子都，子都，90 分够了吗？\r\n');
});

test('Proof accepts only the parent player’s local same-origin blob',()=>{
  const origin='https://studio.test',url='blob:'+origin+'/abc';
  assert.ok(boundURL(url,url,origin));
  assert.ok(!boundURL(url,url+'-other',origin));
  for(const foreign of ['','data:video/mp4,AAA',origin+'/video.mp4','blob:https://other.test/abc','blob:null/abc']){
    assert.equal(boundURL(foreign,foreign,origin),false);
  }
  assert.equal(boundURL('blob:null/abc','blob:null/abc','null'),false);
  assert.equal(open({rows:sample,valid:()=>false,onApply:()=>assert.fail()}),undefined);
});
