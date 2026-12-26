import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const scope={window:{}};
vm.runInNewContext(readFileSync(new URL('../web/reframe.js',import.meta.url),'utf8'),scope);
const {bounds,tween,range,allowed}=scope.window.Reframe;

test('Panning never exposes a border at the edge of a crop',()=>{
  for(const [w,h] of [[720,1280],[960,960],[1280,720],[816,1088]]){
    for(const [sw,sh] of [[1080,1920],[4096,2160],[1080,1080]]){
      for(const x of [-1,0,.5,1,2])for(const y of [0,.5,1])for(const z of [.5,1,1.5,2.25]){
        const [a,b,c,d]=bounds(w,h,sw,sh,{x,y,z});
        assert.ok(a<1e-6&&b<1e-6&&a+c>=w-1e-6&&b+d>=h-1e-6);
        assert.ok(Math.abs(c/d-sw/sh)<1e-6);
      }
    }
  }
});
test('Fit mode keeps the original frame centered and undistorted',()=>{
  const p={x:0,y:1,z:2};
  assert.deepEqual([...bounds(100,100,200,100,p,true)],[0,25,100,50]);
  assert.deepEqual([...bounds(100,100,100,200,p,true)],[25,0,50,100]);
});
test('Camera position interpolates both end poses and does not overshoot',()=>{
  const a={x:0,y:1,z:1},b={x:1,y:0,z:2};
  assert.deepEqual({...tween(a,b,-1)},a);
  assert.deepEqual({...tween(a,b,1.1)},b);
  assert.deepEqual({...tween(a,b,.5)},{x:.5,y:.5,z:1.5});
  assert.ok(tween(a,b,.1).x<.1);
});
test('Invalid or excessive time spans do not start a local export',()=>{
  for(const args of [[0,.1,12],[6,5,10],[-1,2,10],[0,60.001,100],[0,12,8],[NaN,12,14]])assert.throws(()=>range(...args));
  assert.equal(range(1.7,3.7,5),2);
  assert.equal(range(.8,1,1),.2);
  assert.equal(range(13.2,73.2,200),60);
});
test('Asset selection accepts local media paths exclusively',()=>{
  for(const url of ['/media/outputs/job/render.mp4','/media/uploads/s.mp4','/media/seed/t.webm'])assert.ok(allowed(url));
  for(const url of ['https://x.test/a.mp4','//x','/api/videos','/media/seed/../x','/media/uploads/%2E%2E/x',null])assert.ok(!allowed(url));
});
