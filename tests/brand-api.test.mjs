import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudWorkflow} from '../worker/workflow.js';

const company='深圳市子都信息咨询有限公司';
const clone=value=>JSON.parse(JSON.stringify(value));
const textConfig={base_url:'https://voice.cn-beijing.volces.com',model:'doubao-seed-tts-3.0'};
const viviVoice={label:'Vivi 2.0',voiceId:'zh_female_vv_uranus_bigtts',model:'doubao-seed-tts-2.0',speed:1,volume:1,pitch:0,locked:true};

async function api(env,path,data,method=data===undefined?'GET':'POST'){
  const request=new Request('https://studio.example'+path,{method,...(data===undefined?{}:{headers:{'content-type':'application/json'},body:JSON.stringify(data)})});
  const response=await CloudAPI.handle(request,env,{});
  return {status:response.status,data:await response.json()};
}
async function call(env,path,data,method){return (await api(env,path,data,method)).data;}
async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-brand-api-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);return env;
}
function forbidPaidCalls(t){
  const calls=[];
  for(const method of ['chatJSON','speech','submitHappyWan','submitVideo']){
    const previous=CloudProviders[method];
    CloudProviders[method]=async()=>{calls.push(method);throw new Error('Unexpected paid provider call: '+method);};
    t.after(()=>{CloudProviders[method]=previous;});
  }
  return calls;
}
async function draft(env){
  const host=await CloudDB.get(env,'actors','xiaodu');
  return call(env,'/api/projects',{name:'已有对白的经营故事',format:'情景剧',settings:{production_brief:'原来的门店分工故事',planned_duration:30,content_type:'business_story',content_region:'national'},script:{mode:'manual',source_ids:[],body:'小都：先把岗位分工讲清楚，再决定谁来负责。'},scenes:[{id:'saved_body',actor_id:'xiaodu',text:'先把岗位分工讲清楚，再决定谁来负责。',caption:'先把岗位分工讲清楚，再决定谁来负责。',duration:12,asset_id:host.portrait_asset_id,audio_asset_id:host.sample_asset_id||'sample_xiaodu'}]});
}

test('brand-intro creation is concurrent-idempotent and does not touch other projects or call models',async t=>{
  const env=await fixture(t),paid=forbidPaidCalls(t),before=await CloudDB.list(env,'projects'),assets=await CloudDB.list(env,'assets'),jobs=await CloudDB.list(env,'jobs');
  const request={request_id:'brand-intro-concurrent-acceptance'};
  const responses=await Promise.all(Array.from({length:5},()=>api(env,'/api/projects/brand-intro',request)));
  assert.ok(responses.every(response=>response.status===201));
  const created=responses[0].data;
  assert.equal(new Set(responses.map(response=>response.data.id)).size,1);
  for(const response of responses)assert.deepEqual(response.data,created);
  assert.deepEqual(await call(env,'/api/projects/brand-intro',request),created);
  const after=await CloudDB.list(env,'projects');
  assert.equal(after.length,before.length+1);assert.equal(after.filter(project=>project.id===created.id).length,1);
  for(const project of before)assert.deepEqual(after.find(item=>item.id===project.id),project);
  assert.deepEqual(await CloudDB.list(env,'assets'),assets);assert.deepEqual(await CloudDB.list(env,'jobs'),jobs);assert.deepEqual(paid,[]);
  const separate=await call(env,'/api/projects/brand-intro',{request_id:'brand-intro-separate-intent'});
  assert.notEqual(separate.id,created.id,'A deliberate new request creates a distinct draft');
});

