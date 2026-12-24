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
import {CloudWorkflow} from '../worker/workflow.js';

async function api(env,path,data,method=data===undefined?'GET':'POST') {
  const response=await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})}),env,{});
  assert.ok(response,path);return response.json();
}
async function fixture(t) {
  const directory=await mkdtemp(join(tmpdir(),'director-test-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);
  const project=await api(env,'/api/projects',{name:'退款单背面的字',format:'漫剧'});
  const scenes=['owner','xiaodu'].map((actor_id,index)=>({id:'director_scene_'+index,title:index?'递回单据':'柜台争执',actor_id,visible_actor_ids:['owner','xiaodu'],text:index?'先别急，这里写着给你留到明天。':'这一单不是退了吗，你怎么还留着？',caption:'',duration:4,asset_id:'portrait_'+actor_id,prompt:'柜台前双人中景，店主在左，小都在右，共同看向退款单。',direction:{visible_actor_ids:['owner','xiaodu'],blocking:'店主左侧前景，小都右侧，隔柜台相对。',interaction:'店主递单，小都读背面并抬头。',setting:'下班前的小店',action:'递还退款单',camera:'稳定双人中景',shot_size:'双人中景',beat:index?'兑现':'铺垫',scene_cut:false}}));
  let saved=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,script:{title:project.name,hook:'',body:scenes.map(scene=>scene.actor_id+'：'+scene.text).join('\n'),cta:'',source_ids:[],story_design:{stake:'店主以为一天白忙，关系要闹僵。',hook:'已退款的订单为何留着？',setup:'单据背面露出一行字。',turn:'客人要的是留货，不是退钱。',payoff:'单据被重新压在柜台上。'}},scenes},'PATCH');
  return {env,project:saved};
}
async function approve(env,project) {
  project=await api(env,`/api/projects/${project.id}/workflow`,{expected_revision:project.revision,stage:'script',action:'approve'});
  return api(env,`/api/projects/${project.id}/workflow`,{expected_revision:project.revision,stage:'storyboard',action:'approve'});
}
function stub(t,name,fn){const before=CloudProviders[name];CloudProviders[name]=fn;t.after(()=>{CloudProviders[name]=before;});}
async function mediaFixture(t,env,project,{speech}={}) {
  const endpoint='https://test-workspace.cn-beijing.maas.aliyuncs.com',resultURL='https://dashscope-a717.oss-accelerate.aliyuncs.com/director-test.mp4';
  await api(env,'/api/settings',{happywan:{base_url:endpoint,api_key:'test-only',model:'happywan-prime',poll_interval:1}},'PATCH');
  const tts={base_url:'https://voice.cn-beijing.volces.com',model:'doubao-seed-tts-3.0'};
  for(const scene of project.scenes) {
    const actor=await CloudDB.get(env,'actors',scene.actor_id),portrait=await CloudDB.get(env,'assets',actor.portrait_asset_id),key=`uploads/director/${actor.id}.png`,audioKey=`uploads/director/${actor.id}.wav`;
    await env.BUCKET.put(key,new Uint8Array([137,80,78,71]));await CloudDB.put(env,'assets',{...portrait,url:'/media/'+key,mime:'image/png'});
    await env.BUCKET.put(audioKey,new Uint8Array([82,73,70,70]));
    const beat=project.workflow.performance_plan.find(row=>row.scene_id===scene.id);
    const speed=Math.round((actor.voice?.speed??1)*beat.tts.speed*100)/100;
    const voice_profile=CloudProviders.speechProfile(tts,{...actor,voice:{...actor.voice,speed}},env,{tone:beat.tone,silence_duration:beat.tts.pause_ms}),voice_fingerprint='sha256:'+createHash('sha256').update(CloudWorkflow.stable(voice_profile)).digest('hex');
    const audio=await CloudDB.put(env,'assets',{id:'director_audio_'+actor.id,kind:'audio',mime:'audio/wav',url:'/media/'+audioKey,actor_id:actor.id,text:scene.text,duration:3,model:voice_profile.model,voice_id:voice_profile.voice_id,voice_profile,voice_fingerprint});
    scene.audio_asset_id=audio.id;scene.audio_duration=3;
  }
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,scenes:project.scenes},'PATCH');project=await approve(env,project);
  const seen={submits:[],polls:[]};stub(t,'submitHappyWan',async(config,input)=>{seen.submits.push(input);return {id:'task_'+seen.submits.length,status:'pending',model:config.model};});
  stub(t,'pollHappyWan',async(config,id)=>{seen.polls.push(id);return {id,status:'succeeded',url:resultURL,model:config.model};});
  stub(t,'speech',speech||(async()=>{throw new Error('Unexpected paid TTS: matching cached audio must be reused');}));
  const bytes=await readFile(new URL('./fixtures/native-audio.mp4',import.meta.url)),fetchBefore=globalThis.fetch;
  globalThis.fetch=async url=>{assert.equal(String(url),resultURL);return new Response(bytes,{headers:{'content-type':'video/mp4','content-length':String(bytes.length)}});};t.after(()=>{globalThis.fetch=fetchBefore;});
  return {project,seen};
}
async function drive(env,job){for(let n=0;n<30&&['queued','running'].includes(job.status);n++)job=await api(env,`/api/jobs/${job.id}/advance`,{});return job;}

