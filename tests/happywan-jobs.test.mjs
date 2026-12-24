import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudBranding} from '../worker/branding.js';
import {variedTopics} from './casting-topic-fixtures.mjs';

const endpoint='https://test-workspace.cn-beijing.maas.aliyuncs.com';
// Exact storage hostname observed in a successful production HappyWan task.
const resultURL='https://dashscope-a717.oss-accelerate.aliyuncs.com/happywan-test.mp4?Expires=123&Signature=test-signature';
const nativeBytes=await readFile(new URL('./fixtures/native-audio.mp4',import.meta.url));
const silentBytes=await readFile(new URL('./fixtures/silent-video.mp4',import.meta.url));
const ttsConfig={base_url:'https://voice.cn-beijing.volces.com',model:'doubao-seed-tts-3.0'};
const canonical=value=>Array.isArray(value)?value.map(canonical):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])):value;
const profileFingerprint=profile=>'sha256:'+createHash('sha256').update(JSON.stringify(canonical(profile))).digest('hex');
async function call(env,path,data,method='POST'){
  const request=new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(data||{})})});
  const response=await CloudAPI.handle(request,env,{});assert.ok(response);return response.json();
}
async function fixture(t,{configured=true,tracks=true}={}){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-happywan-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);
  if(configured)await call(env,'/api/settings',{happywan:{base_url:endpoint,api_key:'happywan-test-secret',model:'happywan-prime',poll_interval:1}},'PATCH');
  const project=CloudDB.createProject('退款记录的同一份剧本','情景剧');project.script.body='店主：这笔退款在哪里？\n小都：先核对对应记录。';
  project.settings={...project.settings,video_engine:'happywan',happywan_mode:'audio_track',auto_caption:false,show_title:false};project.scenes=[];
  for(const [index,id]of ['owner','xiaodu'].entries()){
    const actor=await CloudDB.get(env,'actors',id),portrait=await CloudDB.get(env,'assets',actor.portrait_asset_id||`portrait_${id}`),key=`uploads/test/${id}.png`;
    await env.BUCKET.put(key,new Uint8Array([137,80,78,71]),{httpMetadata:{contentType:'image/png'}});
    await CloudDB.put(env,'assets',{...portrait,url:'/media/'+key,mime:'image/png'});
    const text=index?'先核对对应记录。':'这笔退款在哪里？',audioKey=`uploads/test/${id}.wav`,audioId=`dialogue_${id}`;
    await env.BUCKET.put(audioKey,new Uint8Array([82,73,70,70]),{httpMetadata:{contentType:'audio/wav'}});
    const voice_profile=CloudProviders.speechProfile(ttsConfig,actor);
    await CloudDB.put(env,'assets',{id:audioId,actor_id:id,text,voice_id:actor.voice.voiceId,model:voice_profile.model,voice_profile,voice_fingerprint:profileFingerprint(voice_profile),kind:'audio',mime:'audio/wav',url:'/media/'+audioKey,duration:3,created_at:'2026-12-11T10:00:00Z'});
    project.scenes.push({id:'scene_'+index,title:index?'小都回答':'店主提问',actor_id:id,text,caption:text,prompt:'柜台前自然对话',duration:3.24,asset_id:portrait.id,...(tracks?{audio_asset_id:audioId,audio_duration:3}:{})});
  }
  // Production now includes mandatory bookends. These are cached test-only
  // exact-profile references; tests below still detect unexpected TTS charges.
  const brandActor=await CloudDB.get(env,'actors','xiaodu');
  for(const [role,text] of [['intro',CloudBranding.intro],['outro',CloudBranding.outro]]){
    const voice_profile=CloudProviders.speechProfile(ttsConfig,brandActor,env,role==='intro'?{silence_duration:1000}:{});
    await CloudDB.put(env,'assets',{id:'brand_cache_'+role,actor_id:'xiaodu',text,voice_id:brandActor.voice.voiceId,model:voice_profile.model,voice_profile,voice_fingerprint:profileFingerprint(voice_profile),kind:'audio',mime:'audio/wav',url:'/media/uploads/test/xiaodu.wav',duration:3,created_at:'2026-12-11T10:00:00Z'});
  }
  project.clips=[];return {env,project:await CloudDB.put(env,'projects',project)};
}
function stub(t,methods){for(const [name,method]of Object.entries(methods)){const before=CloudProviders[name];CloudProviders[name]=method;t.after(()=>{CloudProviders[name]=before;});}}
function downloader(t,bytes=nativeBytes){const previous=globalThis.fetch;globalThis.fetch=async(url,init)=>{assert.equal(url,resultURL);assert.equal(init.redirect,'manual');assert.equal(init.headers,undefined);return new Response(bytes,{headers:{'content-length':String(bytes.length),'content-type':'video/mp4'}});};t.after(()=>{globalThis.fetch=previous;});}
async function advance(env,job){return call(env,`/api/jobs/${job.id}/advance`,{});}
async function readyForVideo(env,job){for(let i=0;i<5&&job.steps[job.step_index]?.kind!=='video';i++)job=await advance(env,job);return job;}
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

