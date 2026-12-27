import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

class Canvas{
  constructor(width,height){this.width=width;this.height=height;}
  getContext(){
    const canvas=this,stack=[],calls=[],state=['globalAlpha','filter','globalCompositeOperation','fillStyle','textAlign','lineWidth','font'];
    const ctx={canvas,calls,globalAlpha:.66,filter:'brightness(.7)',globalCompositeOperation:'difference',
      save(){stack.push(state.map(key=>this[key]));},
      restore(){stack.pop().forEach((v,i)=>this[state[i]]=v);},
      measureText(s){return {width:Array.from(s).length*Number((this.font.match(/([0-9.]+)px/)||[])[1]||100)};},
      createRadialGradient(){return {addColorStop(){}};},
      createLinearGradient(){return {addColorStop(){}};}
    };
    for(const k of ['resetTransform','clearRect','drawImage','translate','rotate','scale','beginPath','rect','roundRect','clip','fill','fillText','strokeText','fillRect']){
      ctx[k]=(...args)=>{calls.push([k,...args]);};
    }
    return ctx;
  }
}
const window={};
vm.runInNewContext(readFileSync(new URL('../web/pace-paint.js',import.meta.url),'utf8'),{window,OffscreenCanvas:Canvas});
const {render,effects,captions,cueAt}=window.PacePaint;
const source=new Canvas(720,1280);
const rows=[{start:.4,end:2,text:'先核对这张发票！'},{start:2,end:4,text:'接近500万？'},{start:6,end:8,text:'说清楚。'}];
function paint(opts={},t=2.5,elapsed=.75,w=720,h=1280){
  const c=new Canvas(w,h).getContext();
  render(c,source,t,elapsed,{map:{duration:10,speedAt:()=>1.25},cues:rows,...opts});
  assert.equal(c.globalAlpha,.66);
  assert.equal(c.filter,'brightness(.7)');
  assert.equal(c.globalCompositeOperation,'difference');
  assert.ok(!c.calls.some(args=>args.some(n=>typeof n==='number'&&!Number.isFinite(n))));
  return c.calls;
}

test('pace catalog defaults to unmarked playback and all animations can be independently silenced',()=>{
  for(const choices of [effects,captions]){
    assert.equal(choices.length,5);
    assert.equal(new Set(choices.map(c=>c.id)).size,5);
    assert.equal(choices[0].id,'none');
    assert.ok(choices.every(c=>c.label&&c.desc));
  }
  const clean=paint();
  assert.deepEqual(clean,[['resetTransform'],['drawImage',source,0,0,720,1280]]);
  assert.deepEqual(paint({fx:'invalid',subtitle:'invalid'}),clean);
  for(const {id:fx} of effects){
    assert.deepEqual(paint({fx,intensity:0}),clean);
    assert.ok(!paint({fx}).some(([op])=>op.endsWith('Text')));
  }
});

test('input time selects the dialogue even when the output clock has moved elsewhere',()=>{
  assert.equal(cueAt([],0),null);
  for(const [t,i] of [[0,-1],[.4,0],[1.99,0],[2,1],[4,-1],[5,-1],[6,2],[8,-1]]){
    assert.equal(cueAt(rows,t),rows[i]||null);
    const calls=paint({subtitle:'clean'},t,0);
    assert.deepEqual(calls.filter(([op])=>op==='fillText').map(([,s])=>s),i===-1?[]:[rows[i].text]);
  }
});

test('emphasis isolates the amount and highlighting follows the active line',()=>{
  const words=paint({subtitle:'pop'}).filter(([op])=>op==='fillText').map(([,s])=>s);
  assert.ok(words.includes('500万'));
  assert.equal(words.join(''),rows[1].text);
  const span=t=>paint({subtitle:'highlight'},t).find(([op])=>op==='rect')[3];
  assert.ok(span(2)<span(3.95));
  assert.ok(paint({subtitle:'box'}).some(([op])=>op==='roundRect'));
});

test('short and long mixed-script captions wrap within the frame over common aspect ratios',()=>{
  const text='查到500万元账单后先核对发票。\n这是不是同一笔钱？'.repeat(12);
  for(const [w,h] of [[720,1280],[1920,1080],[1080,1080],[320,240]]){
    for(const {id:subtitle} of captions.slice(1)){
      for(const position of [15,85]){
        const opts={subtitle,position,cues:[{start:0,end:3,text}]};
        const calls=paint(opts,1.9,1,w,h);
        const lines=calls.filter(([op])=>op==='fillText');
        assert.ok(lines.length>0&&lines.length<=4);
        if(subtitle==='clean'||subtitle==='box')for(const [,s,x,y] of lines)assert.ok(x>=0&&y>0&&y<h&&s.length);
      }
    }
  }
});

test('effects are seekable, reproducible and responsive to the requested intensity',()=>{
  for(const {id:fx} of effects.slice(1)){
    const opts={fx,subtitle:'pop',intensity:86};
    const first=paint(opts);
    paint(opts,6);
    assert.deepEqual(first,paint(opts));
    assert.notDeepEqual(first,paint({...opts,intensity:0}));
  }
});

test('portrait subtitle wrapping balances clauses instead of leaving a one-character tail',()=>{
  const cues=[{start:0,end:4,text:'要查这三家公司，先看发票！'}];
  const lines=paint({subtitle:'clean',cues}).filter(([op])=>op==='fillText').map(([,s])=>s);
  assert.deepEqual(lines,['要查这三家公司，','先看发票！']);
});

test('spoken quantities stay together and take precedence over question words',()=>{
  for(const [text,hit] of [['都在两千多公里外','两千多公里'],['为什么要500万元？','500万元'],
    ['一百三十九家企业','一百三十九家'],['先看500.25万元','500.25万元'],['他就报两千多','两千多']]){
    const calls=paint({subtitle:'pop',cues:[{start:0,end:4,text}]});
    const parts=calls.filter(([op])=>op==='fillText').map(([,s])=>s);
    assert.ok(parts.includes(hit),text);
    assert.equal(parts.join(''),text);
  }
});
