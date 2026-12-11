import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';

const endpoint='https://test-workspace.cn-beijing.maas.aliyuncs.com';
// Exact storage hostname observed in a successful production HappyWan task.
const resultURL='https://dashscope-a717.oss-accelerate.aliyuncs.com/happywan-test.mp4?Expires=123&Signature=test-signature';
const nativeBytes=await readFile(new URL('./fixtures/native-audio.mp4',import.meta.url));
const silentBytes=await readFile(new URL('./fixtures/silent-video.mp4',import.meta.url));
async function call(env,path,data,method='POST'){
  const request=new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(data||{})})});
  const response=await CloudAPI.handle(request,env,{});assert.ok(response);return response.json();
}
async function fixture(t,{configured=true,tracks=true}={}){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-happywan-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);
  if(configured)await call(env,'/api/settings',{happywan:{base_url:endpoint,api_key:'happywan-test-secret',model:'happywan-prime',poll_interval:1}},'PATCH');
  const project=CloudDB.createProject('退款记录的同一份剧本','情景剧');project.script.body='店主：这笔退款在哪里？\n小都：先核对对应记录。';
  project.scenes=[];
  for(const [index,id]of ['owner','xiaodu'].entries()){
    const actor=await CloudDB.get(env,'actors',id),portrait=await CloudDB.get(env,'assets',`portrait_${id}`),key=`uploads/test/${id}.png`;
    await env.BUCKET.put(key,new Uint8Array([137,80,78,71]),{httpMetadata:{contentType:'image/png'}});
    await CloudDB.put(env,'assets',{...portrait,url:'/media/'+key,mime:'image/png'});
    const text=index?'先核对对应记录。':'这笔退款在哪里？',audioKey=`uploads/test/${id}.wav`,audioId=`dialogue_${id}`;
    await env.BUCKET.put(audioKey,new Uint8Array([82,73,70,70]),{httpMetadata:{contentType:'audio/wav'}});
    await CloudDB.put(env,'assets',{id:audioId,actor_id:id,text,voice_id:actor.voice.voiceId,kind:'audio',mime:'audio/wav',url:'/media/'+audioKey,duration:3,created_at:'2026-12-11T10:00:00Z'});
    project.scenes.push({id:'scene_'+index,title:index?'小都回答':'店主提问',actor_id:id,text,caption:text,prompt:'柜台前自然对话',duration:3.24,asset_id:portrait.id,...(tracks?{audio_asset_id:audioId,audio_duration:3}:{})});
  }
  project.clips=[];return {env,project:await CloudDB.put(env,'projects',project)};
}
function stub(t,methods){for(const [name,method]of Object.entries(methods)){const before=CloudProviders[name];CloudProviders[name]=method;t.after(()=>{CloudProviders[name]=before;});}}
function downloader(t,bytes=nativeBytes){const previous=globalThis.fetch;globalThis.fetch=async(url,init)=>{assert.equal(url,resultURL);assert.equal(init.redirect,'manual');assert.equal(init.headers,undefined);return new Response(bytes,{headers:{'content-length':String(bytes.length),'content-type':'video/mp4'}});};t.after(()=>{globalThis.fetch=previous;});}
async function advance(env,job){return call(env,`/api/jobs/${job.id}/advance`,{});}
async function drive(env,job){for(let i=0;i<20&&['queued','running'].includes(job.status);i++)job=await advance(env,job);return job;}
function normalProviders(t,seen={}){stub(t,{submitHappyWan:async(config,input)=>{seen.submits=(seen.submits||0)+1;seen.input=input;assert.equal(config.api_key,'happywan-test-secret');return {id:'provider-task',status:'pending',model:config.model};},pollHappyWan:async(config,id)=>{seen.polls=(seen.polls||0)+1;assert.equal(id,'provider-task');return {id,status:'succeeded',url:resultURL,duration:7,width:720,height:1280,has_audio:true,request_id:'happywan-result',model:config.model};},speech:async()=>{seen.speech=(seen.speech||0)+1;throw new Error('Unexpected paid TTS');}});return seen;}

