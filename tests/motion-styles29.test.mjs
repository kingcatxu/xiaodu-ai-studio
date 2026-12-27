import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

// Capture the same 2D calls in the main and intermediate canvases. No native
// graphics dependency is required in CI.
class Canvas{
  constructor(width,height){Object.assign(this,{width,height});}
  getContext(){
    const stack=[],calls=[];
    const ctx={
      canvas:this,calls,globalAlpha:1,globalCompositeOperation:'source-over',filter:'none',
      save(){stack.push({...this});},
      restore(){assert.ok(stack.length);Object.assign(this,stack.pop());},
      setTransform(){},strokeText(){},beginPath(){},rect(){},clip(){},
      translate(...args){calls.push(['translate',...args]);},
      scale(...args){calls.push(['scale',...args]);},
      drawImage(image,...args){calls.push(['image',this.globalAlpha,image.width,image.height,...args]);},
      fillRect(...args){calls.push(['rect',this.globalAlpha,this.globalCompositeOperation,...args]);},
      createRadialGradient(...args){calls.push(['gradient',...args]);return {addColorStop(){}};},
      createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},
      putImageData(pixels){this.canvas.tile=pixels.data;},
      createPattern(tile,repeat){
        assert.equal(repeat,'repeat');
        calls.push(['texture',tile.tile.slice(0,80)]);
        return {};
      },
      measureText(text){return {width:parseFloat(this.font.split(' ')[1])*Array.from(text).length};},
      fillText(text){calls.push(['text',text]);}
    };
    return ctx;
  }
}
const window={};
vm.runInNewContext(readFileSync(new URL('../web/motion-render.js',import.meta.url),'utf8'),
  {window,OffscreenCanvas:Canvas});
const {catalog,paint,transform}=window.MotionRender;
const styles=catalog.filter(m=>m.group==='style');
const layer=(id,extra={})=>({id,start:0,end:2,x:50,y:50,strength:75,...extra});
function frame(layers,t=1,w=720,h=1280){
  const ctx=new Canvas(w,h).getContext();
  ctx.globalAlpha=.56;ctx.filter='sepia(1)';ctx.globalCompositeOperation='multiply';
  paint(ctx,new Canvas(w,h),t,layers);
  assert.equal(ctx.filter,'sepia(1)');
  assert.equal(ctx.globalAlpha,.56);
  assert.equal(ctx.globalCompositeOperation,'multiply');
  return ctx.calls;
}

test('six style layers support opacity, half-open timing and deterministic replay',()=>{
  assert.deepEqual(new Set(styles.map(m=>m.id)),new Set(['bloom','bokeh','grain','zoomtrail','duotone','mirror']));
  for(const [w,h] of [[720,1280],[1280,720],[360,360]]){
    const base=frame([],1,w,h);
    for(const item of styles){
      const l=Object.freeze(layer(item.id));
      const result=frame([l],1,w,h);
      assert.notDeepEqual(result,base,item.id);
      assert.deepEqual(frame([{...l,strength:0}],1,w,h),base,item.id);
      for(const t of [-1,0,2,3])assert.deepEqual(frame([l],t,w,h),base,item.id);
      assert.deepEqual(frame([l],1,w,h),result,item.id);
      for(const op of result)for(const val of op){
        if(typeof val==='number')assert.ok(Number.isFinite(val),item.id);
      }
    }
  }
});