test('missing HappyWan credentials block B production before any paid or network call',async t=>{
  const {env,project}=await fixture(t,{configured:false});let calls=0;stub(t,{submitHappyWan:async()=>{calls++;},speech:async()=>{calls++;},chat:async()=>{calls++;}});
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{video_engine:'happywan',video:true,regenerate_script:true,mode:'ai'}}),e=>e.status===400&&/HappyWan/.test(e.message));
  await assert.rejects(call(env,`/api/projects/${project.id}/happywan-compare`,{expected_revision:1,request_id:'test-comparison-no-key-001'}),e=>e.status===410);
  assert.equal(calls,0);assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('B generation binds each actor and complete dialogue, keeps native audio and disables estimated captions',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t);
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{video_engine:'happywan',happywan_mode:'audio_track',video:true,voice:true,render:false}});
  assert.deepEqual(job.steps.map(s=>s.kind),['voice','video','assemble']);job=await drive(env,job);assert.equal(job.status,'completed',job.error);assert.equal(seen.submits,1);assert.equal(seen.polls,1);assert.equal(seen.speech||0,0);
  assert.equal(seen.input.media.filter(m=>m.type==='reference_image').length,2);assert.equal(seen.input.media.filter(m=>m.type==='reference_audio').length,4);assert.match(seen.input.prompt,/直接使用@音频1的人声音轨/);
  assert.match(seen.input.prompt,/角色 小都 .*固定形象设定：.*三维动画.*墨青/);
  assert.deepEqual(job.result.reference_sources.filter(r=>r.kind==='image').map(r=>r.asset_id),['portrait_xiaodu_noir_v8','portrait_owner_noir_v8']);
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
  assert.equal(job.status,'completed',job.error);assert.equal(seen.speech||0,0);assert.equal(seen.submits,1);assert.match(seen.input.prompt,/直接使用@音频1的人声音轨/);assert.match(seen.input.prompt,/直接使用@音频2的人声音轨/);
  const raw=await CloudDB.get(env,'jobs',job.id);assert.ok(Object.values(raw._media.voice).every(r=>r.reused));assert.deepEqual(job.result.reference_sources.filter(r=>r.kind==='dialogue_track').map(r=>r.asset_id),['brand_cache_intro','dialogue_owner','dialogue_xiaodu','brand_cache_outro']);
  const output=await CloudDB.get(env,'projects',project.id);assert.equal(output.clips.filter(c=>c.track==='audio').length,0);assert.ok(output.scenes.every(s=>s.reference_audio_asset_id&&!s.audio_asset_id));
});

test('queued production keeps its selected appearance when the live actor changes before submission',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t);
  const before=await CloudDB.get(env,'actors','owner');
  const initial=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{}});
  await call(env,'/api/actors/owner/appearance',{version_id:'owner_classic_v1',expected_active_id:'owner_noir_v8'});
  const job=await drive(env,initial);
  assert.equal(job.status,'completed',job.error);
  assert.ok(seen.input.prompt.includes(before.look));
  assert.ok(job.result.reference_sources.some(r=>r.kind==='image'&&r.actor_id==='owner'&&r.asset_id==='portrait_owner_noir_v8'));
  assert.equal((await CloudDB.get(env,'actors','owner')).active_visual_version_id,'owner_classic_v1');
});

test('human XiaoDu production submits its frozen v4 image and fixed dialogue after the live actor switches back to bear v3',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t);
  await call(env,'/api/actors/xiaodu/appearance',{version_id:'xiaodu_human_v4',expected_active_id:'xiaodu_noir_v8'});
  const human=await CloudDB.get(env,'actors','xiaodu');
  assert.equal(human.active_visual_version_id,'xiaodu_human_v4');
  const images=[
    ['portrait_xiaodu_human_v4','human-v4',Buffer.from([137,80,78,71,104,117,109,97,110,52])],
    ['portrait_xiaodu_urban_v3','bear-v3',Buffer.from([137,80,78,71,98,101,97,114,51])]
  ];
  for(const [id,name,bytes] of images){
    const asset=await CloudDB.get(env,'assets',id),key=`uploads/test/${name}.png`;
    assert.ok(asset,`${id} remains available`);
    await env.BUCKET.put(key,bytes,{httpMetadata:{contentType:'image/png'}});
    await CloudDB.put(env,'assets',{...asset,url:'/media/'+key,mime:'image/png'});
  }
  const initial=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{}});
  const queued=await CloudDB.get(env,'jobs',initial.id);
  assert.deepEqual(queued._draft.settings.actor_visual_snapshots.xiaodu,{
    portrait_asset_id:'portrait_xiaodu_human_v4',visual_version_id:'xiaodu_human_v4',look:human.look
  });
  await call(env,'/api/actors/xiaodu/appearance',{version_id:'xiaodu_urban_v3',expected_active_id:'xiaodu_human_v4'});
  const job=await drive(env,initial);assert.equal(job.status,'completed',job.error);
  const references=job.result.reference_sources.filter(item=>item.kind==='image'),submittedImages=seen.input.media.filter(item=>item.type==='reference_image');
  assert.deepEqual(references.map(item=>item.asset_id),['portrait_xiaodu_human_v4','portrait_owner_noir_v8']);
  assert.equal(submittedImages[0].url,`data:image/png;base64,${images[0][2].toString('base64')}`);
  assert.notEqual(submittedImages[0].url,`data:image/png;base64,${images[1][2].toString('base64')}`);
  assert.ok(seen.input.prompt.includes(human.look));
  assert.match(seen.input.prompt,/固定形象设定：小都是写实成年女性栏目主持/);
  assert.doesNotMatch(seen.input.prompt,/女性棕熊|因为熊的形象|从熊或其他人物/);
  assert.match(seen.input.prompt,/@图1中的小都，整片声线以@音频1为声音锚/);
  assert.deepEqual(job.result.reference_sources.filter(item=>item.kind==='dialogue_track').map(item=>item.asset_id),['brand_cache_intro','dialogue_owner','dialogue_xiaodu','brand_cache_outro']);
  const current=await CloudDB.get(env,'actors','xiaodu');
  assert.equal(current.active_visual_version_id,'xiaodu_urban_v3');
  assert.deepEqual(current.voice,human.voice);assert.equal(current.sample_asset_id,human.sample_asset_id);
  assert.equal(seen.speech||0,0);assert.equal(seen.submits,1);
});

