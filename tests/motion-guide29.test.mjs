import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function load(){
  const window={};
  for(const name of ['motion-track','motion-render','motion-guide','motion-studio']){
    const file=new URL('../web/'+name+'.js',import.meta.url);
    runInNewContext(readFileSync(file,'utf8'),{window},{filename:name+'.js'});
  }
  return window;
}
const {MotionGuide:{lanes,peaks,pathFor},MotionStudio:{layer,pose,pack,unpack}}=load();
const sample=()=>({
  ...layer('spot',12,2),start:2,end:8,x:30,y:40,
  path:[{t:2,x:30,y:40},{t:3.5,x:48,y:61},{t:8,x:65,y:35}]
});

test('packed lanes preserve input order, separate overlapping effects and reuse adjoining slots',()=>{
  const layers=[[4,6],[0,2],[0,8],[2,4],[2,3],[0,2],[6,8]].map(([start,end])=>Object.freeze({start,end}));
  const rows=lanes(Object.freeze(layers));
  assert.deepEqual([...rows],[1,1,0,1,2,2,1]);
  assert.deepEqual([...lanes([])],[]);
  assert.equal(Math.max(...lanes(Array(24).fill(layers[0]))),23);
});

test('lane count matches the maximum number of simultaneous layers',()=>{
  for(let n=1;n<=24;n++){
    const items=Array.from({length:n},(_,i)=>{
      const start=i*11%17;
      return {start,end:start+1+(i%5)};
    });
    const rows=lanes(items);
    let max=0;
    for(const {start:t} of items){
      const active=items.flatMap((l,i)=>l.start<=t&&t<l.end?[rows[i]]:[]);
      assert.equal(new Set(active).size,active.length);
      max=Math.max(max,active.length);
    }
    assert.equal(Math.max(...rows)+1,max);
  }
});

test('waveform peaks retain brief sounds at bin boundaries and treat missing RMS as silence',()=>{
  const data=new Float32Array([0,.25,.75,.875,-1,.25,-1,-1]);
  const original=data.slice();
  assert.deepEqual([...peaks(data,3)],[.75,.875,0]);
  assert.deepEqual([...peaks(data,1)],[.875]);
  assert.deepEqual([...peaks([],3)],[0,0,0]);
  assert.deepEqual([...peaks([],0)],[]);
  assert.deepEqual(data,original);
});

test('waveform ignores a cancelled decode and draws the available audio only after it resolves',async()=>{
  const win=load(),calls=[];
  const canvas={hidden:true,getContext:()=>({fillRect:(...args)=>calls.push(args)})};
  const ctl=new AbortController();
  win.PauseCut={levels:async()=>{ctl.abort();return [1,0,.25];}};
  await win.MotionGuide.waveform({},3,ctl.signal,canvas);
  assert.equal(canvas.hidden,true);assert.equal(calls.length,0);
  win.PauseCut.levels=async()=>[1,0,.25];
  await win.MotionGuide.waveform({},3,new AbortController().signal,canvas);
  assert.equal(canvas.hidden,false);
  assert.equal(calls.length,3);
  assert.ok(calls[0][3]>calls[2][3]&&calls[2][3]>calls[1][3]);
});

test('a shortened path drops the old keyframe only from the draft, with positions in source time',()=>{
  const before=Object.freeze({...layer('tag',12,2),start:2,end:7,text:'看这里',to:{x:44,y:27,strength:64}});
  const points=[{t:2,x:30.1234,y:40.5337},{t:3.50024,x:50,y:55},{t:6.25036,x:65,y:35}];
  const next=pathFor({points,stopped:true},before);
  assert.deepEqual([next.x,next.y,next.start,next.end,next.text],[30.123,40.534,2,6.25,'看这里']);
  assert.deepEqual(next.path.map(p=>p.t),[2,3.5,6.25]);
  assert.equal('to' in next,false);assert.equal(before.to.strength,64);
  next.path[0].x=0;assert.equal(points[0].x,30.1234);
  assert.throws(()=>pathFor({points:[points[0],{t:2.19,x:31,y:39}],stopped:true},before),/太短/);
});

test('motion v2 stores only movement triples, supports mixed layers and keeps ordinary plans on v1',()=>{
  const item=sample(),key={...layer('push',12,4),to:{x:30,y:72,strength:20}};
  assert.equal(JSON.parse(pack([key],12)).format,'xiaodu-motion-1');
  const raw=pack([key,{...item,path:item.path.map(p=>({...p,source:'blob:private'}))}],12);
  assert.doesNotMatch(raw,/blob:private/);
  const obj=JSON.parse(raw);
  assert.equal(obj.format,'xiaodu-motion-2');
  assert.deepEqual(obj.layers[1].path,[[2,30,40],[3.5,48,61],[8,65,35]]);
  assert.deepEqual(structuredClone(unpack(raw,12)),[key,item]);
  for(const id of ['spot','mosaic','tag','pop','bokeh','zoomtrail']){
    const [out]=unpack(pack([{...item,id,hidden:true}],12),12);
    assert.equal(out.hidden,true);
    assert.deepEqual(structuredClone(out.path),item.path);
  }
});

test('motion v2 rescales every tracked timestamp relative to the new layer and interpolates by actual time',()=>{
  const raw=pack([sample()],12);
  for(const duration of [6,24,60]){
    const [out]=unpack(raw,duration);
    const factor=duration/12;
    assert.deepEqual([out.start,out.end],[2*factor,8*factor]);
    assert.deepEqual(Array.from(out.path,p=>p.t),[2*factor,3.5*factor,8*factor]);
    const pos=pose(out,2.75*factor);
    assert.deepEqual([pos.x,pos.y],[39,50.5]);
    assert.deepEqual([out.x,out.y],[30,40]);
    assert.deepEqual(structuredClone(unpack(pack([out],duration),12)[0]),sample());
  }
});

