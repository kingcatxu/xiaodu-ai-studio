import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudWorkflow} from '../worker/workflow.js';

const call=async(env,path,data={},method='POST')=>(await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(data)})}),env,{})).json();
const response=(operations=[],next_action=null,intent='edit')=>({assistant_note:'正在按这条要求整理。',body:'准备更新这处设置，其他内容保留。',intent,operations,next_action});
async function setup(t){
  const directory=await mkdtemp(join(tmpdir(),'creative-jobs-')),env=await createLocalEnv({directory,memory:true}),original=CloudProviders.chatJSON;let answer=response(),calls=0,captured;
  t.after(async()=>{CloudProviders.chatJSON=original;env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);await call(env,'/api/settings',{llm:{api_key:'creative-job-test',model:'creative-test-model'}},'PATCH');
  const lines=['客户问价格，先问清具体要处理什么事情。','服务范围不同，同样的价格也很难直接比较。','把每月做什么和谁来对接问明白，再做决定。'];
  const created=await call(env,'/api/projects',{name:'先问服务范围',format:'口播',script:{title:'先问服务范围',body:lines.map(t=>'小都：'+t).join('\n'),hook:'',cta:'',mode:'manual',source_ids:[],scene_directions:lines.map((text,i)=>({line:i+1,actor_id:'xiaodu',visible_actor_ids:['xiaodu'],setting:'工作桌旁',action:'自然讲述',camera:'稳定半身',scene_cut:false}))},settings:{creator_mode:'simple',production_brief:'把服务范围讲明白',business_goal:'帮助正在比较服务的小老板',planned_duration:30,script_needs_rewrite:false}});
  const ctx={actors:await CloudDB.list(env,'actors'),assets:await CloudDB.list(env,'assets')},p=await CloudDB.get(env,'projects',created.id),plan=CloudJobs.storyboard(p,ctx,{duration:30});
  for(const [i,scene]of plan.scenes.entries()){const asset={id:`creative_video_${i}`,kind:'video',duration:scene.duration,mime:'video/mp4',has_audio:true,pipeline_audio:'native_happywan',url:`/media/outputs/test/${i}.mp4`};await CloudDB.put(env,'assets',asset);Object.assign(scene,{asset_id:asset.id,video_asset_id:asset.id,video_duration:scene.duration,generated_video:true,media_stale:false});for(const clip of plan.clips.filter(c=>c.scene_id===scene.id&&c.track==='video'))Object.assign(clip,{asset_id:asset.id,native_audio:true,volume:1});}
  const project=await CloudDB.updateProject(env,p.id,{...plan,settings:{...p.settings,...plan.settings,script_needs_rewrite:false,auto_caption:true}},p.revision,true);
  CloudProviders.chatJSON=async(config,system,payload,bindings,options)=>{calls++;captured={system,payload};await options?.onContent?.('{"assistant_note":"正在整理","body":"准备修改','{"assistant_note":"正在整理","body":"准备修改');return {data:structuredClone(answer),model:'creative-test-model',request_id:'creative-response-'+calls,usage:{prompt_tokens:20,completion_tokens:10,total_tokens:30}};};
  return {env,project,set:value=>answer=value,calls:()=>calls,captured:()=>captured};
}
async function run(f,message='把字幕调小一点，放低一些。',target){const p=await CloudDB.get(f.env,'projects',f.project.id),job=await call(f.env,'/api/jobs',{kind:'creative',project_id:p.id,expected_revision:p.revision,options:{mode:'ai',user_message:message,...(target?{target}:{})}});return call(f.env,`/api/jobs/${job.id}/advance`);}

test('creative changes caption rendering inputs through the real job API, with model receipt, auto-version and no script rewrite',async t=>{
  const f=await setup(t);f.set(response([{type:'settings',values:{subtitle_size:28,subtitle_y:90}}]));
  const finished=await run(f),saved=await CloudDB.get(f.env,'projects',f.project.id);assert.equal(finished.status,'completed',finished.error);assert.equal(finished.result.next_action,null);assert.equal(saved.revision,f.project.revision+1);assert.deepEqual(saved.script,f.project.script);assert.deepEqual(saved.scenes,f.project.scenes);assert.equal(saved.settings.subtitle_y,90);assert.ok(saved.clips.filter(c=>c.track==='text').every(c=>c.font_size===28&&c.y===90));assert.equal(finished.model_usage.model,'creative-test-model');assert.equal(f.captured().payload.configured_script_model.model,'creative-test-model');assert.equal((await CloudDB.list(f.env,'versions')).filter(v=>v.project_id===saved.id).length,2);
  assert.doesNotMatch(JSON.stringify(finished),/_creative_response|_draft|api_key|creative-job-test/);
});

test('selected same-frame direction keeps other generated shots and stays consistent with production preparation',async t=>{
  const f=await setup(t),id=f.project.scenes[1].id;f.set(response([{type:'scene',id,values:{visible_actor_ids:['xiaodu','owner'],blocking:'小都在左，店主在右',interaction:'店主递过报价单，小都接过',camera:'双人中景',scene_cut:false}}]));
  const finished=await run(f,'第二个镜头让小都和店主一起出现。',{type:'scene',id});assert.equal(finished.status,'completed',finished.error);const saved=await CloudDB.get(f.env,'projects',f.project.id);
  assert.deepEqual(saved.scenes[0],f.project.scenes[0]);assert.deepEqual(saved.scenes[2],f.project.scenes[2]);assert.equal(saved.scenes[1].media_stale,true);assert.deepEqual(saved.script.scene_directions[1].visible_actor_ids,['xiaodu','owner']);assert.equal(saved.script.body,f.project.script.body);
  const prepared=await call(f.env,`/api/projects/${saved.id}/simple-prepare`,{expected_revision:saved.revision,accept_script:true,delegate_visuals:true});assert.ok(prepared.id||prepared.project?.id,'User-facing preparation can continue after scoped changes');
});

test('why questions remain read-only even if a model attempts edits and a video follow-up',async t=>{
  const f=await setup(t);f.set(response([{type:'settings',values:{subtitle_size:25}}],{type:'video'}));
  const finished=await run(f,'为什么用这个开头？');assert.equal(finished.status,'completed',finished.error);assert.equal(finished.result.next_action,null);assert.equal(finished.result.project_patch,undefined);assert.deepEqual(await CloudDB.get(f.env,'projects',f.project.id),f.project);
});

test('compound script request saves format and duration and returns one revision-bound rewrite action',async t=>{
  const f=await setup(t);f.set(response([{type:'settings',values:{format:'小故事',planned_duration:25,ending_strategy:'payoff'}}],{type:'script',options:{revision_note:'改成25秒小故事，结尾别硬推销。'}},'script'));
  const finished=await run(f,'改成25秒小故事，结尾别硬推销。'),saved=await CloudDB.get(f.env,'projects',f.project.id);assert.equal(finished.status,'completed',finished.error);assert.equal(saved.format,'小故事');assert.equal(saved.settings.planned_duration,25);assert.equal(saved.settings.script_needs_rewrite,true);assert.equal(finished.result.next_action.type,'script');assert.match(finished.result.next_action.options.revision_note,/25秒/);assert.equal(finished.result.output_revision,saved.revision);
});

test('a failed local validation retries the saved paid creative response without a second model call',async t=>{
  const f=await setup(t);f.set(response([{type:'settings',values:{subtitle_size:22}}]));const original=CloudWorkflow.reconcile;let blocked=true;
  CloudWorkflow.reconcile=(...args)=>{if(blocked)throw new Error('temporary-local-validation');return original(...args);};t.after(()=>CloudWorkflow.reconcile=original);
  const failed=await run(f);assert.equal(failed.status,'failed');assert.equal(failed.text_response_saved,true);assert.equal(f.calls(),1);assert.deepEqual(await CloudDB.get(f.env,'projects',f.project.id),f.project);
  blocked=false;await call(f.env,`/api/jobs/${failed.id}/retry`);const done=await call(f.env,`/api/jobs/${failed.id}/advance`);assert.equal(done.status,'completed',done.error);assert.equal(f.calls(),1);
});

test('cancel wins the final creative commit and preserves the exact project with its paid response',async t=>{
  const f=await setup(t);f.set(response([{type:'settings',values:{subtitle_size:24}}]));const original=f.env.DB.batch;let injected=false;
  f.env.DB.batch=async statements=>{let terminal;try{terminal=JSON.parse(statements[0]?._args?.[0]);}catch{}if(!injected&&terminal?._finalization_id){injected=true;await call(f.env,`/api/jobs/${terminal.id}/cancel`);}return original(statements);};
  const done=await run(f);assert.equal(injected,true);assert.equal(done.status,'cancelled');assert.deepEqual(await CloudDB.get(f.env,'projects',f.project.id),f.project);assert.ok((await CloudDB.get(f.env,'jobs',done.id))._creative_response);
});

test('restore returns a matching historical shot to ready while retaining the newer edit as history',async t=>{
  const f=await setup(t),original=structuredClone(f.project),id=original.scenes[1].id;f.set(response([{type:'scene',id,values:{action:'把单据递给店主'}}]));const edited=await run(f,'第二个镜头换成递单据。',{type:'scene',id});assert.equal(edited.status,'completed',edited.error);
  const historical=(await CloudDB.list(f.env,'versions')).find(v=>v.project_id===original.id&&v.project_revision===original.revision);assert.ok(historical);f.set(response([{type:'restore',version_id:historical.id}],null,'restore'));
  const done=await run(f,'恢复这一版',{type:'version',id:historical.id}),restored=await CloudDB.get(f.env,'projects',original.id);assert.equal(done.status,'completed',done.error);assert.equal(restored.scenes[1].media_stale,false);assert.equal(CloudWorkflow.mediaSignature(restored.scenes[1],restored),CloudWorkflow.mediaSignature(original.scenes[1],original));assert.equal(restored.revision,original.revision+2);assert.ok((await CloudDB.list(f.env,'versions')).some(v=>v.project_id===original.id&&v.project_revision===original.revision+1));
});

test('subsequent scene generation retains explicit subtitle choices and unaffected caption edits',async t=>{
  const f=await setup(t),project=structuredClone(f.project),changed=project.scenes[1],first=project.clips.find(c=>c.track==='text'&&c.scene_id===project.scenes[0].id);first.y=123;first.font_size=32;project.settings={...project.settings,auto_caption:true,subtitle_size:27,subtitle_y:75,subtitle_color:'#DDEEFF'};
  const assets=await CloudDB.list(f.env,'assets');CloudJobs.assembleShots(project,{assets},new Set([changed.id]));assert.equal(project.settings.auto_caption,true);assert.equal(project.clips.find(c=>c.id===first.id).y,123);assert.ok(project.clips.filter(c=>c.track==='text'&&c.scene_id===changed.id).every(c=>c.enabled&&c.y===75&&c.font_size===27&&c.color==='#DDEEFF'));
});

test('a completed child task replays idempotently even after it has advanced beyond its creative parent revision',async t=>{
  const f=await setup(t);f.set(response([],{type:'script',options:{revision_note:'开头更口语。'}},'script'));
  const parent=await run(f,'开头更口语。'),p=await CloudDB.get(f.env,'projects',f.project.id),payload={kind:'script',project_id:p.id,expected_revision:p.revision,request_id:`creative_${parent.id}_script`,options:{mode:'ai',source_creative_job_id:parent.id,revision_note:'开头更口语。'}};
  const existing={...p.script,casting:[{actor_id:'xiaodu',reason:'自然讲述'}],story_design:{hook:'报价先问什么',payoff:'先问清服务范围'}};f.set(existing);
  let child=await call(f.env,'/api/jobs',payload);for(let i=0;i<4&&['queued','running'].includes(child.status);i++)child=await call(f.env,`/api/jobs/${child.id}/advance`);assert.equal(child.status,'completed',child.error);assert.ok(child.result.output_revision>parent.result.output_revision);
  const replay=await call(f.env,'/api/jobs',payload);assert.equal(replay.id,child.id);assert.equal(replay.status,'completed');assert.equal(f.calls(),2);
});

test('a scoped generation follow-up cannot broaden the approved conversation target',async t=>{
  const f=await setup(t),id=f.project.scenes[1].id;f.set(response([],{type:'video',options:{scene_ids:[id]}},'video'));
  const parent=await run(f,'重拍第二个镜头。',{type:'scene',id});assert.equal(parent.result.next_action.type,'video');
  await assert.rejects(call(f.env,'/api/jobs',{kind:'video',project_id:f.project.id,expected_revision:parent.result.output_revision,options:{source_creative_job_id:parent.id,scene_ids:f.project.scenes.map(s=>s.id)}}),error=>error.status===409&&/范围/.test(error.message));
});

test('project voice edits and attached shot images reach the actual generation request without changing the global host',async t=>{
  const f=await setup(t),id=f.project.scenes[1].id,host=await CloudDB.get(f.env,'actors','xiaodu');
  await call(f.env,'/api/settings',{tts:{api_key:'creative-tts-test',model:'doubao-seed-tts-3.0'},happywan:{base_url:'https://creative-test.cn-beijing.maas.aliyuncs.com',api_key:'creative-video-test',model:'happywan-prime'}},'PATCH');
  const portrait=await CloudDB.get(f.env,'assets',host.portrait_asset_id),hostKey='uploads/creative-host.png',refKey='uploads/creative-reference.png';
  for(const key of [hostKey,refKey])await f.env.BUCKET.put(key,new Uint8Array([137,80,78,71]));
  await CloudDB.put(f.env,'assets',{...portrait,url:'/media/'+hostKey,mime:'image/png'});const reference=await CloudDB.put(f.env,'assets',{id:'creative_reference',name:'桌面参考',kind:'image',mime:'image/png',url:'/media/'+refKey});
  f.set(response([{type:'voice',actor_id:'xiaodu',values:{speed:.85,pitch:1}},{type:'scene',id,values:{reference_asset_ids:[reference.id]}}]));
  const parent=await call(f.env,'/api/jobs',{kind:'creative',project_id:f.project.id,expected_revision:f.project.revision,options:{user_message:'小都语速慢一点，第二个镜头参考这张桌面图。',reference_asset_ids:[reference.id]}}),done=await call(f.env,`/api/jobs/${parent.id}/advance`);assert.equal(done.status,'completed',done.error);
  let p=await CloudDB.get(f.env,'projects',f.project.id);await call(f.env,`/api/projects/${p.id}/simple-prepare`,{expected_revision:p.revision,accept_script:true,delegate_visuals:true});
  const originalSpeech=CloudProviders.speech,originalSubmit=CloudProviders.submitHappyWan;let speech,submitted;t.after(()=>{CloudProviders.speech=originalSpeech;CloudProviders.submitHappyWan=originalSubmit;});
  CloudProviders.speech=async(config,input)=>{speech=input;return {bytes:new Uint8Array([1,2,3]),mime:'audio/mpeg',duration:3,model:input.actor.voice.model||config.model,voice_id:input.actor.voice.voiceId};};
  CloudProviders.submitHappyWan=async(config,input)=>{submitted=input;return {id:'creative-video-pending',status:'pending',model:config.model};};
  let job=await call(f.env,'/api/jobs',{kind:'video',project_id:p.id,expected_revision:p.revision,options:{scene_ids:[id]}});for(let i=0;i<6&&!submitted&&['queued','running'].includes(job.status);i++)job=await call(f.env,`/api/jobs/${job.id}/advance`);
  assert.ok(submitted,job.error||job.message);assert.equal(speech.actor.voice.speed,.85);assert.equal(speech.actor.voice.pitch,1);assert.equal(submitted.media.filter(m=>m.type==='reference_image').length,2);assert.match(submitted.prompt,/@图2是第2个镜头的场景/);assert.deepEqual(await CloudDB.get(f.env,'actors','xiaodu'),host);
});

test('natural compound phrasing keeps words intact while applying captions and two-person staging without generation',async t=>{
  const f=await setup(t),id=f.project.scenes[1].id;f.set(response([{type:'settings',values:{auto_caption:true,subtitle_size:28,subtitle_y:80}},{type:'scene',id,values:{visible_actor_ids:['xiaodu','owner'],interaction:'店主在旁边听小都讲述',scene_cut:'false'}}],{type:'video'}));
  const done=await run(f,'不要改文案，打开小一点的字幕，放低一点；第二个镜头让小都和店主同时出现，店主在旁边听，不要加对白，也先不生成视频。');
  assert.equal(done.status,'completed',done.error);assert.equal(done.result.next_action,null);const saved=await CloudDB.get(f.env,'projects',f.project.id);assert.equal(saved.script.body,f.project.script.body);assert.equal(saved.settings.subtitle_size,28);assert.equal(saved.settings.subtitle_y,80);assert.deepEqual(saved.scenes[1].visible_actor_ids,['xiaodu','owner']);assert.equal(saved.scenes[1].direction.scene_cut,false);assert.equal(f.calls(),1);
});

test('voice-only language with a local script prohibition changes actual per-project speech settings',async t=>{
  const f=await setup(t);f.set(response([{type:'voice',actor_id:'xiaodu',values:{speed:.9,volume:.85,performance:'声音更柔和、语气亲近'}}]));
  const done=await run(f,'文案保持原样，声音更柔和一点。');assert.equal(done.status,'completed',done.error);const saved=await CloudDB.get(f.env,'projects',f.project.id);assert.equal(saved.script.body,f.project.script.body);assert.equal(saved.settings.actor_voice_overrides.xiaodu.speed,.9);assert.equal(saved.settings.actor_voice_overrides.xiaodu.volume,.85);
});

test('changing the presenter keeps that actor during the next conversational script rewrite',async t=>{
  const f=await setup(t);f.set(response([{type:'settings',values:{presenter_actor_id:'owner'}}],{type:'script',options:{revision_note:'换成店主一个人自然讲述。'}},'script'));
  const parent=await run(f,'换成店主一个人自然讲述。'),p=await CloudDB.get(f.env,'projects',f.project.id);assert.equal(p.settings.presenter_actor_id,'owner');
  f.set({...p.script,body:p.script.body.replaceAll('小都：','店主：'),casting:[{actor_id:'owner',reason:'本片由店主讲述'}],scene_directions:p.script.scene_directions.map(d=>({...d,actor_id:'owner',visible_actor_ids:['owner']})),story_design:{hook:'报价先问什么',payoff:'先问清服务范围'}});
  let child=await call(f.env,'/api/jobs',{kind:'script',project_id:p.id,expected_revision:p.revision,options:{source_creative_job_id:parent.id,revision_note:'换成店主一个人自然讲述。'}});for(let i=0;i<4&&['queued','running'].includes(child.status);i++)child=await call(f.env,`/api/jobs/${child.id}/advance`);assert.equal(child.status,'completed',child.error);
  const saved=await CloudDB.get(f.env,'projects',p.id);assert.ok(saved.scenes.every(scene=>scene.actor_id==='owner'));assert.deepEqual(f.captured().payload.actors.map(actor=>actor.id),['owner']);assert.match(f.captured().payload.casting_requirements,/店主/);
});
