import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudWorkflow} from '../worker/workflow.js';

async function api(env,path,data,method=data===undefined?'GET':'POST'){
  return (await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})}),env,{})).json();
}
function wave(seconds){
  const samples=Math.round(seconds*8000),bytes=new Uint8Array(44+samples*2),view=new DataView(bytes.buffer),write=(offset,text)=>bytes.set(new TextEncoder().encode(text),offset);
  write(0,'RIFF');view.setUint32(4,bytes.length-8,true);write(8,'WAVE');write(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,8000,true);view.setUint32(28,16000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,samples*2,true);return bytes;
}
function stub(t,name,fn){const before=CloudProviders[name];CloudProviders[name]=fn;t.after(()=>{CloudProviders[name]=before;});}
async function drive(env,job){for(let i=0;i<24&&['queued','running'].includes(job.status);i++)job=await api(env,`/api/jobs/${job.id}/advance`,{});return job;}
async function approve(env,project){for(const stage of ['script','storyboard'])project=await api(env,`/api/projects/${project.id}/workflow`,{expected_revision:project.revision,stage,action:'approve'});return project;}
async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'editorial-production-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);
  await api(env,'/api/settings',{tts:{api_key:'test-only'},happywan:{api_key:'test-only',model:'happywan-prime',base_url:'https://test-workspace.cn-beijing.maas.aliyuncs.com',poll_interval:1}},'PATCH');
  const scenes=['owner','xiaodu'].map((actor_id,index)=>({id:'dialogue_'+index,actor_id,title:index?'翻看签单':'递来签单',text:index?'没有。':'你签的？',duration:3,asset_id:'portrait_'+actor_id,visible_actor_ids:['owner','xiaodu'],direction:{line:index+1,actor_id,visible_actor_ids:['owner','xiaodu'],setting:'小店柜台',action:index?'把签单翻到背面':'将签单递向对方',camera:'稳定双人中景',blocking:'店主左侧，小都右侧，隔柜台相对',interaction:'递单者看对方反应，听者低头看单据',shot_size:'双人中景'},prompt:'小店柜台前双人同框，店主左小都右。'}));
  const beats=[{line:1,role:'hook',action:'递出签单',change:'提出签字疑问',because:''},{line:2,role:'turn',action:'翻到签单背面',change:'签字的人另有其人',because:'上一句误认签名'}];
  let project=await api(env,'/api/projects',{name:'签单背面',format:'情景剧',script:{body:scenes.map(scene=>scene.actor_id+'：'+scene.text).join('\n'),mode:'manual',source_ids:[],story_design:{hook:'谁签了这张单？',setup:'签单有正反面',turn:'不是眼前人签的',payoff:'翻开背面',beats}},scenes});
  for(const scene of scenes){const actor=await CloudDB.get(env,'actors',scene.actor_id),asset=await CloudDB.get(env,'assets',actor.portrait_asset_id),key='uploads/test/'+actor.id+'.png';await env.BUCKET.put(key,new Uint8Array([137,80,78,71]));await CloudDB.put(env,'assets',{...asset,url:'/media/'+key,mime:'image/png'});}
  project=await approve(env,project);return {env,project};
}

test('legacy dialogue keeps its trailing hold and exact cached voice profile',async t=>{
  const {env}=await fixture(t);let project=(await CloudDB.list(env,'projects')).find(p=>p.name==='签单背面'),calls=[];
  delete project.settings.delivery_style;
  await CloudDB.put(env,'projects',project);
  stub(t,'speech',async(config,input)=>{calls.push(input);assert.ok(input.silence_duration>=300&&input.silence_duration<=2300);const profile=CloudProviders.speechProfile(config,input.actor,env,input);return {bytes:wave(.8+input.silence_duration/1000),mime:'audio/wav',voice_id:profile.voice_id,model:profile.model};});
  let job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'voice'}));assert.equal(job.status,'completed',job.error);assert.equal(calls.length,2);assert.deepEqual(calls.map(call=>call.text),['你签的？','没有。']);
  project=await api(env,`/api/projects/${project.id}`);const first=await CloudDB.get(env,'assets',project.scenes[0].audio_asset_id);assert.ok(first.duration>=2);assert.equal(first.metadata_status,'audio_frames');assert.equal(first.voice_profile.silence_duration,calls[0].silence_duration);
  const originalAssets=project.scenes.map(scene=>scene.audio_asset_id);
  job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'voice'}));assert.equal(job.status,'completed',job.error);assert.equal(calls.length,2,'identical audio is not charged again');project=await api(env,`/api/projects/${project.id}`);assert.deepEqual(project.scenes.map(scene=>scene.audio_asset_id),originalAssets);
});

