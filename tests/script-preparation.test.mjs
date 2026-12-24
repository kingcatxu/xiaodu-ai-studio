import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudBranding} from '../worker/branding.js';
import {CloudJobs} from '../worker/jobs.js';
import {variedTopics} from './casting-topic-fixtures.mjs';
import {asLegacyProject} from './legacy-fixtures.mjs';

async function call(env,path,data={},method='POST'){
  return(await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{})).json();
}
async function fixture(t,{pending=true,configured=false}={}){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-script-preparation-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);
  await call(env,'/api/settings',{llm:{api_key:'script-preparation-test-key',model:'script-preparation-test-model'},...(configured?{tts:{api_key:'script-preparation-voice-key'},happywan:{base_url:'https://script-preparation.cn-beijing.maas.aliyuncs.com',model:'happywan-prime',api_key:'script-preparation-video-key'}}:{})},'PATCH');
  await CloudDB.put(env,'knowledge',{id:'appointment_context',title:'诊所预约测试资料',content:'本测试仅涉及预约沟通，不陈述政策结论。',status:'verified'});
  const actor=await CloudDB.get(env,'actors','xiaodu');
  const project=await call(env,'/api/projects',{name:'诊所预约的误会',format:'情景剧',settings:{planned_duration:30,production_brief:'诊所前台，两位客户被安排到同一时段，小都协调医生重新安排预约。',script_needs_rewrite:pending},script:{body:'小都：这一版旧稿和原有配音应该一直保留到新稿完整成功。',mode:'manual',source_ids:[]},scenes:[{id:'preserved_old_scene',actor_id:'xiaodu',text:'这一版旧稿和原有配音应该一直保留到新稿完整成功。',caption:'保留旧稿',duration:6,asset_id:actor.portrait_asset_id}],clips:[]});
  return {env,project:await asLegacyProject(env,project)};
}
function stub(t,methods){for(const[name,method]of Object.entries(methods)){const before=CloudProviders[name];CloudProviders[name]=method;t.after(()=>{CloudProviders[name]=before;});}}
async function advance(env,job){return call(env,`/api/jobs/${job.id}/advance`);}
async function drive(env,job){for(let n=0;n<20&&['queued','running'].includes(job.status);n++)job=await advance(env,job);return job;}
function scriptResponse(overrides={}){
  return {title:'诊所预约的误会',hook:'小都：大家好，我是小都。',body:'唐医生：两位客人都到了，可是预约怎么挤在一起？\n小都：先说明等待时间，再和两位协商分开安排。',cta:'小都：关注小都，企业经营不迷路。',casting:[{actor_id:'xiaodu',reason:'协调沟通'},{actor_id:'doctorTang',reason:'诊所负责人处理预约'}],source_ids:[],scene_directions:[{line:1,actor_id:'doctorTang',setting:'诊所前台的预约登记台',action:'唐医生看向两位等待的客人，再把预约本放到柜台上',camera:'预约本特写切到医生中景',effect_hint:'预约冲突处短促推近'},{line:2,actor_id:'xiaodu',setting:'同一诊所前台',action:'小都向客人解释等待顺序，示意医生调整预约',camera:'双人中景保持连续',effect_hint:''}],...overrides};
}
const response=(data,callNumber=1)=>({data,model:'script-preparation-test-model',request_id:'script-request-'+callNumber,usage:{prompt_tokens:40+callNumber,completion_tokens:20+callNumber,total_tokens:60+callNumber*2}});

