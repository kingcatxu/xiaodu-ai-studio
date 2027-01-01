import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {harness} from './creative-ui-harness.mjs';

const source=name=>readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8');
const project={id:'project_film',revision:1,script:{title:'用同一份台词播放两版',body:'第一句。'}};
const film=id=>({id,project_id:project.id,status:'completed',kind:'reference',result:{
  output_revision:1,name:'小都-演绎版.mp4',video_url:'/media/uploads/'+id+'.mp4'
}});
const note={id:'item01',text:'动作早了',row:null,start:1250,end:1520,done:false};
function notes(){
  const rows=new Map();
  const window={localStorage:{getItem:k=>rows.get(k)??null}};
  for(const file of ['cover-lab','review-notes','delivery-kit'])runInNewContext(source(file),{window});
  return {rows,window,n:window.XiaoduReviewNotes};
}

test('对比只读所选版本的本机意见，不能回退到另一版或剧本',()=>{
  const {rows,n}=notes();
  const a={project,account:'owner',space:'A',output:film('asset_a')};
  const b={...a,output:film('asset_b')};
  rows.set(n.storageKey(a,true),JSON.stringify([note]));
  rows.set(n.storageKey(b,true),JSON.stringify([{...note,text:'另一版'}]));
  rows.set(n.storageKey(a,false),JSON.stringify([note]));
  assert.equal(n.localItems(a)[0].text,note.text);
  assert.equal(n.localItems(b)[0].text,'另一版');
  for(const p of [{account:'other'},{space:'B'},{project:{...project,revision:2}},{valid:()=>false},
    {output:undefined},{output:{...a.output,project_id:'other'}},
    {output:{...a.output,result:{...a.output.result,stale:true}}}])
    assert.equal(n.localItems({...a,...p}).length,0);
  rows.set(n.storageKey(a,true),'broken');
  assert.equal(n.localItems(a).length,0);
});

test('对比转试剪只收片内毫秒区间，不能把无效选段变成整个视频',()=>{
  const {n}=notes();
  assert.deepEqual({...n.reviewRange(note,1520)},{start:1250,end:1520});
  for(const [start,end] of [[-1,200],[1.2,200],[0,1521],[20,20],[30,20],[0,null],['1',25]])
    assert.equal(n.reviewRange({start,end},1520),null);
  assert.equal(n.reviewRange(null,1520),null);
  assert.equal(n.reviewRange(note,NaN),null);
});

test('关闭直达试剪退回上层一次，版本名不写进发布稿',()=>{
  const h=harness(),w=h.box.window;
  w.removeEventListener=()=>{};
  let exit,closed=0;
  w.XiaoduReviewNotes={mount(box,{closeReview}){exit=closeReview;return {dispose(){}};}};
  h.run(source('delivery-kit'));
  const input={project,output:film('asset_a'),openReviewCut:true,onReviewClose(){closed++;}};
  const kit=w.XiaoduDeliveryKit,data=kit.prepare(input);
  assert.equal(data.reviewTitle,'演绎版 · '+project.script.title);
  assert.ok(!data.publication.includes('演绎版'));
  kit.open(input);
  assert.equal(typeof exit,'function');
  exit();kit.close();
  assert.equal(closed,1);
  assert.equal(h.requests.length,0);
});