test('HappyWan settings are independent, encrypted and documented catalogue does not claim network verification',async t=>{
  const {env}=await fixture(t);await call(env,'/api/settings',{video:{api_key:'old-ark-key',model:'old-model'}},'PATCH');
  const catalogue=await call(env,'/api/settings/discover',{provider:'happywan'});
  assert.ok(catalogue.models.some(m=>m.id==='happywan-prime'));assert.equal(catalogue.authenticated,false);
  const tested=await call(env,'/api/settings/test',{provider:'happywan'});assert.equal(tested.level,'configuration');assert.equal(tested.network_tested,false);
  assert.equal(tested.settings.video.api_key_configured,true);assert.equal(tested.settings.video.model,'old-model');assert.equal(tested.settings.happywan.api_key,'');assert.equal(tested.settings.capabilities.happywan.verified,false);
  assert.equal(JSON.stringify(await CloudDB.get(env,'settings','workspace')).includes('happywan-test-secret'),false);
});

test('missing HappyWan credentials block A/B creation and production before any paid or network call',async t=>{
  const {env,project}=await fixture(t,{configured:false});let calls=0;stub(t,{submitHappyWan:async()=>{calls++;},speech:async()=>{calls++;},chat:async()=>{calls++;}});
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{video_engine:'happywan',video:true,regenerate_script:true,mode:'ai'}}),e=>e.status===400&&/HappyWan/.test(e.message));
  await assert.rejects(call(env,`/api/projects/${project.id}/happywan-compare`,{expected_revision:1,request_id:'test-comparison-no-key-001'}),e=>e.status===400);
  assert.equal(calls,0);assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('voice reference generation binds each actor, keeps actual native audio, and stores estimated captions disabled',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t);
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{video_engine:'happywan',happywan_mode:'voice_reference',video:true,voice:true,render:false}});
  assert.deepEqual(job.steps.map(s=>s.kind),['video','assemble']);job=await drive(env,job);assert.equal(job.status,'completed',job.error);assert.equal(seen.submits,1);assert.equal(seen.polls,1);assert.equal(seen.speech||0,0);
  assert.equal(seen.input.media.filter(m=>m.type==='reference_image').length,2);assert.equal(seen.input.media.filter(m=>m.type==='reference_audio').length,2);assert.match(seen.input.prompt,/只参考音色，不沿用样音旧台词/);
  const output=await CloudDB.get(env,'projects',project.id),video=output.clips.filter(c=>c.track==='video');
  assert.equal(video.length,1);assert.equal(video[0].native_audio,true);assert.equal(video[0].volume,1);assert.equal(output.clips.filter(c=>c.track==='audio').length,0);
  assert.ok(output.clips.filter(c=>c.track==='text').every(c=>!c.enabled&&c.timing_source==='script_estimate'));assert.equal(output.settings.auto_caption,false);assert.equal(output.settings.caption_timing,'estimated');
  const asset=await CloudDB.get(env,'assets',video[0].asset_id);assert.equal(asset.has_audio,true);assert.equal(asset.pipeline_audio,'native_happywan');assert.equal(asset.duration,1);assert.equal(asset.width,180);assert.equal(asset.height,320);assert.equal(asset.metadata_status,'container_inspected');assert.equal(job.result.video_url,asset.url);
  const settings=await call(env,'/api/settings',null,'GET');assert.equal(settings.capabilities.happywan.verified,true);assert.equal(settings.happywan.verification.level,'generation');
  await CloudAPI.validateProject(env,{name:output.name,scenes:output.scenes,clips:output.clips,settings:output.settings},true);
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'voice',options:{scene_id:output.scenes[0].id}}),e=>/整段成片/.test(e.message));
});

