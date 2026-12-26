import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { harness } from './creative-ui-harness.mjs';

const window={};
const source=name=>readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8');
runInNewContext(source('review-notes'),{window});
const N=window.XiaoduReviewNotes;
const data={title:'片名',version:'当前稿 v6',rows:[{speaker:'小都',text:'先核实。'}],cues:[
  {start:0,end:2500,text:'银行回单'}, {start:2500,end:4000,text:'查的是谁的账？'},
  {start:5000,end:8000,text:'这张票是你开的吗？'}
]};
const one={id:'note1',done:false,text:'这句停半秒',start:500,end:null,row:null};
const two={id:'note2',done:true,text:'换成发票的特写',start:3000,end:6200,row:null};

test('时间点和片段支持中文输入、秒数与毫秒，拒绝倒序和片外时间',()=>{
  for(const ms of [0,1,999,61000,3599999,3610021,86400000])
    assert.equal(N.parseClock(N.clock(ms)),ms);
  assert.equal(N.parseClock(' ０１：０４．５ '),64500);
  assert.equal(N.parseClock('3,45'),3450);
  assert.equal(N.span('3.5','',3500).end,null);
  assert.equal(N.span('00:00.500','01:03.140',64000).end,63140);
  for(const s of ['','负数','-1','0x29','00:60','1:00:60','2.0002','25:00:00','0:0001'])
    assert.throws(()=>N.span(s,'',null));
  for(const [a,b] of [['4','1'],['4','4'],['5','7'],['6.001','']])
    assert.throws(()=>N.span(a,b,6000));
});
test('时间边界只取重叠的字幕，字幕空档不杜撰台词',()=>{
  assert.equal(N.context({...one,start:2500},data),'查的是谁的账？');
  assert.equal(N.context({...one,end:2500},data),'银行回单');
  assert.equal(N.context({...one,start:4100},data),'');
  assert.equal(N.context(two,data),'查的是谁的账？ / 这张票是你开的吗？');
  const corrected={...data,cues:[{start:0,end:1000,text:'已校对'}]};
  assert.match(N.script([one],corrected,'稿件估时'),/已校对/);
  assert.doesNotMatch(N.script([one],{...data,cues:[]},'成片时间'),/台词/);
  const plain={...one,start:null,row:0};
  const text=N.script([plain],data,'按台词次序');
  assert.match(text,/第 1 句/);
  assert.match(text,/小都 · 先核实/);
  assert.doesNotMatch(text,/00:00/);
});
test('筛选导出带版本、状态、时间和对应台词，只含选中子集',()=>{
  const items=[two,one];
  assert.equal(N.listFor(items,'all','',data)[0].id,one.id);
  assert.equal(items[0].id,two.id);
  assert.equal(N.listFor(items,'done','停半秒',data).length,0);
  assert.equal(N.listFor(items,'open','00:00 银行',data).length,1);
  const result=N.listFor(items,'done','发票 你的',data);
  assert.equal(result.length,0);
  const file=N.script(N.listFor(items,'done','发票 是谁',data),data,'稿件估时');
  assert.match(file,/当前稿 v6.*稿件估时/);
  assert.match(file,/00:03\.000 – 00:06\.200.*已处理/);
  assert.match(file,/发票的特写/);
  assert.doesNotMatch(file,/note2|停半秒|银行回单/);
});
test('按账号、空间、作品、稿件版本和成片分别保存，缺少版本时禁止写入',()=>{
  const a={space:'s',account:'me',project:{id:'p',revision:3},output:{id:'out'}};
  const key=N.storageKey(a,'/media/outputs/test.mp4');
  assert.doesNotMatch(key,/media|mp4/);
  for(const replacement of [{account:'you'},{space:'team'},{project:{id:'other',revision:3}},
    {project:{id:'p',revision:4}},{output:{id:'new'}}])
    assert.notEqual(N.storageKey({...a,...replacement},true),key);
  assert.notEqual(N.storageKey(a,''),key);
  assert.equal(N.storageKey({...a,project:{id:'p'}},false),'');
  assert.equal(N.storageKey({...a,output:{}},true),'');
  assert.equal(N.storageKey({...a,space:''},false),'');
});
test('其他页面的新增笔记不被覆盖，过期编辑和损坏的本地数据不能覆盖旧稿',()=>{
  const stored=N.read(JSON.stringify([one,two]));
  const next=N.change(stored,one,{...one,done:true});
  assert.equal(next.length,2);assert.equal(stored[0].done,false);
  assert.ok(next.every(n=>n.done));
  assert.throws(()=>N.change(next,one,null),/别处/);
  assert.throws(()=>N.change(stored,null,two));
  assert.equal(N.change(stored,two,null)[0].id,one.id);
  for(const value of ['{','null','{}',JSON.stringify([one,one]),JSON.stringify([{...one,text:''}]),
    JSON.stringify([{...two,end:0}]),JSON.stringify([{...two,row:0}])])assert.throws(()=>N.read(value));
  const all=Array.from({length:250},(_,i)=>({...one,id:''+i}));
  assert.throws(()=>N.change(all,null,two),/250/);
  assert.equal(N.change(all,all[0],two).length,250);
});
test('直达审片和封面互不干扰，切换暂停，关闭释放，笔记不进发布包',()=>{
  const h=harness(),w=h.box.window;
  w.removeEventListener=()=>{};
  const calls=[];
  w.XiaoduReviewNotes={mount(){
    calls.push('mounted');
    return {pause(){calls.push('paused');},sync(){calls.push('updated');},dispose(){calls.push('closed');}};
  }};
  w.XiaoduCoverLab={mount(){calls.push('cover');return {dispose(){}};}};
  h.run(source('delivery-kit'));
  const project={id:'case',revision:6,script:{title:'演示',body:'先核实。'}};
  const $=s=>h.box.document.body.querySelector(s);
  const click=s=>h.events.get($(s).key+':click')();
  w.XiaoduDeliveryKit.open({project,tab:'notes'});
  assert.ok($('#dk-panel').hidden&&$('footer').hidden&&$('#dk-cover-panel').hidden);
  click('#dk-cover');assert.ok($('#dk-notes-panel').hidden);
  click('#dk-notes');w.XiaoduDeliveryKit.close();
  assert.deepEqual(calls,['mounted','paused','cover','updated','closed']);
  w.XiaoduDeliveryKit.open({project,tab:'cover'});
  assert.equal(calls.at(-1),'cover');
  w.XiaoduDeliveryKit.close();
  assert.equal(h.requests.length,0);
});
