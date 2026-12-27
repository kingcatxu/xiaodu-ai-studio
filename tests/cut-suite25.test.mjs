import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const window={};
for(const module of ['cut-suite','launchpad','caption-lab']){
  runInNewContext(readFileSync(new URL('../web/'+module+'.js',import.meta.url),'utf8'),{window,TextDecoder});
}
const suite=window.CutSuite;
const mb=1024*1024;
const fake=(name,size=10,body='')=>({name,size,arrayBuffer:async()=>Buffer.from(body)});
const mp4=n=>fake('sample.mp4',n*mb);
const plan=files=>window.LaunchPad.plan(files);
const keys=async files=>Array.from(await plan(files),t=>t[0]);

test('two or more videos can go straight into the join editor in their input order',async()=>{
  const two=[mp4(12),fake('another.MOV')];
  assert.deepEqual(await keys(two),['clip-join','cut-suite','motion-studio']);
  assert.equal((await plan(two))[0][1].files,two);
  assert.deepEqual(await keys([mp4(200)]),['cut-suite','motion-studio','reframe','subtitle-film','scene-split','transcript-cut','video-cards','pace-studio']);
  assert.deepEqual(await keys([mp4(169)]),['cut-suite','motion-studio','reframe','subtitle-film','scene-split','transcript-cut','video-cards','voice-over','pace-studio']);
});
test('intake recognises subtitle or audio companion in either order without uploading anything',async()=>{
  const video=mp4(5),voice=fake('voice.m4a'),srt=fake('台词.SRT',110,'1\n00:00:00,100 --> 00:00:01,250\n还没有发票');
  for(const pair of [[srt,video],[video,srt]]){
    const [[kind,row]]=await plan(pair);
    assert.equal(kind,'subtitle-film');
    assert.equal(row.file,video);
    assert.equal(row.cues[0].end,1250);
    assert.equal(row.cues[0].text,'还没有发票');
  }
  for(const pair of [[voice,video],[video,voice]]){
    const [[kind,row]]=await plan(pair);
    assert.equal(kind,'voice-over');
    assert.equal(row.audioFile,voice);assert.equal(row.file,video);
  }
  assert.deepEqual(await keys([mp4(181),voice]),['accent-studio']);
  await assert.rejects(plan([video,fake('bad.wav',31*mb)]));
  await assert.rejects(plan([video,fake('bad.srt',64,'missing')]));
  assert.deepEqual(await keys([video,voice,srt]),['accent-studio']);
});
test('clip size and count limits agree between drop targets',async()=>{
  for(const items of [[],[mp4(0)],[mp4(241)],[mp4(200),mp4(161)],Array(9).fill(mp4(1)),[mp4(1),fake('case.exe')]]){
    assert.throws(()=>suite.validate(items));
    await assert.rejects(plan(items));
  }
  const boundary=[mp4(120),mp4(240)];
  assert.doesNotThrow(()=>suite.validate(boundary));
  assert.equal((await plan(boundary))[0][0],'clip-join');
});
test('temporary shelf evicts oldest by count and bytes, never mutates the previous array',()=>{
  const rows=Array.from({length:8},(_,id)=>({id,file:mp4(20)}));
  const one={id:8,file:mp4(240)};
  assert.deepEqual(suite.stage(rows,[one]).map(r=>r.id),[2,3,4,5,6,7,8]);
  assert.equal(suite.stage(rows,[rows[0]]).length,8);
  assert.equal(rows.length,8);assert.equal(rows[0].id,0);
});
test('only private workspace media paths are accepted as server video sources',()=>{
  assert.equal(suite.allowed('/media/outputs/run_1/short.mp4'),true);
  assert.equal(suite.allowed('/media/uploads/AB-45.webm'),true);
  for(const value of ['https://other.invalid/file.mp4','//other.invalid','/media/uploads/../file','/media/uploads/%2e/','/media/uploads/redirect?next=x','/api/assets',null]){
    assert.equal(suite.allowed(value),false);
  }
});
