import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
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

test('natural short dialogue requests an actual trailing hold and cached audio reuses that exact profile',async t=>{
  const {env}=await fixture(t);let project=(await CloudDB.list(env,'projects')).find(p=>p.name==='签单背面'),calls=[];
  stub(t,'speech',async(config,input)=>{calls.push(input);assert.ok(input.silence_duration>=300&&input.silence_duration<=2300);const profile=CloudProviders.speechProfile(config,input.actor,env,input);return {bytes:wave(.8+input.silence_duration/1000),mime:'audio/wav',voice_id:profile.voice_id,model:profile.model};});
  let job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'voice'}));assert.equal(job.status,'completed',job.error);assert.equal(calls.length,2);assert.deepEqual(calls.map(call=>call.text),['你签的？','没有。']);
  project=await api(env,`/api/projects/${project.id}`);const first=await CloudDB.get(env,'assets',project.scenes[0].audio_asset_id);assert.ok(first.duration>=2);assert.equal(first.metadata_status,'audio_frames');assert.equal(first.voice_profile.silence_duration,calls[0].silence_duration);
  const originalAssets=project.scenes.map(scene=>scene.audio_asset_id);
  job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'voice'}));assert.equal(job.status,'completed',job.error);assert.equal(calls.length,2,'identical audio is not charged again');project=await api(env,`/api/projects/${project.id}`);assert.deepEqual(project.scenes.map(scene=>scene.audio_asset_id),originalAssets);
});

test('a provider ignoring the requested hold fails on measured audio and preserves its single paid response',async t=>{
  const {env,project}=await fixture(t);let calls=0,videoCalls=0;
  stub(t,'speech',async(config,input)=>{calls++;assert.ok(input.silence_duration>0);const profile=CloudProviders.speechProfile(config,input.actor,env,input);return {bytes:wave(.8),duration:3,mime:'audio/wav',voice_id:profile.voice_id,model:profile.model};});stub(t,'submitHappyWan',async()=>{videoCalls++;throw new Error('not allowed');});
  const job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'video',options:{scene_ids:[project.scenes[0].id]}}));assert.equal(job.status,'failed');assert.match(job.error,/不足.*2 秒/);assert.equal(calls,1);assert.equal(videoCalls,0);
  const assets=(await CloudDB.list(env,'assets')).filter(asset=>asset.id.startsWith(job.id+'_voice_'));assert.equal(assets.length,1);assert.equal(assets[0].duration,.8);assert.equal(assets[0].metadata_status,'audio_frames');await api(env,`/api/jobs/${job.id}/advance`,{});assert.equal(calls,1);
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
