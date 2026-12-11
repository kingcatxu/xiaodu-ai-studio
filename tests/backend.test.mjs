import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CloudDB } from '../worker/db.js';
import { CloudAPI } from '../worker/api.js';
import { createLocalEnv } from '../scripts/local-bindings.mjs';

const origin = 'https://private-studio.example';
const ctx = { waitUntil(promise) { return promise; } };
async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'xiaodu-site-test-'));
  const env = await createLocalEnv({ directory, memory:true });
  await CloudDB.ensureSeed(env);
  return { env, directory, close:async()=>{env.DB.close?.();await rm(directory,{recursive:true,force:true});} };
}
async function request(env, path, method='GET', data, headers={}) {
  const init={method,headers:{...headers}};
  if (data instanceof FormData) init.body=data;
  else if (data !== undefined) { init.headers['content-type']='application/json';init.body=JSON.stringify(data); }
  try {
    const response=await CloudAPI.handle(new Request(origin+path,init),env,ctx);
    if(!response) throw new Error('Missing route '+path);
    return response;
  } catch(error) { return new Response(JSON.stringify({detail:error.message}),{status:error.status||500,headers:{'content-type':'application/json'}}); }
}
async function read(response) { const text=await response.text();try{return JSON.parse(text);}catch{return text;} }

test('seed is repeatable; bootstrap contains all 18 actors and persistent projects',async()=>{
  const f=await fixture();try {
    const response=await request(f.env,'/api/bootstrap');assert.equal(response.status,200);const data=await read(response);
    assert.equal(data.actors.length,18);assert.ok(data.assets.length>=39);assert.equal(data.project.id,'project_demo');assert.equal(data.capabilities.hosted,true);
    assert.ok(data.assets.every(asset=>!('path' in asset)));assert.equal(data.capabilities.ffmpeg,false);
    assert.ok(data.actors.find(actor=>actor.id==='xiaodu').voice.voiceId);assert.equal(data.settings.llm?.api_key,undefined);
    const edited=await CloudDB.updateProject(f.env,'project_demo',{name:'持续保存验证'},1);
    await CloudDB.ensureSeed(f.env);assert.equal((await CloudDB.get(f.env,'projects','project_demo')).name,edited.name);
  }finally{await f.close();}
});

test('project compare-and-swap prevents stale writes and rejects unknown references',async()=>{
  const f=await fixture();try {
    let response=await request(f.env,'/api/projects/project_demo','PATCH',{expected_revision:1,name:'新名称'});assert.equal(response.status,200);assert.equal((await read(response)).revision,2);
    response=await request(f.env,'/api/projects/project_demo','PATCH',{expected_revision:1,name:'陈旧名称'});assert.equal(response.status,409);
    const project=await CloudDB.get(f.env,'projects','project_demo');assert.equal(project.name,'新名称');
    const clips=structuredClone(project.clips);clips[0].asset_id='asset_missing';
    response=await request(f.env,'/api/projects/project_demo','PATCH',{expected_revision:2,clips});assert.equal(response.status,400);
    response=await request(f.env,'/api/projects/project_demo','PATCH',{expected_revision:2,settings:{...project.settings,theme:'light'}});assert.equal(response.status,200);assert.equal((await read(response)).revision,2);
    response=await request(f.env,'/api/projects/project_demo','PATCH',{name:'缺少版本'});assert.equal(response.status,428);
  }finally{await f.close();}
});

test('snapshots restore content at a new revision; imported project receives a new ID',async()=>{
  const f=await fixture();try {
    const snapshot=await read(await request(f.env,'/api/projects/project_demo/versions','POST',{label:'上线前'}));
    assert.equal(snapshot.project_revision,1);
    await request(f.env,'/api/projects/project_demo','PATCH',{expected_revision:1,name:'修改后'});
    const response=await request(f.env,`/api/projects/project_demo/versions/${snapshot.id}/restore`,'POST',{expected_revision:2});assert.equal(response.status,200);
    const restored=await read(response);assert.equal(restored.name,snapshot.snapshot.name);assert.equal(restored.revision,3);assert.equal(restored.review_status,'pending');
    const exported=await read(await request(f.env,'/api/projects/project_demo/download'));
    const form=new FormData();form.append('file',new File([JSON.stringify(exported)],'project.json',{type:'application/json'}));
    const imported=await request(f.env,'/api/projects/import','POST',form);assert.equal(imported.status,201);const record=await read(imported);assert.notEqual(record.id,'project_demo');assert.ok(record.name.endsWith('（导入）'));
  }finally{await f.close();}
});

