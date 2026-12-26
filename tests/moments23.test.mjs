import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const read=file=>readFileSync(new URL('../web/'+file,import.meta.url),'utf8');
const scope={window:{}};
vm.runInNewContext(read('moment-cuts.js')+'\n'+read('editor-desk.js'),scope);
const {MomentCuts:{rank},EditorDesk:desk}=scope.window;
const speech=['钱没到，怎么办？','先检查付款人。','为什么日期不对？','等一下。','结果在另一张卡上。','记住，凭证要核实。','等等，手续费呢？','一共是３８元。','你再看看。','原来还有一张。'];
const rows=speech.map((line,i)=>({index:42-i,speaker:i%2?'老板':'店员',line,duration:4,keep:i!==3}));
test('Suggestions use contiguous current order, measured seconds and stable source IDs',()=>{
  const copy=structuredClone(rows);
  const picks=rank(rows,15);
  assert.ok(picks.length>1&&picks.length<=3);
  assert.equal(new Set(picks.map(p=>p.i)).size,picks.length);
  for(const p of picks){
    assert.ok(p.duration<=15);
    assert.equal(p.duration,(p.j-p.i+1)*4);
    assert.equal(p.from,rows[p.i].index);assert.equal(p.to,rows[p.j].index);
    assert.ok(p.tags.length>0);
  }
  assert.deepEqual(copy,rows);
});
test('A retained phrase must occur inside every result, including skipped lines',()=>{
  for(const [q,i] of [['手续费',6],['3 8',7],['等 一 下',3]]){
    const result=rank(rows,30,q);
    assert.ok(result.length>0);
    for(const p of result)assert.ok(p.i<=i&&p.j>=i);
  }
  assert.equal(rank(rows,30,'不存在').length,0);
  for(const p of rank(rows,15,'店员'))assert.ok(rows.slice(p.i,p.j+1).some(x=>x.speaker==='店员'));
});
test('Preserve an overlong single shot if it is the only match',()=>{
  const [p]=rank([{...rows[0],duration:23.9},...rows.slice(1)],15,'钱没到');
  assert.equal(p.duration,23.9);assert.equal(p.i,p.j);
});
test('No made-up highlights or synthetic timing for invalid or silent material',()=>{
  assert.equal(rank([],15).length,0);assert.equal(rank(rows,0).length,0);
  for(const r of [{duration:15,line:''},{duration:NaN,line:'是吗？'},{duration:-3,line:'是吗？'}])
    assert.equal(rank([r],60).length,0);
});
test('Timing estimates account for punctuation and speaker colors return with each speaker',()=>{
  const data=desk.metrics([{text:'你好',speaker:'他'},{text:'你好。你好！',speaker:'她'},{text:'你好',speaker:'他'}]);
  assert.ok(data.rows[0].time<data.rows[1].time);
  assert.equal(data.rows[0].tone,data.rows[2].tone);
  assert.notEqual(data.rows[0].tone,data.rows[1].tone);
  assert.ok(data.rows[2].start>data.rows[1].start&&data.seconds>data.rows[2].start);
});
test('Rhythm strip escapes names and speech and navigates by displayed line index',()=>{
  const escape=s=>s.replaceAll('<','&lt;').replaceAll('"','&quot;');
  const html=desk.track([{speaker:'<img>',text:'"><img src=x>'}],escape,'',''.concat.bind(''));
  assert.ok(!html.includes('<img'));
  assert.match(html,/data-id="1"/);
});
test('Dashboard categories are disjoint and cover all available tools',()=>{
  const source=read('app.js');
  const start=source.indexOf('function homeTools()');
  const tools=vm.runInNewContext(source.slice(start,source.indexOf('\n}',start)+2)+'\nhomeTools()');
  const keys=Object.values(desk.groups).flat();
  assert.deepEqual(Array.from(keys).sort(),Array.from(tools,t=>t[0]).sort());
  assert.equal(keys.length,new Set(keys).size);
});