test('a single script job prepares dialogue atomically and keeps old work until both stages succeed',async t=>{
  const{env,project}=await fixture(t);let texts=0;
  stub(t,{chatJSON:async(config,system,payload)=>{texts++;assert.match(payload.task,/scene_directions/);return response(scriptResponse());},speech:async()=>{throw new Error('must not synthesize');},submitHappyWan:async()=>{throw new Error('must not create video');}});
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'script',request_id:'atomic-script-prepare-001'});
  assert.deepEqual(job.steps.map(step=>step.kind),['script','storyboard']);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
  job=await advance(env,job);assert.equal(job.status,'running');assert.equal(job.step_index,1);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project,'a completed text stage cannot expose new script with old dialogue');
  job=await advance(env,job);assert.equal(job.status,'completed',job.error);assert.equal(texts,1);
  const saved=await CloudDB.get(env,'projects',project.id),body=saved.scenes.filter(scene=>!scene.brand_role);
  assert.equal(saved.revision,project.revision+1);assert.equal(saved.settings.script_needs_rewrite,false);assert.equal(saved.scenes.length,4);assert.equal(body[0].actor_id,'doctorTang');assert.match(body[0].text,/预约/);assert.doesNotMatch(body[0].text,/柜台|特写/);
  assert.equal(body[0].direction.setting,'诊所前台的预约登记台');assert.match(body[0].prompt,/预约本放到柜台上/);assert.doesNotMatch(body[0].prompt,/财税咨询工作室/);
  assert.equal(job.result.project_patch.scenes[1].text,body[0].text);assert.equal(job.result.project_patch.settings.script_needs_rewrite,false);
  const replay=await call(env,'/api/jobs',{project_id:project.id,kind:'script',request_id:'atomic-script-prepare-001'});assert.equal(replay.id,job.id);assert.equal(texts,1);
});

test('storyboard failure and retry retain the paid script checkpoint without overwriting the old draft',async t=>{
  const{env,project}=await fixture(t);let texts=0;stub(t,{chatJSON:async()=>{texts++;return response(scriptResponse());}});
  let job=await advance(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));
  const originalEnsure=CloudBranding.ensure;t.after(()=>{CloudBranding.ensure=originalEnsure;});CloudBranding.ensure=()=>{throw new Error('local storyboard interrupted');};
  job=await advance(env,job);assert.equal(job.status,'failed');assert.equal(job.step_index,1);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
  CloudBranding.ensure=originalEnsure;job=await call(env,`/api/jobs/${job.id}/retry`);job=await drive(env,job);
  assert.equal(job.status,'completed',job.error);assert.equal(texts,1);assert.equal((await CloudDB.get(env,'projects',project.id)).settings.script_needs_rewrite,false);
});

test('old script checkpoints gain the missing storyboard on retry and revision-conflict fork',async t=>{
  for(const recovery of ['retry','fork'])await t.test(recovery,async t=>{
    const{env,project}=await fixture(t);let texts=0;stub(t,{chatJSON:async()=>{texts++;return response(scriptResponse());}});
    let job=await advance(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));
    const stored=await CloudDB.get(env,'jobs',job.id);stored.steps=stored.steps.slice(0,1);stored.status='failed';stored.error='legacy boundary interruption';await CloudDB.put(env,'jobs',stored);
    if(recovery==='fork')await CloudDB.updateProject(env,project.id,{name:'原作品后来已编辑'},project.revision);
    job=await call(env,`/api/jobs/${job.id}/${recovery}`);assert.deepEqual(job.steps.map(step=>step.kind),['script','storyboard']);assert.equal(job.step_index,1);
    job=await drive(env,job);assert.equal(job.status,'completed',job.error);assert.equal(texts,1);
    const saved=await CloudDB.get(env,'projects',job.project_id);assert.equal(saved.scenes.length,4);assert.equal(saved.settings.script_needs_rewrite,false);
    if(recovery==='fork'){assert.notEqual(job.project_id,project.id);const source=await CloudDB.get(env,'projects',project.id);assert.equal(source.name,'原作品后来已编辑');assert.ok(source.scenes.some(scene=>scene.id==='preserved_old_scene'));}
  });
});