test('complete dialogue reuses matching TTS files and retains generated audio rather than overlaying old tracks',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t);
  const initial=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}),job=await drive(env,initial);
  assert.equal(job.status,'completed',job.error);assert.equal(seen.speech||0,0);assert.equal(seen.submits,1);assert.match(seen.input.prompt,/直接使用音频1的人声音轨/);assert.match(seen.input.prompt,/直接使用音频2的人声音轨/);
  const raw=await CloudDB.get(env,'jobs',job.id);assert.ok(Object.values(raw._media.voice).every(r=>r.reused));assert.deepEqual(job.result.reference_sources.filter(r=>r.kind==='dialogue_track').map(r=>r.asset_id),['dialogue_owner','dialogue_xiaodu']);
  const output=await CloudDB.get(env,'projects',project.id);assert.equal(output.clips.filter(c=>c.track==='audio').length,0);assert.ok(output.scenes.every(s=>s.reference_audio_asset_id&&!s.audio_asset_id));
});

test('mismatched dialogue or an invalid explicit voice reference fails preflight without generating',async t=>{
  const {env,project}=await fixture(t);const old=await CloudDB.get(env,'assets','dialogue_owner');await CloudDB.put(env,'assets',{...old,text:'并非本场台词'});
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}),e=>/配音服务/.test(e.message));
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference',voice_reference_assets:{owner:'dialogue_xiaodu'}}}),e=>/声音参考/.test(e.message));
  assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('A/B comparison makes two independent revisions and concurrent replay creates no duplicate jobs',async t=>{
  const {env,project}=await fixture(t),before=JSON.stringify(await CloudDB.get(env,'projects',project.id));
  const payload={expected_revision:1,request_id:'test-happywan-comparison-001',options:{resolution:'720P',render:false}};
  const [a,b]=await Promise.all([call(env,`/api/projects/${project.id}/happywan-compare`,payload),call(env,`/api/projects/${project.id}/happywan-compare`,payload)]);
  assert.equal(a.comparison_id,b.comparison_id);assert.deepEqual(a.comparisons.map(c=>c.job.id),b.comparisons.map(c=>c.job.id));assert.equal((await CloudDB.list(env,'jobs')).length,2);assert.equal(a.comparisons.length,2);
  assert.equal(a.comparisons[0].mode,'voice_reference');assert.equal(a.comparisons[1].mode,'audio_track');assert.equal(new Set(a.comparisons.map(c=>c.project.id)).size,2);assert.ok(a.comparisons.every(c=>c.project.revision===1&&c.job.options.comparison_id===a.comparison_id));
  assert.equal(JSON.stringify(await CloudDB.get(env,'projects',project.id)),before);
  await assert.rejects(call(env,`/api/projects/${project.id}/happywan-compare`,{...payload,options:{resolution:'1080P'}}),e=>e.status===409);
});

test('overlong or overcount dialogue references are rejected before creating A/B jobs',async t=>{
  const {env,project}=await fixture(t);project.scenes[0].duration=44;await CloudDB.put(env,'projects',project);
  await assert.rejects(call(env,`/api/projects/${project.id}/happywan-compare`,{expected_revision:1,request_id:'test-comparison-too-long-001'}),e=>/2–45/.test(e.message));
  assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('a silent file cannot be marked as a successful HappyWan native audio result',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t,silentBytes);
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference'}}));
  assert.equal(job.status,'failed');assert.match(job.error,/音轨/);assert.equal(seen.submits,1);assert.equal((await CloudDB.get(env,'projects',project.id)).revision,1);assert.ok((await CloudDB.get(env,'jobs',job.id))._media.video.happywan_story.id);
  const settings=await call(env,'/api/settings',null,'GET');assert.notEqual(settings.capabilities.happywan.verified,true);
});