test('new director projects use adaptive bookends and paid steps require reviewed inputs',async t=>{
  const {env,project}=await fixture(t);assert.equal(project.settings.story_workflow_version,2);assert.equal(project.settings.brand_bookends,false);assert.equal(project.scenes.length,2);
  await assert.rejects(api(env,'/api/jobs',{project_id:project.id,expected_revision:project.revision,kind:'video',options:{}}),error=>error.status===409&&/审阅/.test(error.message));
  assert.equal((await CloudDB.list(env,'jobs')).length,0);
  const approved=await approve(env,project);assert.equal(approved.workflow.stages.storyboard.status,'approved');
  const changed=structuredClone(approved.scenes);changed[0].prompt+=' 镜头缓慢后退。';
  const next=await api(env,`/api/projects/${project.id}`,{expected_revision:approved.revision,scenes:changed},'PATCH');assert.equal(next.workflow.stages.script.status,'approved');assert.equal(next.workflow.stages.storyboard.status,'stale');
  assert.ok((await CloudDB.list(env,'versions')).some(version=>version.project_id===project.id&&version.project_revision===approved.revision));
});

test('caption changes persist, retired marks stay off and paid review is still required',async t=>{
  const {env,project}=await fixture(t);
  let current=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,clips:[{id:'review_caption',track:'text',scene_id:project.scenes[0].id,text:project.scenes[0].text,start:0,duration:4,enabled:false,timing_source:'manual'}]},'PATCH');
  current=await approve(env,current);
  const scenes=structuredClone(current.scenes),visuals=structuredClone(current.settings.actor_visual_snapshots),assets=await CloudDB.list(env,'assets');
  const fingerprints=await Promise.all(['script','storyboard'].map(stage=>CloudWorkflow.fingerprint(current,stage)));
  for(const enabled of [true,false]){
    const previousRevision=current.revision,previousFinal=await CloudWorkflow.fingerprint(current,'final');
    current=await api(env,`/api/projects/${current.id}`,{expected_revision:current.revision,settings:{brand_mark:!enabled,auto_caption:enabled},clips:current.clips.map(clip=>clip.track==='text'?{...clip,enabled}:clip)},'PATCH');
    assert.equal(current.revision,previousRevision+1,'Caption output changes advance the content revision');
    assert.equal(current.settings.brand_mark,false);assert.equal(current.settings.auto_caption,enabled);assert.equal(current.clips[0].enabled,enabled);
    assert.equal(current.settings.story_workflow_version,2);assert.equal(current.workflow.stages.script.status,'approved');assert.equal(current.workflow.stages.storyboard.status,'approved');
    assert.deepEqual(current.scenes,scenes);assert.deepEqual(current.settings.actor_visual_snapshots,visuals);assert.deepEqual(await CloudDB.list(env,'assets'),assets);
    assert.deepEqual(await Promise.all(['script','storyboard'].map(stage=>CloudWorkflow.fingerprint(current,stage))),fingerprints);
    assert.notEqual(await CloudWorkflow.fingerprint(current,'final'),previousFinal);
    const fetched=await api(env,`/api/projects/${current.id}`);assert.equal(fetched.settings.brand_mark,false);assert.equal(fetched.settings.auto_caption,enabled);
    await CloudWorkflow.requireApproved(current);
  }
  current=await api(env,`/api/projects/${current.id}/workflow`,{expected_revision:current.revision,stage:'storyboard',action:'reopen'});
  await assert.rejects(api(env,'/api/jobs',{project_id:current.id,expected_revision:current.revision,kind:'video',options:{}}),error=>error.status===409&&/审阅/.test(error.message));
  assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('individual shots submit multiple visible actors, keep takes, and replace only the requested shot',async t=>{
  const f=await fixture(t),{env}=f;let {project,seen}=await mediaFixture(t,env,f.project);
  const options={generation_scope:'scenes',scene_ids:project.scenes.map(scene=>scene.id),render:false};
  let job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,expected_revision:project.revision,kind:'video',request_id:'director-generate-both-001',options}));
  assert.equal(job.status,'completed',job.error);assert.equal(seen.submits.length,2);assert.equal(job.result.generation_scope,'scenes');assert.equal(job.result.shot_outputs.length,2);assert.equal(job.result.video_url,undefined);
  for(const input of seen.submits){assert.equal(input.media.filter(item=>item.type==='reference_image').length,2);assert.equal(input.media.filter(item=>item.type==='reference_audio').length,1);assert.match(input.prompt,/同.*(?:画面|构图)|同框/);}
  project=await api(env,`/api/projects/${project.id}`);assert.equal(project.workflow.stages.storyboard.status,'approved');assert.equal(project.clips.filter(clip=>clip.track==='video').length,2);assert.equal(project.clips.filter(clip=>clip.track==='audio').length,0);
  const unchanged=structuredClone(project.scenes[1]);
  const clips=structuredClone(project.clips),second=clips.find(clip=>clip.track==='video'&&clip.scene_id===unchanged.id);second.volume=.4;second.trim_start=.1;second.duration=.7;
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,clips},'PATCH');assert.equal(project.workflow.stages.storyboard.status,'approved');
  job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,expected_revision:project.revision,kind:'video',options:{generation_scope:'scenes',scene_ids:[project.scenes[0].id],render:false}}));assert.equal(job.status,'completed',job.error);assert.equal(seen.submits.length,3);
  project=await api(env,`/api/projects/${project.id}`);assert.deepEqual(project.scenes[1],unchanged);assert.equal(project.scenes[0].takes.length,2);
  const kept=project.clips.find(clip=>clip.track==='video'&&clip.scene_id===unchanged.id);assert.equal(kept.trim_start,.1);assert.equal(kept.duration,.7);assert.equal(kept.volume,.4);
  const firstTake=project.scenes[0].takes[0];project=await api(env,`/api/projects/${project.id}/takes`,{expected_revision:project.revision,scene_id:project.scenes[0].id,take_id:firstTake.id});assert.equal(project.scenes[0].video_asset_id,firstTake.asset_id);assert.equal(project.scenes[0].media_stale,false);assert.equal(seen.submits.length,3);
});