test('a full timeline of tracked titles stays importable within the v2 file limit',()=>{
  const path=Array.from({length:160},(_,i)=>({
    t:288+i*12/159,x:12.345+i/100,y:67.891-i/100
  }));
  const item={...layer('tag',300,288),start:288,end:300,x:path[0].x,y:path[0].y,path,text:'字'.repeat(24)};
  const raw=pack(Array(24).fill(item),300);
  assert.ok(Buffer.byteLength(raw)>65536&&Buffer.byteLength(raw)<=131072);
  const next=unpack(raw,300);
  assert.equal(next.length,24);
  assert.ok(next.every(l=>l.path.length===160&&l.path[0].t===288&&l.path.at(-1).t===300));
  assert.equal(pack(next,300),raw);
});

test('millisecond rounding on a short film keeps both endpoints and a strictly increasing path',()=>{
  const item={...sample(),start:0,end:12,x:0,y:0,path:[
    {t:0,x:0,y:0},{t:.01,x:1,y:2},{t:6,x:50,y:40},{t:11.99,x:96,y:80},{t:12,x:100,y:100}
  ]};
  const [out]=unpack(pack([item],12),.2);
  assert.deepEqual(Array.from(out.path,p=>[p.t,p.x,p.y]),[[0,0,0],[.1,50,40],[.2,100,100]]);
  assert.doesNotThrow(()=>unpack(pack([out],.2),.2));
});

test('reject corrupt, incompatible and unbounded tracks before replacing the current edit',()=>{
  const {layers:[entry],...meta}=JSON.parse(pack([sample()],12));
  const read=(patch,header={})=>unpack(JSON.stringify({...meta,...header,layers:[entry,{...entry,...patch}]}),12);
  const [first,mid,last]=entry.path;
  for(const path of [
    {},null,[],[first],[first,mid,mid,last],[first,last,mid],[mid,last],[first,mid],
    [[1.999,30,40],mid,last],[first,mid,[8.001,65,35]],
    [first,null,last],[first,[],last],[first,{},last],[first,[3,10],last],
    [first,[3,10,10,'extra'],last],[first,['3',0,0],last],[first,[null,0,0],last],
    [first,[3,-1,10],last],[first,[3,101,10],last],[first,[3,10,101],last],
    [first,[3,'10',10],last],[first,[3,10,null],last],[first,[3,10,{}],last],
    Array.from({length:161},(_,i)=>[2+6*i/160,30,40])
  ])assert.throws(()=>read({path}),/格式/);
  for(const id of ['pan','cinema','__proto__','photo'])assert.throws(()=>read({id}),/格式/);
  assert.throws(()=>read({to:{x:20,y:30,strength:40}}),/格式/);
  assert.throws(()=>read({},{format:'xiaodu-motion-1'}),/格式/);
  assert.throws(()=>read({},{pad:'x'.repeat(131072)}),/格式/);
  assert.equal(read({path:Array.from({length:160},(_,i)=>[2+6*i/159,30,40])})[1].path.length,160);
  const [,clean]=read({['__proto__']:{polluted:true},img:'blob:sensitive',other:1});
  assert.deepEqual(structuredClone(clean),sample());
});

test('tracked effect and photo centres follow the actual camera crop, plain titles stay in screen space',()=>{
  const win=load(),renderer=win.MotionRender,film={},img={width:100,height:100};
  const zoom={...layer('push',12,2),start:2,end:8,x:40,y:20,strength:40,to:{x:65,y:20,strength:95}};
  const pan={...layer('pan',12,2),start:2,end:8,strength:45};
  const item=sample(),photo={...item,id:'photo',img,strength:30};
  const title={...layer('tag',12,2),start:2,end:8,x:20,y:70,text:'固定'};
  const all=[item,photo,zoom,pan,title,{...zoom,id:'pull',hidden:true}];
  let shown;
  win.MotionRender={...renderer,paint(ctx,source,t,layers){
    shown=layers;
    renderer.paint(ctx,source,t,layers.filter(l=>l.id==='push'||l.id==='pan'));
  }};
  const before=JSON.stringify(all);
  for(const [width,height] of [[720,1280],[1280,720]]){
    for(const t of [2.8,3.5,4.3]){
      const draws=[];
      const ctx={canvas:{width,height},save(){},restore(){},setTransform(){},drawImage(...a){draws.push(a);}};
      win.MotionStudio.paint(ctx,film,t,all);
      assert.equal(draws.length,2);
      const [[source,dx,dy,w,h],[bitmap,px,py,pw,ph]]=draws;
      assert.equal(source,film);assert.equal(bitmap,img);
      const target=pose(item,t);
      const expectedX=dx+w*target.x/100,expectedY=dy+h*target.y/100;
      assert.ok(Math.abs(expectedX-target.x*width/100)>1);
      const follow=shown.find(l=>l.id==='spot'),fixed=shown.find(l=>l.id==='tag');
      assert.ok(Math.abs(width*follow.x/100-expectedX)<1e-7);
      assert.ok(Math.abs(height*follow.y/100-expectedY)<1e-7);
      assert.ok(Math.abs(px+pw/2-expectedX)<1e-7);
      assert.ok(Math.abs(py+ph/2-expectedY)<1e-7);
      assert.deepEqual([fixed.x,fixed.y],[20,70]);
    }
  }
  assert.equal(JSON.stringify(all),before);
});