test('locked voices require explicit unlock and actor changes invalidate affected projects',async()=>{
  const f=await fixture();try {
    const actor=await CloudDB.get(f.env,'actors','xiaodu');actor.voice.locked=true;await CloudDB.put(f.env,'actors',actor);
    let response=await request(f.env,'/api/actors/xiaodu','PATCH',{voice:{voiceId:'changed-voice'}});assert.equal(response.status,409);
    assert.equal((await CloudDB.get(f.env,'actors','xiaodu')).voice.voiceId,actor.voice.voiceId);
    const before=await CloudDB.get(f.env,'projects','project_demo');
    response=await request(f.env,'/api/actors/xiaodu','PATCH',{unlock_voice:true,voice:{voiceId:'changed-voice'}});assert.equal(response.status,200);
    const after=await CloudDB.get(f.env,'projects','project_demo');assert.equal(after.revision,before.revision+1);assert.equal(after.review_status,'pending');
  }finally{await f.close();}
});

test('reference voice settings reject values the actual TTS service cannot honor',async()=>{
  const f=await fixture();try {
    const original=await CloudDB.get(f.env,'actors','xiaodu');
    for(const voice of [{speed:.49},{speed:2.01},{volume:0},{volume:2.01},{pitch:.5},{pitch:13}]){
      const response=await request(f.env,'/api/actors/xiaodu','PATCH',{unlock_voice:true,voice});
      assert.equal(response.status,400,JSON.stringify(voice));
      assert.deepEqual((await CloudDB.get(f.env,'actors','xiaodu')).voice,original.voice,'Rejected input must not change saved parameters or unlock the actor');
    }
    const response=await request(f.env,'/api/actors/xiaodu','PATCH',{unlock_voice:true,voice:{speed:1.12,volume:1,pitch:0}});
    assert.equal(response.status,200);
    const saved=(await read(response)).voice;
    assert.equal(saved.speed,1.12);assert.equal(saved.volume,1);assert.equal(saved.pitch,0);
    assert.equal(saved.voiceId,original.voice.voiceId);
  }finally{await f.close();}
});

test('changing XiaoDu voice resets audition and old TTS verification while preserving saved media',async()=>{
  const f=await fixture();try {
    const actor=await CloudDB.get(f.env,'actors','xiaodu');actor.voice.audition_status='approved';await CloudDB.put(f.env,'actors',actor);
    const sample=await CloudDB.get(f.env,'assets','sample_xiaodu');
    const verification=await CloudDB.put(f.env,'settings_verification',{id:'tts',ok:true,model:actor.voice.model,voice_id:actor.voice.voiceId});
    let response=await request(f.env,'/api/actors/xiaodu','PATCH',{unlock_voice:true,voice:{locked:false}});
    assert.equal(response.status,200);assert.deepEqual(await CloudDB.get(f.env,'settings_verification','tts'),verification,'Unlocking alone must not erase a completed service test');
    response=await request(f.env,'/api/actors/xiaodu','PATCH',{voice:{model:'doubao-seed-tts-2.0',voiceId:'zh_female_vv_uranus_bigtts',label:'Vivi 2.0 · 豆包女声',speed:1,volume:1,pitch:0}});
    assert.equal(response.status,200);const current=await read(response);
    assert.equal(current.voice.model,'doubao-seed-tts-2.0');assert.equal(current.voice.audition_status,'pending');
    assert.equal(await CloudDB.get(f.env,'settings_verification','tts'),null);
    assert.deepEqual(await CloudDB.get(f.env,'assets','sample_xiaodu'),sample,'Historical audio must remain readable');
    response=await request(f.env,'/api/actors/xiaodu','PATCH',{voice:{locked:true}});
    assert.equal(response.status,200);assert.equal((await read(response)).voice.locked,true);
  }finally{await f.close();}
});

test('knowledge updates invalidate approval; referenced evidence cannot be removed',async()=>{
  const f=await fixture();try {
    const evidence=await read(await request(f.env,'/api/knowledge','POST',{title:'经营事实记录',content:'测试中的经营信息，不是政策来源。',status:'unverified'}));
    const project=await CloudDB.get(f.env,'projects','project_demo');project.script.source_ids=[evidence.id];await CloudDB.updateProject(f.env,project.id,{script:project.script},project.revision);
    let response=await request(f.env,`/api/knowledge/${evidence.id}`,'PATCH',{content:'更新过的经营信息。'});assert.equal(response.status,200);assert.equal((await CloudDB.get(f.env,'projects',project.id)).revision,3);
    response=await request(f.env,`/api/knowledge/${evidence.id}`,'DELETE');assert.equal(response.status,409);
    response=await request(f.env,'/api/knowledge','POST',{title:'日期校验',content:'日期须有效',effective_date:'2026-02-31'});assert.equal(response.status,400);
  }finally{await f.close();}
});