test('observed OSS acceleration transfer retry reuses the paid task without resubmitting generation',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);const previous=globalThis.fetch;let downloads=0;globalThis.fetch=async(url,init)=>{downloads++;assert.equal(url,resultURL);assert.equal(init.redirect,'manual');assert.equal(init.headers,undefined);return downloads===1?new Response('temporary',{status:503}):new Response(nativeBytes);};t.after(()=>{globalThis.fetch=previous;});
  let job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference'}}));assert.equal(job.status,'failed');assert.match(job.error,/下载失败/);
  job=await call(env,`/api/jobs/${job.id}/retry`,{});const stored=await CloudDB.get(env,'jobs',job.id);stored._media.video.happywan_story.polled_at=0;await CloudDB.put(env,'jobs',stored);job=await drive(env,job);
  assert.equal(job.status,'completed',job.error);assert.equal(seen.submits,1);assert.equal(downloads,2);
});

test('blocked media diagnostics expose only protocol and hostname, retaining the paid task for transfer retry',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);let allowedResult=false,downloads=0;
  const blocked='https://private-user:private-password@new-happywan-result.example/private-path/video.mp4?token=sensitive-token&X-Amz-Signature=sensitive-signature#private-fragment';
  stub(t,{pollHappyWan:async(config,id)=>{seen.polls=(seen.polls||0)+1;assert.equal(id,'provider-task');return{id,status:'succeeded',url:allowedResult?resultURL:blocked,model:config.model};}});
  const previous=globalThis.fetch;globalThis.fetch=async(url,init)=>{downloads++;assert.equal(url,resultURL);assert.equal(init.headers,undefined);return new Response(nativeBytes);};t.after(()=>{globalThis.fetch=previous;});
  let job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference'}}));
  assert.equal(job.status,'failed');assert.equal(job.diagnostics.provider_code,'unsupported_media_origin');assert.equal(job.diagnostics.media_origin,'https://new-happywan-result.example');assert.match(job.error,/https:\/\/new-happywan-result\.example/);
  for(const secret of ['private-user','private-password','private-path','sensitive-token','sensitive-signature','private-fragment','X-Amz-Signature'])assert.equal(JSON.stringify(job).includes(secret),false,secret);
  assert.equal(downloads,0);assert.equal(seen.submits,1);assert.equal((await CloudDB.get(env,'jobs',job.id))._media.video.happywan_story.id,'provider-task');
  allowedResult=true;job=await call(env,`/api/jobs/${job.id}/retry`,{});const raw=await CloudDB.get(env,'jobs',job.id);raw._media.video.happywan_story.polled_at=0;await CloudDB.put(env,'jobs',raw);job=await drive(env,job);
  assert.equal(job.status,'completed',job.error);assert.equal(seen.submits,1);assert.equal(downloads,1);
});