test('empty drafts freeze all auto candidates while a single actor remains a manual override',async t=>{
  const {env,project}=await fixture(t);
  await call(env,'/api/settings',{tts:{api_key:'test-planning-voice'}},'PATCH');
  const all=(await CloudDB.list(env,'actors')).map(actor=>actor.id);
  for(const [index,options,ids] of [[0,{},all],[1,{actor_id:'engineerLin'},['xiaodu','engineerLin']]]){
    const copy=await CloudDB.put(env,'projects',{...project,id:project.id+'_'+index,scenes:[],clips:[]});
    const created=await call(env,'/api/jobs',{project_id:copy.id,kind:'pipeline',options:{...options,regenerate_script:true,video:true,voice:true}});
    const saved=await CloudDB.get(env,'jobs',created.id);
    assert.deepEqual(Object.keys(saved._draft.settings.actor_visual_snapshots).sort(),[...ids].sort());
    assert.equal(saved.options.casting_mode,index?'manual':'auto');
    if(!index)assert.equal(saved.options.actor_ids,undefined);
    for(const id of ids)assert.equal(saved._draft.settings.actor_visual_snapshots[id].visual_version_id,(await CloudDB.get(env,'actors',id)).active_visual_version_id);
  }
});

test('B voice anchors use the longest existing dialogue per actor without exceeding ten audio references',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t);
  const scenes=[];
  for(let index=0;index<8;index++){
    const template=project.scenes[index%2],old=await CloudDB.get(env,'assets',template.audio_asset_id),duration=index===7?4:3;
    const asset=await CloudDB.put(env,'assets',{...old,id:'ten_dialogue_'+index,duration});
    scenes.push({...template,id:'ten_scene_'+index,title:'对白 '+(index+1),duration:duration+.24,audio_asset_id:asset.id});
  }
  await CloudDB.put(env,'projects',{...project,scenes});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{render:false}}));assert.equal(job.status,'completed',job.error);
  const {prompt,media}=seen.input;assert.equal(media.length,12);assert.equal(media.filter(item=>item.type==='reference_audio').length,10);assert.equal(seen.speech||0,0);
  assert.match(prompt,/@图2中的店主，整片声线以@音频2为声音锚/);assert.match(prompt,/@图1中的小都，整片声线以@音频9为声音锚/);
  assert.match(prompt,/@音频1、@音频3、@音频5、@音频7、@音频9、@音频10均是小都自己的实际对白/);
  assert.match(prompt,/不要从角色的外貌、体型推断声线/);assert.match(prompt,/正常原速，不变声/);
  const references=job.result.reference_sources.filter(item=>item.kind==='dialogue_track');
  assert.deepEqual(references.map(item=>[item.index,item.actor_id,item.image_index]),[[1,'xiaodu',1],...scenes.map((scene,index)=>[index+2,scene.actor_id,index%2===0?2:1]),[10,'xiaodu',1]]);
  assert.deepEqual(references.filter(item=>item.voice_anchor).map(item=>item.index),[2,9]);assert.ok(references.every(item=>/^sha256:[a-f0-9]{64}$/.test(item.voice_fingerprint)));
  // These assertions verify the request contract, not generated voice similarity.
  assert.equal(Object.hasOwn(seen.input,'voice_id'),false);assert.equal(Object.hasOwn(seen.input,'audio_track'),false);
});

test('unprofiled historical and seed dialogue stays intact but is not treated as a verified B cache',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);
  const old=await CloudDB.get(env,'assets','dialogue_owner');delete old.voice_profile;delete old.voice_fingerprint;
  const legacy=await CloudDB.put(env,'assets',{...old,id:'sample_owner',origin:'seed'});project.scenes[0].audio_asset_id=legacy.id;await CloudDB.put(env,'projects',project);
  const before=JSON.stringify(await CloudDB.get(env,'projects',project.id)),assetBefore=JSON.stringify(await CloudDB.get(env,'assets',legacy.id));
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{}}),e=>e.status===400&&/配音服务/.test(e.message));
  const copied=await call(env,`/api/projects/${project.id}/happywan-b`,{expected_revision:1,request_id:'test-unprofiled-copy-b-001'});
  assert.equal(copied.project.scenes.find(scene=>scene.id===project.scenes[0].id).audio_asset_id,undefined);assert.equal(copied.project.scenes.find(scene=>scene.id===project.scenes[1].id).audio_asset_id,'dialogue_xiaodu');
  assert.equal(JSON.stringify(await CloudDB.get(env,'projects',project.id)),before);assert.equal(JSON.stringify(await CloudDB.get(env,'assets',legacy.id)),assetBefore);
  assert.equal(seen.speech||0,0);assert.equal(seen.submits||0,0);assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('voice parameter changes and damaged profile metadata cannot silently reuse an old B dialogue',async t=>{
  const cases=[
    ['voice ID',({actor})=>{actor.voice.voiceId='another-fixed-voice';}],
    ['Vivi model and voice switch',({actor})=>{actor.voice.model='doubao-seed-tts-2.0';actor.voice.voiceId='zh_female_vv_uranus_bigtts';actor.voice.speed=1;}],
    ['speed',({actor})=>{actor.voice.speed=1.23;}],
    ['volume',({actor})=>{actor.voice.volume=.8;}],
    ['pitch',({actor})=>{actor.voice.pitch=2;}],
    ['stored model',({asset})=>{asset.model='old-tts-model';}],
    ['self-consistent different output profile',({asset})=>{asset.voice_profile.output_format.sample_rate=48000;asset.voice_fingerprint=profileFingerprint(asset.voice_profile);}],
    ['damaged fingerprint',({asset})=>{asset.voice_fingerprint='sha256:'+'0'.repeat(64);}],
  ];
  for(const [name,change]of cases)await t.test(name,async t=>{
    const {env,project}=await fixture(t),seen=normalProviders(t),actor=await CloudDB.get(env,'actors','xiaodu'),asset=await CloudDB.get(env,'assets','dialogue_xiaodu');
    change({actor,asset});await CloudDB.put(env,'actors',actor);await CloudDB.put(env,'assets',asset);
    const before=JSON.stringify(await CloudDB.get(env,'assets',asset.id));
    await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{}}),e=>e.status===400&&/配音服务/.test(e.message));
    assert.equal(JSON.stringify(await CloudDB.get(env,'assets',asset.id)),before);assert.equal(seen.submits||0,0);assert.equal(seen.speech||0,0);assert.equal((await CloudDB.list(env,'jobs')).length,0);
  });
});

