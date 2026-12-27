import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';

function load(){
  const window={};
  const context=vm.createContext({window});
  for(const name of ['caption-lab','transcript-cut','motion-render','motion-studio','launchpad']){
    const file=new URL('../web/'+name+'.js',import.meta.url);
    vm.runInContext(readFileSync(file,'utf8'),context,{filename:name+'.js'});
  }
  return window;
}
const {MotionStudio:studio,MotionRender:render,LaunchPad:pad}=load();
const {range,pose,layer,pack,unpack}=studio;

test('motion ranges stay within the film, retain precision and reserve at least 200 ms',()=>{
  for(const [duration,at,length,start,end] of [
    [8,1.2346,2.345,1.235,3.58],
    [8,-3,2,0,2],
    [8,7.9,2,6,8],
    [8,2,11,0,8],
    [8,2,-1,2,2.2],
    [8,15,.02,7.8,8],
    [.2,0,1,0,.2]
  ])assert.deepEqual({...range(duration,at,length)},{start,end});
});

test('adding a look covers the film and all other catalog entries start near the playhead',()=>{
  for(const item of render.catalog){
    const l=layer(item.id,20,7);
    assert.equal(l.id,item.id);
    assert.equal(l.strength,item.strength);
    assert.equal(l.hidden,false);
    assert.equal(l.text,'');
    assert.equal(l.x,50);
    assert.ok(l.y>=0&&l.y<=100);
    assert.deepEqual([l.start,l.end],item.group==='look'?[0,20]:[7,7+item.duration]);
    const last=layer(item.id,.33,.32);
    assert.deepEqual([last.start,last.end],[0,.33]);
  }
  assert.equal(layer('photo',4,1).id,'photo');
  assert.throws(()=>layer('not-in-catalog',5,1));
});

test('keyframe evaluation eases both ways, clamps outside the layer and preserves the source',()=>{
  const still=layer('push',10,1);
  assert.deepEqual(pose(still,2),still);
  const l=Object.freeze({...still,start:2,end:6,x:0,y:100,strength:10,
    to:Object.freeze({x:80,y:20,strength:90})});
  for(const [time,x,y,strength] of [[0,0,100,10],[2,0,100,10],[3,12.5,87.5,22.5],
    [4,40,60,50],[5,67.5,32.5,77.5],[6,80,20,90],[7,80,20,90]]){
    assert.deepEqual({...pose(l,time)},{...l,x,y,strength});
  }
});

test('recipe round trip retains order, hidden layers, text, colors and end poses without media',()=>{
  const title={...layer('marker',12,4),text:'他把钱转去了哪儿？',color:'#AAbb09',hidden:true};
  const camera={...layer('push',12,9),to:{x:0,y:100,strength:0}};
  const raw=pack([{...title,src:'blob:private-film',img:'private still'},camera],12);
  assert.doesNotMatch(raw,/private-film|private still/);
  const restored=structuredClone(unpack(raw,12));
  assert.deepEqual(restored,[title,camera]);
  restored[1].to.x=99;
  assert.equal(camera.to.x,0);
  assert.throws(()=>pack([],12));
  assert.throws(()=>pack([title,layer('photo',12,0)],12));
});

test('recipe import scales only time, including short layers at the end of the destination',()=>{
  const cuts=[layer('cinema',10,3),layer('pan',10,2),
    {...layer('tag',10,8),start:9.8,end:10,to:{x:20,y:85,strength:100}}];
  const raw=pack(cuts,10);
  for(const [d,times] of [
    [25,[[0,25],[5,13.75],[24.5,25]]],
    [2,[[0,2],[.4,1.1],[1.8,2]]],
    [.2,[[0,.2],[0,.2],[0,.2]]]
  ]){
    const next=structuredClone(unpack(raw,d));
    assert.deepEqual(next,cuts.map((l,i)=>({...l,start:times[i][0],end:times[i][1]})));
  }
});

test('invalid recipe envelopes are rejected before any layers can replace the edit',()=>{
  const item=layer('pull',10,2);
  const ok=JSON.parse(pack([item],10));
  const decode=patch=>unpack(JSON.stringify({...ok,...patch}),10);
  for(const raw of [null,ok,'','{','null','[]',' '.repeat(65536)+JSON.stringify(ok)]){
    assert.throws(()=>unpack(raw,10));
  }
  for(const patch of [{format:'unknown'},{duration:'10'},{duration:.19},{duration:301},
    {layers:null},{layers:[]},{layers:[null]},{layers:Array(25).fill(item)}]){
    assert.throws(()=>decode(patch));
  }
  assert.equal(decode({layers:Array(24).fill(item)}).length,24);
});