test('uncertain submission stops automatic and manual replay rather than charging twice',async t=>{
  const {env,project}=await fixture(t);let submits=0;stub(t,{submitHappyWan:async()=>{submits++;throw Object.assign(new Error('network timeout'),{status:502,provider_code:'request_timeout'});}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference'}}));assert.equal(job.status,'failed');assert.equal(job.diagnostics.uncertain_external_request,true);
  await assert.rejects(call(env,`/api/jobs/${job.id}/retry`,{}),e=>e.status===409);assert.equal(submits,1);
});

test('cancel during submit persists the paid task receipt without assembling over the original',async t=>{
  const {env,project}=await fixture(t);let activeId;stub(t,{submitHappyWan:async()=>{await call(env,`/api/jobs/${activeId}/cancel`,{});return{id:'cancelled-during-submit',status:'pending'};}});
  const job=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference'}});activeId=job.id;const cancelled=await advance(env,job);assert.equal(cancelled.status,'cancelled');assert.equal((await CloudDB.get(env,'jobs',job.id))._media.video.happywan_story.id,'cancelled-during-submit');
});

test('cancellation while loading references prevents the subsequent paid submit',async t=>{
  const {env,project}=await fixture(t);let submits=0;stub(t,{submitHappyWan:async()=>{submits++;return{id:'must-not-submit'};}});
  const job=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference'}}),originalGet=env.BUCKET.get.bind(env.BUCKET);let cancelled=false;
  env.BUCKET.get=async(...args)=>{if(!cancelled){cancelled=true;await call(env,`/api/jobs/${job.id}/cancel`,{});}return originalGet(...args);};
  const result=await advance(env,job);assert.equal(result.status,'cancelled');assert.equal(submits,0);
});

test('new dialogue shorter than two seconds is retained and retry does not repeat its paid synthesis',async t=>{
  const {env,project}=await fixture(t,{tracks:false});await call(env,'/api/settings',{tts:{api_key:'tts-test-key'}},'PATCH');
  const audio=new Uint8Array(48044),view=new DataView(audio.buffer);for(const[offset,value]of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])audio.set(new TextEncoder().encode(value),offset);view.setUint32(4,audio.length-8,true);view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,24000,true);view.setUint32(28,48000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);view.setUint32(40,48000,true);
  let calls=0;stub(t,{speech:async()=>{calls++;return{bytes:audio,mime:'audio/wav',duration:1,voice_id:'test-voice'};},submitHappyWan:async()=>{throw new Error('must not generate video');}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}));assert.equal(job.status,'failed');assert.match(job.error,/不足.*2 秒/);assert.equal(calls,1);
  const receipt=Object.values((await CloudDB.get(env,'jobs',job.id))._media.voice)[0];assert.equal(receipt.invalid_happywan_reference,true);assert.ok(await CloudDB.get(env,'assets',receipt.asset_id));
  await assert.rejects(call(env,`/api/jobs/${job.id}/retry`,{}),e=>e.status===409);await assert.rejects(call(env,`/api/jobs/${job.id}/fork`,{}),e=>e.status===409);assert.equal(calls,1);
});

test('local provider validation remains retryable, while expired tasks never create a second generation',async t=>{
  const {env,project}=await fixture(t);let submits=0;
  stub(t,{submitHappyWan:async()=>{submits++;throw Object.assign(new Error('本地引用数量校验失败'),{status:400});}});
  let job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference'}}));
  assert.equal(job.status,'failed');assert.notEqual(job.diagnostics.uncertain_external_request,true);
  job=await call(env,`/api/jobs/${job.id}/retry`,{});assert.equal(job.status,'queued');
  const raw=await CloudDB.get(env,'jobs',job.id);raw.status='failed';raw._media.video.happywan_story={id:'expired-paid-task',status:'expired'};await CloudDB.put(env,'jobs',raw);
  await assert.rejects(call(env,`/api/jobs/${job.id}/retry`,{}),e=>e.status===409&&/期限/.test(e.message));assert.equal(submits,1);assert.equal((await CloudDB.get(env,'jobs',job.id))._media.video.happywan_story.id,'expired-paid-task');
});

test('changed HappyWan configuration pauses the original receipt instead of sending its ID elsewhere',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);let job=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference'}});job=await advance(env,job);
  assert.equal(job.status,'running');assert.equal(seen.submits,1);await call(env,'/api/settings',{happywan:{model:'happywan'}},'PATCH');job=await advance(env,job);
  assert.equal(job.status,'failed');assert.match(job.error,/配置.*变化/);assert.equal(seen.polls||0,0);assert.equal(seen.submits,1);
});

test('HappyWan caption rebuild preserves paid video edits and keeps timing estimates explicitly disabled',async t=>{
  const {env,project}=await fixture(t);normalProviders(t);downloader(t);
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference'}}));assert.equal(job.status,'completed');
  const output=await CloudDB.get(env,'projects',project.id),retained=output.clips.filter(c=>c.track!=='text');retained[0].volume=.6;output.clips=[...retained,...output.clips.filter(c=>c.track==='text')];await CloudDB.put(env,'projects',output);
  const rebuilt=await call(env,`/api/projects/${project.id}/captions/rebuild`,{expected_revision:output.revision});assert.deepEqual(rebuilt.clips.filter(c=>c.track!=='text'),retained);assert.ok(rebuilt.clips.filter(c=>c.track==='text').every(c=>c.enabled===false));assert.equal(rebuilt.settings.auto_caption,false);
});