test('invalid B actor voice parameters are rejected before topic or script costs',async t=>{
  const {env,project}=await fixture(t),actor=await CloudDB.get(env,'actors','xiaodu');actor.voice.volume=0;await CloudDB.put(env,'actors',actor);
  let calls=0;stub(t,{chatJSON:async()=>{calls++;},speech:async()=>{calls++;},submitHappyWan:async()=>{calls++;}});
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{generate_topic:true,actor_ids:['xiaodu']}}),e=>e.status===400&&/音量/.test(e.message));
  assert.equal(calls,0);assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('mismatched B dialogue and removed voice reference options fail before generating',async t=>{
  const {env,project}=await fixture(t);const old=await CloudDB.get(env,'assets','dialogue_owner');await CloudDB.put(env,'assets',{...old,text:'并非本场台词'});
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}),e=>/配音服务/.test(e.message));
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track',voice_reference_assets:{owner:'dialogue_xiaodu'}}}),e=>e.status===410);
  assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('B copy is atomic and idempotent, preserves source and reuses exact dialogue references',async t=>{
  const {env,project}=await fixture(t);project.settings={...project.settings,video_engine:'ark'};project.clips=[{id:'old-video',track:'video',asset_id:'old-output',start:0,duration:6}];await CloudDB.put(env,'projects',project);
  const before=JSON.stringify(await CloudDB.get(env,'projects',project.id)),count=(await CloudDB.list(env,'projects')).length,payload={expected_revision:1,request_id:'test-happywan-copy-b-001'};
  const [a,b]=await Promise.all([call(env,`/api/projects/${project.id}/happywan-b`,payload),call(env,`/api/projects/${project.id}/happywan-b`,payload)]);
  assert.equal(a.project.id,b.project.id);assert.notEqual(a.project.id,project.id);assert.equal(a.source_project_id,project.id);assert.equal(a.source_revision,1);
  assert.equal((await CloudDB.list(env,'projects')).length,count+1);assert.equal((await CloudDB.list(env,'jobs')).length,0);assert.equal(JSON.stringify(await CloudDB.get(env,'projects',project.id)),before);
  assert.equal(a.project.revision,1);assert.equal(a.project.settings.video_engine,'happywan');assert.equal(a.project.settings.happywan_mode,'audio_track');assert.equal(a.project.settings.auto_caption,false);assert.equal(a.project.settings.show_title,false);assert.deepEqual(a.project.clips,[]);assert.ok(a.project.scenes.every(s=>s.audio_asset_id));
  await assert.rejects(call(env,`/api/projects/${project.id}/happywan-b`,{...payload,expected_revision:2}),e=>e.status===409);
  await assert.rejects(call(env,`/api/projects/${project.id}/happywan-compare`,payload),e=>e.status===410);
});

test('overlong B references reject before a new task or provider call is created',async t=>{
  const {env,project}=await fixture(t);project.scenes[0].duration=44;await CloudDB.put(env,'projects',project);
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{}}),e=>/2–45/.test(e.message));
  assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('a silent file cannot be marked as a successful HappyWan native audio result',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t,silentBytes);
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}));
  assert.equal(job.status,'failed');assert.match(job.error,/音轨/);assert.equal(seen.submits,1);assert.equal((await CloudDB.get(env,'projects',project.id)).revision,1);assert.ok((await CloudDB.get(env,'jobs',job.id))._media.video.happywan_story.id);
  const settings=await call(env,'/api/settings',null,'GET');assert.notEqual(settings.capabilities.happywan.verified,true);
});

test('observed OSS acceleration transfer retry reuses the paid task without resubmitting generation',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);const previous=globalThis.fetch;let downloads=0;globalThis.fetch=async(url,init)=>{downloads++;assert.equal(url,resultURL);assert.equal(init.redirect,'manual');assert.equal(init.headers,undefined);return downloads===1?new Response('temporary',{status:503}):new Response(nativeBytes);};t.after(()=>{globalThis.fetch=previous;});
  let job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}));assert.equal(job.status,'failed');assert.match(job.error,/下载失败/);
  job=await call(env,`/api/jobs/${job.id}/retry`,{});const stored=await CloudDB.get(env,'jobs',job.id);stored._media.video.happywan_story.polled_at=0;await CloudDB.put(env,'jobs',stored);job=await drive(env,job);
  assert.equal(job.status,'completed',job.error);assert.equal(seen.submits,1);assert.equal(downloads,2);
});

test('blocked media diagnostics expose only protocol and hostname, retaining the paid task for transfer retry',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);let allowedResult=false,downloads=0;
  const blocked='https://private-user:private-password@new-happywan-result.example/private-path/video.mp4?token=sensitive-token&X-Amz-Signature=sensitive-signature#private-fragment';
  stub(t,{pollHappyWan:async(config,id)=>{seen.polls=(seen.polls||0)+1;assert.equal(id,'provider-task');return{id,status:'succeeded',url:allowedResult?resultURL:blocked,model:config.model};}});
  const previous=globalThis.fetch;globalThis.fetch=async(url,init)=>{downloads++;assert.equal(url,resultURL);assert.equal(init.headers,undefined);return new Response(nativeBytes);};t.after(()=>{globalThis.fetch=previous;});
  let job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}));
  assert.equal(job.status,'failed');assert.equal(job.diagnostics.provider_code,'unsupported_media_origin');assert.equal(job.diagnostics.media_origin,'https://new-happywan-result.example');assert.match(job.error,/https:\/\/new-happywan-result\.example/);
  for(const secret of ['private-user','private-password','private-path','sensitive-token','sensitive-signature','private-fragment','X-Amz-Signature'])assert.equal(JSON.stringify(job).includes(secret),false,secret);
  assert.equal(downloads,0);assert.equal(seen.submits,1);assert.equal((await CloudDB.get(env,'jobs',job.id))._media.video.happywan_story.id,'provider-task');
  allowedResult=true;job=await call(env,`/api/jobs/${job.id}/retry`,{});const raw=await CloudDB.get(env,'jobs',job.id);raw._media.video.happywan_story.polled_at=0;await CloudDB.put(env,'jobs',raw);job=await drive(env,job);
  assert.equal(job.status,'completed',job.error);assert.equal(seen.submits,1);assert.equal(downloads,1);
});

