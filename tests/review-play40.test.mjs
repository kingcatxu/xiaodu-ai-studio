import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';

const window={};
for(const file of ['review-play','review-export'])
  runInNewContext(readFileSync(new URL('../web/'+file+'.js',import.meta.url),'utf8'),{window});
const {layout,next,outputAt,around}=window.ReviewPlay;
const cut=(start,end,id=String(start))=>({id,start,end});
const plain=value=>JSON.parse(JSON.stringify(value));

test('试听和导出使用同一份时间线，重叠和相邻只扣一次，片头与片尾也能剪',()=>{
  const source=[cut(700,900),cut(0,200),cut(800,1200),cut(1200,1290),cut(1900,2000)];
  const {length,saved,ranges}=layout(2000,source);
  assert.equal(saved,890);
  assert.equal(length,1110);
  assert.equal(source[0].start,700);
  assert.equal(ranges.length,3);
  assert.deepEqual(plain(window.ReviewExport.plan(2000,ranges)),[{start:200,end:700},{start:1290,end:1900}]);
  assert.equal(next(0,ranges),200);
  assert.equal(next(699,ranges),699);
  assert.equal(next(700,ranges),1290);
  assert.equal(next(1290,ranges),1290);
  assert.equal(next(1999,ranges),2000);
  assert.equal(outputAt(1250,ranges),500);
  assert.equal(outputAt(2000,ranges),length);
});

test('切口两边都有其他剪口时，循环窗口包含两边各 1.5 秒可播内容',()=>{
  const selected=cut(3000,4000);
  const {ranges}=layout(8000,[cut(1000,2000),selected,cut(4400,5000)]);
  const span=around(8000,selected,ranges);
  assert.deepEqual(plain(span),{start:500,end:6100});
  assert.equal(outputAt(span.end,ranges)-outputAt(span.start,ranges),3000);
  assert.deepEqual(plain(around(8000,null,ranges)),{start:0,end:8000});
  assert.equal(around(8000,ranges[0],ranges).start,0);
});

test('非法时间、重复编号、剪片数量和时长限制与服务端一致',()=>{
  for(const item of [cut(-1,100),cut(10,10),cut(10,1001),cut(1.1,100),cut(1,NaN),cut(0,501)])
    assert.throws(()=>layout(1000,[item]));
  assert.equal(layout(1000,[cut(100,600)]).length,500);
  assert.throws(()=>layout(1000,[cut(0,2),cut(0,5)]));
  assert.throws(()=>layout(1000,Array.from({length:101},(_,i)=>cut(i,i+1))));
});

test('逐毫秒对照保留时长和跳转位置，不误剪短间隙',()=>{
  const edits=[cut(0,100),cut(101,250),cut(150,320),cut(320,390),cut(1680,2000)];
  const {ranges,length}=layout(2000,edits);
  let kept=0;
  for(let t=0;t<2000;t++){
    const deleted=edits.some(r=>t>=r.start&&t<r.end);
    assert.equal(outputAt(t,ranges),kept);
    assert.equal(next(t,ranges)>t,deleted);
    if(!deleted)kept++;
  }
  assert.equal(length,kept);
});
