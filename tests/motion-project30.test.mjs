import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {Blob,File} from 'node:buffer';
import {crc32} from 'node:zlib';

const window={};
const context=vm.createContext({window,Blob,File,TextEncoder,TextDecoder});
for(const name of ['motion-render','motion-blend','motion-overlay','motion-studio','motion-project']){
  vm.runInContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),context,{filename:name+'.js'});
}
const {MotionProject:project,MotionStudio:studio}=window;
const mp4=Buffer.from('000000146674797069736f6d0000000069736f6d','hex');
const webm=Buffer.from('1a45dfa301121343141500afed7ddf61','hex');
const png=Buffer.from('89504e470d0a1a0a0000000d49484452','hex');
const video=()=>new File([mp4],'千里接单.mp4');
const clip=()=>new File([webm],'补充画面.webm');
const photo=()=>new File([png],'道具.png');
const bytes=async file=>Buffer.from(await file.arrayBuffer());
const run=()=>({file:video(),duration:7,t:2.135655,muted:true,layers:[],cues:[
  {text:'这张票\n谁开的？',start:0,end:2.34},{text:'我没有。',start:2.36,end:7}
]});
const insert=(file=clip())=>({...studio.layer('overlay',7,1),...window.MotionBlend.defaults(),
  rate:1.5,offset:.12,loop:true,layout:'circle',key:'green',ease:'pop',media:{file,url:'blob:must-not-leak'}});
const picture=(file=photo())=>({...studio.layer('photo',7,0),photoFile:file,img:{src:'blob:must-not-leak'}});

test('sealed motion project restores footage, timed dialogue, edit points, mute, keyframes and repeated overlays',async()=>{
  const doc=run(),overlay=insert(),p=picture();
  doc.layers=[studio.layer('cinema',7,0),p,overlay,{...overlay,start:5,end:7,offset:2.42,hidden:true},
    {...studio.layer('push',7,2),to:{x:14,y:27,strength:92}}];
  const source=await bytes(await project.seal(doc));
  assert.equal(source.indexOf(webm),source.lastIndexOf(webm));
  assert.equal(source.includes('must-not-leak'),false);
  const out=await project.read(new File([source],'可编辑.XDMOTION'));
  assert.deepEqual(await bytes(out.file),mp4);
  assert.equal(out.file.type,'video/mp4');
  assert.equal(out.file.name,doc.file.name);
  assert.equal(out.t,doc.t);
  assert.equal(out.muted,true);
  assert.equal(out.duration,7);
  assert.deepEqual(structuredClone(out.cues),doc.cues);
  assert.equal(out.layers[1].photoFile.type,'image/png');
  assert.deepEqual(await bytes(out.layers[1].photoFile),png);
  assert.equal(out.layers[2].media.file.type,'video/webm');
  assert.deepEqual(await bytes(out.layers[2].media.file),webm);
  assert.equal(out.layers[3].media.file,out.layers[2].media.file);
  assert.equal(out.layers[3].offset,2.42);
  assert.equal(out.layers[3].hidden,true);
  assert.equal(out.layers[2].layout,'circle');
  assert.equal(out.layers[2].rate,1.5);
  assert.equal(out.layers[2].loop,true);
  assert.equal(out.layers[2].ease,'pop');
  assert.equal(out.layers[2].key,'green');
  assert.deepEqual({...out.layers[4].to},doc.layers[4].to);
  assert.deepEqual(await bytes(await project.seal(out)),source);
});

test('synchronous draft may contain just a movie, and a shared source is included once per File',async()=>{
  const doc=run(),blob=project.write(doc);
  assert.ok(blob instanceof Blob);
  assert.equal((await project.read(blob)).layers.length,0);
  doc.layers=[insert(doc.file),insert(),insert()];
  const data=await project.read(project.write(doc));
  assert.equal(data.layers[0].media.file,data.file);
  assert.notEqual(data.layers[1].media.file,data.layers[2].media.file);
  assert.doesNotMatch(project.safeName('D:/foo\\<bar>\u202e.mp4'),/[/:<>\\\u202e]|\.mp4/);
  assert.equal(project.safeName(''),'动效剪辑');
});