test('uncertain submission stops automatic and manual replay rather than charging twice',async t=>{
  const {env,project}=await fixture(t);let submits=0;stub(t,{submitHappyWan:async()=>{submits++;throw Object.assign(new Error('network timeout'),{status:502,provider_code:'request_timeout'});}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}));assert.equal(job.status,'failed');assert.equal(job.diagnostics.uncertain_external_request,true);
  await assert.rejects(call(env,`/api/jobs/${job.id}/retry`,{}),e=>e.status===409);assert.equal(submits,1);
});

test('cancel during submit persists the paid task receipt without assembling over the original',async t=>{
  const {env,project}=await fixture(t);let activeId;stub(t,{submitHappyWan:async()=>{await call(env,`/api/jobs/${activeId}/cancel`,{});return{id:'cancelled-during-submit',status:'pending'};}});
  const job=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}});activeId=job.id;const ready=await readyForVideo(env,job);const cancelled=await advance(env,ready);assert.equal(cancelled.status,'cancelled');assert.equal((await CloudDB.get(env,'jobs',job.id))._media.video.happywan_story.id,'cancelled-during-submit');
});

test('cancellation while loading references prevents the subsequent paid submit',async t=>{
  const {env,project}=await fixture(t);let submits=0;stub(t,{submitHappyWan:async()=>{submits++;return{id:'must-not-submit'};}});
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}});job=await readyForVideo(env,job);const originalGet=env.BUCKET.get.bind(env.BUCKET);let cancelled=false;
  env.BUCKET.get=async(...args)=>{if(!cancelled){cancelled=true;await call(env,`/api/jobs/${job.id}/cancel`,{});}return originalGet(...args);};
  const result=await advance(env,job);assert.equal(result.status,'cancelled');assert.equal(submits,0);
});

test('short dialogue is padded locally before a whole film is sent, without double synthesis',async t=>{
  const {env,project}=await fixture(t,{tracks:false});await call(env,'/api/settings',{tts:{api_key:'tts-test-key'}},'PATCH');
  const seen=normalProviders(t);downloader(t);
  let calls=0;
  // normalProviders already restores the speech method after this test.
  CloudProviders.speech=async(config,{actor})=>{calls++;return{bytes:referenceWav(1),mime:'audio/wav',duration:1,voice_id:actor.voice.voiceId,model:config.model};};
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}));
  assert.equal(job.status,'completed',job.error);assert.equal(calls,2);assert.equal(seen.submits,1);
  const slots=seen.input.media.filter(m=>m.type==='reference_audio'&&m.duration===2.08);
  assert.equal(slots.length,2);
  for(const slot of slots)assert.equal(Buffer.from(slot.url.split(',')[1],'base64').length,44+48000*2.08);
});
test('damaged short dialogue stays saved, yet cannot trigger new charges on retry or fork',async t=>{
  const {env,project}=await fixture(t,{tracks:false});await call(env,'/api/settings',{tts:{api_key:'tts-test-key'}},'PATCH');
  let calls=0;stub(t,{speech:async()=>{calls++;return{bytes:referenceWav(1).slice(0,-4),mime:'audio/wav',duration:1,voice_id:'test-voice'};},submitHappyWan:async()=>assert.fail('must not generate video')});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}));
  assert.equal(job.status,'failed');assert.match(job.error,/无法安全补停顿/);assert.equal(calls,1);
  const receipt=Object.values((await CloudDB.get(env,'jobs',job.id))._media.voice).find(receipt=>receipt.invalid_happywan_reference);
  assert.equal(receipt.invalid_happywan_reference,true);assert.ok(await CloudDB.get(env,'assets',receipt.asset_id));
  await assert.rejects(call(env,'/api/jobs/'+job.id+'/retry',{}),e=>e.status===409);await assert.rejects(call(env,'/api/jobs/'+job.id+'/fork',{}),e=>e.status===409);assert.equal(calls,1);
});

test('local provider validation remains retryable, while expired tasks never create a second generation',async t=>{
  const {env,project}=await fixture(t);let submits=0;
  stub(t,{submitHappyWan:async()=>{submits++;throw Object.assign(new Error('本地引用数量校验失败'),{status:400});}});
  let job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}));
  assert.equal(job.status,'failed');assert.notEqual(job.diagnostics.uncertain_external_request,true);
  job=await call(env,`/api/jobs/${job.id}/retry`,{});assert.equal(job.status,'queued');
  const raw=await CloudDB.get(env,'jobs',job.id);raw.status='failed';raw._media.video.happywan_story={id:'expired-paid-task',status:'expired'};await CloudDB.put(env,'jobs',raw);
  await assert.rejects(call(env,`/api/jobs/${job.id}/retry`,{}),e=>e.status===409&&/期限/.test(e.message));assert.equal(submits,1);assert.equal((await CloudDB.get(env,'jobs',job.id))._media.video.happywan_story.id,'expired-paid-task');
});

test('changed HappyWan configuration pauses the original receipt instead of sending its ID elsewhere',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);let job=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}});job=await readyForVideo(env,job);job=await advance(env,job);
  assert.equal(job.status,'running');assert.equal(seen.submits,1);await call(env,'/api/settings',{happywan:{model:'happywan'}},'PATCH');job=await advance(env,job);
  assert.equal(job.status,'failed');assert.match(job.error,/配置.*变化/);assert.equal(seen.polls||0,0);assert.equal(seen.submits,1);
});