test('a replay returns later user edits and never restores a deleted brand draft',async t=>{
  const env=await fixture(t),request={request_id:'brand-intro-preserve-user-edits'},created=await call(env,'/api/projects/brand-intro',request);
  const edited=await call(env,`/api/projects/${created.id}`,{expected_revision:created.revision,name:'用户重新命名的品牌介绍',script:{...created.script,body:'小都：这段是用户亲自修改后准备保留的品牌文案。'}},'PATCH');
  assert.equal(edited.settings.script_needs_rewrite,true);
  const replay=await call(env,'/api/projects/brand-intro',request);assert.deepEqual(replay,edited);assert.equal(replay.script.body,'小都：这段是用户亲自修改后准备保留的品牌文案。');
  const deleted=await call(env,`/api/projects/${edited.id}`,{expected_revision:edited.revision},'DELETE');assert.ok(deleted.project.deleted_at);
  const rowsBefore=await CloudDB.list(env,'projects');
  await assert.rejects(call(env,'/api/projects/brand-intro',request),error=>error.status===410&&/已删除|恢复/.test(error.message));
  assert.deepEqual(await CloudDB.list(env,'projects'),rowsBefore);
  const active=await call(env,'/api/projects');assert.ok(active.every(project=>project.id!==created.id));
  const fresh=await call(env,'/api/projects/brand-intro',{request_id:'brand-intro-new-after-deletion'});assert.notEqual(fresh.id,created.id);
  assert.ok((await CloudDB.get(env,'projects',created.id)).deleted_at,'Creating a different draft cannot resurrect the old one');
});

test('EP000 is a clearly attributed manual, single-host, source-free draft before any production',async t=>{
  const env=await fixture(t),paid=forbidPaidCalls(t),beforeJobs=await CloudDB.list(env,'jobs');
  const project=await call(env,'/api/projects/brand-intro',{request_id:'brand-intro-template-content'});
  assert.equal(project.script.mode,'manual');assert.equal(project.settings.template_id,'EP000');assert.equal(project.settings.content_type,'brand_intro');assert.equal(project.settings.content_region,'national');assert.equal(project.settings.casting_mode,'auto');assert.equal(project.format,'口播');
  assert.match(project.script.notes,/启动包/);assert.match(project.script.notes,/非模型生成/);assert.deepEqual(project.script.source_ids,[]);assert.equal(project.script.generation,undefined);
  assert.equal(project.script.hook,'');assert.equal(project.script.cta,'');assert.ok(project.script.body.includes(company));assert.match(project.script.body,/财税代理/);assert.match(project.script.body,/工商代办/);assert.match(project.script.body,/把财税讲明白，让经营少走弯路/);
  assert.match(project.script.body,/经营遇到难题/);
  assert.equal(project.settings.brand_ai_label,false);assert.equal(project.settings.brand_motto,false);
  assert.ok(project.script.scene_directions.every(direction=>!direction.effect_hint.includes('关键词')));
  const bodyLines=project.script.body.split('\n').filter(Boolean);assert.ok(bodyLines.every(line=>line.startsWith('小都：')));
  const characters=bodyLines.reduce((sum,line)=>sum+Array.from(line.replace(/^小都：/,'').replace(/[\p{P}\s]/gu,'')).length,0);assert.ok(characters>=60&&characters<=80,`EP000 body should fit its 30-second budget, got ${characters}`);
  assert.ok(project.script.scene_directions.length>0);assert.ok(project.script.scene_directions.every(direction=>direction.actor_id==='xiaodu'));
  assert.equal(project.settings.happywan_output_asset_id,undefined);assert.ok(!project.clips.some(clip=>clip.native_audio));assert.deepEqual(await CloudDB.list(env,'jobs'),beforeJobs);assert.deepEqual(paid,[]);
  // Organizing this manual draft is deterministic and remains free of provider calls.
  const board=await call(env,'/api/jobs',{project_id:project.id,kind:'storyboard',options:{duration:30}});assert.equal(board.status,'completed',board.error);
  const organized=await call(env,`/api/projects/${project.id}`);assert.deepEqual([...new Set(organized.scenes.map(scene=>scene.actor_id))],['xiaodu']);assert.deepEqual(organized.script.source_ids,[]);assert.deepEqual(paid,[]);
});

