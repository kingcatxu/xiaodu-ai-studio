import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const ctx={window:{},AbortController};
for(const key of ['scene-split','reference-footage']){
  vm.runInNewContext(readFileSync(new URL('../web/'+key+'.js',import.meta.url),'utf8'),ctx);
}
const {plan,onsets,scan}=ctx.window.ReferenceFootage;
const {feature,change}=ctx.window.SceneSplit;
function sample(values){
  const frames=values.map(c=>feature(Uint8Array.from([c,c,c,255])));
  return frames.map((f,i)=>({t:i/25,light:values[i],value:change(frames[i-1],f),skip:change(frames[i-2]||frames[i-1],f)}));
}
const fill=(n,value)=>Array(n).fill(value);
const times=list=>Array.from(list,e=>e.t);

test('参考片读取切镜与短闪候选，预览帧避开闪亮瞬间',()=>{
  const s=sample([...fill(12,30),250,255,...fill(11,30),...fill(25,210),...fill(25,5)]);
  const data=plan(s,3,[{t:.21,value:.35},{t:.3,value:.15},{t:1,value:.7}]);
  assert.deepEqual(Array.from(data.cuts),[1,2]);
  assert.deepEqual(Array.from(data.flashes),[.48]);
  assert.deepEqual(Array.from(data.shots,r=>r.accent),[.21,1,null]);
  assert.deepEqual(Array.from(data.shots,r=>r.flash),[.48,null,null]);
  assert.deepEqual(Array.from(data.shots,r=>r.boundary),['开头','切镜候选','切镜候选']);
  assert.ok(data.shots[0].frameAt<.48||data.shots[0].frameAt>=.56);
  for(const r of data.shots)assert.ok(r.start<=r.frameAt&&r.frameAt<r.end);
});

test('四分钟静态机位只增加取样帧，不虚构切镜或重音',()=>{
  const data=plan(sample(fill(25*240,88)),240);
  assert.equal(data.shots.length,16);
  assert.equal(data.cuts.length+data.peaks.length+data.flashes.length,0);
  assert.ok(data.shots.slice(1).every(r=>r.boundary==='分段取样'&&r.motion==='静稳'&&r.accent===null));
  assert.equal(data.shots.at(-1).end,240);
});

test('密集快剪在有限预览中保留前中后画面，保持完整候选时间',()=>{
  const s=sample(Array.from({length:50*25},(_,k)=>Math.floor(k/25)%2?12:213));
  const data=plan(s,50);
  assert.equal(data.cuts.length,49);
  assert.equal(data.shots.length,16);
  assert.equal(data.shots[0].end,1);
  assert.equal(data.shots.at(-1).start,49);
  assert.equal(data.shots.at(-1).end,50);
  assert.ok(data.shots.some(r=>r.frameAt>=43));
  for(const [i,r] of data.shots.entries()){
    if(i)assert.equal(r.start,data.shots[i-1].end);
    assert.ok(r.end-r.start<=6);
  }
});

test('相邻音量突增只保留明显的一次，缺包、恒定声音和微弱底噪不作重音',()=>{
  const levels=fill(300,.002);levels[12]=.35;levels[28]=.8;levels[105]=.31;
  levels[199]=-1;levels[200]=.45;
  assert.deepEqual(times(onsets(levels)),[.28,1.05]);
  assert.equal(onsets(fill(120,.2)).length,0);
  assert.equal(onsets(fill(120,0)).length,0);
  assert.equal(onsets([0,0,0,0,0,0,0,0,.01,0]).length,0);
});

test('上传前取消和空文件、超大文件不会加载编解码器',async()=>{
  const ctl=new AbortController();ctl.abort();
  await assert.rejects(scan({size:2},{signal:ctl.signal}),{name:'AbortError'});
  for(const size of [0,240*1048576+1])await assert.rejects(scan({size}),/240 MB/);
});
