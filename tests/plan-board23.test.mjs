import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
runInNewContext(readFileSync(new URL('../web/content-calendar.js',import.meta.url),'utf8'),{window,TextEncoder});
const {boardChange,boardPeriod,nextOpenDay,filtered}=window.ContentCalendar;
const today='2028-02-28';
const video={id:'p1',title:'今天拍开店',kind:'video',status:'draft',date:today,time:'15:00',brief:'凌晨三点，店主在门前和面。',revision:5,updated_at:'2028-01-01'};
const post={...video,id:'p2',kind:'post',date:'2028-02-29'};
const done={...post,id:'p3',status:'published',date:'2028-02-27'};
const past={...video,id:'p4',date:'2028-02-21'};
const open={...video,id:'p5',date:'',time:''};
const deleted={...video,id:'p6',date:'2028-03-01',deleted_at:'2028-01-02'};
const rows=[video,post,done,past,open,deleted];
const asPlain=o=>JSON.parse(JSON.stringify(o));

test('最近空档检查全空间日期，跳过已删除与未排期，正确跨越闰日和年末',()=>{
  assert.equal(nextOpenDay(rows,today),'2028-03-01');
  assert.equal(nextOpenDay(rows,'2028-02-26'),'2028-02-26');
  assert.equal(nextOpenDay([{...post,date:'2029-12-31'}],'2029-12-31'),'2030-01-01');
  assert.equal(nextOpenDay([{...post,date:'9999-12-31'}],'9999-12-31'),'');
});
test('看板过滤不包含已删除，已发布的计划不计作过期',()=>{
  assert.deepEqual(boardPeriod(rows,'late',today),[past]);
  assert.deepEqual(boardPeriod(rows,'today',today),[video]);
  assert.deepEqual(boardPeriod(rows,'open',today),[open]);
  assert.deepEqual(boardPeriod(rows,'',today),rows.slice(0,-1));
});
test('七天含今天，可组合输入关键词和形式过滤',()=>{
  const inWindow=[...rows,{...post,id:'p7',date:'2028-03-05'},{...post,id:'p8',date:'2028-03-06'}];
  const matches=filtered(inWindow,{view:'flow',term:'开店 和面',kind:'post'});
  assert.deepEqual(boardPeriod(matches,'week',today).map(r=>r.id),['p2','p7']);
  assert.equal(video.revision,5);
});
test('移动进度和撤销只提交一个字段，跳过重复状态、未知状态和已删除计划',()=>{
  assert.deepEqual(asPlain(boardChange(video,{status:'published'})),{patch:{status:'published'},revert:{status:'draft'}});
  for(const status of ['draft','toString','todo',''])assert.equal(boardChange(video,{status}),undefined);
  assert.equal(boardChange(deleted,{status:'ready'}),undefined);
  assert.equal(video.status,'draft');
});
test('改期保留时间、清空日期同步清空时间，撤销可恢复完整日期和时间',()=>{
  const shifted=boardChange(video,{date:'2028-03-01'});
  assert.equal(shifted.patch.time,video.time);
  const unset=boardChange(video,{date:''});
  assert.deepEqual(asPlain(unset.patch),{date:'',time:''});
  assert.deepEqual(asPlain(boardChange({...video,...unset.patch},unset.revert).patch),{date:today,time:'15:00'});
  for(const date of [today,'2029-02-29','2028-12-32'])assert.equal(boardChange(video,{date}),undefined);
});
