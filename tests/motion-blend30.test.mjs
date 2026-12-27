import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

class Canvas{
  constructor(width,height){Object.assign(this,{width,height});}
  getContext(){
    const stack=[],calls=[];
    return {
      canvas:this,calls,globalAlpha:.7,globalCompositeOperation:'darken',
      save(){stack.push({...this});},
      restore(){assert.ok(stack.length);Object.assign(this,stack.pop());},
      clip(p){calls.push(['clip',...p.path]);},
      stroke(p){calls.push(['stroke',this.lineWidth,...p.path]);},
      drawImage(frame,...args){
        calls.push(['draw',this.globalAlpha,this.globalCompositeOperation,...args]);
        this.frame=frame;
      },
      clearRect(){},
      getImageData(){return {data:new Uint8ClampedArray(this.frame.pixels)};},
      putImageData(p){this.canvas.pixels=p.data;}
    };
  }
}
class Path2D{
  rect(...args){this.path=['rect',...args];}
  roundRect(...args){this.path=['roundRect',...args];}
  arc(...args){this.path=['arc',...args];}
}
const window={};
vm.runInNewContext(readFileSync(new URL('../web/motion-blend.js',import.meta.url),'utf8'),
  {window,OffscreenCanvas:Canvas,Path2D});
const {paint,read,defaults}=window.MotionBlend;
const sample={videoWidth:1280,videoHeight:720,width:0,height:0};
const layer=(opts={})=>Object.freeze({...defaults(),start:2,end:4,x:50,y:50,strength:100,...opts});
function frame(overrides,t=3,width=720,height=1280){
  const ctx=new Canvas(width,height).getContext();
  paint(ctx,sample,layer(overrides),t);
  assert.equal(ctx.globalAlpha,.7);
  assert.equal(ctx.globalCompositeOperation,'darken');
  return ctx.calls;
}
const image=calls=>calls.find(c=>c[0]==='draw');

test('overlay settings are a closed, validated subset of a project layer',()=>{
  const a=defaults();a.blend='bad';
  assert.equal(defaults().blend,'normal');
  assert.deepEqual(read({...layer(),media:sample,bogus:true}),defaults());
  for(const k of Object.keys(defaults())){
    const obj=defaults();delete obj[k];
    assert.throws(()=>read(obj));
    assert.throws(()=>read(Object.create(defaults())));
    for(const bad of [undefined,null,[],{},-1,101,Infinity,NaN,'50','__proto__']){
      assert.throws(()=>read({...defaults(),[k]:bad}),k);
    }
  }
  assert.equal(read(layer({opacity:0,border:100,tolerance:12.5})).tolerance,12.5);
});

test('centered crops cover the requested window and honor its position and aspect',()=>{
  const split=image(frame({layout:'split',x:75}));
  assert.deepEqual(split.slice(-4),[360,0,360,1280]);
  assert.deepEqual(image(frame({layout:'band',y:25})).slice(-4),[0,0,720,640]);
  assert.deepEqual(image(frame({layout:'fill'})).slice(-4),[0,0,720,1280]);
  assert.deepEqual(image(frame({layout:'inset'})).slice(-4),[0,437.5,720,405]);
  assert.deepEqual(image(frame({layout:'wide',strength:80})).slice(-4),[72,478,576,324]);
  const circle=frame({layout:'circle',border:25});
  assert.deepEqual(circle[0].slice(0,5),['clip','arc',360,640,360]);
  assert.deepEqual(image(circle).slice(3),[280,0,720,720,0,280,720,720]);
  assert.ok(circle.some(c=>c[0]==='stroke'&&c[1]>0));
  for(const [width,height] of [[360,640],[640,360],[360,360]]){
    for(const layout of ['inset','wide','fill','band','split','circle']){
      const [sx,sy,sw,sh,x,y,w,h]=image(frame({layout},3,width,height)).slice(3);
      assert.ok(Math.abs(sw/sh-w/h)<1e-6);
      assert.ok(Math.abs(2*sx+sw-1280)<1e-6&&Math.abs(2*sy+sh-720)<1e-6);
      assert.equal(2*x+w,width);assert.equal(2*y+h,height);
    }
  }
});

test('half-open time, opacity, canvas modes and entrance animations are deterministic',()=>{
  for(const t of [1.999,4,NaN])assert.deepEqual(frame({},t),[]);
  for(const opts of [{opacity:0},{strength:0},{hidden:true}])assert.deepEqual(frame(opts),[]);
  for(const blend of ['normal','screen','multiply','overlay','lighten','difference']){
    const calls=frame({opacity:43,blend});
    assert.deepEqual(image(calls).slice(0,3),['draw',.43,blend==='normal'?'source-over':blend]);
  }
  for(const ease of ['pop','slide','fade','wipe']){
    const first=frame({ease},2.08);
    assert.deepEqual(frame({ease},2),[]);
    assert.notDeepEqual(first,frame({ease},3));
    assert.deepEqual(first,frame({ease},2.08));
    assert.deepEqual(frame({ease},3),frame({ease:'none'},3));
  }
});

test('green and blue mattes suppress only dominant channels, retain source alpha and clear spill',()=>{
  const ctx=new Canvas(8,1).getContext();
  const pixels=[
    [0,245,0,255],[0,0,240,255],[255,0,0,196],[0,0,0,255],
    [172,172,172,255],[90,168,100,255],[89,134,109,255],[3,7,3,255]
  ];
  const render=(key,tolerance=45)=>{
    let scratch;
    ctx.drawImage=frame=>{scratch=frame;};
    paint(ctx,{width:8,height:1,pixels:pixels.flat()},layer({key,tolerance}),3);
    return pixels.map((_,i)=>Array.from(scratch.pixels.slice(i*4,i*4+4)));
  };
  const g=render('green'),b=render('blue');
  assert.equal(g[0][3],0);assert.equal(b[1][3],0);
  assert.deepEqual(g[1],pixels[1]);assert.deepEqual(b[0],pixels[0]);
  for(const i of [2,3,4,7])assert.deepEqual(g[i],pixels[i]);
  assert.ok(g[5][3]>0&&g[5][3]<255&&g[5][1]<168);
  assert.deepEqual(render('green',0)[6],pixels[6]);
  assert.equal(render('green',100)[6][3],0);
});

test('shipped visual elements are silent AVC movies with corresponding JPEG posters',()=>{
  let total=0;
  for(const name of ['clue','mark','sparks','sweep']){
    const file=extension=>readFileSync(new URL('../web/overlays/'+name+'.'+extension,import.meta.url));
    const mp4=file('mp4'),jpg=file('jpg');
    assert.equal(jpg.readUInt16BE(),0xffd8);
    assert.equal(mp4.toString('ascii',4,8),'ftyp');
    assert.ok(mp4.includes('avc1')&&mp4.includes('vide')&&mp4.includes('mdat'));
    assert.ok(!mp4.includes('soun'));
    total+=mp4.length+jpg.length;
  }
  assert.ok(total<3*1024*1024);
});
