import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const ctx={window:{}};
vm.runInNewContext(readFileSync(new URL('../web/scene-split.js', import.meta.url),'utf8'),ctx);
const {feature,change,detect,clips,splitAt,join,frameStep}=ctx.window.SceneSplit;
function sample(values){
  const frames=values.map(c=>feature(Uint8Array.from([c,c,c,255])));
  return frames.map((frame,i)=>({t:i/25,value:change(frame,frames[i-1]),skip:change(frame,frames[i-2]||frames[i-1])}));
}
const fill=(n,c)=>Array(n).fill(c);
test('changes are located at the first frame of the new shot',()=>{
  const frames=sample([...fill(25,0),...fill(25,200),...fill(25,15)]);
  assert.deepEqual(Array.from(detect(frames,3)),[1,2]);
});
test('a flash, static shots and constant motion do not become hard cuts',()=>{
  assert.equal(detect(sample([...fill(25,0),255,...fill(25,0)]),2).length,0);
  assert.equal(detect(sample(fill(25,85)),1).length,0);
  assert.equal(detect(sample(Array.from({length:64},(_,i)=>i%2*200)),2.56).length,0);
});
test('sensitivity can include smaller changes but cut spacing is enforced',()=>{
  const sequence=Array.from({length:75},(_,i)=>({t:i/25,value:i===25?.14:i===30?.19:0,skip:.3}));
  assert.deepEqual(Array.from(detect(sequence,3,'many')),[1.2]);
  assert.deepEqual(Array.from(detect(sequence,3,'few')),[]);
});
test('frame stepping uses actual sample times for variable rate files',()=>{
  const times=[0,.04,.09,.16,.25];
  assert.equal(frameStep(times,.04,1),.09);
  assert.equal(frameStep(times,.16,-1),.09);
  assert.equal(frameStep(times,.05,-1),.04);
  assert.equal(frameStep(times,.25,1),.25);
  assert.equal(frameStep(times,0,-1),0);
});
test('manual split and merge preserve timing and selection, keeping prior data available',()=>{
  const rows=clips([2,3],4);
  rows[1].keep=false;
  const after=splitAt(rows,2.32);
  assert.equal(after.length,4);assert.equal(rows.length,3);
  assert.equal(after[2].keep,false);
  assert.deepEqual(join(after,2),rows);
  assert.equal(join(rows,1)[0].keep,true);
  assert.throws(()=>join(rows,0));
  assert.throws(()=>splitAt(rows,2.96));
});
test('clip count, ordering, range and export limits are validated',()=>{
  assert.throws(()=>clips([.5,.2],1));
  assert.throws(()=>clips([.5,1],1));
  assert.throws(()=>clips([],121));
  assert.throws(()=>clips([],NaN));
  assert.throws(()=>clips(Array.from({length:100},(_,i)=>i+1),105));
  assert.equal(clips([.08],.2).length,2);
});