test('damaged metadata, modified source bytes, trailing data, foreign containers or versions cannot be opened',async()=>{
  const blob=await project.seal(run());
  const b=await bytes(blob);
  for(const index of [0,7,8,13,18,b.length-1]){
    const changed=Buffer.from(b);
    changed[index]^=1;
    await assert.rejects(project.read(new Blob([changed])));
  }
  for(const file of [new Blob([b,mp4]),b.subarray(0,14),blob.slice(0,-1),new File([blob],'工程.xdcut')])
    await assert.rejects(project.read(file));
  const corrupt={...run(),file:new File([png],'伪装.mp4')};
  await assert.rejects(project.seal(corrupt),/格式/);
  await assert.rejects(project.read(project.write(corrupt)),/格式/);
});

test('valid checksums cannot authorize unsafe paths, extra fields, unbound assets or changed timebases',async()=>{
  const original=await bytes(await project.seal({...run(),layers:[picture(),insert()]}));
  const end=16+original.readUInt32LE(8);
  for(const edit of [
    m=>m.sources[0].name='../受限.mp4',
    m=>m.sources[1].url='https://invalid.test/file.jpg',
    m=>m.sources[1].size+=1,
    m=>m.refs.reverse(),
    m=>m.refs[1]=0,
    m=>m.refs[1]=1.5,
    m=>m.duration=20,
    m=>m.plan='{}',
    m=>m.cues[1].start=0,
    m=>m.cues[0].text='第一句\n\n第二句',
    m=>m.sources[0].crc=null
  ]){
    const m=JSON.parse(original.subarray(16,end));
    edit(m);
    const meta=Buffer.from(JSON.stringify(m));
    const head=Buffer.from(original.subarray(0,16));
    head.writeUInt32LE(meta.length,8);
    head.writeUInt32LE(crc32(meta),12);
    await assert.rejects(project.read(new Blob([head,meta,original.subarray(end)])));
  }
});

test('invalid subtitle clocks, limits and layer associations are rejected before material is read',()=>{
  const cues=run().cues;
  for(const patch of [
    {t:-.2},{duration:301},{muted:1},{t:7.1},{cues:[...cues].reverse()},
    {cues:[{...cues[0],start:1.11111}]},{cues:[{...cues[0],end:8}]},{cues:[{...cues[0],text:'  '}]},
    {cues:[{...cues[0],text:'a\n\nb'}]},{cues:[{...cues[0],text:'好'.repeat(601)}]},
    {cues:[{...cues[0],url:'https://invalid.test/'}]},{layers:[{...picture(),photoFile:undefined}]},
    {layers:[picture(video())]},{layers:[insert(photo())]},{layers:Array.from({length:7},()=>picture())},
    {layers:Array.from({length:5},(_,i)=>({...insert(),start:i,end:i+1}))},
    {layers:Array(5).fill(insert())},{layers:Array(25).fill(studio.layer('push',7,2))}
  ])assert.throws(()=>project.write({...run(),...patch}));
});

test('sealing and reading are cancellable, report progress, and verify across chunk boundaries',async()=>{
  const data=run();
  data.file=new File([mp4,new Uint8Array(2097160)],'长镜头.mp4');
  const report=[],onProgress=n=>report.push(n);
  const pending=project.seal(data,undefined,onProgress);
  data.cues[0].text='后来的编辑不影响已开始的下载';
  const blob=await pending;
  assert.equal(report[0],0);
  assert.equal(report.at(-1),100);
  assert.ok(report.length>=4);
  const out=await project.read(blob);
  assert.equal(out.cues[0].text,run().cues[0].text);
  await assert.rejects(project.read(new Blob([blob.slice(0,-1),'x'])),/损坏/);
  for(const [fn,input] of [[project.seal,data],[project.read,blob]]){
    const c=new AbortController();
    await assert.rejects(fn(input,c.signal,n=>{if(n>0)c.abort();}),{name:'AbortError'});
    await assert.rejects(fn(input,c.signal),{name:'AbortError'});
  }
});