test('lively dialogue requests a short beat, pads only a measured short file and reuses it',async t=>{
  const {env,project}=await fixture(t);let calls=0;
  stub(t,'speech',async(config,input)=>{
    calls++;
    assert.ok(input.silence_duration>0&&input.silence_duration<200);
    const profile=CloudProviders.speechProfile(config,input.actor,env,input);
    return {bytes:wave(.8),mime:'audio/wav',voice_id:profile.voice_id,model:profile.model};
  });
  for(let i=0;i<2;i++){
    const job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'voice'}));
    assert.equal(job.status,'completed',job.error);
    const saved=await api(env,'/api/projects/'+project.id);
    for(const s of saved.scenes){
      assert.ok(s.audio_duration>=2&&s.audio_duration<=2.1);
      assert.ok(Math.abs(s.duration-s.audio_duration-.08)<.002);
    }
  }
  assert.equal(calls,2);
});

test('short response overrides the inaccurate provider duration, then reuses the measured file',async t=>{
  const {env,project}=await fixture(t);let calls=0;
  stub(t,'speech',async(config,input)=>{calls++;assert.ok(input.silence_duration>0);const profile=CloudProviders.speechProfile(config,input.actor,env,input);return {bytes:wave(.8),duration:3,mime:'audio/wav',voice_id:profile.voice_id,model:profile.model};});
  const job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'voice'}));
  assert.equal(job.status,'completed',job.error);assert.equal(calls,2);
  const assets=(await CloudDB.list(env,'assets')).filter(asset=>asset.id.startsWith(job.id+'_voice_'));
  assert.equal(assets.length,2);
  for(const asset of assets){
    assert.equal(asset.duration,2.08);assert.equal(asset.original_duration,.8);assert.equal(asset.padding_ms,1280);
    const stored=await env.BUCKET.get(asset.storage_key);
    assert.equal(CloudJobs.audioDuration(new Uint8Array(await stored.arrayBuffer()),asset.mime),asset.duration);
  }
  const replay=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'voice'}));
  assert.equal(replay.status,'completed',replay.error);assert.equal(calls,2);
});

// Simulate a pre-fix checkpoint after the paid response was saved but before
// the remaining dialogue or video could be submitted.
async function paused(t){
  const {env,project}=await fixture(t),spoken=[],submitted=[];
  stub(t,'speech',async(config,input)=>{
    spoken.push(input.text);
    const profile=CloudProviders.speechProfile(config,input.actor,env,input);
    return {bytes:wave(2.7),mime:'audio/wav',voice_id:profile.voice_id,model:profile.model,request_id:'original-'+spoken.length};
  });
  stub(t,'submitHappyWan',async(config,input)=>{submitted.push(input);return {id:'first-shot',status:'pending',model:config.model};});
  let job=await api(env,'/api/jobs',{project_id:project.id,kind:'video',options:{scene_ids:project.scenes.map(s=>s.id)}});
  await api(env,'/api/jobs/'+job.id+'/advance',{});
  job=await CloudDB.get(env,'jobs',job.id);
  const s=job._draft.scenes[0],r=job._media.voice[s.id],a=await CloudDB.get(env,'assets',r.asset_id);
  const bytes=wave(.8);
  await env.BUCKET.put(a.storage_key,bytes,{httpMetadata:{contentType:a.mime}});
  const original=await CloudDB.put(env,'assets',{...a,size:bytes.length,duration:.8});
  Object.assign(s,{audio_duration:.8,duration:1.04});
  Object.assign(r,{invalid_happywan_reference:true,duration:.8});
  Object.assign(job,{_assets:[original],status:'failed',phase:'voice',error:'此段配音不足 HappyWan 要求的 2 秒'});
  job.steps[0].status='failed';job.steps[0].message=job.error;
  job=await CloudDB.put(env,'jobs',job);
  assert.equal(CloudJobs.publicJob(job).voice_padding,'pending');
  return {job,env,spoken,submitted,original,project};
}
for(const mode of ['offline','retry','fork'])test('resume legacy short audio before shot preflight via '+mode,async t=>{
  const {env,job,project,spoken,submitted,original}=await paused(t);
  const path='/api/jobs/'+job.id;
  if(mode==='offline'){
    const saved=await CloudJobs.repairPausedVoice(env,job.id);
    assert.equal(saved.status,'failed');assert.equal(saved.voice_padding,'ready');
    assert.deepEqual(await CloudJobs.repairPausedVoice(env,job.id),saved);
    assert.equal((await api(env,path+'/advance',{})).status,'failed');
    assert.equal((await CloudDB.get(env,'projects',project.id)).revision,project.revision);
  }
  const resumed=await api(env,path+(mode==='fork'?'/fork':'/retry'),{});
  assert.equal(resumed.status,'queued');assert.equal(resumed.voice_padding,undefined);
  assert.equal(spoken.length,1);assert.equal(submitted.length,0);
  const current=await CloudDB.get(env,'jobs',resumed.id),first=current._draft.scenes[0],r=current._media.voice[first.id];
  assert.equal(r.invalid_happywan_reference,undefined);assert.equal(r.request_id,'original-1');
  assert.equal(first.audio_duration,2.08);assert.ok(first.duration>=first.audio_duration);
  assert.equal(r.asset_id,first.audio_asset_id);assert.equal(current._assets[0].id,r.asset_id);
  const padded=await CloudDB.get(env,'assets',r.asset_id);
  assert.equal(padded.voice_fingerprint,original.voice_fingerprint);assert.equal(padded.padded_from,original.id);
  assert.notEqual(padded.storage_key,original.storage_key);assert.equal((await env.BUCKET.get(original.storage_key)).size,original.size);
  if(mode==='fork'){
    assert.notEqual(job.id,current.id);
    assert.deepEqual((await CloudDB.get(env,'jobs',job.id))._media,job._media);
    assert.equal((await api(env,path+'/fork',{})).id,current.id);
    return;
  }
  let next=await api(env,path+'/advance',{});
  assert.equal(next.status,'running',next.error);
  assert.deepEqual(spoken,['你签的？','没有。']);
  next=await api(env,path+'/advance',{});
  assert.equal(next.status,'running',next.error);assert.equal(submitted.length,1);
  const track=submitted[0].media.find(m=>m.type==='reference_audio');
  assert.equal(track.duration,2.08);assert.equal(Buffer.from(track.url.split(',')[1],'base64').length,44+2.08*16000);
});
test('paused audio repair does not overwrite a newer script or resubmit an uncertain request',async t=>{
  const {env,job,project,spoken}=await paused(t);
  await CloudDB.put(env,'jobs',{...job,_external_inflight:{kind:'voice'}});
  await assert.rejects(CloudJobs.repairPausedVoice(env,job.id),e=>e.status===409);
  await CloudDB.put(env,'jobs',job);
  await CloudDB.put(env,'projects',{...project,revision:project.revision+1});
  await assert.rejects(CloudJobs.repairPausedVoice(env,job.id),e=>e.status===409);
  assert.equal(spoken.length,1);
});

