import {test} from 'node:test';
import {strict as assert} from 'node:assert';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
for(const name of ['reframe','cut-suite']){
  runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),{window});
}
const {cropEntry}=window.CutSuite;
const {startingRange,range}=window.Reframe;
const url='/media/uploads/asset_take.mp4';
const entry={url,initialMs:123456,reviewRange:{start:120000,end:129000}};

test('进入改画幅或先从剪辑台停在同一镜头，均保留毫秒定位和整镜截取范围',()=>{
  for(const input of [entry,cropEntry(entry,url),cropEntry(entry,url,123.456)]){
    assert.deepEqual({...startingRange(185.002667,input)},{start:120,end:129,at:123.456});
  }
  const later=startingRange(185,cropEntry(entry,url,126.75));
  assert.deepEqual({...later},{start:120,end:129,at:126.75});
});

test('用户离开审片区间后只带新位置，换片不带前一条的区间或时间',()=>{
  for(const at of [0,119.997,129,161.42]){
    const change=cropEntry(entry,url,at);
    assert.equal(change.reviewRange,undefined);
    const plan=startingRange(185,change);
    assert.equal(plan.at,at);
    assert.ok(plan.start<=at&&at<plan.end);
    assert.equal(range(plan.start,plan.end,185),60);
  }
  for(const changed of [cropEntry(entry,'/media/uploads/asset_other.mp4'),cropEntry(null),undefined]){
    assert.deepEqual({...startingRange(185,changed)},{start:0,end:60,at:0});
    assert.deepEqual({...startingRange(7,changed)},{start:0,end:7,at:0});
  }
});

test('区间和原片时长不符时仍有有效的导出范围，绝不越过原片末尾',()=>{
  for(const length of [.2,3.75,60,85.998,185.003]){
    for(const initialMs of [-1,0,NaN,120000,185020,Infinity]){
      for(const reviewRange of [null,{start:100,end:100},{start:0,end:60001},{start:2000,end:85000},{start:100,end:500},{start:0,end:201},{start:50,end:Infinity}]){
        const plan=startingRange(length,{initialMs,reviewRange});
        assert.ok(plan.start<=plan.at&&plan.at<plan.end);
        assert.ok(range(plan.start,plan.end,length)<=60);
      }
    }
  }
});