test('brand profile and bootstrap report user facts and current configured voice without resetting it',async t=>{
  const env=await fixture(t),host=await CloudDB.get(env,'actors','xiaodu'),configured={...host,voice:{...host.voice,...viviVoice,speed:1.03,volume:.91,pitch:1}};
  await CloudDB.put(env,'actors',configured);const saved=await CloudDB.get(env,'actors','xiaodu');
  const profile=await call(env,'/api/brand-profile'),bootstrap=await call(env,'/api/bootstrap');
  for(const value of [profile,bootstrap.brand_profile]){
    assert.equal(value.company.name,company);assert.deepEqual(value.company.services,['财税代理','工商代办']);assert.equal(value.company.qualification_status,'not_verified');
    assert.equal(value.brand.name,'小都说财税');assert.equal(value.brand.motto,'把财税讲明白，让经营少走弯路');
    assert.equal(value.brand.positioning,'把财税讲明白，让经营少走弯路。');assert.equal(value.brand.pronunciation.display,'xiǎo dū');
    assert.equal(value.logo_url,'/brand/logo.webp');assert.equal(value.visual.logo_url,value.logo_url);assert.equal(value.presentation.decorative_ai_label,false);
    assert.equal(value.current_host.actor_id,'xiaodu');assert.equal(value.current_host.voice_id,saved.voice.voiceId);assert.equal(value.current_host.voice_model,saved.voice.model);assert.equal(value.current_host.voice_label,saved.voice.label);assert.equal(value.current_host.voice_locked,true);
    assert.equal(value.current_host.visual_version_id,saved.active_visual_version_id,'Use the actual active image version, not a hard-coded old or pending default');
    assert.equal(value.publishing.preferred_platform,'douyin');assert.equal(value.publishing.automatic_publish_enabled,false);assert.equal(value.publishing.mode,'materials_only');
    assert.deepEqual(Object.keys(value.content_types).sort(),['brand_intro','business_story','knowledge_explainer','practical_guide']);assert.deepEqual(Object.keys(value.regions).sort(),['national','shenzhen']);
  }
  assert.deepEqual((await CloudDB.get(env,'actors','xiaodu')).voice,saved.voice);
  assert.deepEqual(bootstrap.actors.find(actor=>actor.id==='xiaodu').voice,saved.voice);
  assert.equal(Object.hasOwn(profile,'api_key'),false);assert.equal(Object.hasOwn(profile.current_host,'credentials'),false);
});

test('older clients changing story inputs force rewrite on the server while retaining existing content',async t=>{
  const changes=[
    ['title',project=>({name:'重新选择的客户沟通故事'})],
    ['brief',project=>({settings:{production_brief:'研发团队遇到新的验收争议'}})],
    ['format',project=>({format:'小故事'})],
    ['duration',project=>({settings:{planned_duration:20}})],
    ['content type',project=>({settings:{content_type:'knowledge_explainer'}})],
    ['region',project=>({settings:{content_region:'shenzhen'}})]
  ];
  for(const [name,patch]of changes)await t.test(name,async t=>{
    const env=await fixture(t),project=await draft(env);
    assert.notEqual(project.settings.script_needs_rewrite,true);
    const saved=await call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,...patch(project)},'PATCH');
    assert.equal(saved.settings.script_needs_rewrite,true);assert.equal(saved.settings.video_engine,'happywan');assert.equal(saved.settings.happywan_mode,'audio_track');
    for(const key of ['script','scenes','clips'])assert.deepEqual(saved[key],project[key],`${name} change must preserve old ${key} until successful replacement`);
    assert.deepEqual((await CloudDB.get(env,'projects',project.id)).settings,saved.settings);
  });
});

test('a client cannot clear a pending rewrite with false, omitted fields, or an unrelated save',async t=>{
  const env=await fixture(t),project=await draft(env);
  let pending=await call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,name:'新经营冲突',settings:{...project.settings,script_needs_rewrite:false}},'PATCH');
  assert.equal(pending.settings.script_needs_rewrite,true,'false cannot bypass detecting a changed title');
  for(const settings of [{script_needs_rewrite:false},{theme:'light'},{script_needs_rewrite:false,production_brief:'又一个新方向'}]){
    pending=await call(env,`/api/projects/${project.id}`,{expected_revision:pending.revision,settings},'PATCH');
    assert.equal(pending.settings.script_needs_rewrite,true);assert.deepEqual(pending.script,project.script);assert.deepEqual(pending.scenes,project.scenes);
  }
  const final=await call(env,`/api/projects/${project.id}`,{expected_revision:pending.revision,width:720,height:1280},'PATCH');
  assert.equal(final.settings.script_needs_rewrite,true);
});