test('live causal beats reach video prompts and only the affected shot becomes stale',async t=>{
  const {env}=await fixture(t);let project=(await CloudDB.list(env,'projects')).find(p=>p.name==='签单背面'),submits=[];
  stub(t,'speech',async(config,input)=>{const profile=CloudProviders.speechProfile(config,input.actor,env,input);return {bytes:wave(3),mime:'audio/wav',voice_id:profile.voice_id,model:profile.model};});
  stub(t,'submitHappyWan',async(config,input)=>{submits.push(input);return {id:'test-video-'+submits.length,status:'pending',model:config.model};});
  const url='https://dashscope-a717.oss-accelerate.aliyuncs.com/editorial.mp4',bytes=await readFile(new URL('./fixtures/native-audio.mp4',import.meta.url));stub(t,'pollHappyWan',async(config,id)=>({id,status:'succeeded',url,model:config.model}));
  const before=globalThis.fetch;globalThis.fetch=async input=>{assert.equal(String(input),url);return new Response(bytes,{headers:{'content-type':'video/mp4','content-length':String(bytes.length)}});};t.after(()=>{globalThis.fetch=before;});
  let job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'video',options:{scene_ids:project.scenes.map(scene=>scene.id)}}));assert.equal(job.status,'completed',job.error);assert.equal(submits.length,2);assert.match(submits[0].prompt,/可见行动：递出签单/);assert.match(submits[1].prompt,/承接原因：上一句误认签名/);assert.match(submits[1].prompt,/句尾静默时/);assert.equal(submits[0].media.filter(m=>m.type==='reference_image').length,2);
  project=await api(env,`/api/projects/${project.id}`);const preserved=structuredClone(project.scenes[1]),script=structuredClone(project.script);script.story_design.beats[0].action='把签单放在两人中间';
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,script},'PATCH');assert.equal(project.scenes[0].media_stale,true);assert.deepEqual(project.scenes[1],preserved);assert.equal(project.workflow.stages.script.status,'stale');
  project=await approve(env,project);job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'video',options:{scene_ids:[project.scenes[0].id]}}));assert.equal(job.status,'completed',job.error);assert.match(submits.at(-1).prompt,/可见行动：把签单放在两人中间/);assert.doesNotMatch(submits.at(-1).prompt,/可见行动：递出签单/);assert.equal(submits.length,3);
});

test('handoff package contains creative and human review records without private signatures',async t=>{
  const {env,project}=await fixture(t);await api(env,`/api/projects/${project.id}/production-review`,{expected_revision:project.revision,expected_review_revision:0,action:'add',issue:{stage:'storyboard',scene_id:project.scenes[0].id,severity:'note',message:'留一拍看对方反应'}});
  const job=await api(env,'/api/jobs',{project_id:project.id,kind:'package'});assert.equal(job.status,'completed',job.error);const zip=job.result.downloads.find(item=>item.name.endsWith('.zip')),bytes=new Uint8Array(await(await env.BUCKET.get(zip.url.slice('/media/'.length))).arrayBuffer()),text=new TextDecoder().decode(bytes);
  assert.match(text,/创作与审片记录.json/);assert.match(text,/留一拍看对方反应/);assert.match(text,/"review_revision": 1/);assert.match(text,/"forecast": false/);assert.doesNotMatch(text,/_anchor_signature|_resolved_signature/);
});