test('manual review rejects empty content and stale revisions',async()=>{
  const f=await fixture();try {
    const project=await read(await request(f.env,'/api/projects','POST',{name:'未制作项目',format:'口播'}));
    let response=await request(f.env,`/api/projects/${project.id}/review`,'POST',{decision:'approved',expected_revision:1,reviewer:'审核员'});assert.equal(response.status,409);
    response=await request(f.env,'/api/projects/project_demo/review','POST',{decision:'rejected',expected_revision:1,reviewer:'审核员',note:'样片待核验'});assert.equal(response.status,200);const review=await read(response);assert.equal(review.status,'rejected');
    assert.equal((await CloudDB.get(f.env,'projects','project_demo')).review_status,'rejected');
    await CloudDB.updateProject(f.env,'project_demo',{name:'更新内容'},1);
    response=await request(f.env,'/api/projects/project_demo/review','POST',{decision:'rejected',expected_revision:1,reviewer:'审核员'});assert.equal(response.status,409);
    assert.equal((await CloudDB.get(f.env,'projects','project_demo')).review_status,'pending');
  }finally{await f.close();}
});

test('upload is private, returns valid ranges, and refuses deletion while referenced',async()=>{
  const f=await fixture();try {
    const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDVkAAAAASUVORK5CYII=','base64');
    const form=new FormData();form.append('file',new File([bytes],'测试.png',{type:'image/png'}));
    let response=await request(f.env,'/api/assets/upload','POST',form);assert.equal(response.status,201);const asset=await read(response);assert.equal(asset.width,1);assert.equal(asset.origin,'upload');assert.ok(!('_object_key'in asset));
    response=await request(f.env,asset.url,'GET',undefined,{range:'bytes=2-5'});assert.equal(response.status,206);assert.equal(response.headers.get('content-length'),'4');assert.deepEqual(new Uint8Array(await response.arrayBuffer()),new Uint8Array(bytes.subarray(2,6)));
    response=await request(f.env,asset.url,'GET',undefined,{range:'bytes=999999-'});assert.equal(response.status,416);
    const project=await CloudDB.get(f.env,'projects','project_demo');project.clips[0].asset_id=asset.id;await CloudDB.updateProject(f.env,project.id,{clips:project.clips},1);
    response=await request(f.env,`/api/assets/${asset.id}`,'DELETE');assert.equal(response.status,409);
    const bad=new FormData();bad.append('file',new File(['<script>alert(1)</script>'],'fake.png',{type:'image/png'}));response=await request(f.env,'/api/assets/upload','POST',bad);assert.equal(response.status,400);
  }finally{await f.close();}
});

test('cross-site writes and malformed JSON are rejected',async()=>{
  const f=await fixture();try {
    let response=await request(f.env,'/api/projects','POST',{name:'被阻止'}, {origin:'https://untrusted.example'});assert.equal(response.status,403);
    response=await request(f.env,'/api/projects','POST',{name:'被阻止'}, {'sec-fetch-site':'cross-site'});assert.equal(response.status,403);
    response=await request(f.env,'/api/projects','POST',{name:'同源项目'}, {origin});assert.equal(response.status,201);
    await assert.rejects(()=>CloudAPI.handle(new Request(origin+'/api/projects',{method:'POST',body:'{broken',headers:{'content-type':'application/json'}}),f.env,ctx),error=>error.status===400);
  }finally{await f.close();}
});


test('two simultaneous saves cannot overwrite each other at the same revision',async()=>{
  const f=await fixture();try {
    const results=await Promise.allSettled([
      CloudDB.updateProject(f.env,'project_demo',{name:'并发保存 A'},1),
      CloudDB.updateProject(f.env,'project_demo',{name:'并发保存 B'},1)
    ]);
    assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
    const failure=results.find(result=>result.status==='rejected');assert.equal(failure.reason.status,409);
    assert.equal((await CloudDB.get(f.env,'projects','project_demo')).revision,2);
  }finally{await f.close();}
});