test('equivalent story values and purely visual preferences do not invalidate a draft',async t=>{
  const env=await fixture(t),project=await draft(env);
  const same=await call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,name:project.name,format:project.format,settings:{...project.settings,production_brief:project.settings.production_brief}},'PATCH');
  assert.notEqual(same.settings.script_needs_rewrite,true);
  const visual=await call(env,`/api/projects/${project.id}`,{expected_revision:same.revision,settings:{...same.settings,theme:'light',safe_area:false}},'PATCH');
  assert.notEqual(visual.settings.script_needs_rewrite,true);assert.deepEqual(visual.script,project.script);
});

test('a partial preferences save retains the director workflow, reviewed visuals and paid-input fingerprints',async t=>{
  const env=await fixture(t),paid=forbidPaidCalls(t),project=await draft(env);
  const fingerprints=await Promise.all(['script','storyboard'].map(stage=>CloudWorkflow.fingerprint(project,stage)));
  const saved=await call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{theme:'light',safe_area:false}},'PATCH');
  assert.equal(saved.settings.story_workflow_version,2);assert.equal(saved.settings.video_engine,'happywan');assert.equal(saved.settings.happywan_mode,'audio_track');
  assert.deepEqual(saved.settings.actor_visual_snapshots,project.settings.actor_visual_snapshots);
  assert.deepEqual(saved.script,project.script);assert.deepEqual(saved.scenes,project.scenes);assert.deepEqual(saved.clips,project.clips);
  assert.equal(saved.revision,project.revision,'Editor preferences alone do not change the creative revision');
  assert.deepEqual(await Promise.all(['script','storyboard'].map(stage=>CloudWorkflow.fingerprint(saved,stage))),fingerprints);
  assert.deepEqual(paid,[]);
});

test('retired decorative labels stay disabled through create, old read projections, save, restore and import',async t=>{
  const env=await fixture(t),paid=forbidPaidCalls(t),created=await draft(env);
  assert.equal(created.settings.brand_ai_label,false);assert.equal(created.settings.brand_motto,false);
  const legacy=clone(created);legacy.settings.brand_ai_label=true;legacy.settings.effects_plan={version:1,style:'auto',duration:12,scenes:[{scene_id:legacy.scenes[0].id,index:1,start:0,duration:12,effects:[{kind:'push_in',delivery:'export',start:0,duration:12},{kind:'chime',delivery:'export',start:1,duration:.2,gain:.025}]}]};
  await CloudDB.put(env,'projects',legacy);
  const snapshot=await CloudDB.put(env,'versions',{id:'old-presentation-snapshot',project_id:legacy.id,label:'旧包装稿',project_revision:legacy.revision,snapshot:legacy});
  const rawBefore=await CloudDB.get(env,'projects',legacy.id),historyBefore=await CloudDB.get(env,'versions',snapshot.id);
  const direct=await call(env,`/api/projects/${legacy.id}`),bootstrap=await call(env,`/api/bootstrap?project_id=${legacy.id}`),download=await call(env,`/api/projects/${legacy.id}/download`),versions=await call(env,`/api/projects/${legacy.id}/versions`);
  for(const project of [direct,bootstrap.project,bootstrap.projects.find(p=>p.id===legacy.id),download.project,versions.find(v=>v.id===snapshot.id).snapshot])assert.equal(project.settings.brand_ai_label,false);
  assert.deepEqual(await CloudDB.get(env,'projects',legacy.id),rawBefore,'Read projections do not rewrite historical storage');
  assert.deepEqual(await CloudDB.get(env,'versions',snapshot.id),historyBefore);
  const saved=await call(env,`/api/projects/${legacy.id}`,{expected_revision:legacy.revision,settings:{brand_ai_label:true}},'PATCH');
  assert.equal(saved.settings.brand_ai_label,false);assert.equal(saved.settings.effects_plan.presentation_version,3);
  assert(!saved.settings.effects_plan.scenes.flatMap(scene=>scene.effects).some(effect=>effect.delivery==='export'));
  const restored=await call(env,`/api/projects/${legacy.id}/versions/${snapshot.id}/restore`,{expected_revision:saved.revision});
  assert.equal(restored.settings.brand_ai_label,false);assert.equal(restored.settings.effects_plan.version,2);
  assert.deepEqual(restored.scenes,legacy.scenes);assert.deepEqual(restored.clips,legacy.clips);
  const form=new FormData();form.set('file',new File([JSON.stringify({project:legacy})],'historical.json',{type:'application/json'}));
  const response=await CloudAPI.handle(new Request('https://studio.example/api/projects/import',{method:'POST',body:form}),env,{}),imported=await response.json();
  assert.equal(response.status,201);assert.notEqual(imported.id,legacy.id);assert.equal(imported.settings.brand_ai_label,false);assert.equal(imported.settings.effects_plan.presentation_version,3);
  assert.deepEqual(paid,[]);
});

