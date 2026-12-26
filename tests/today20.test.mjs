import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';

const scope={window:{}};
for(const path of ['today','rework']){
  vm.runInNewContext(fs.readFileSync(new URL('../web/'+path+'.js',import.meta.url),'utf8'),scope);
}
const {StudioToday:today,ReworkStudio:desk}=scope.window;
const date='2027-01-01';
const plan=(title,d=date,time='',status='draft')=>({title,date:d,time,status,updated_at:date});
const mix=[plan('没定',''),plan('明天','2027-01-02'),plan('下午',date,'13:10'),
  plan('去年','2026-12-31'),plan('几点？'),plan('早上',date,'08:05'),
  plan('发了',date,'07:00','published'),{...plan('删了'),deleted_at:'2026-12-30'}];

test('agenda uses the creator’s calendar date and places undated times last',()=>{
  assert.equal(today.key(new Date(2027,0,1,0,1)),date);
  const g=today.group(mix,date);
  assert.deepEqual(Array.from(g.today,x=>x.title),['早上','下午','几点？']);
  assert.deepEqual(Object.values(g).map(a=>a.length),[3,1,1,1,1]);
  assert.equal(mix[0].title,'没定');
  const info=today.glance(mix,date);
  assert.equal(info.scope,'today');
  assert.equal(info.total,3);
  assert.equal(info.late,1);
  assert.equal(info.first.title,'早上');
});
test('glance skips archived plans and suggests past work, then future and inbox',()=>{
  for(const [n,key] of [[4,'past'],[2,'next'],[1,'later'],[0,'today']]){
    const a=today.glance(mix.slice(0,n).filter(p=>p.date!==date).concat(mix.slice(-2)),date);
    assert.equal(a.scope,key);
    assert.equal(a.total,0);
    assert.equal(!!a.first,n>0);
  }
});
test('search accepts multiple words across fields and full-width numbers',()=>{
  assert.equal(today.matches(['Cafe','第１２页'],'12  cafe'),true);
  assert.equal(today.matches(['开张','第３天'],'  第四天 '),false);
});
const record={id:'desk_112233445566',title:'一张照片',revision:4,current:4,content:{
  mode:'board',sourceTitle:'旧收据',text:'楼下的咖啡馆。',audience:'店主',purpose:'说大白话',stale:false,
  result:Object.fromEntries(['video','post','follow'].map(k=>[k,{title:'稿件'+k,body:'内容'+k}])),active:'follow',
  board:{format:'短剧',title:'收据',text:'店员：找到了吗？\n客人：在这儿。',natural:false,cast:[['客人','a'],['店员','b']]}
}};
test('an explicitly saved draft round trips all variants, direction, and role assignments',()=>{
  const m=desk.unpack('space1',record);
  assert.equal(m.cloud.revision,4);
  assert.equal(m.board.cast.get('客人'),'a');
  assert.deepEqual(JSON.parse(JSON.stringify(desk.pack(m,'board'))),record.content);
  m.text='改了材料';assert.ok(desk.pack(m,'write').stale);
  assert.equal(m.board.request,'');
  assert.equal(m.savedId,'');
});
test('older versions reopen as independent unsaved copies and keep stale warnings',()=>{
  const m=desk.unpack('space2',{...record,current:6,content:{...record.content,stale:true}});
  assert.ok(desk.pack(m,'board').stale);
  assert.equal(m.cloud,null);assert.equal(m.lastSaved,'');assert.match(m.copyName,/旧版/);
});