test('HappyWan caption rebuild preserves paid video edits and keeps timing estimates explicitly disabled',async t=>{
  const {env,project}=await fixture(t);normalProviders(t);downloader(t);
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'}}));assert.equal(job.status,'completed');
  const output=await CloudDB.get(env,'projects',project.id),retained=output.clips.filter(c=>c.track!=='text');retained[0].volume=.6;output.clips=[...retained,...output.clips.filter(c=>c.track==='text')];await CloudDB.put(env,'projects',output);
  const rebuilt=await call(env,`/api/projects/${project.id}/captions/rebuild`,{expected_revision:output.revision});assert.deepEqual(rebuilt.clips.filter(c=>c.track!=='text'),retained);assert.ok(rebuilt.clips.filter(c=>c.track==='text').every(c=>c.enabled===false));assert.equal(rebuilt.settings.auto_caption,false);
});

test('new projects default to B while historical projects and settings are not migrated',async t=>{
  const {env}=await fixture(t);const before=await CloudDB.get(env,'projects','project_demo');
  const project=await call(env,'/api/projects',{name:'新版创作'});
  assert.equal(project.format,'情景剧');assert.equal(project.settings.video_engine,'happywan');assert.equal(project.settings.happywan_mode,'audio_track');assert.equal(project.settings.auto_caption,false);assert.equal(project.settings.show_title,false);assert.equal(project.settings.effects_style,'auto');
  assert.deepEqual(await CloudDB.get(env,'projects','project_demo'),before);
  await assert.rejects(call(env,'/api/projects',{name:'旧入口',settings:{video_engine:'ark'}}),e=>e.status===410);
  await assert.rejects(call(env,`/api/projects/${project.id}`,{expected_revision:1,settings:{...project.settings,show_title:'false'}},'PATCH'),e=>e.status===400);
});

test('retired modes cannot start new paid jobs and history requires an explicit B copy',async t=>{
  const {env,project}=await fixture(t);let calls=0;stub(t,Object.fromEntries(['submitHappyWan','submitVideo','speech','chatJSON'].map(key=>[key,async()=>{calls++;throw new Error('must not charge');}])));
  for(const options of [{video_engine:'ark'},{video_engine:'happywan',happywan_mode:'voice_reference'},{voice_reference_assets:{owner:'dialogue_owner'}}])await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'video',options}),e=>e.status===410);
  await assert.rejects(call(env,'/api/jobs',{project_id:'project_demo',kind:'pipeline',options:{}}),e=>e.status===409&&/另存/.test(e.message));
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'script',options:{mode:'local'}}),e=>e.status===410);
  assert.equal(calls,0);assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('B job request IDs are idempotent across concurrent and completed retries',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t);
  const payload={project_id:project.id,expected_revision:project.revision,request_id:'test-b-paid-request-001',kind:'pipeline',options:{render:false}};
  const [a,b]=await Promise.all([call(env,'/api/jobs',payload),call(env,'/api/jobs',payload)]);
  assert.equal(a.id,b.id);assert.equal(a.options.video_engine,'happywan');assert.equal(a.options.happywan_mode,'audio_track');assert.equal(a.options.video,true);assert.equal(a.options.voice,true);assert.equal(a.options.render,false);assert.equal((await CloudDB.list(env,'jobs')).length,1);
  const done=await drive(env,a);assert.equal(done.status,'completed',done.error);assert.equal(seen.submits,1);
  const replay=await call(env,'/api/jobs',payload);assert.equal(replay.id,done.id);assert.equal(replay.status,'completed');assert.equal(seen.submits,1);
  await assert.rejects(call(env,'/api/jobs',{...payload,options:{render:true}}),e=>e.status===409);
});

test('different concurrent B requests atomically create only one active job',async t=>{
  const {env,project}=await fixture(t);
  const requests=await Promise.allSettled(['test-distinct-b-request-001','test-distinct-b-request-002'].map(request_id=>call(env,'/api/jobs',{project_id:project.id,expected_revision:1,request_id,kind:'video',options:{render:false}})));
  assert.equal(requests.filter(r=>r.status==='fulfilled').length,1);assert.equal(requests.filter(r=>r.status==='rejected'&&r.reason.status===409).length,1);assert.equal((await CloudDB.list(env,'jobs')).length,1);
});

test('script-only defaults to AI and never schedules voice or video generation',async t=>{
  const {env,project}=await fixture(t,{configured:false});await call(env,'/api/settings',{llm:{model:'test-text',api_key:'test-text-key'}},'PATCH');let textCalls=0;
  stub(t,{chatJSON:async()=>{textCalls++;return{data:{title:'退款核对',hook:'',body:'店主：请帮我核对这笔退款和订单的记录。',cta:'',source_ids:[]},model:'test-text'};},speech:async()=>{throw new Error('must not synthesize');},submitHappyWan:async()=>{throw new Error('must not generate video');}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,expected_revision:1,request_id:'test-script-only-b-001',kind:'script'}));
  assert.equal(job.status,'completed',job.error);assert.equal(textCalls,1);assert.deepEqual(job.steps.map(step=>step.kind),['script','storyboard']);assert.equal(job.result.awaiting_browser_render,false);
});

function referenceWav(seconds=2.5){const bytes=new Uint8Array(44+seconds*24000*2),view=new DataView(bytes.buffer);for(const [offset,value] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])bytes.set(new TextEncoder().encode(value),offset);view.setUint32(4,bytes.length-8,true);view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,24000,true);view.setUint32(28,48000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);view.setUint32(40,bytes.length-44,true);return bytes;}