test('brand display flags reject truthy non-booleans and cannot re-enable the retired label',async t=>{
  const env=await fixture(t),project=await draft(env);
  for(const flag of ['brand_ai_label','brand_motto'])for(const value of ['true',1,{},null]){
    await assert.rejects(call(env,'/api/projects',{name:'无效展示开关',settings:{[flag]:value}}),error=>error.status===400);
    await assert.rejects(call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{[flag]:value}},'PATCH'),error=>error.status===400);
  }
  const requested=await call(env,'/api/projects',{name:'已停用的装饰开关',settings:{brand_ai_label:true}});
  assert.equal(requested.settings.brand_ai_label,false);
  assert.equal((await CloudDB.get(env,'projects',project.id)).revision,project.revision);
});

test('delegated caption rebuild projects use the same retired-label projection as ordinary reads',async t=>{
  const env=await fixture(t),paid=forbidPaidCalls(t),project=await draft(env);
  const video=await CloudDB.put(env,'assets',{id:'caption_native_fixture',kind:'video',url:'/media/outputs/fixture/video.mp4',duration:12,has_audio:true});
  project.settings={...project.settings,generation_scope:'scenes',brand_ai_label:true};
  project.clips=[{id:'caption_native_clip',track:'video',asset_id:video.id,scene_id:project.scenes[0].id,start:0,duration:12,native_audio:true,enabled:true}];
  await CloudDB.put(env,'projects',project);
  const response=await api(env,`/api/projects/${project.id}/captions/rebuild`,{expected_revision:project.revision});
  assert.equal(response.status,200);assert.equal(response.data.settings.brand_ai_label,false);
  assert(response.data.clips.some(clip=>clip.track==='text'));assert.deepEqual(response.data.clips.find(clip=>clip.track==='video'),project.clips[0]);
  assert.equal(response.data.revision,project.revision+1);assert.deepEqual(paid,[]);
});

test('delegated job projection preserves empty credential placeholders but never exposes private snapshots or nested secrets',async t=>{
  const env=await fixture(t),project=await draft(env),secret='private-response-sentinel';
  const job=await CloudDB.put(env,'jobs',{id:'private_failed_job',project_id:project.id,kind:'voice',status:'failed',_draft:{settings:{api_key:secret}},options:{token:secret},result:{project_patch:{settings:{brand_ai_label:true,credentials:{secret},api_key:secret,brand_mark:false}}}});
  const before=await CloudDB.get(env,'jobs',job.id);
  for(const output of [await call(env,`/api/jobs/${job.id}`),await call(env,`/api/jobs/${job.id}/cancel`,{})]){
    assert.equal(output._draft,undefined);assert.equal(output.options.token,undefined);assert.equal(output.result.project_patch.settings.credentials,undefined);
    assert.equal(output.result.project_patch.settings.brand_ai_label,false);assert.equal(output.result.project_patch.settings.brand_mark,false);
    assert(!JSON.stringify(output).includes(secret));
  }
  assert.deepEqual(await CloudDB.get(env,'jobs',job.id),before,'Public redaction never alters stored recovery data');
  const settings=await call(env,'/api/settings');assert.equal(settings.llm.api_key,'');assert.equal(settings.publish.token,'');
});

