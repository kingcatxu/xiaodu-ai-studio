import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const window = { CaptionLab: { parse: text => [{text}] } };
const ctx = {window, TextDecoder};
for(const name of ['launchpad','showroom']){
  runInNewContext(readFileSync(new URL('../web/'+name+'.js',import.meta.url),'utf8'),ctx);
}
const { LaunchPad: pad, Showroom: room }=window;
const file=(name,body='测试')=>({name,size:Buffer.byteLength(body),arrayBuffer:async()=>Buffer.from(body)});
const routes=async files=>Array.from(await pad.plan(files),x=>x[0]);

test('intake preserves photo order, rejects mixed selections and empty files', async()=>{
  const photos=[file('01.JPG'),file('02.webp'),file('03.PNG')];
  assert.equal((await pad.plan(photos))[0][1].files,photos);
  assert.deepEqual(await routes(photos),['photo-film']);
  for(const list of [[],[file('case.txt','')],[...photos,file('test.webm')],[file('notes.exe')],Array(13).fill(photos[0])]){
    assert.throws(()=>pad.classify(list));
  }
});
test('video intake only proposes editors that can handle the byte size', async()=>{
  const video=size=>[{name:'test.mP4',size:size*1024*1024}];
  assert.deepEqual(await routes(video(160)),['cut-suite','motion-studio','reframe','subtitle-film','scene-split','transcript-cut','video-cards','pause-cut','voice-over','voice-lab','pace-studio']);
  assert.deepEqual(await routes(video(161)),['cut-suite','motion-studio','reframe','subtitle-film','scene-split','transcript-cut','video-cards','voice-over','pace-studio']);
  await assert.rejects(pad.plan(video(241)),/240 MB/);
  assert.deepEqual(await routes([file('voice.flac')]),['voice-lab']);
  assert.throws(()=>pad.classify([file('a.srt'),file('b.srt')]));
});
test('intake carries the full text without silent truncation',async()=>{
  const t=file('千里接单.md','  先看看，钱去了哪儿？ ');
  const plan=await pad.plan([t]);
  assert.deepEqual(await routes([t]),['source-check','speech-edit','script-board']);
  assert.equal(plan[0][1].sourceText,'先看看，钱去了哪儿？');
  assert.equal(plan[1][1].original.title,'千里接单');
  assert.equal(plan[2][1].original.text,plan[0][1].sourceText);
  assert.deepEqual(await routes([file('t.txt','稿'.repeat(6001))]),['source-check']);
  await assert.rejects(pad.plan([file('t.txt','稿'.repeat(12001))]),/12000/);
  await assert.rejects(pad.plan([file('t.txt',Buffer.from([255,254,255]))]),/UTF-8/);
  await assert.rejects(pad.plan([file('t.txt','bad\0')]));
  assert.equal((await pad.plan([file('t.srt','字幕')]))[0][1].cues[0].text,'字幕');
});
test('preview buttons escape labels, avoid loading video and mark portrait references',()=>{
  const data={p:{id:'"<img>'},title:'<script>',label:'<svg>',download:'/media/private/video.mp4'};
  const button=room.poster(data,()=>({url:'pic.png',portrait:true}),()=>'',v=>v.replaceAll('<','&lt;').replaceAll('"','&quot;'));
  assert.doesNotMatch(button,/<script|<svg|video\.mp4|<video/);
  assert.match(button,/人物参考/);
  assert.match(button,/看成片/);
});
test('gallery view defaults to covers and reads only its own space preference',()=>{
  assert.equal(room.layout('a'),'covers');
  ctx.localStorage={getItem:k=>k==='b'?'list':'unknown'};
  assert.equal(room.layout('a'),'covers');
  assert.equal(room.layout('b'),'list');
});
