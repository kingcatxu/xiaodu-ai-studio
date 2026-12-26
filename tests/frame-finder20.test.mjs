import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
// Loading the script must not start decoding, create DOM, upload or call a model.
runInNewContext(readFileSync(new URL('../web/frame-finder.js',import.meta.url),'utf8'),{window});
const {samples,stamp,difference,candidates,dimensions,sheetSize,open}=window.FrameFinder;

test('frame finder keeps sample costs bounded and stays inside the clip',()=>{
  for(const d of [0,-1,NaN,Infinity])assert.throws(()=>samples(d),/时长/);
  for(const d of [.01,1,5.5,16,500,36000]){
    const a=samples(d);
    assert.equal(a.length,Math.min(32,Math.ceil(2*d)));
    assert.ok(a.every((t,i)=>t>0&&t<d&&(!i||a[i-1]<t)));
    assert.ok(Math.abs(a[0]+a.at(-1)-d)<1e-6);
  }
});
test('local scans use the 10 seconds nearest the playhead at either edge',()=>{
  for(const [t,start,end] of [[0,0,10],[20,15,25],[49,40,50]]){
    const a=samples(50,t);
    assert.equal(a.length,32);
    assert.ok(a[0]>start&&a.at(-1)<end);
    assert.equal(a[0]+a.at(-1),start+end);
  }
  assert.equal(stamp(-.1),'00:00.00');
  assert.equal(stamp(59.999),'01:00.00');
  assert.equal(stamp(3601.32),'01:00:01.32');
});
test('RGB changes ignore alpha and a few changed pixels, and group adjacent peaks',()=>{
  const black=new Uint8ClampedArray(32*18*4);
  const changed=black.slice();changed[3]=255;
  assert.equal(difference(black,changed),0);
  changed.fill(255,0,40);
  assert.ok(difference(black,changed)<.02);
  changed.fill(255);
  assert.equal(difference(black,changed),1);
  assert.equal(difference(null,black),0);
  assert.deepEqual(Array.from(candidates([0,.01,.28,.28,.01,.03,.62,.01])),
    [false,false,false,true,false,false,true,false]);
  assert.ok(candidates([0,.13,.17,.19,.18,.22,.25,.18]).every(value=>!value));
});
test('PNG sizing preserves portrait and landscape detail within memory limits',()=>{
  assert.throws(()=>dimensions(0,1920),/画面/);
  for(const [w,h] of [[720,1280],[3840,2160],[320,240]])
    assert.deepEqual({...dimensions(w,h)},{w,h,scaled:false});
  for(const [w,h] of [[5500,5500],[6000,2000],[4320,7680]]){
    const d=dimensions(w,h);
    assert.ok(d.scaled&&d.w*d.h<=9e6&&d.w<=4096&&d.h<=4096);
    assert.ok(Math.abs(w/h-d.w/d.h)<.003);
  }
  for(const count of [1,3,14,31,32])for(const portrait of [true,false]){
    const s=sheetSize(count,portrait);
    assert.ok(s.width<=1440&&s.height<=3164);
    assert.equal(s.width,s.cols*s.w);
    assert.equal(s.height,Math.ceil(count/s.cols)*(s.h+44));
  }
});
test('stale space prevents the finder from touching the document',()=>{
  assert.equal(open({valid:()=>false}),undefined);
});
test('finder rejects arbitrary external URLs and unsupported local files before decoding',()=>{
  const valid=()=>true;
  const fake={window:{},document:{getElementById:()=>null}};
  runInNewContext(readFileSync(new URL('../web/frame-finder.js',import.meta.url),'utf8'),fake);
  const start=fake.window.FrameFinder.open;
  for(const url of ['https://external.invalid/x.mp4','/media/uploads/../x.mp4','/media/outputs/demo.mp4'])
    assert.throws(()=>start({valid,asset:{url}}),/本空间/);
  for(const file of [{name:'x.mp4',size:0},{name:'x.mov',size:513*1024**2},{name:'x.html',size:100}])
    assert.throws(()=>start({valid,file}),/512 MB/);
});
