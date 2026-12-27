import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {Blob,File} from 'node:buffer';

const env={window:{},TextEncoder,TextDecoder,Blob};
for(const name of ['join-project','clip-join'])
  vm.runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),env);
const {JoinProject:port,ClipJoin:{rangesFor,divide,schedule,checkFiles}}=env.window;
const bytes=Buffer.concat([Buffer.from('000000146674797069736f6d0000000069736f6d','hex'),Buffer.alloc(1024*1024+17)]);
const file=(body=bytes)=>new File([body],'完整视频.mp4');
const clip=(f=file())=>({file:f,name:'原片',start:1,end:6,duration:60,focus:.25,sound:true,fill:true});
const project=b=>new File([b],'剪辑.xdcut');
const encoded=async clips=>Buffer.from(await (await port.pack(clips,'9:16',0)).arrayBuffer());
const decode=b=>port.read(project(b));
function header(b){
  const offset=12+b.readUInt32LE(8);
  return {data:JSON.parse(b.subarray(12,offset)),raw:b.subarray(offset)};
}
function rewrite(b,patch,magic='XDCUT002'){
  const {data,raw}=header(b);
  const source=patch(data,raw)||raw;
  const updated=Buffer.from(JSON.stringify(data)),prefix=Buffer.alloc(12);
  prefix.write(magic);prefix.writeUInt32LE(updated.length,8);
  return Buffer.concat([prefix,updated,source]);
}

test('handoff preserves range order, overlap, names, absolute time and a common source',()=>{
  const source=file(),items=rangesFor(source,[{start:56,end:58.881,name:'  片尾  '},{start:0,end:1},{start:.2317,end:.6}]);
  assert.equal(items[0].name,'片尾');assert.equal(items[1].name,'片段 2');
  assert.equal(items[2].start,.232);assert.ok(items.every(c=>c.file===source));
  const plan=schedule(items.map(c=>({...c,duration:59})));
  assert.equal(plan.seconds,4.249);assert.equal(plan.clips[2].offset,3.881);
});
test('handoff rejects empty lists, too many cuts, negative or invalid seconds before reading',()=>{
  const source=file();
  for(const cuts of [undefined,null,[],Array(9).fill({start:0,end:1}),[null],[{start:'0',end:1}],[{start:-.001,end:1}],[{start:NaN,end:1}],[{start:0,end:Infinity}],[{start:1,end:1.199}]])
    assert.throws(()=>rangesFor(source,cuts));
  assert.throws(()=>rangesFor(undefined,[{start:0,end:1}]));
});
test('splitting keeps absolute segment times and refuses tiny remnants',()=>{
  const c=clip();
  for(const bad of [NaN,Infinity,0,1,1.199,5.801,6,6.2])assert.throws(()=>divide(c,bad));
  for(const point of [1.2,2.3334,5.8]){
    const [a,b]=divide(c,point);
    assert.equal(a.start,c.start);assert.equal(a.end,b.start);assert.equal(b.end,c.end);
    assert.equal(schedule([{...c,...a},{...c,...b}]).seconds,5);
  }
});
test('source limit counts a shared file once and still enforces eight clips and total bytes',()=>{
  const src={size:240*1048576};checkFiles(Array(8).fill(src));checkFiles([src,src,{size:120*1048576}]);
  assert.throws(()=>checkFiles([src,src,{size:120*1048576+1}]));
  assert.throws(()=>checkFiles(Array(9).fill(src)));
});
test('compact project keeps one source for overlapping selections with separate edit settings',async()=>{
  const f=file(),data=await encoded([clip(f),{...clip(f),start:3,end:5,sound:false,fill:false},clip()]);
  assert.equal(data.subarray(0,8).toString(),'XDCUT002');
  assert.deepEqual(header(data).raw,bytes);
  const {clips}=await decode(data);
  assert.equal(clips[0].file,clips[1].file);assert.equal(clips[1].file,clips[2].file);
  assert.equal(clips[1].start,3);assert.equal(clips[1].sound,false);assert.equal(clips[1].fill,false);
  assert.deepEqual(await encoded(clips),data);
});
test('same-size videos with a different final byte remain separate even for equal filenames',async()=>{
  const b=Buffer.from(bytes);b[b.length-1]=1;
  const raw=await encoded([clip(),clip(file(b))]);
  assert.equal(raw.subarray(0,8).toString(),'XDCUT001');
  const result=await decode(raw);assert.notEqual(result.clips[0].file,result.clips[1].file);
  assert.deepEqual(header(raw).raw,Buffer.concat([bytes,b]));
});
test('legacy projects with duplicate bytes shrink without modifying source media',async()=>{
  const compact=await encoded([clip(),clip()]);
  const old=rewrite(compact,(d,raw)=>{for(const c of d.clips)delete c.source;return Buffer.concat([raw,raw]);},'XDCUT001');
  const decoded=await decode(old);assert.equal(decoded.clips[0].file,decoded.clips[1].file);
  assert.deepEqual(await encoded(decoded.clips),compact);
});
test('a reference must point to its first source with matching duration and byte length',async()=>{
  const data=await encoded([clip(),clip(),clip()]);
  for(const patch of [{source:-1},{source:.5},{source:'0'},{source:1},{source:2},{source:3},{size:bytes.length+1},{duration:61},{url:'https://invalid.invalid'}]){
    await assert.rejects(decode(rewrite(data,d=>{Object.assign(d.clips[2],patch);})));
  }
  await assert.rejects(decode(rewrite(data,d=>{d.clips[0].source=1;})));
  await assert.rejects(decode(rewrite(data,d=>{delete d.clips[0].source;})));
  await assert.rejects(port.intern(file(),[file()],AbortSignal.abort()));
});
