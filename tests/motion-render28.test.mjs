import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

class Canvas{
  constructor(width,height){Object.assign(this,{width,height});}
  getContext(){
    const stack=[],calls=[];
    const ctx={
      calls,canvas:this,globalAlpha:.6,filter:'contrast(110%)',globalCompositeOperation:'copy',
      save(){stack.push({...this});},restore(){Object.assign(this,stack.pop());},
      drawImage(_image,...args){calls.push(['image',...args]);},
      fillRect(...args){calls.push(['rect',...args]);},
      fillText(...args){calls.push(['word',...args]);},
      createRadialGradient:()=>({addColorStop(){}}),
      measureText(text){return {width:Array.from(text).length*parseFloat(this.font.split(' ')[1])};},
      setTransform(){},strokeText(){},beginPath(){},rect(){},clip(){},scale(){},translate(){}
    };
    return ctx;
  }
}
const window={};
vm.runInNewContext(readFileSync(new URL('../web/motion-render.js',import.meta.url),'utf8'),{window,OffscreenCanvas:Canvas});
const {catalog,paint}=window.MotionRender;
const sample=(id,extra={})=>({id,start:0,end:2,strength:65,x:50,y:50,...extra});
function render(layers,seconds=1){
  const source=new Canvas(720,1280),ctx=new Canvas(720,1280).getContext();
  paint(ctx,source,seconds,layers);
  assert.equal(ctx.filter,'contrast(110%)');
  assert.equal(ctx.globalAlpha,.6);
  assert.equal(ctx.globalCompositeOperation,'copy');
  return ctx.calls;
}

test('motion palette provides unique defaults for every layer',()=>{
  assert.equal(catalog.length,30);
  assert.equal(new Set(catalog.map(m=>m.id)).size,catalog.length);
  for(const group of ['look','camera','effect','title'])assert.equal(catalog.filter(m=>m.group===group).length,6);
  for(const m of catalog)assert.ok(m.label&&m.desc&&m.duration>0&&m.strength>0&&m.strength<=100);
});
test('unknown, muted, blank and out-of-bounds layers never add copy or marks',()=>{
  const plain=render([]);
  assert.equal(plain.length,1);
  assert.deepEqual(render([null,sample('unknown'),sample('mosaic',{start:NaN}),sample('pop',{text:'  '})]),plain);
  for(const {id} of catalog){
    assert.deepEqual(render([sample(id,{strength:0,text:'标题'})]),plain);
    assert.deepEqual(render([sample(id,{text:'标题'})],2),plain);
    assert.deepEqual(render([sample(id,{text:'标题'})],-.1),plain);
    assert.equal(render([sample(id)]).some(c=>c[0]==='word'),false);
  }
});
test('camera crops always cover the output and preserve aspect ratio',()=>{
  const moves=catalog.filter(m=>m.group==='camera').map(m=>sample(m.id,{x:0,y:100,strength:100}));
  for(const layers of [...moves.map(m=>[m]),moves]){
    for(const t of [0,.2,1,1.99]){
      const [[,x,y,w,h]]=render(layers,t);
      assert.ok(x<=0&&y<=0&&w+x>719.999&&h+y>1279.999);
      assert.ok(Math.abs(w/720-h/1280)<1e-7&&w<=2160);
    }
  }
  assert.ok(render([sample('push')],.2)[0][3]<render([sample('push')],1)[0][3]);
  assert.ok(render([sample('pull')],.2)[0][3]>render([sample('pull')],1)[0][3]);
});
test('mosaic stays present at both edges of the interval and at edge anchors',()=>{
  for(const a of [0,50,100])for(const t of [0,1.9999]){
    const [,tile]=render([sample('mosaic',{x:a,y:a})],t);
    const [,x,y,w,h]=tile;
    assert.ok(w>0&&h>0&&x>=0&&y>=0&&x+w<=720&&y+h<=1280);
  }
});
test('every title only draws the supplied characters, typewriter respects graphemes',()=>{
  const text='转账成功了？还得看一下回单';
  for(const {id} of catalog.filter(m=>m.group==='title')){
    const joined=render([sample(id,{text})],1.5).filter(c=>c[0]==='word').map(c=>c[1]).join('');
    assert.equal(joined,text);
  }
  assert.equal(render([sample('type',{text:'👩‍💻开工'})],.2).find(c=>c[0]==='word')[1],'👩‍💻');
});
test('compositing is deterministic and does not mutate edit history',()=>{
  const layers=Object.freeze(['tag','mosaic','leak','drift','prism','cinema','blur'].map(id=>Object.freeze(sample(id,{text:'一张回单'}))));
  const calls=render(layers);
  assert.deepEqual(render(layers),calls);
  assert.equal(calls.at(-1)[0],'word');
});