test('camera transform tracks the coordinates actually drawn, even with several crops',()=>{
  const layers=['push','drift','pan','rise','punch','pull','grain','zoomtrail'].map((id,i)=>
    Object.freeze(layer(id,{x:i*13,y:100-i*13,strength:100})));
  for(const t of [0,.01,.34,1.5,1.99,2]){
    const {dx,dy,scale}=transform(layers,t);
    const [[,,,,left,top,width,height]]=frame(layers,t);
    assert.ok(dx>=0&&dy>=0&&scale>=1&&scale<=3);
    for(const p of [0,.6,1]){
      assert.ok(Math.abs(p*scale-dx-(left+p*width)/720)<1e-9);
      assert.ok(Math.abs(p*scale-dy-(top+p*height)/1280)<1e-9);
    }
  }
  const anchor=transform([layer('push',{x:25,y:75})],1);
  assert.ok(Math.abs(.25*anchor.scale-anchor.dx-.25)<1e-9);
  assert.ok(Math.abs(.75*anchor.scale-anchor.dy-.75)<1e-9);
  assert.deepEqual({...transform([layer('grain'),layer('push',{strength:0})],1)},{scale:1,dx:0,dy:0});
});

test('grain is monochrome and moves with the local clip clock, independent of scrub order',()=>{
  const base=frame([layer('grain')]);
  const [,tile]=base.find(op=>op[0]==='texture');
  assert.ok(new Set(tile).size>8);
  for(let i=0;i<tile.length;i+=4){
    assert.ok(tile[i]===tile[i+1]&&tile[i]===tile[i+2]);
    assert.equal(tile[i+3],255);
  }
  assert.notDeepEqual(frame([layer('grain')],.75),base);
  assert.deepEqual(frame([layer('grain',{start:17,end:19})],18),base);
});

test('bokeh centres scale with the output and a new anchor moves them',()=>{
  const centres=(w,h,x)=>frame([layer('bokeh',{x})],1,w,h).filter(r=>r[0]==='gradient');
  const small=centres(360,640,50);
  assert.ok(small.length>6);
  assert.deepEqual(small.map(([key,...coords])=>[key,...coords.map(n=>n*2)]),centres(720,1280,50));
  assert.notDeepEqual(small,centres(360,640,15));
});

test('mirror only uses the outer panels and does not turn a portrait upside down',()=>{
  for(const [w,h] of [[720,1280],[1280,720]]){
    const ops=frame([layer('mirror')],1,w,h);
    const images=ops.filter(op=>op[0]==='image').slice(1);
    assert.equal(images.length,2);
    for(const op of images){
      const [x,y,width,height]=op.slice(-4);
      if(w>h)assert.ok(x+width<=w*.2||x>=w*.8);
      else assert.ok(y+height<=h*.2||y>=h*.8);
    }
    for(const scale of ops.filter(op=>op[0]==='scale'))assert.deepEqual(scale,['scale',-1,1]);
  }
});

const lines=(text,w=720,h=1280,id='marker')=>frame([layer(id,{text,strength:56})],1.6,w,h)
  .filter(op=>op[0]==='text').map(op=>op[1]);
test('Chinese titles favour punctuation and avoid lonely last characters and split numbers',()=>{
  assert.deepEqual(lines('这笔款，最后去了哪里？'),['这笔款，','最后去了哪里？']);
  assert.deepEqual(lines('第一幕\n第二幕'),['第一幕','第二幕']);
  for(const text of ['他竟然没有收到钱？','你把钱转哪儿去了？','这笔「工程款」归谁？',
    '三家每年都挨着500万','你们还查了开票IP？','转账成功了？还得看一下回单']){
    const rows=lines(text);
    assert.equal(rows.join(''),text);
    assert.deepEqual(lines(text,1080,1920),rows);
    assert.deepEqual(lines(text,360,640,'type'),rows);
    assert.doesNotMatch(rows.join('/'),/I\/P|\d\/\d/);
    for(const row of rows){
      assert.doesNotMatch(row,/^[？！，。」]|「$/u);
      assert.ok(Array.from(row.replace(/\p{P}/gu,'')).length>1,row);
    }
  }
});
test('styles render below user titles regardless of timeline order',()=>{
  const text='那笔钱呢？';
  const combo=[layer('tag',{text}),...styles.map(m=>layer(m.id))];
  assert.deepEqual(frame(combo).at(-1),['text',text]);
  assert.equal(frame(combo.slice(1)).some(op=>op[0]==='text'),false);
});