test('new TTS stores the actual HTTP voice profile and changing pitch creates a new reference',async t=>{
  const {env,project}=await fixture(t,{tracks:false});await call(env,'/api/settings',{tts:{api_key:'test-voice-profile-key'}},'PATCH');
  const previous=globalThis.fetch,requests=[],audio=Buffer.from(referenceWav()).toString('base64');
  globalThis.fetch=async(url,init)=>{
    assert.match(url,/^https:\/\/voice\.cn-beijing\.volces\.com\/api\/v3\/text-to-speech\//);requests.push({url,body:JSON.parse(init.body)});
    return new Response(JSON.stringify({event:'audio',audio})+'\n'+JSON.stringify({event:'final',reason:'TTS_STREAM_FINAL_REASON_CLOSED',duration:2.5})+'\n',{headers:{'content-type':'application/x-ndjson'}});
  };t.after(()=>{globalThis.fetch=previous;});
  stub(t,{submitHappyWan:async()=>{throw new Error('voice preparation must not generate a video');}});
  const options={scene_id:project.scenes[1].id},first=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'voice',options}));assert.equal(first.status,'completed',first.error);assert.equal(requests.length,1);
  const asset=await CloudDB.get(env,'assets',first.result.assets.find(asset=>asset.scene_id===options.scene_id).id),request=requests[0],profile=asset.voice_profile;
  assert.equal(profile.voice_id,'multi_female_zhixingnv_v3_uranus_bigtts');assert.equal(request.url,profile.service_url+'/api/v3/text-to-speech/'+encodeURIComponent(profile.voice_id)+'/streaming');
  assert.deepEqual(request.body,{text:project.scenes[1].text,model_id:profile.model,language_code:profile.language_code,output_format:profile.output_format,voice_settings:profile.voice_settings,enable_subtitle:profile.enable_subtitle});
  assert.deepEqual(profile.voice_settings,{speed:.97,volume:1.04,pitch:-1});assert.equal(asset.voice_fingerprint,profileFingerprint(profile));assert.equal(JSON.stringify(profile).includes('test-voice-profile-key'),false);
  const original=JSON.stringify(asset),actor=await CloudDB.get(env,'actors','xiaodu');actor.voice.label='仅修改显示名称';actor.voice.revision++;await CloudDB.put(env,'actors',actor);
  const reused=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'voice',options}));assert.equal(reused.status,'completed',reused.error);assert.equal(requests.length,1);assert.equal((await CloudDB.get(env,'jobs',reused.id))._media.voice[options.scene_id].reused,true);
  actor.voice.pitch=1;await CloudDB.put(env,'actors',actor);
  const changed=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'voice',options}));assert.equal(changed.status,'completed',changed.error);assert.equal(requests.length,2);assert.equal(requests[1].body.voice_settings.pitch,1);
  const next=await CloudDB.get(env,'assets',changed.result.assets.find(asset=>asset.scene_id===options.scene_id).id);assert.notEqual(next.voice_fingerprint,asset.voice_fingerprint);assert.equal(JSON.stringify(await CloudDB.get(env,'assets',asset.id)),original);
});

test('B submission uses edited actor and dialogue while removing only recognized automatic prompt leftovers',async t=>{
  const {env,project}=await fixture(t);await call(env,'/api/settings',{tts:{api_key:'test-tts-key'}},'PATCH');const seen=normalProviders(t);downloader(t);const spoken=[];
  stub(t,{speech:async(config,{actor,text})=>{spoken.push({actor_id:actor.id,text});return{bytes:referenceWav(),mime:'audio/wav',voice_id:actor.voice.voiceId,model:config.model};}});
  project.script.body='店主：这句旧对白不可出现在新片里。\n店主：原来第二句也写错了。';await CloudDB.put(env,'projects',project);
  const boarded=await call(env,'/api/jobs',{project_id:project.id,kind:'storyboard',options:{actor_ids:['owner'],duration:12}});assert.equal(boarded.status,'completed',boarded.error);
  const current=await CloudDB.get(env,'projects',project.id),owner=await CloudDB.get(env,'actors','owner');
  assert.ok(current.scenes.every(scene=>!scene.prompt.includes('台词：')&&!scene.prompt.includes(owner.look)));
  const oldText=current.scenes[1].text,scenes=structuredClone(current.scenes),oldPerformance='旧角色用沙哑的成年男低音说话';
  // Reproduce a project generated before visual-only storyboard prompts existed.
  scenes[1].prompt=`竖屏 9:16，中近景；${owner.look}，保持角色外观。${oldPerformance}；场景：柜台旁。右手将凭据放到桌上。台词：${oldText}；导演动作：抬起账单给镜头看。`;
  scenes[1].actor_id='xiaodu';scenes[1].text='请逐笔核对这份退款凭据。';scenes[1].caption=scenes[1].text;
  const handwritten='镜头沿柜台缓慢横移，保留店内自然光；导演动作：左手打开资料夹。';
  scenes[2].actor_id='xiaodu';scenes[2].text='核对完成后保留原始记录。';scenes[2].caption=scenes[2].text;scenes[2].prompt=handwritten+'右上角添加「AI情景演绎」。蓝色 Logo 小署名与自然留白收尾。';
  await call(env,`/api/projects/${project.id}`,{expected_revision:current.revision,scenes},'PATCH');
  const done=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{render:false}}));assert.equal(done.status,'completed',done.error);
  const prompt=seen.input.prompt;assert.equal(prompt.includes(oldText),false);assert.equal(prompt.includes(oldPerformance),false);assert.equal(prompt.includes(owner.look),false);assert.equal(prompt.includes('镜头 01 · 店主'),false);
  assert.ok(prompt.includes('右手将凭据放到桌上'));assert.ok(prompt.includes('导演动作：抬起账单给镜头看'));assert.ok(prompt.includes(handwritten));
  assert.doesNotMatch(prompt,/AI情景演绎|小署名与自然留白/);assert.match(prompt,/四个角保持干净/);
  assert.match(prompt,/说话人为@图1中的小都/);assert.deepEqual(spoken,scenes.filter(scene=>!scene.brand_role).map(scene=>({actor_id:'xiaodu',text:scene.text})));
  assert.equal(seen.input.media.filter(item=>item.type==='reference_image').length,1);assert.equal(seen.input.media.filter(item=>item.type==='reference_audio').length,4);
});

