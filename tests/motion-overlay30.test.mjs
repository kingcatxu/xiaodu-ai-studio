import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

const window={},context=vm.createContext({window});
for(const file of ['motion-render','motion-blend','motion-overlay','motion-studio','launchpad']){
  vm.runInContext(readFileSync(new URL('../web/'+file+'.js',import.meta.url),'utf8'),context,{filename:file+'.js'});
}
const {MotionOverlay:ov,MotionStudio:mx,LaunchPad:pad}=window;
const clip=()=>({...mx.layer('overlay',10,1),media:{duration:3},offset:.5,rate:2,loop:false});
const rows=[{start:.4,end:1.1,text:'谁的单？'},{start:1.1,end:1.65,text:'看这里'},{start:2.05,end:4,text:'怎么有三家？'},{start:6,end:7.8,text:'钱到底去了哪儿'}];

test('script selection merges adjoining sentences and continues the source at its playback speed',()=>{
  const l=clip(),parts=ov.inserts(l,rows);
  assert.deepEqual(structuredClone(parts.map(p=>[p.start,p.end,p.offset])),[[.4,1.65,.5],[2.05,4,.5],[6,7.8,.5]]);
  assert.equal(ov.inserts({...l,rate:.5},rows)[1].offset,1.125);
  assert.throws(()=>ov.inserts(l,[]));
  assert.throws(()=>ov.inserts(l,[{start:1,end:1.19}]));
});
test('each cue receives independent editable poses, clearing absolute source tracking coordinates',()=>{
  const base={...clip(),hidden:true,path:[{t:1,x:30,y:40},{t:5,x:90,y:15}]};
  const [a,b]=ov.inserts(base,rows);
  assert.equal(a.path,undefined);assert.equal(a.hidden,false);
  assert.equal(base.path.length,2);assert.equal(b.media,base.media);
  assert.equal(mx.unpack(mx.pack([a,b],10,true),10,true).length,2);
  const keyed={...clip(),to:{x:30,y:22,strength:35}};
  const [x,y]=ov.inserts(keyed,rows);
  x.to.strength=99;assert.equal(y.to.strength,35);assert.equal(keyed.to.strength,35);
});
test('automatic picks respect available slots, minimum length and separation, retaining chronology',()=>{
  const cues=Array.from({length:35},(_,n)=>({start:n,end:n+.8,text:n%4?'了解一下':'结果一看，500 万！'}));
  const indexes=Array.from(ov.suggest(cues,35,3));
  assert.equal(indexes.length,3);
  assert.ok(indexes.every((n,i)=>n%4===0&&(!i||n>indexes[i-1]+2)));
  assert.equal(ov.suggest(cues,35,0).length,0);
  assert.equal(ov.suggest([{start:0,end:.12,text:'20？'}],1).length,0);
});
test('budget counts simultaneous video layers at their starts, not adjoining cuts or photo layers',()=>{
  const four=Array.from({length:4},clip),next={...clip(),start:5,end:6};
  assert.doesNotThrow(()=>ov.check([...four,next,mx.layer('photo',10,1)]));
  assert.throws(()=>ov.check([...four,{...next,start:4.999,hidden:true}]));
  assert.throws(()=>ov.check(Array(25).fill(mx.layer('cinema',10,1))));
});
test('a project may carry overlay settings, but a template cannot smuggle unattached files',()=>{
  const l={...clip(),...ov.layout('band'),key:'blue',blend:'screen',ease:'fade',border:35};
  const raw=mx.pack([l],10,true);
  const [v]=mx.unpack(raw,10,true);
  assert.equal(v.x,50);assert.equal(v.y,75);assert.equal(v.key,'blue');assert.equal(v.offset,.5);
  assert.equal(Object.hasOwn(v,'media'),false);
  assert.throws(()=>mx.pack([l],10));assert.throws(()=>mx.unpack(raw,10));
  for(const patch of [{offset:-.1},{rate:4},{key:'red'},{opacity:101},{loop:1},{border:NaN},{layout:'__proto__'}]){
    assert.throws(()=>ov.settings({...l,...patch}));
  }
});
test('renderer looks up video frames by layer identity before interpolating its positions',()=>{
  const seen=[];
  const render=window.MotionRender,blend=window.MotionBlend;
  const a={...clip(),to:{x:90,y:50,strength:80}},b={...a,hidden:true};
  try{
    window.MotionRender={...render,paint:(c,f,t,layers)=>assert.equal(layers.length,0)};
    window.MotionBlend={paint:(ctx,img,l)=>seen.push([img,l.x])};
    mx.paint({canvas:{}},{},3,[a,b],new Map([[a,'frame'],[b,'hidden']]));
    assert.deepEqual(seen,[['frame',70]]);
  }finally{window.MotionRender=render;window.MotionBlend=blend;}
});
test('launchpad accepts one local motion project, separate from .xdcut, without uploading it',async()=>{
  const file={name:'工程.XDMOTION',size:480*1048576};
  const [[tag,extra]]=await pad.plan([file]);
  assert.equal(tag,'motion-studio');assert.equal(extra.motionFile,file);
  await assert.rejects(pad.plan([{...file,size:484*1048576}]));
  await assert.rejects(pad.plan([file,file]));
});
