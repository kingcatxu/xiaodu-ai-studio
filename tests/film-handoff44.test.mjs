import assert from 'node:assert/strict';
import {test} from 'node:test';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
const window={};
for(const file of ['film-room','film-extract','delivery-kit'])
  runInNewContext(readFileSync(new URL('../web/'+file+'.js',import.meta.url),'utf8'),{window});
const {selection,rangeOf}=window.FilmExtract,plain=x=>JSON.parse(JSON.stringify(x));
test('镜头区间优先，未知分镜从当前秒起，末尾与超长区间不越界',()=>{
  const range={start:120000,end:129000};
  assert.deepEqual(plain(selection(123444,range,185003)),range);
  assert.deepEqual(plain(selection(123444,null,185003)),{start:123444,end:133444});
  assert.deepEqual(plain(selection(185003,null,185003)),{start:184923,end:185003});
  assert.deepEqual(plain(selection(0,{start:3000,end:155000},185003)),{start:3000,end:123000});
  assert.deepEqual(plain(rangeOf(120000,129000,185003)),{start:120,end:129});
  for(const invalid of [[0,79],[0,120001],[null,160],[10,5],[100000,185004],[0,NaN]])
    assert.throws(()=>rangeOf(...invalid,185003));
  assert.throws(()=>selection(0,null,300001));
});
test('待改按版本和时间排序，不带入处理完的意见或时间轴以外的位置',()=>{
  const a={id:'a'},b={id:'b'},data=new Map([[a,[{start:2000,end:4000},{start:10,done:true}]],
    [b,[{start:20,end:null},{start:3000},{start:-1}]]]);
  const result=window.FilmRoom.issues([a,b],{notes:cut=>data.get(cut)},3);
  assert.deepEqual(plain(result),[{side:1,start:20,end:null},{side:0,start:2000,end:3000}]);
  assert.equal(data.get(a)[0].end,4000);
});
test('复拍字幕沿用片头和停顿的时间，旧稿或无效时段不能覆盖当前稿',()=>{
  const project={id:'p',revision:1,script:{replay:{spans:[[2,3],[6,7]]}},scenes:[{text:'开场',duration:1},{text:'第二段',duration:1}]};
  const output={project_id:'p',kind:'reference',result:{duration:8,output_revision:1}};
  const make=()=>window.XiaoduDeliveryKit.prepare({project,output});
  assert.deepEqual(plain(make().cues.map(c=>[c.start,c.end])),[[2000,3000],[6000,7000]]);
  project.revision=2;assert.equal(make().cues[0].start,0);
  project.revision=1;project.script.replay.spans[1]=[2,4];assert.equal(make().cues[0].start,0);
  project.script.replay.spans[1]=[7,10];assert.equal(make().cues[0].start,0);
  project.script.replay.spans[1]=[6,7];
  project.clips=[{track:'text',text:'手动时间',start:1,duration:2,enabled:true}];
  assert.equal(make().cues[0].start,1000);
});