test('a paid B receipt can still finish when historical references have no voice profile',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t);
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{render:false}});job=await readyForVideo(env,job);job=await advance(env,job);assert.equal(seen.submits,1);
  for(const id of ['dialogue_owner','dialogue_xiaodu']){const asset=await CloudDB.get(env,'assets',id);delete asset.voice_profile;delete asset.voice_fingerprint;await CloudDB.put(env,'assets',asset);}
  const actor=await CloudDB.get(env,'actors','xiaodu');actor.voice.volume=0;await CloudDB.put(env,'actors',actor);
  const done=await drive(env,job);assert.equal(done.status,'completed',done.error);assert.equal(seen.submits,1);assert.equal(seen.polls,1);assert.equal(seen.speech||0,0);
});

test('one B request advances topic, script, dialogue, TTS and video then waits for browser export',async t=>{
  const {env,project}=await fixture(t);await call(env,'/api/settings',{llm:{model:'test-text',api_key:'test-text-key'},tts:{api_key:'test-tts-key'}},'PATCH');const seen=normalProviders(t);downloader(t);let textCalls=0,speechCalls=0;
  stub(t,{chatJSON:async(config,system,payload)=>{textCalls++;if(payload.task.includes('选题'))assert.equal(payload.count,6);else{assert.equal(payload.topic.conflict,variedTopics()[0].conflict.normalize('NFKC'));assert.equal(payload.topic.story_structure,'discovery');}return{data:payload.task.includes('选题')?{topics:variedTopics()}:{title:'核对同一笔退款记录',hook:'',body:'店主：这笔退款和原来的订单应该怎样核对？\n小都：请把退款凭据和结算单放在一起逐项确认。',cta:'',source_ids:[]},model:config.model};},speech:async(config,{actor})=>{speechCalls++;return{bytes:referenceWav(),mime:'audio/wav',voice_id:actor.voice.voiceId,model:config.model};}});
  const initial=await call(env,'/api/jobs',{project_id:project.id,expected_revision:1,request_id:'test-one-click-b-001',kind:'pipeline',options:{generate_topic:true,actor_ids:['owner','xiaodu'],duration:30}});
  assert.deepEqual(initial.steps.map(step=>step.kind),['topics','script','storyboard','voice','video','assemble']);assert.equal(initial.options.render,true);
  const job=await drive(env,initial);assert.equal(job.status,'completed',job.error);assert.equal(textCalls,2);assert.equal(speechCalls,2);assert.equal(seen.submits,1);assert.equal(job.result.awaiting_browser_render,true);assert.equal(job.phase,'awaiting_browser_render');
  const output=await CloudDB.get(env,'projects',project.id);assert.equal(output.name,'核对同一笔退款记录');assert.equal(output.clips.filter(c=>c.track==='video').length,1);assert.equal(output.clips.filter(c=>c.track==='audio').length,0);assert.equal(output.settings.happywan_mode,'audio_track');assert.ok(output.settings.effects_plan);
});

test('legacy paid A tasks remain queryable while fresh A submission is stopped',async t=>{
  const {env,project}=await fixture(t),seen=normalProviders(t);downloader(t);
  const configTag=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(endpoint+'|happywan-prime|happywan-test-secret')))));
  const legacy=await CloudDB.put(env,'jobs',{id:'legacy_paid_a',project_id:project.id,project_revision:1,kind:'video',options:{video_engine:'happywan',happywan_mode:'voice_reference',render:false},status:'queued',step_index:0,steps:[{kind:'video',status:'pending'},{kind:'assemble',status:'pending'}],_draft:structuredClone(project),_media:{voice:{},video:{happywan_story:{id:'provider-task',config_tag:configTag,status:'pending',model:'happywan-prime',requested_duration:7,references:[]}}}});
  const done=await drive(env,legacy);assert.equal(done.status,'completed',done.error);assert.equal(seen.polls,1);assert.equal(seen.submits||0,0);
  const current=await CloudDB.get(env,'projects',project.id),noReceipt=await CloudDB.put(env,'jobs',{...legacy,id:'legacy_unsubmitted_a',project_revision:current.revision,_draft:structuredClone(current),_media:{voice:{},video:{}}});
  const blocked=await drive(env,noReceipt);assert.equal(blocked.status,'failed');assert.match(blocked.error,/旧生产路线已停用/);assert.equal(seen.submits||0,0);
});

test('effect settings are validated and untrusted client plans are replaced by server scene rules',async t=>{
  const {env,project}=await fixture(t);const scenes=structuredClone(project.scenes);scenes[0].prompt='店主找到退款记录，伸手遮挡镜头转到下一个场景。';
  const saved=await call(env,`/api/projects/${project.id}`,{expected_revision:1,scenes,settings:{...project.settings,effects_style:'story',effects_brief:'使用遮挡转场',effects_plan:{version:1,scenes:[{scene_id:'attacker',effects:[{kind:'untrusted',text:'must-not-store'}]}]}}},'PATCH');
  assert.equal(saved.settings.effects_plan.style,'story');assert.equal(saved.settings.effects_plan.timing,'script_estimate');assert.equal(saved.settings.effects_plan.scenes[0].scene_id,scenes[0].id);assert.equal(JSON.stringify(saved.settings.effects_plan).includes('must-not-store'),false);assert.ok(saved.settings.effects_plan.scenes[0].effects.some(effect=>effect.kind==='occlusion'));
  const off=await call(env,`/api/projects/${project.id}`,{expected_revision:saved.revision,settings:{...saved.settings,effects_style:'off'}},'PATCH');assert.ok(off.settings.effects_plan.scenes.every(scene=>scene.effects.length===0));
  await assert.rejects(call(env,`/api/projects/${project.id}`,{expected_revision:off.revision,settings:{...off.settings,effects_style:'unknown'}},'PATCH'),e=>e.status===400);
  await assert.rejects(call(env,`/api/projects/${project.id}`,{expected_revision:off.revision,settings:{...off.settings,effects_brief:'长'.repeat(1001)}},'PATCH'),e=>e.status===400);
});
