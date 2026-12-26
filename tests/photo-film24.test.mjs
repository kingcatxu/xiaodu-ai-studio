import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const scope={window:{},DOMException};
const js=name=>readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8');
vm.runInNewContext(js('photo-encoder')+'\n'+js('photo-film'),scope);
const {PhotoEncoder:e,PhotoFilm:f}=scope.window;

test('Equal narration split never cuts off the last spoken sample',()=>{
  for(let n=1;n<=12;n++)for(const t of [n*.5,7.534,119.97,120]){
    const parts=e.spread(n,t);
    assert.equal(parts.length,n);
    assert.ok(Math.max(...parts)-Math.min(...parts)<=1);
    const plan=e.timing(parts.map(frames=>({frames})));
    assert.ok(plan.seconds>=t&&plan.seconds-t<1/e.fps);
    assert.equal(plan.shots[0].start,0);
    assert.equal(plan.shots.at(-1).end,plan.count);
    for(let i=1;i<n;i++)assert.equal(plan.shots[i].start,plan.shots[i-1].end);
  }
});
test('Reject invalid timings and oversized projects without changing the existing cuts',()=>{
  for(const n of [0,13,3.5,-2])assert.throws(()=>e.spread(n,12));
  for(const t of [.4,1.499,120.1,NaN])assert.throws(()=>e.spread(3,t));
  const rows=[{frames:1200},{frames:1200}];
  assert.equal(e.timing(rows).count,2400);
  assert.throws(()=>e.timing(rows.concat({frames:10})));
  assert.deepEqual(rows,[{frames:1200},{frames:1200}]);
  for(const frames of [9,1.5,Infinity])assert.throws(()=>e.timing([{frames}]));
});
test('Fit and fill preserve image proportions and clamp crop',()=>{
  assert.deepEqual([...e.placement(400,200,200,200,true,0)],[0,50,200,100]);
  assert.deepEqual([...e.placement(400,200,200,200,false,150)],[-200,0,400,200]);
  assert.deepEqual([...e.placement(100,400,200,200,false,50)],[0,-300,200,800]);
  assert.throws(()=>e.placement(0,2,3,2,true,1));
});
test('Preview clocks select the same frames as export, including the final frame and dissolve',()=>{
  const draws=[];
  const c={canvas:{width:1080,height:1920},fillRect(){},drawImage(pic){draws.push([pic.id,this.globalAlpha]);}};
  const p=e.timing([1,2].map(id=>({frames:20,fit:true,canvas:{width:960,height:540,id}})));
  assert.equal(e.draw(c,p,19,true),0);
  assert.equal(e.draw(c,p,20,true),1);
  assert.equal(draws.at(-1)[0],2);assert.ok(draws.at(-1)[1]<.5);
  assert.equal(c.globalAlpha,1);
  assert.equal(e.draw(c,p,40,true),1);
  assert.deepEqual(draws.at(-1),[2,1]);
  assert.equal(e.draw(c,p,20,false),1);
  assert.deepEqual(draws.at(-1),[2,1]);
});
test('Photo import enforces type, size, current count, no empty file',()=>{
  const file={type:'image/webp',size:12*1024**2};
  assert.doesNotThrow(()=>f.validate([file],11));
  assert.throws(()=>f.validate([file],12));
  for(const item of [{...file,type:'image/svg+xml'},{...file,size:0},{...file,size:file.size+1}])assert.throws(()=>f.validate([item],0));
});
test('Cancelled or expired work cannot start an encoder',async()=>{
  for(const expired of [true,false]){
    await assert.rejects(e.encode({signal:{aborted:!expired},valid:()=>!expired}),e=>e.name==='AbortError');
  }
});
