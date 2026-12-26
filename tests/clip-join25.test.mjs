import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const scope={window:{}};
vm.runInNewContext(readFileSync(new URL('../web/clip-join.js',import.meta.url),'utf8'),scope);
const {schedule,rect,checkFiles,clock}=scope.window.ClipJoin;
const part=(length,start=0,sound=true)=>({start,end:start+length,duration:200,file:{},sound});

test('segment cuts use absolute timestamps and do not round audio to a frame',()=>{
  const segments=[part(.622,.2),part(1.111,4.3,false),part(.201)];
  const {clips,seconds}=schedule(segments);
  assert.equal(seconds,1.934);
  assert.deepEqual(Array.from(clips,x=>x.frames),[16,28,6]);
  assert.deepEqual(Array.from(clips,x=>x.offset),[0,.622,1.733]);
  assert.deepEqual(Array.from(clips,x=>x.sound),[true,false,true]);
  assert.equal(clips[0].file,segments[0].file);
  assert.equal(schedule([part(60),part(60)]).seconds,120);
});
test('bad trim points and excessive projects fail before encoding',()=>{
  for(const item of [part(.199),part(-1),part(2,-1),part(3,198),part(Infinity),part(NaN),{...part(2),duration:301}])
    assert.throws(()=>schedule([item]),/第 1 段/);
  for(const items of [[],Array(9).fill(part(1)),[part(60),part(60.001)]])
    assert.throws(()=>schedule(items));
});
test('validate all selected file sizes including previous picks',()=>{
  const file=n=>({size:n*1048576});
  checkFiles([file(240),file(120)]);
  for(const input of [[],[file(240.1)],[file(0)],[file(200),file(161)],Array(9).fill(file(1))])
    assert.throws(()=>checkFiles(input));
});
test('cover and letterbox preserve the center and aspect ratio',()=>{
  for(const fill of [true,false])for(const [w,h] of [[720,1280],[1280,720],[960,960],[816,1088]]){
    const [x,y,a,b]=rect(w,h,1080,1920,fill);
    assert.ok(Math.abs(a/b-9/16)<1e-7);
    assert.equal(x+a/2,w/2);assert.equal(y+b/2,h/2);
    assert.ok(fill?a>=w&&b>=h:a<=w&&b<=h);
  }
});
test('elapsed time rolls into a new minute after rounding',()=>{
  assert.equal(clock(59.97),'1:00.0');assert.equal(clock(61.28),'1:01.3');
});
test('portrait retained at the top of a wide crop and focus passed through to the encoder',()=>{
  assert.equal(Math.abs(rect(1280,720,720,1280,true,0)[1]),0);
  assert.ok(rect(1280,720,720,1280,true,1)[1]<-1000);
  assert.equal(schedule([{...part(1),focus:.24}]).clips[0].focus,.24);
});
