import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {Blob,File} from 'node:buffer';

const env={window:{},TextEncoder,TextDecoder,Blob};
vm.runInNewContext(readFileSync(new URL('../web/join-project.js',import.meta.url),'utf8'),env);
const project=env.window.JoinProject;
const bytes=Buffer.from('000000146674797069736f6d0000000069736f6d','hex');
const other=Buffer.from('1a45dfa301121343141500afed7ddf61','hex');
const make=(raw=bytes)=>({file:new Blob([raw]),name:'第一条.mp4',start:1.25,end:2.54,duration:60,sound:true,fill:true,focus:.29});
const pack=async()=>await project.pack([make(),{...make(other),sound:false,name:'二.webm'}],'16:9',1);
const file=(raw,name='工程.XDCUT')=>new File([raw],name);
async function change(fn){
 const b=Buffer.from(await (await pack()).arrayBuffer());
 const pos=b.readUInt32LE(8)+12;
 const json=JSON.parse(b.subarray(12,pos).toString('utf8'));
 fn(json);
 const m=Buffer.from(JSON.stringify(json));
 b.writeUInt32LE(m.length,8);
 return file(Buffer.concat([b.subarray(0,12),m,b.subarray(pos)]));
}

test('self-contained edit list retains exact source bytes including muted clips and original order',async()=>{
 const data=await project.read(file(await pack()));
 assert.equal(data.ratio,'16:9');
 assert.equal(data.index,1);assert.equal(data.clips.length,2);
 assert.deepEqual(Buffer.from(await data.clips[0].file.arrayBuffer()),bytes);
 assert.deepEqual(Buffer.from(await data.clips[1].file.arrayBuffer()),other);
 assert.equal(data.clips[0].file.type,'video/mp4');assert.equal(data.clips[1].file.type,'video/webm');
 const clip={duration:60,player:{},audio:true};
 project.apply(clip,data.clips[1]);
 assert.equal(clip.player.currentTime,1.25);assert.equal(clip.player.muted,true);
 assert.equal(clip.end,2.54);assert.equal(clip.focus,.29);assert.equal(clip.fill,true);
});

test('project format rejects extra keys, out-of-range cuts and untrusted links or paths',async()=>{
 for(const patch of [
  {url:'https://untrusted.invalid/clip.mp4'},{name:'../one'},{name:'D:\\test.mp4'},
  {name:'https://other.invalid/file.mov'},{name:'<a>'},{name:'a\0b'},{name:'\u202e.mp4'},
  {name:'1'.repeat(141)},{duration:301},{start:-1},{end:61},{start:2.5},{end:null},
  {sound:'yes'},{fill:1},{focus:1.1},{focus:-.09},{size:3},{size:1.5},{size:241*1048576}
 ])await assert.rejects(project.read(await change(data=>Object.assign(data.clips[0],patch))));
 for(const patch of [{ratio:'constructor'},{clips:[]},{clips:Array(9).fill(null)},{ratio:'16:1'},{index:.5},{index:2},{index:-1},{project_id:'test'}])
   await assert.rejects(project.read(await change(data=>Object.assign(data,patch))));
});
test('binary reader rejects unsupported versions, truncation, trailing data, invalid metadata or non-video blobs',async()=>{
 const b=Buffer.from(await (await pack()).arrayBuffer());
 const huge=Buffer.from(b);huge.writeUInt32LE(65535,8);
 const bad=Buffer.from(b);bad[13]=0xff;
 const m=Buffer.from(b);m.fill(0,m.length-other.length);
 for(const raw of [b.subarray(0,7),b.subarray(0,b.length-1),Buffer.concat([b,other]),huge,bad,m,Buffer.concat([Buffer.from('XDCUT002'),b.subarray(8)])])
   await assert.rejects(project.read(file(raw)));
 await assert.rejects(project.read(file(b,'wrong.mp4')));
 await assert.rejects(project.pack([make(Buffer.from('Not a video file'))],'9:16',0));
});
test('video properties must agree before touching the current edit',async()=>{
 const meta=(await project.read(file(await pack()))).clips[0];
 const c={player:{},audio:false,duration:60};
 assert.throws(()=>project.apply(c,meta));
 assert.throws(()=>project.apply({...c,duration:2,audio:true},meta));
 assert.deepEqual(c.player,{});
});
test('can save drafts before trimming to the final render duration, including a single clip',async()=>{
 const draft=await project.pack([{...make(),end:160,duration:180}],'9:16',0);
 assert.equal((await project.read(file(draft))).clips[0].end,160);
 await assert.rejects(project.pack([{...make(),start:NaN}],'9:16',0));
 await assert.rejects(project.pack([make()],'9:16',0,AbortSignal.abort()));
 await assert.rejects(project.read(file(draft),AbortSignal.abort()));
});
test('download names never become filesystem paths',async()=>{
 assert.doesNotMatch(project.safeName('dir/foo:bar.XDCUT'),/[/:]/);
 assert.equal(project.safeName('示例.XDCUT'),'示例');
 assert.equal(project.safeName(''),'拼视频');
});