test('pending rewrite blocks standalone media and cannot be bypassed with false pipeline options',async t=>{
  const{env,project}=await fixture(t,{configured:true});let texts=0,voices=0,videos=0;
  stub(t,{chatJSON:async()=>{texts++;return response(scriptResponse());},speech:async()=>{voices++;throw new Error('must not synthesize yet');},submitHappyWan:async()=>{videos++;throw new Error('must not submit yet');}});
  for(const kind of ['voice','video','storyboard'])await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind}),error=>error.status===409&&/故事方向已变化/.test(error.message));
  assert.equal((await CloudDB.list(env,'jobs')).length,0);assert.equal(texts+voices+videos,0);
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{regenerate_script:false,regenerate_storyboard:false,render:false},request_id:'forced-rewrite-pipeline-001'});
  assert.equal(job.options.regenerate_script,true);assert.deepEqual(job.steps.slice(0,2).map(step=>step.kind),['script','storyboard']);
  job=await advance(env,job);job=await advance(env,job);assert.equal(job.step_index,2);assert.equal(texts,1);assert.equal(voices+videos,0);
  const stored=await CloudDB.get(env,'jobs',job.id);assert.equal(stored._draft.settings.script_needs_rewrite,false);assert.match(stored._draft.scenes[1].text,/预约/);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
  await call(env,`/api/jobs/${job.id}/cancel`);
});

test('standalone media and storyboard reject options-only type or region conversions without any provider call',async t=>{
  const{env,project}=await fixture(t,{pending:false,configured:true});let calls=0;
  stub(t,{chatJSON:async()=>{calls++;throw new Error('must reject before writing');},speech:async()=>{calls++;throw new Error('must reject before TTS');},submitHappyWan:async()=>{calls++;throw new Error('must reject before video');}});
  for(const kind of ['voice','video','storyboard'])for(const options of [{content_type:'knowledge_explainer'},{content_region:'shenzhen'}])await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind,options}),error=>error.status===409&&/内容类型或地区.*不一致/.test(error.message));
  assert.equal(calls,0);assert.equal((await CloudDB.list(env,'jobs')).length,0);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
});

test('pipeline scope overrides force writing and check the new knowledge scope before spending on media',async t=>{
  const{env,project}=await fixture(t,{pending:false,configured:true});let texts=0,voices=0,videos=0;
  stub(t,{chatJSON:async(config,system,payload)=>{texts++;assert.equal(payload.content_type,'knowledge_explainer');assert.equal(payload.content_region,'shenzhen');assert.equal(payload.brand_context.evidence_policy.require_evidence_package,true);return response(scriptResponse());},speech:async()=>{voices++;throw new Error('knowledge without evidence cannot reach TTS');},submitHappyWan:async()=>{videos++;throw new Error('knowledge without evidence cannot reach video');}});
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{content_type:'knowledge_explainer',content_region:'shenzhen',regenerate_script:false,regenerate_storyboard:false,render:false}});
  assert.deepEqual(job.steps.slice(0,2).map(step=>step.kind),['script','storyboard']);assert.equal(job.options.regenerate_script,true);assert.equal(job.options.regenerate_storyboard,true);
  const queued=await CloudDB.get(env,'jobs',job.id);assert.equal(queued._draft.settings.content_type,'knowledge_explainer');assert.equal(queued._draft.settings.content_region,'shenzhen');assert.equal(queued._draft.settings.script_needs_rewrite,true);
  job=await drive(env,job);assert.equal(job.status,'failed');assert.equal(texts,1);assert.equal(voices,0);assert.equal(videos,0);assert.ok(job.content_review.findings.some(item=>item.code==='KNOWLEDGE_SOURCE_REQUIRED'));
  const stored=await CloudDB.get(env,'jobs',job.id);assert.equal(stored._draft.script.content_type,'knowledge_explainer');assert.equal(stored._draft.script.content_region,'shenzhen');assert.equal(stored._draft.settings.script_needs_rewrite,false);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project,'failed converted production keeps the original project and original scope');
});