test('reopening a review after queueing blocks a new paid call',async t=>{
  const f=await fixture(t),{env}=f;const {project,seen}=await mediaFixture(t,env,f.project);
  const job=await api(env,'/api/jobs',{project_id:project.id,kind:'video',options:{scene_ids:[project.scenes[0].id],generation_scope:'scenes'}});
  await api(env,`/api/projects/${project.id}/workflow`,{expected_revision:project.revision,stage:'storyboard',action:'reopen'});
  const stopped=await drive(env,job);assert.equal(stopped.status,'failed');assert.match(stopped.error,/审阅/);assert.equal(seen.submits.length,0);
});

test('editing evidence or a silent visible actor invalidates the appropriate stage approvals',async t=>{
  const {env}=await fixture(t);let project=await api(env,'/api/projects',{name:'单人发言双人关系镜',format:'漫剧',script:{body:'owner：明天这个货还替我留着吗？',source_ids:['director_source']},scenes:[{id:'s',actor_id:'owner',visible_actor_ids:['owner','xiaodu'],text:'明天这个货还替我留着吗？',duration:4,prompt:'双人同框',asset_id:'portrait_owner'}]});
  await CloudDB.put(env,'knowledge',{id:'director_source',title:'经营记录',content:'虚构经营情景，无政策结论。',status:'unverified'});
  project=await approve(env,project);await CloudDB.invalidateAffected(env,{actor_id:'xiaodu'});project=await api(env,`/api/projects/${project.id}`);
  assert.equal(project.workflow.stages.script.status,'approved');assert.equal(project.workflow.stages.storyboard.status,'pending');
  project=await approve(env,project);await CloudDB.invalidateAffected(env,{knowledge_id:'director_source'});project=await api(env,`/api/projects/${project.id}`);assert.equal(project.workflow.stages.script.status,'pending');
});