test('content-type and region validation rejects explicit illegal values on create and PATCH',async t=>{
  const env=await fixture(t),project=await draft(env);
  for(const field of ['content_type','content_region'])for(const value of ['invented',null,false,0,'',[],{}])await t.test(field+' = '+JSON.stringify(value),async()=>{
    const before=await CloudDB.list(env,'projects');
    await assert.rejects(call(env,'/api/projects',{name:'无效内容参数',settings:{[field]:value}}),error=>error.status===400);
    await assert.rejects(call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{...project.settings,[field]:value}},'PATCH'),error=>error.status===400);
    assert.deepEqual(await CloudDB.list(env,'projects'),before);
  });
  const defaults=await call(env,'/api/projects',{name:'省略时使用有效默认范围'});assert.equal(defaults.settings.content_type,'business_story');assert.equal(defaults.settings.content_region,'national');
});

test('brand-intro creation requires a request identity and accepts no caller-owned template overrides',async t=>{
  const env=await fixture(t),before=await CloudDB.list(env,'projects');
  for(const data of [{},{request_id:''},{request_id:42},{request_id:'bad\0identity'},{request_id:'x'.repeat(129)},{request_id:'valid-brand-request',name:'绕过固定模板'}])await assert.rejects(call(env,'/api/projects/brand-intro',data),error=>error.status===400);
  assert.deepEqual(await CloudDB.list(env,'projects'),before);
});

test('only the real XiaoDu TTS2 profile receives exact 小都 and 子都 pronunciation entries',()=>{
  const host={id:'xiaodu',name:'小都',voice:clone(viviVoice)},before=clone(host);
  const profile=CloudProviders.speechProfile(textConfig,host,{}, {silence_duration:1000});
  assert.deepEqual(profile.additions.pronunciation_dict,{tone:['小都/(xiao3)(du1)','子都/(zi3)(du1)']});assert.equal(profile.pronunciation_version,'zidu-brand-v1');
  assert.deepEqual(profile.additions.pronunciation_dict.tone.map(entry=>entry.split('/')[0]),['小都','子都']);assert.ok(!profile.additions.pronunciation_dict.tone.some(entry=>entry.startsWith('都/')));
  assert.equal(profile.voice_id,viviVoice.voiceId);assert.equal(profile.model,viviVoice.model);assert.deepEqual(profile.voice_settings,{speed:1,volume:1,pitch:0});assert.equal(profile.additions.silence_duration,1000);assert.deepEqual(host,before);
  for(const impostor of [{id:'other_actor',name:'小都',voice:clone(viviVoice)},{name:'小都',voice:clone(viviVoice)}]){
    const other=CloudProviders.speechProfile(textConfig,impostor);
    assert.equal(other.additions.pronunciation_dict,undefined);assert.equal(other.pronunciation_version,undefined);assert.equal(other.voice_id,viviVoice.voiceId);
  }
});

test('existing TTS3 profiles stay structurally unchanged for other actors and old XiaoDu voices',()=>{
  const voice={voiceId:'multi_female_yingtaowanzi_v3_uranus_bigtts',model:'doubao-seed-tts-3.0',speed:1.12,volume:.9,pitch:1};
  const expected={version:1,adapter:'doubao-tts-v3-streaming',service_url:'https://voice.cn-beijing.volces.com',voice_id:voice.voiceId,model:voice.model,language_code:'zh',output_format:{format:'mp3',sample_rate:24000,bit_rate:160000},voice_settings:{speed:1.12,volume:.9,pitch:1},enable_subtitle:true};
  for(const id of ['owner','xiaodu']){
    const actor={id,name:id==='owner'?'店主':'小都',voice:clone(voice)},before=clone(actor);
    assert.deepEqual(CloudProviders.speechProfile(textConfig,actor),expected);
    assert.deepEqual(CloudProviders.speechProfile({...textConfig,base_url:'https://openspeech.bytedance.com',model:'doubao-seed-tts-2.0'},actor),expected,'A changed workspace default cannot migrate a bound TTS3 voice');
    assert.deepEqual(actor,before);
  }
});