test('bad layer data invalidates the entire recipe and unknown properties never reach the renderer',()=>{
  const item=layer('pop',10,2);
  const ok=JSON.parse(pack([item],10));
  const decode=patch=>unpack(JSON.stringify({...ok,layers:[item,{...item,...patch}]}),10);
  for(const patch of [
    {id:'__proto__'},{id:'photo'},{id:'unknown'},{start:-1},{end:11},{start:4,end:3},
    {start:1,end:1.199},{end:'5'},{x:-1},{y:101},{strength:null},{hidden:'false'},
    {text:34},{text:'汉'.repeat(25)},{text:'a\u0000b'},{text:'a\nb'},
    {color:'#fff'},{color:'url(image)'},{color:['#aabbcc']},
    {to:{}},{to:{x:101,y:1,strength:0}},{to:{x:50,y:'50',strength:20}},
    {to:{x:100,y:0,strength:-1}}
  ])assert.throws(()=>decode(patch),JSON.stringify(patch));
  const coords={x:0,y:0,strength:0};
  const [,clean]=decode({['__proto__']:{extra:true},file:'other',img:{},to:{...coords,extra:1}});
  assert.deepEqual(structuredClone(clean),{...item,to:coords});
  assert.equal(clean.extra,undefined);
});

test('preview forwards only active visible layers and draws pictures above the processed frame',()=>{
  const api=load(),calls=[];
  api.MotionRender={...api.MotionRender,paint(_ctx,source,t,layers){
    calls.push([source,t,...layers.map(l=>[l.id,l.x])]);
  }};
  const ctx={canvas:{width:640,height:360},drawImage:(...args)=>calls.push(args)};
  const img={width:320,height:180};
  const photo={...layer('photo',8,1),x:25,y:50,strength:50,img};
  const layers=[photo,{...photo,hidden:true},{...photo,strength:0},
    {...layer('mono',8,1),hidden:true},layer('push',8,3),layer('pop',8,0),
    {...layer('spot',8,1),end:3,to:{x:100,y:50,strength:80}}];
  api.MotionStudio.paint(ctx,'source',2,layers);
  assert.deepEqual(calls,[['source',2,['spot',75]],[img,0,90,320,180]]);
});

test('launch pad has a motion tool for each category and a separate editor shortcut',()=>{
  const icon=()=>'<svg></svg>';
  const buttons=html=>html.match(/<button\b[^>]*\bdata-action="motion-studio"[^>]*>/g)||[];
  const html=pad.markup(icon);
  assert.match(html,/data-lp-mode="fx"/);
  const entries=buttons(html).filter(tag=>tag.includes('data-bank="fx"'));
  for(const group of new Set(['photo',...render.catalog.map(item=>item.group)])){
    const tools=entries.filter(tag=>tag.includes('data-fx="'+group+'"'));
    assert.equal(tools.length,1,group);
    assert.match(tools[0],/aria-haspopup="dialog"/);
  }
  assert.ok(buttons(pad.editHero(icon)).some(tag=>tag.includes('aria-haspopup="dialog"')));
});

test('one MP4 enters by reference, two may be combined and larger batches keep the joining flow',async()=>{
  const routes=async files=>(await pad.plan(files)).filter(([id])=>id==='motion-studio');
  const first=Object.freeze({name:'现场.MP4',size:1024});
  for(const file of [first,{name:'边界.mp4',size:240*1024*1024}]){
    const result=await routes([file]);
    assert.equal(result.length,1);
    assert.equal(result[0][1].file,file);
  }
  const extra={name:'补拍.mp4',size:2048};
  const [[,{file,extraFile}]]=await routes([first,extra]);
  assert.equal(file,first);
  assert.equal(extraFile,extra);
  assert.equal((await routes([first,extra,extra])).length,0);
  assert.equal((await routes([first,{...extra,size:121*1024*1024}])).length,0);
  await assert.rejects(routes([{...first,size:0}]));
  await assert.rejects(routes([{...first,size:240*1024*1024+1}]));
});

test('align effects to dialogue and clip the sidecar to exactly the exported interval',()=>{
  const {captionRows,captionSlice}=studio;
  const text='WEBVTT\n\n00:00:00.300 --> 00:00:01.200\n第一句\n\n00:00:02.000 --> 00:00:03.030\n第二句';
  const rows=captionRows(text,3);
  assert.equal(rows[1].end,3);
  assert.equal(captionSlice(rows,1.2,2),'');
  const trimmed=captionRows(captionSlice(rows,.53,2.26),1.73);
  assert.deepEqual(Array.from(trimmed,r=>[r.text,r.start,r.end]),[['第一句',0,.67],['第二句',1.47,1.73]]);
  assert.throws(()=>captionRows(text,2.89),/时长/);
  assert.throws(()=>captionRows('没有时间码',10));
});

test('narrow motion lanes retain their keyframe or follow marker after restoring a plan',()=>{
  const key={...layer('push',12,0),to:{x:20,y:25,strength:64}};
  const [saved]=unpack(pack([key],12),12);
  assert.equal(studio.laneLabel(saved,38),'◆');
  assert.equal(studio.laneLabel({...saved,path:[{}]},12),'◎');
  assert.match(studio.laneLabel(saved,120),/^◆ /);
  assert.equal(studio.laneLabel(layer('push',12,0),44),'慢推');
});