test('script scope conversion commits only after matching dialogue succeeds and stays idempotent',async t=>{
  const{env,project}=await fixture(t,{pending:false});let texts=0;
  stub(t,{chatJSON:async(config,system,payload)=>{texts++;assert.equal(payload.content_type,'brand_intro');assert.equal(payload.content_region,'shenzhen');assert.deepEqual(payload.actors.map(actor=>actor.id),['xiaodu']);return response({title:'品牌介绍',body:'小都：这里是深圳市子都信息咨询有限公司。\n小都：我们提供财税代理与工商代办服务。',casting:[{actor_id:'xiaodu',reason:'品牌主持人'}],source_ids:[]});}});
  const payload={project_id:project.id,kind:'script',request_id:'scope-conversion-script-001',options:{content_type:'brand_intro',content_region:'shenzhen'}};
  let job=await advance(env,await call(env,'/api/jobs',payload));assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
  job=await advance(env,job);assert.equal(job.status,'completed',job.error);const saved=await CloudDB.get(env,'projects',project.id);assert.equal(saved.settings.content_type,'brand_intro');assert.equal(saved.settings.content_region,'shenzhen');assert.equal(saved.settings.script_needs_rewrite,false);assert.ok(saved.scenes.every(scene=>scene.actor_id==='xiaodu'));
  const replay=await call(env,'/api/jobs',payload);assert.equal(replay.id,job.id);assert.equal(texts,1);
});

test('legacy queued media cannot use a mismatched scope while topic discovery stays independent',async t=>{
  const{env,project}=await fixture(t,{pending:false,configured:true});let voices=0;
  stub(t,{speech:async()=>{voices++;throw new Error('must stop the old mismatched job');},chatJSON:async(config,system,payload)=>{assert.equal(payload.brand_context.content_type,'knowledge_explainer');return response({topics:variedTopics()});}});
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'voice'});const stored=await CloudDB.get(env,'jobs',job.id);stored.options.content_type='knowledge_explainer';await CloudDB.put(env,'jobs',stored);
  job=await advance(env,job);assert.equal(job.status,'failed');assert.match(job.error,/内容类型或地区.*不一致/);assert.equal(voices,0);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
  const topics=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'topics',options:{content_type:'knowledge_explainer',content_region:'shenzhen',count:6}}));assert.equal(topics.status,'completed',topics.error);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project,'topic scope does not rewrite the saved work or its settings');
});

test('older manual scripts keep their specific production setting when directions are absent',async t=>{
  const{env,project}=await fixture(t,{pending:false});
  const job=await call(env,'/api/jobs',{project_id:project.id,kind:'storyboard'});assert.equal(job.status,'completed',job.error);
  const saved=await CloudDB.get(env,'projects',project.id),scene=saved.scenes.find(scene=>!scene.brand_role);assert.equal(scene.direction.source,'brief');assert.match(scene.prompt,/诊所前台/);assert.doesNotMatch(scene.prompt,/财税咨询工作室/);assert.equal(scene.text,project.scenes.find(scene=>!scene.brand_role).text);
});

