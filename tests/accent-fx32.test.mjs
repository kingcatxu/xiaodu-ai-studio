import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

class Canvas{
  constructor(width,height){this.width=width;this.height=height;}
  getContext(){
    const state=['globalAlpha','globalCompositeOperation','filter','fillStyle','strokeStyle','lineWidth','lineCap','lineJoin'];
    const stack=[],calls=[];
    const ctx={canvas:this,calls,filter:'grayscale(1)',globalCompositeOperation:'multiply',globalAlpha:.33,
      save(){stack.push(state.map(key=>this[key]));},
      restore(){stack.pop().forEach((value,i)=>this[state[i]]=value);},
      measureText(s){return {width:s.length*100};}
    };
    for(const key of ['resetTransform','translate','rotate','transform','beginPath','arc','clip','fill','stroke','moveTo','lineTo','rect','fillRect','fillText','strokeText','drawImage','getImageData']){
      ctx[key]=(...args)=>{
        for(const n of args)if(typeof n==='number')assert.ok(Number.isFinite(n));
        if(key==='arc')assert.ok(args[2]>0);
        if(key==='drawImage')assert.notEqual(args[0],this);
        assert.ok(ctx.globalAlpha>=0&&ctx.globalAlpha<=1);
        calls.push([key,ctx.globalAlpha,...args]);
      };
    }
    for(const key of ['createRadialGradient','createLinearGradient']){
      ctx[key]=(...args)=>{
        assert.ok(args.every(Number.isFinite));
        return {addColorStop(at){assert.ok(at>=0&&at<=1);}};
      };
    }
    return ctx;
  }
}
const window={};
const context=vm.createContext({window,OffscreenCanvas:Canvas});
for(const name of ['pace-paint','pace-map','accent-fx'])
  vm.runInContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),context);
const {render,effects}=window.AccentFX;
const map=window.PaceMap.create(10,[{t:0,rate:.5},{t:2,rate:.5},{t:3,rate:2.5},{t:10,rate:2.5}]);
const mark={t:2,kind:'hit',power:75,gain:0};
function paint(at,marks,w=720,h=1280){
  const ctx=new Canvas(w,h).getContext();
  render(ctx,at,map,marks);
  assert.equal(ctx.filter,'grayscale(1)');
  assert.equal(ctx.globalAlpha,.33);
  assert.equal(ctx.globalCompositeOperation,'multiply');
  assert.ok(ctx.calls.every(([op])=>!op.endsWith('Text')&&op!=='getImageData'));
  return ctx.calls;
}
test('six caption-free accents map to the sound palette and skip muted or malformed marks',()=>{
  assert.deepEqual(Array.from(effects,a=>a.id),['hit','sweep','click','pop','flick','pulse']);
  for(const {label,color,desc} of effects)assert.ok(label&&desc&&/^#[\da-f]{6}$/i.test(color));
  for(const bad of [null,undefined,{},'oops',[],[null,{},...[
    {power:0},{power:NaN},{power:-1},{kind:'unknown'},{kind:'__proto__'},{t:NaN}
  ].map(change=>({...mark,...change}))]])assert.deepEqual(paint(4,bad),[]);
  for(const t of [NaN,Infinity,-1])assert.deepEqual(paint(t,[mark]),[]);
});
test('start time follows source edits while the effect runs in absolute output seconds',()=>{
  for(const t of [0,2,3,7]){
    const start=map.outputAt(t);
    for(const {id:kind} of effects){
      const marks=[{...mark,t,kind}];
      assert.equal(paint(start-.0001,marks).length,0);
      for(const offset of [0,.04,.13,.21,.39])assert.ok(paint(start+offset,marks).length,kind);
      assert.equal(paint(start+.801,marks).length,0);
      assert.deepEqual(paint(start+.125,marks),paint(4.125,[{...mark,kind}]));
    }
  }
});
test('scrubbing restores the same result on wide, square, portrait and small canvases',()=>{
  for(const {id:kind} of effects){
    const marks=Object.freeze([Object.freeze({...mark,kind})]);
    for(const [w,h] of [[1920,1080],[720,720],[720,1280],[180,320]]){
      const a=paint(4.16,marks,w,h);
      assert.notDeepEqual(a,paint(4.26,marks,w,h));
      assert.deepEqual(a,paint(4.16,marks,w,h));
      assert.deepEqual(a,paint(4.16,[{...mark,kind,gain:70}],w,h));
      assert.notDeepEqual(a,paint(4.16,[{...mark,kind,power:36}],w,h));
    }
  }
});
test('accents can overlap and render between the underlying frame and optional subtitles',()=>{
  const ctx=new Canvas(720,1280).getContext(),source=new Canvas(720,1280);
  const options={map,cues:[{start:1,end:3,text:'看仔细'}],subtitle:'clean'};
  const draw=marks=>{
    ctx.calls.length=0;
    window.PacePaint.render(ctx,source,2.1,4.1,{...options,marks});
    return ctx.calls.map(([op])=>op);
  };
  assert.deepEqual(draw(),draw([{...mark,power:0}]));
  const ops=draw([{...mark,kind:'pop'},{...mark,kind:'sweep'}]);
  assert.ok(ops.indexOf('drawImage')<ops.indexOf('arc'));
  assert.ok(ops.indexOf('arc')<ops.indexOf('rotate'));
  assert.ok(ops.lastIndexOf('fillRect')<ops.indexOf('strokeText'));
  assert.equal(ops.at(-1),'fillText');
});
test('failed canvas operations do not leak transform or compositing state to the next frame',()=>{
  const ctx=new Canvas(720,1280).getContext();
  ctx.clip=()=>{throw Error('no clip');};
  for(const kind of ['pulse','flick']){
    assert.throws(()=>render(ctx,4.2,map,[{...mark,kind}]),/no clip/);
    assert.equal(ctx.globalAlpha,.33);
    assert.equal(ctx.filter,'grayscale(1)');
    assert.equal(ctx.globalCompositeOperation,'multiply');
  }
});