test('a recovery draft accepts its own matching review before continuing paid work',async t=>{
  const f=await fixture(t),{env}=f;let {project,seen}=await mediaFixture(t,env,f.project);
  const source=await api(env,'/api/jobs',{project_id:project.id,kind:'video',options:{scene_ids:[project.scenes[0].id]}});
  await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,name:'原工程另有修改'},'PATCH');
  const failed=await drive(env,source);assert.equal(failed.status,'failed');assert.equal(seen.submits.length,0);
  let recovery=await api(env,`/api/jobs/${source.id}/fork`,{});
  recovery=await drive(env,recovery);assert.equal(recovery.status,'failed');assert.match(recovery.error,/审阅/);assert.equal(seen.submits.length,0);
  let recovered=await api(env,`/api/projects/${recovery.project_id}`);recovered=await approve(env,recovered);
  recovery=await drive(env,await api(env,`/api/jobs/${recovery.id}/retry`,{}));
  assert.equal(recovery.status,'completed',recovery.error);assert.equal(seen.submits.length,1);
  assert.equal((await api(env,`/api/projects/${recovered.id}`)).workflow.stages.storyboard.status,'approved');
});

test('an unknown TTS outcome cannot be automatically retried or forked into a second paid call',async t=>{
  const f=await fixture(t),{env}=f;let calls=0;
  let {project}=await mediaFixture(t,env,f.project,{speech:async()=>{calls++;throw Object.assign(new Error('provider accepted request but response timed out'),{status:502});}});
  await api(env,'/api/settings',{tts:{api_key:'test-only'}},'PATCH');
  const scenes=structuredClone(project.scenes);delete scenes[0].audio_asset_id;delete scenes[0].audio_duration;
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,scenes},'PATCH');project=await approve(env,project);
  const job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'video',options:{scene_ids:[scenes[0].id]}}));
  assert.equal(job.status,'failed');assert.equal(job.diagnostics.uncertain_external_request,true);assert.equal(job.diagnostics.external_kind,'voice');assert.equal(calls,1);
  await assert.rejects(api(env,`/api/jobs/${job.id}/retry`,{}),error=>error.status===409);
  await assert.rejects(api(env,`/api/jobs/${job.id}/fork`,{}),error=>error.status===409);assert.equal(calls,1);
});