test('an explicitly selected new topic reaches the writer before its matching topic ID is saved',async t=>{
  const{env,project}=await fixture(t);await CloudDB.put(env,'topics',{id:'old_topic',title:'旧退款故事',angle:'旧选题'});await CloudDB.put(env,'topics',{id:'new_topic',title:'诊所预约冲突',angle:'新的诊所前台故事'});await CloudDB.updateProject(env,project.id,{topic_id:'old_topic'},project.revision);
  stub(t,{chatJSON:async(config,system,payload)=>{assert.equal(payload.topic.id,'new_topic');assert.equal(payload.topic.title,'诊所预约冲突');return response(scriptResponse());}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script',options:{topic_id:'new_topic'}}));assert.equal(job.status,'completed',job.error);assert.equal((await CloudDB.get(env,'projects',project.id)).topic_id,'new_topic');
});

test('one explicit budget repair preserves cast and sources and records both model usages',async t=>{
  const{env,project}=await fixture(t);let texts=0;
  const source=(await CloudDB.list(env,'knowledge'))[0].id;
  stub(t,{chatJSON:async(config,system,payload)=>{texts++;if(texts===1)return response(scriptResponse({body:'唐医生：'+'约'.repeat(42)+'\n小都：'+'排'.repeat(41),source_ids:[source]}),1);assert.equal(payload.repair.attempt,1);assert.equal(payload.repair.measured.body_characters,83);assert.deepEqual(payload.original_script.casting.actor_ids,['xiaodu','doctorTang']);return response(scriptResponse({source_ids:[source]}),2);},speech:async()=>{throw new Error('must not synthesize');},submitHappyWan:async()=>{throw new Error('must not submit');}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'completed',job.error);assert.equal(texts,2);
  assert.equal(job.model_usage.repair_count,1);assert.deepEqual(job.model_usage.attempts.map(item=>item.request_id),['script-request-1','script-request-2']);assert.deepEqual(job.model_usage.usage,{prompt_tokens:83,completion_tokens:43,total_tokens:126});assert.equal(job.model_usage.attempts[0].validation.ok,false);assert.equal(job.model_usage.attempts[1].validation.ok,true);assert.match(job.steps[0].message,/已进行 1 次字数修订/);
  const saved=await CloudDB.get(env,'projects',project.id);assert.deepEqual(saved.script.source_ids,[source]);assert.deepEqual(saved.script.casting.actor_ids,['xiaodu','doctorTang']);assert.equal(saved.script.generation.repair_count,1);
});

test('each content type sends consistent system and user directions on initial writing and its one budget repair',async t=>{
  const cases=[
    ['business_story','经营故事','诊所预约冲突','诊所前台预约撞期，小都现场协调顺序。','先向两位客人说明等待情况，再一起商量先后顺序。','医生重新安排预约时间，客人确认以后都松了口气。'],
    ['brand_intro','品牌介绍','公司与服务介绍','介绍深圳市子都信息咨询有限公司、财税代理与工商代办服务。','这里是深圳市子都信息咨询有限公司。','我们提供财税代理与工商代办服务。'],
    ['knowledge_explainer','财税工商知识讲解','先明确适用条件','讲清查阅财税依据前应确认的主体、地域、时间与条件，缺证据写notes。','先确认企业主体地区与业务发生时间，再查适用条件。','依据还未核实就先标清问题，不能直接给确定结论。'],
  ];
  const oldConflictDirectives=/完成口语冲突与转折|围绕一个正在发生的冲突|根据选题的 conflict、story_structure、hook_type 写小都参与解决问题的剧情/;
  for(const[type,label,title,brief,first,second]of cases)await t.test(type,async t=>{
    const{env,project}=await fixture(t);await CloudDB.updateProject(env,project.id,{name:title,settings:{...project.settings,content_type:type,production_brief:brief}},project.revision);let calls=0;
    stub(t,{chatJSON:async(config,system,payload)=>{
      calls++;assert.equal(payload.content_type,type);assert.match(system,new RegExp('本片是'+label));assert.match(payload.requirements,new RegExp('本片是'+label));assert.match(system,/format 只描述表现方式，不改变内容类型的目标/);
      const userDirectives=[payload.task,payload.requirements,payload.casting_requirements,payload.repair_requirements,...payload.brand_context.writing_rules].filter(Boolean).join('\n');
      assert.doesNotMatch(system,oldConflictDirectives);assert.doesNotMatch(userDirectives,oldConflictDirectives);
      assert.match(payload.requirements,/大家好，我是小都/);assert.match(payload.requirements,/关注小都，企业经营不迷路/);assert.equal(payload.speech_budget.body_character_budget,80);
      if(type==='business_story'){
        for(const instructions of [system,userDirectives]){assert.match(instructions,/具体经营处境中正在发生的冲突/);assert.match(instructions,/不同的人物行动与结果/);}
        assert.match(payload.task,/场景跟随本次故事/);if(calls===2)assert.match(payload.repair_requirements,/核心冲突/);
      }else{
        for(const instructions of [system,userDirectives]){assert.doesNotMatch(instructions,/围绕一个具体经营处境中正在发生的冲突|根据选题的 conflict|在这些短句内完成一个具体冲突与转折|保留同一故事、核心冲突/);}
        if(type==='brand_intro'){
          for(const instructions of [system,userDirectives]){assert.match(instructions,/公司正式名称/);assert.match(instructions,/财税代理与工商代办/);assert.match(instructions,/不得编造经营冲突、客户案例/);}
          assert.match(payload.task,/场景与动作服务品牌介绍/);assert.deepEqual(payload.actors.map(actor=>actor.id),['xiaodu']);if(calls===2)assert.match(payload.repair_requirements,/保留原公司正式名称/);
        }else{
          for(const instructions of [system,userDirectives]){assert.match(instructions,/从观众遇到的一件事讲起。依据已提供且有效的来源，讲答案时带上适用主体、地域、时间与必要条件/);assert.match(instructions,/待核对项写入 notes/);assert.match(instructions,/不用虚构剧情替代知识解释/);}
          assert.match(payload.task,/不另编戏剧情节/);assert.match(payload.casting_requirements,/小都固定主讲/);if(calls===2)assert.match(payload.repair_requirements,/保留适用主体、地区、时间、必要条件/);
        }
      }
      if(calls===1)return response({title,body:'小都：'+'字'.repeat(81),casting:[{actor_id:'xiaodu',reason:'栏目主讲'}],source_ids:[]},1);
      assert.equal(payload.repair.attempt,1);return response({title,body:`小都：${first}\n小都：${second}`,casting:[{actor_id:'xiaodu',reason:'栏目主讲'}],source_ids:[],notes:type==='knowledge_explainer'?'暂无可核实政策依据，具体政策结论与适用条件待补充。':''},2);
    }});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'completed',job.error);assert.equal(calls,2);assert.equal(job.model_usage.repair_count,1);
  });
});

test('budget repair cannot replace the cast or lose citations and a transport failure is not retried again',async t=>{
  for(const scenario of ['cast','sources','transport'])await t.test(scenario,async t=>{
    const{env,project}=await fixture(t);let texts=0;const source=(await CloudDB.list(env,'knowledge'))[0].id;
    stub(t,{chatJSON:async()=>{texts++;if(texts===1)return response(scriptResponse({body:'唐医生：'+'约'.repeat(42)+'\n小都：'+'排'.repeat(41),source_ids:[source]}),1);if(scenario==='transport')throw Object.assign(new Error('文本修订服务暂不可用'),{status:502});if(scenario==='cast')return response({title:'不能替换演员',body:'小都：先说明等待时间，再和两位协商分开安排。',casting:[{actor_id:'xiaodu',reason:'主持人'}],source_ids:[source]},2);return response(scriptResponse({source_ids:[]}),2);},speech:async()=>{throw new Error('must not synthesize');}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'failed');assert.equal(texts,2);assert.equal(job.model_usage.repair_count,1);assert.equal(job.model_usage.attempts.length,2);assert.match(job.error,/已进行 1 次字数修订/);assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
    await advance(env,job);assert.equal(texts,2);
  });
});

test('brand introductions use only XiaoDu and real brand facts without inventing citations or changing voice',async t=>{
  const{env,project}=await fixture(t);const before=await CloudDB.get(env,'actors','xiaodu');
  const updated=await CloudDB.updateProject(env,project.id,{settings:{...project.settings,content_type:'brand_intro',content_region:'national'}},project.revision);
  stub(t,{chatJSON:async(config,system,payload)=>{assert.equal(payload.brand_context.company.name,'深圳市子都信息咨询有限公司');assert.deepEqual(payload.brand_context.company.services,['财税代理','工商代办']);assert.equal(payload.content_type,'brand_intro');assert.equal(payload.brand_context.evidence_policy.require_evidence_package,false);assert.deepEqual(payload.actors.map(actor=>actor.id),['xiaodu']);return response({title:'公司介绍',body:'小都：这里是深圳市子都信息咨询有限公司。\n小都：我们提供财税代理与工商代办服务。',casting:[{actor_id:'xiaodu',reason:'品牌主持人'}],source_ids:[]});}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:updated.id,kind:'script',options:{casting_mode:'manual',actor_ids:['doctorTang']}}));assert.equal(job.status,'completed',job.error);
  const saved=await CloudDB.get(env,'projects',project.id);assert.ok(saved.scenes.every(scene=>scene.actor_id==='xiaodu'));assert.equal(saved.script.content_type,'brand_intro');assert.deepEqual(saved.script.source_ids,[]);assert.deepEqual((await CloudDB.get(env,'actors','xiaodu')).voice,before.voice);
  const review=await CloudJobs.checkProject(saved,env);assert.equal(review.findings.some(item=>['CLAIM_WITHOUT_SOURCE','KNOWLEDGE_SOURCE_REQUIRED','NO_SOURCE'].includes(item.code)),false);assert.ok(review.findings.some(item=>item.code==='CLOTHING_LOGO_REVIEW'&&item.level==='info'));
});

test('pre-media checks stop unsupported facts, company qualifications, nonofficial evidence and clear region conflicts before TTS',async t=>{
  const cases=[
    ['knowledge without evidence','knowledge_explainer','national','这次先说明主体和时间，再讲清楚具体处理方式。',null,'KNOWLEDGE_SOURCE_REQUIRED'],
    ['unsupported tax claim','business_story','national','这个税率是3%，所有企业一律适用。',null,'CLAIM_WITHOUT_SOURCE'],
    ['qualification cannot borrow tax evidence','brand_intro','national','我们拥有代理记账许可证，是官方指定代理机构。',{url:'https://www.chinatax.gov.cn/',region:'全国'},'QUALIFICATION_WITHOUT_SOURCE'],
    ['third party is not primary evidence','knowledge_explainer','national','这次先说明主体和时间，再讲清楚具体处理方式。',{url:'https://tax-example.invalid/guide',region:'全国'},'KNOWLEDGE_SOURCE_REQUIRED'],
    ['lookalike government host','knowledge_explainer','national','这次先说明主体和时间，再讲清楚具体处理方式。',{url:'https://www.chinatax.gov.cn.example.invalid/guide',region:'全国'},'KNOWLEDGE_SOURCE_REQUIRED'],
    ['local rules are not nationwide','knowledge_explainer','national','这次先说明主体和时间，再讲清楚具体处理方式。',{url:'https://shenzhen.chinatax.gov.cn/',region:'深圳'},'SOURCE_REGION_MISMATCH'],
    ['another city is not Shenzhen','knowledge_explainer','shenzhen','这次先说明主体和时间，再讲清楚具体处理方式。',{url:'https://beijing.chinatax.gov.cn/',region:'北京'},'SOURCE_REGION_MISMATCH'],
  ];
  for(const[name,contentType,region,text,evidence,code]of cases)await t.test(name,async t=>{
    const{env,project}=await fixture(t,{pending:false,configured:true});let voices=0;
    if(evidence)await CloudDB.put(env,'knowledge',{id:'review_evidence',title:'测试用已核验资料',status:'verified',content:'测试资料正文。',...evidence});
    const body=project.scenes.find(scene=>!scene.brand_role);await CloudDB.updateProject(env,project.id,{settings:{...project.settings,content_type:contentType,content_region:region},script:{body:'小都：'+text,source_ids:evidence?['review_evidence']:[],mode:'manual'},scenes:[{...body,text,caption:text}]},project.revision);
    stub(t,{speech:async()=>{voices++;throw new Error('must stop before a paid TTS call');}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'voice'}));assert.equal(job.status,'failed');assert.match(job.error,/配音前内容检查/);assert.equal(voices,0);assert.equal(job.content_review.facts_verified,false);assert.ok(job.content_review.findings.some(item=>item.code===code));
  });
});

test('ordinary business money, questions and explicit denials are not fabricated policy assertions',async t=>{
  const{env,project}=await fixture(t,{pending:false});
  const allowed=[
    ['business_story','这个客户还欠2万元尾款，我们先约好付款安排。'],
    ['business_story','这笔业务的税率是不是3%，适用条件是什么？'],
    ['brand_intro','我们不保证包过，不承诺保证合规。'],
    ['business_story','老板，别人说「包过」，这种话别信。'],
    ['business_story','官方指定代理机构？别信。'],
    ['brand_intro','我们不是官方指定代理机构，也没有取得代理记账许可证。'],
    ['brand_intro','我们提供财税代理和工商代办服务，具体情况先沟通。'],
  ];
  for(const[type,text]of allowed){const review=await CloudJobs.checkProject({...project,settings:{...project.settings,content_type:type},script:{body:'小都：'+text,source_ids:[]},scenes:[{...project.scenes.find(scene=>!scene.brand_role),text,caption:text}]},env);assert.equal(review.findings.some(item=>['CLAIM_WITHOUT_SOURCE','ABSOLUTE_PROMISE','QUALIFICATION_WITHOUT_SOURCE','BRAND_INTRO_POLICY'].includes(item.code)),false,text);}
  for(const text of ['别人说包过，这种话别信，我们才包过。','别人说包过，别信他，我们包过。']){
    const review=await CloudJobs.checkProject({...project,settings:{...project.settings,content_type:'business_story'},script:{body:'小都：'+text,source_ids:[]},scenes:[{...project.scenes.find(scene=>!scene.brand_role),text,caption:text}]},env);
    assert.ok(review.findings.some(item=>item.code==='ABSOLUTE_PROMISE'),text);
  }
  const source={id:'official_evidence',title:'已人工核验的官方原文测试记录',url:'https://www.samr.gov.cn/',region:'全国',status:'verified',content:'本测试只核对记录、域名和地区，不宣称完成语义事实审核。'};await CloudDB.put(env,'knowledge',source);
  const review=await CloudJobs.checkProject({...project,settings:{...project.settings,content_type:'knowledge_explainer',content_region:'shenzhen'},script:{body:'小都：先说明主体和时间，再根据已核实的依据讨论。',source_ids:[source.id]}},env);assert.equal(review.findings.some(item=>['KNOWLEDGE_SOURCE_REQUIRED','SOURCE_REGION_MISMATCH'].includes(item.code)),false);assert.equal(review.status,'pending');
});

test('cleared automatic visual prompts use the current brief when submitting a new HappyWan story',async t=>{
  const{env,project}=await fixture(t,{pending:false,configured:true}),actor=await CloudDB.get(env,'actors','xiaodu'),asset=await CloudDB.get(env,'assets',actor.portrait_asset_id),key='uploads/empty-prompt/xiaodu.png';
  await env.BUCKET.put(key,new Uint8Array([137,80,78,71]),{httpMetadata:{contentType:'image/png'}});await CloudDB.put(env,'assets',{...asset,url:'/media/'+key,mime:'image/png'});
  const source=project.scenes.find(scene=>!scene.brand_role);await CloudDB.updateProject(env,project.id,{settings:{...project.settings,production_brief:'研发车间里，小都和同事核对待交付设备。'},scenes:[{...source,prompt:'',direction:undefined}],script:{body:'小都：'+source.text,source_ids:[],mode:'manual'}},project.revision);
  const bytes=new Uint8Array(44+120000),view=new DataView(bytes.buffer);for(const[offset,value]of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])bytes.set(new TextEncoder().encode(value),offset);view.setUint32(4,bytes.length-8,true);view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,24000,true);view.setUint32(28,48000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);view.setUint32(40,120000,true);
  let submits=0;stub(t,{speech:async(config,{actor})=>({bytes,mime:'audio/wav',voice_id:actor.voice.voiceId,model:actor.voice.model||config.model}),submitHappyWan:async(config,input)=>{submits++;assert.match(input.prompt,/研发车间/);assert.doesNotMatch(input.prompt,/财税咨询工作室/);return{id:'empty-prompt-video',model:config.model,status:'pending'};}});
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'video'});for(let n=0;n<12&&!submits&&['queued','running'].includes(job.status);n++)job=await advance(env,job);
  assert.equal(submits,1,job.error);const stored=await CloudDB.get(env,'jobs',job.id),scene=stored._draft.scenes.find(scene=>!scene.brand_role);assert.match(scene.direction.setting,/研发车间/);assert.equal(scene.direction.source,'brief');
});