test('global effects run only on the first shot and invalidate its take when changed',async t=>{
  const f=await fixture(t),{env}=f;let {project,seen}=await mediaFixture(t,env,f.project);
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{...project.settings,effects_brief:'烟雾转场'}},'PATCH');
  assert.equal(project.workflow.stages.script.status,'approved');assert.equal(project.workflow.stages.storyboard.status,'stale');project=await approve(env,project);
  const job=await drive(env,await api(env,'/api/jobs',{project_id:project.id,kind:'video',options:{scene_ids:project.scenes.map(scene=>scene.id)}}));
  assert.equal(job.status,'completed',job.error);assert.equal(seen.submits.length,2);assert.match(seen.submits[0].prompt,/用一次柔和烟雾遮挡/);assert.doesNotMatch(seen.submits[1].prompt,/用一次柔和烟雾遮挡/);
  project=await api(env,`/api/projects/${project.id}`);
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{...project.settings,effects_brief:'动作换装'}},'PATCH');
  assert.equal(project.workflow.stages.storyboard.status,'stale');assert.equal(project.scenes[0].media_stale,true);assert.equal(project.scenes[1].media_stale,false);
  project=await api(env,`/api/projects/${project.id}/takes`,{expected_revision:project.revision,scene_id:project.scenes[0].id,take_id:project.scenes[0].takes[0].id});
  assert.equal(project.scenes[0].media_stale,true);assert.equal(project.clips.find(clip=>clip.track==='video'&&clip.scene_id===project.scenes[0].id).stale,true);assert.equal(seen.submits.length,2);
});

test('manually corrected captions remain in SRT and lose the draft label after all timings are calibrated',async t=>{
  const {env,project}=await fixture(t);
  const clips=[{id:'manual_caption',track:'text',start:1.25,duration:1.5,text:'已校准的字幕',enabled:true,timing_source:'manual'},{id:'estimated_caption',track:'text',start:3,duration:2,text:'还未校准',enabled:false,timing_source:'script_estimate'}];
  let saved=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,clips,settings:{...project.settings,caption_timing:'estimated'}},'PATCH');
  let job=await api(env,'/api/jobs',{project_id:project.id,kind:'package',options:{}}),download=job.result.downloads.find(item=>item.name.endsWith('.srt'));
  assert.match(download.name,/待校准/);let srt=await (await env.BUCKET.get(download.url.slice('/media/'.length))).text();assert.match(srt,/已校准的字幕/);assert.match(srt,/还未校准/);assert.match(srt,/00:00:01,250 --> 00:00:02,750/);
  clips[1].timing_source='manual';clips[1].enabled=true;
  saved=await api(env,`/api/projects/${project.id}`,{expected_revision:saved.revision,clips},'PATCH');
  job=await api(env,'/api/jobs',{project_id:project.id,kind:'package',options:{}});download=job.result.downloads.find(item=>item.name.endsWith('.srt'));assert.doesNotMatch(download.name,/待校准/);
  srt=await (await env.BUCKET.get(download.url.slice('/media/'.length))).text();assert.match(srt,/已校准的字幕/);assert.match(srt,/还未校准/);
});

test('a manual rewrite needs explicit acceptance of changed creative requirements',async t=>{
  const f=await fixture(t),{env}=f;let project=await approve(env,f.project);
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{...project.settings,narrative_style:'warm'}},'PATCH');
  assert.equal(project.settings.script_needs_rewrite,true);
  const scenes=structuredClone(project.scenes);scenes[0].text='这一单已经办了退货，你怎么还留着这张单？';
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,scenes,script:{...project.script,mode:'manual',body:scenes.map(scene=>scene.actor_id+'：'+scene.text).join('\n')}},'PATCH');
  assert.equal(project.settings.script_needs_rewrite,true);
  await assert.rejects(api(env,`/api/projects/${project.id}/workflow`,{expected_revision:project.revision,stage:'script',action:'approve'}),error=>error.status===409);
  project=await api(env,`/api/projects/${project.id}/workflow`,{expected_revision:project.revision,stage:'script',action:'approve',acknowledge_requirements:true});
  assert.equal(project.settings.script_needs_rewrite,false);assert.equal(project.workflow.stages.script.status,'approved');assert.notEqual(project.workflow.stages.storyboard.status,'approved');assert.equal(project.workflow.approvals.script.requirements_reviewed,true);
  project=await api(env,`/api/projects/${project.id}/workflow`,{expected_revision:project.revision,stage:'storyboard',action:'approve'});assert.equal(project.workflow.stages.storyboard.status,'approved');
});
