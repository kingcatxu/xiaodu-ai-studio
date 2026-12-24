import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudStoryCraft} from '../worker/story-craft.js';

async function call(env,path,data={},method='POST'){
  return(await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(data)})}),env,{})).json();
}
async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-simple-engine-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);
  await call(env,'/api/settings',{llm:{api_key:'simple-engine-test-key',model:'simple-engine-model'}},'PATCH');return env;
}
function stub(t,object,name,value){const old=object[name];object[name]=value;t.after(()=>{object[name]=old;});return old;}
async function drive(env,job){for(let n=0;n<20&&['queued','running'].includes(job.status);n++)job=await call(env,`/api/jobs/${job.id}/advance`);return job;}
async function project(env,extra={}){
  const result=await call(env,'/api/projects',{name:'我的新视频',format:'口播',...extra,settings:{creator_mode:'simple',content_type:'business_story',business_goal:'吸引有需要的客户咨询',production_brief:'讲清报价前为什么要先问客户具体要什么，帮助做生意的人少走弯路。',planned_duration:30,script_needs_rewrite:false,...extra.settings}});
  return CloudDB.get(env,'projects',result.id);
}
const paragraphs=['客户问多少钱，先别急着报最低价。问清他要解决哪件事。','同一份报价，有没有后续调整，服务范围可能不同。把包含的内容说在前面。','先讲清边界，再给合适的方案。你现在最拿不准哪一项？'];
function answer(overrides={}){
  const body=paragraphs.map(text=>'小都：'+text).join('\n');
  return {title:'报价前先问清这一件事',hook:'',body,cta:'',casting:[{actor_id:'xiaodu',reason:'单人讲清报价沟通'}],source_ids:[],notes:'',
    scene_directions:paragraphs.map((text,index)=>({line:index+1,actor_id:'xiaodu',visible_actor_ids:['xiaodu'],setting:'工作桌旁',action:index===0?'小都放下报价单看向观众':'小都示意报价单上两栏内容',camera:'稳定半身，段内持续讲述',scene_cut:false})),
    story_design:{premise:'报价前先确认服务范围',stake:'避免服务范围理解不同',hook:'客户问价格先问什么',setup:'同一报价未必含相同内容',turn:'从只问价格转向问服务范围',payoff:'先说明包含什么再给方案',ending:'邀请观众说清自己的问题',viewer_promise:'知道报价之前要问什么',audience_situation:'刚接到询价的小店经营者',beats:[{line:1,role:'hook',action:'放下报价单',change:'观众知道报价前要先确认需求',because:''},{line:3,role:'payoff',action:'把两栏范围并列展示',change:'观众知道先明确范围再报方案',because:'前面指出相同价格可能包含不同内容'}]},
    editorial_brief:{audience_situation:'刚接到询价的小店经营者',viewer_question:'问价格前先确认什么',opening_image:'放下报价单看向观众',turn_or_change:'从只问价格转向问服务范围',payoff:'先说明包含什么再给方案',production_note:'单人连续讲述，报价单只是辅助'},...overrides};
}
const response=(data,n=1)=>({data,model:'simple-engine-model',request_id:'simple-engine-response-'+n,usage:{prompt_tokens:20,completion_tokens:12,total_tokens:32}});

test('model scene-cut compatibility is finite and explicit while public edits still require booleans',async t=>{
  const env=await fixture(t);let value,calls=0;
  stub(t,CloudProviders,'chatJSON',async()=>{calls++;const raw=answer();if(value===undefined)delete raw.scene_directions[0].scene_cut;else raw.scene_directions[0].scene_cut=value;return response(raw,calls);});
  const cases=[[false,false],[true,true],['false',false],[' TRUE ',true],[0,false],[1,true],['0',false],['1',true],['yes',true],['NO',false],['是',true],['否',false],[null,false],[undefined,false]];
  for(const[input,expected]of cases){value=input;const p=await project(env);const job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'completed',job.error);const saved=await CloudDB.get(env,'projects',p.id);assert.equal(saved.script.scene_directions[0].scene_cut,expected);assert.equal(saved.scenes[0].direction.scene_cut,expected);}
  assert.equal(calls,cases.length,'normalizing common model encodings never makes a repair request');
  const p=await project(env);
  for(const invalid of ['false',0,null])await assert.rejects(call(env,`/api/projects/${p.id}`,{expected_revision:p.revision,scenes:[{id:'strict-edit',actor_id:'xiaodu',text:'手工文案保持严格输入。',duration:4,direction:{scene_cut:invalid}}]},'PATCH'),error=>error.status===400&&/换场标记须为布尔值/.test(error.message));
});

test('unknown model switch values fail naturally and preserve the previous project',async t=>{
  const env=await fixture(t);let value;
  stub(t,CloudProviders,'chatJSON',async()=>{const raw=answer();raw.scene_directions[0].scene_cut=value;return response(raw);});
  for(value of [2,-1,'maybe','',{},[], 'false please']){
    const p=await project(env,{name:'已经写好的作品',script:{body:'小都：这份旧文案仍然应该保留。',source_ids:[],mode:'manual'}});
    const job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'failed');assert.match(job.error,/第 1 段画面是否需要换场/);assert.doesNotMatch(job.error,/scene_cut|布尔/);assert.deepEqual(await CloudDB.get(env,'projects',p.id),p);
  }
});

test('simple voiceover has a dedicated single-host prompt, complete paragraphs, automatic planning and a useful title',async t=>{
  const env=await fixture(t),p=await project(env);let seen;
  stub(t,CloudProviders,'chatJSON',async(config,system,payload)=>{seen=payload;assert.match(system,/单人面向观众的连续口播/);assert.doesNotMatch(system,/台词有不同立场与具体筹码/);assert.doesNotMatch(payload.requirements,/自然短接话|双人或多人关系镜/);assert.deepEqual(payload.actors.map(actor=>actor.id),['xiaodu']);assert.equal(payload.creator_mode,'simple');assert.equal(payload.business_goal,p.settings.business_goal);assert.equal(payload.speech_budget.body_segment_limit,4);assert.equal(payload.speech_budget.minimum_body_segments,2);assert.equal(payload.shot_count,3);assert.equal(payload.output_schema.properties.scene_directions.items.properties.scene_cut.type,'boolean');assert.match(payload.writing_guide.dialogue,/2–4/);assert.match(payload.conversion_requirements,/先把本集问题说清/);return response(answer());});
  const job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'completed',job.error);
  const saved=await CloudDB.get(env,'projects',p.id);assert.equal(saved.name,answer().title);assert.equal(saved.scenes.length,3);assert.deepEqual(saved.scenes.map(scene=>scene.text),paragraphs);assert.deepEqual(saved.script.casting.actor_ids,['xiaodu']);assert.deepEqual(saved.settings.editorial_brief,answer().editorial_brief);assert.equal(saved.settings.production_brief,p.settings.production_brief);assert.equal(saved.script.generation.model,'simple-engine-model');assert.equal(seen.output_schema.properties.editorial_brief.required.length,6);
});

test('everyday host copy is polished once before the script and spoken shots are saved',async t=>{
  const env=await fixture(t),p=await project(env,{settings:{production_brief:'拍个口播，教爸爸在手机里把旧照片存好。'}});
  let calls=0;
  const lines=['在此提醒大家，手机快满了，先别急着删照片。','请将这张老照片存到电脑上。点开它，看看能不能看到爸爸的脸。','先进行检查。照片能打开，再去手机里找下一张。'];
  stub(t,CloudProviders,'chatJSON',async(config,system,payload)=>{
    calls++;
    assert.match(system,/默认全程说大白话/);
    assert.match(payload.task,/题材跟用户走/);
    assert.doesNotMatch(JSON.stringify(payload.brand_context),/委托子都/);
    assert.doesNotMatch(payload.business_goal,/客户咨询/);
    return response(answer({title:'爸爸的旧照片怎么存？',body:lines.map(line=>'小都：'+line).join('\n')}));
  });
  const job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));
  assert.equal(job.status,'completed',job.error);
  const saved=await CloudDB.get(env,'projects',p.id);
  assert.equal(calls,1);
  assert.deepEqual(saved.scenes.map(s=>s.text),['手机快满了，先别急着删照片。','请把这张老照片存到电脑上。点开它，看看能不能看到爸爸的脸。','先检查。照片能打开，再去手机里找下一张。']);
  assert.equal(saved.script.body,saved.scenes.map(s=>'小都：'+s.text).join('\n'));
});

test('a missing internal proposal is derived from the returned content without a questionnaire',async t=>{
  const env=await fixture(t),p=await project(env,{name:'我的具体标题'});
  stub(t,CloudProviders,'chatJSON',async()=>{const raw=answer();delete raw.editorial_brief;return response(raw);});
  const job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'completed',job.error);const saved=await CloudDB.get(env,'projects',p.id);
  assert.equal(saved.name,'我的具体标题');assert.equal(saved.script.editorial_brief_source,'derived_from_script');assert.equal(saved.settings.editorial_brief.audience_situation,answer().story_design.audience_situation);assert.equal(saved.settings.editorial_brief.opening_image,answer().scene_directions[0].action);assert.ok(CloudStoryCraft.BRIEF_FIELDS.every(key=>saved.settings.editorial_brief[key]));
});

test('revision notes retain the existing full creative draft and original topic brief',async t=>{
  const env=await fixture(t),old={...answer(),casting:{mode:'auto',actor_ids:['xiaodu'],reasons:[],source:'llm'}},p=await project(env,{name:'我自己起的标题',script:{...old,mode:'manual'}});let captured;
  stub(t,CloudProviders,'chatJSON',async(config,system,payload)=>{captured=payload;return response(answer());});
  const job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id,options:{revision_note:'开头更口语，保留报价范围这个主题。'}}));assert.equal(job.status,'completed',job.error);
  assert.equal(captured.revision_note,'开头更口语，保留报价范围这个主题。');assert.equal(captured.original_script.body,old.body);assert.deepEqual(captured.original_script.scene_directions,old.scene_directions);assert.deepEqual(captured.original_script.story_design,old.story_design);assert.equal(captured.production_brief,p.settings.production_brief);assert.match(captured.task,/不重新选题/);assert.equal((await CloudDB.get(env,'projects',p.id)).name,p.name);
  await assert.rejects(call(env,'/api/jobs',{kind:'script',project_id:p.id,options:{revision_note:{prompt:'invalid'}}}),error=>error.status===400&&/修改意见/.test(error.message));
});

test('simple story formats retain multiple visible actors while an existing multi-actor voiceover remains editable',async t=>{
  const env=await fixture(t),p=await project(env,{format:'小故事'});let candidates;
  const raw=answer({body:'店主：这箱货已经退了，还要留着吗？\n小都：答应留到明天，就先留着。',casting:[{actor_id:'xiaodu',reason:'回应承诺'},{actor_id:'owner',reason:'准备打烊'}],story_design:{hook:'退单之后是否继续留货',payoff:'守住已经许下的承诺'},scene_directions:[{line:1,actor_id:'owner',visible_actor_ids:['owner','xiaodu'],action:'店主按住纸条',scene_cut:false},{line:2,actor_id:'xiaodu',visible_actor_ids:['owner','xiaodu'],action:'小都把箱子推回留货架',scene_cut:false}]});
  stub(t,CloudProviders,'chatJSON',async(config,system,payload)=>{candidates=payload.actors;assert.match(payload.requirements,/同一画面互动/);return response(raw);});
  const job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'completed',job.error);assert.ok(candidates.some(actor=>actor.id==='owner'));const saved=await CloudDB.get(env,'projects',p.id);assert.ok(saved.scenes.every(scene=>scene.visible_actor_ids.includes('owner')&&scene.visible_actor_ids.includes('xiaodu')));
  const existing=await project(env,{name:'已有两人交流',script:{...raw,mode:'manual',casting:{mode:'auto',actor_ids:['xiaodu','owner'],reasons:[],source:'llm'}}});
  const board=await call(env,'/api/jobs',{kind:'storyboard',project_id:existing.id});assert.equal(board.status,'completed',board.error);assert.deepEqual((await CloudDB.get(env,'projects',existing.id)).scenes.map(scene=>scene.actor_id),['owner','xiaodu']);
});

test('structured response checkpoints survive normalization failures and never appear in public job routes',async t=>{
  const env=await fixture(t),p=await project(env);let calls=0,blocked=true;
  const design=CloudStoryCraft.design;stub(t,CloudStoryCraft,'design',(...args)=>{if(blocked)throw Object.assign(new Error('local normalization interrupted'),{status:502});return design(...args);});
  stub(t,CloudProviders,'chatJSON',async()=>{calls++;const raw=answer();raw.secret='do-not-save-this';raw.scene_directions[0].api_key='also-do-not-save';raw.story_design.credentials='do-not-save';return response(raw);});
  let job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'failed');assert.equal(calls,1);assert.deepEqual(await CloudDB.get(env,'projects',p.id),p);
  const stored=await CloudDB.get(env,'jobs',job.id);assert.equal(stored._script_responses.initial.body,answer().body);assert.equal(stored._external_inflight,undefined);assert.doesNotMatch(JSON.stringify(stored._script_responses),/do-not-save/);
  for(const exposed of [job,await call(env,`/api/jobs/${job.id}`,{},'GET'),await call(env,'/api/jobs',{},'GET'),await call(env,`/api/jobs/${job.id}/cancel`)])assert.doesNotMatch(JSON.stringify(exposed),/_script_responses|_draft|do-not-save/);
  blocked=false;job=await drive(env,await call(env,`/api/jobs/${job.id}/retry`));assert.equal(job.status,'completed',job.error);assert.equal(calls,1,'retry only reprocesses the paid response');assert.equal(job.model_usage.attempts.length,1);assert.equal(job.model_usage.usage.total_tokens,32);
});

test('initial and budget-repair responses are both reused after a local normalization failure',async t=>{
  const env=await fixture(t),p=await project(env,{settings:{planned_duration:15}});let calls=0,normalizations=0;
  const design=CloudStoryCraft.design;stub(t,CloudStoryCraft,'design',(...args)=>{normalizations++;if(normalizations===3)throw Object.assign(new Error('repair normalization interrupted'),{status:502});return design(...args);});
  stub(t,CloudProviders,'chatJSON',async()=>{calls++;return response(answer({body:calls===1?'小都：'+('客户只问价格。'.repeat(12))+'\n小都：先说服务范围。':'小都：先问具体要什么，再谈价格。\n小都：把服务范围说清楚，方案更合适。',scene_directions:answer().scene_directions.slice(0,2),story_design:{hook:'先确认服务范围',payoff:'说明具体内容'}}),calls);});
  let job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'failed');assert.equal(calls,2);const stored=await CloudDB.get(env,'jobs',job.id);assert.deepEqual(Object.keys(stored._script_responses),['initial','budget_repair']);
  job=await drive(env,await call(env,`/api/jobs/${job.id}/retry`));assert.equal(job.status,'completed',job.error);assert.equal(calls,2);assert.equal(job.model_usage.repair_count,1);assert.equal(job.model_usage.usage.total_tokens,64);
});

test('a late text response is retained after cancellation and can resume without paying again',async t=>{
  const env=await fixture(t),p=await project(env);let release,entered,calls=0;const started=new Promise(resolve=>{entered=resolve;});
  stub(t,CloudProviders,'chatJSON',async()=>{calls++;entered();return new Promise(resolve=>{release=()=>resolve(response(answer()));});});
  let job=await call(env,'/api/jobs',{kind:'script',project_id:p.id});const advancing=call(env,`/api/jobs/${job.id}/advance`);await started;
  const cancelled=await call(env,`/api/jobs/${job.id}/cancel`);assert.equal(cancelled.status,'cancelled');release();job=await advancing;assert.equal(job.status,'cancelled');
  const stored=await CloudDB.get(env,'jobs',job.id);assert.ok(stored._script_responses.initial);assert.equal(stored._external_inflight,undefined);assert.deepEqual(await CloudDB.get(env,'projects',p.id),p);
  job=await drive(env,await call(env,`/api/jobs/${job.id}/retry`));assert.equal(job.status,'completed',job.error);assert.equal(calls,1);
});

test('forking a failed text job preserves its response but cannot overwrite a later project revision',async t=>{
  const env=await fixture(t),p=await project(env);let calls=0,blocked=true;const design=CloudStoryCraft.design;
  stub(t,CloudStoryCraft,'design',(...args)=>{if(blocked)throw Object.assign(new Error('local validation interrupted'),{status:502});return design(...args);});stub(t,CloudProviders,'chatJSON',async()=>{calls++;return response(answer());});
  let job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'failed');await CloudDB.updateProject(env,p.id,{name:'之后手工改过的原项目'},p.revision);blocked=false;
  await assert.rejects(call(env,`/api/jobs/${job.id}/retry`),error=>error.status===409);
  job=await drive(env,await call(env,`/api/jobs/${job.id}/fork`));assert.equal(job.status,'completed',job.error);assert.notEqual(job.project_id,p.id);assert.equal(calls,1);assert.equal((await CloudDB.get(env,'projects',p.id)).name,'之后手工改过的原项目');
});

test('real visible deltas are saved as draft previews before final validation and atomically become the saved script',async t=>{
  const env=await fixture(t),p=await project(env);let release,entered,calls=0;const started=new Promise(resolve=>{entered=resolve;});
  const fullMessage='请把报价这件事说得更清楚。'+'补充背景。'.repeat(210)+'最后请保留服务边界这个判断。';
  stub(t,CloudProviders,'chatJSON',async(config,system,payload,bindings,options)=>{
    calls++;assert.equal(typeof options.onContent,'function');assert.equal(payload.output_order[0],'assistant_note');assert.equal(payload.user_message,fullMessage);assert.deepEqual(payload.conversation_context,[{role:'assistant',content:'可以从客户询价开始。'},{role:'user',content:'按刚才这个角度来。'}]);
    const first='{"reasoning_content":"PRIVATE_REASONING","plan":{"body":"PRIVATE_PLAN"},"assistant_note":"从询价这个日常问题开始。","title":"报价前问什么","body":"小都：先问具体需求。';
    await options.onContent(first,first);await options.onContent('还在写。',first+'还在写。');entered();await new Promise(resolve=>{release=resolve;});return response(answer({assistant_note:'从询价这个日常问题开始，再讲清服务边界。'}));
  });
  let job=await call(env,'/api/jobs',{kind:'script',project_id:p.id,options:{user_message:fullMessage,revision_note:'说清报价问题。',conversation_context:[{role:'assistant',content:'可以从客户询价开始。'},{role:'user',content:'按刚才这个角度来。'}]}});const advancing=call(env,`/api/jobs/${job.id}/advance`);await started;
  const live=await call(env,`/api/jobs/${job.id}`,{},'GET');assert.equal(live.live_preview.phase,'streaming');assert.equal(live.live_preview.body,'小都：先问具体需求。','immediate second delta is throttled');assert.equal(live.options.user_message,fullMessage);assert.doesNotMatch(JSON.stringify(live),/PRIVATE_REASONING|PRIVATE_PLAN|_draft|_script_responses/);assert.deepEqual(await CloudDB.get(env,'projects',p.id),p);
  release();job=await drive(env,await advancing);assert.equal(job.status,'completed',job.error);assert.equal(job.live_preview.phase,'saved');assert.equal(job.live_preview.body,answer().body);assert.equal(job.text_response_saved,true);assert.equal((await CloudDB.get(env,'projects',p.id)).script.assistant_note,'从询价这个日常问题开始，再讲清服务边界。');assert.equal(calls,1);
});

test('a stream failure or invalid final result retains a labelled draft and cannot overwrite the project',async t=>{
  for(const scenario of ['interrupted','invalid-final'])await t.test(scenario,async t=>{
    const env=await fixture(t),p=await project(env);let calls=0;
    stub(t,CloudProviders,'chatJSON',async(config,system,payload,bindings,options)=>{calls++;await options.onContent('{"body":"小都：尚未完成的草稿','{"body":"小都：尚未完成的草稿');if(scenario==='interrupted')throw Object.assign(new Error('模型文案流提前结束，未自动重发。'),{status:502,provider_code:'incomplete_stream'});const raw=answer();raw.scene_directions[0].scene_cut='maybe';return response(raw);});
    const job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'failed');assert.equal(job.live_preview.phase,'failed');assert.ok(job.live_preview.body);assert.equal(job.result,null);assert.equal(calls,1);assert.deepEqual(await CloudDB.get(env,'projects',p.id),p);assert.equal(Boolean(job.text_response_saved),scenario==='invalid-final');
  });
});

test('a superseded stream lease cannot overwrite a newer task state or its preview',async t=>{
  const env=await fixture(t),p=await project(env);let release,entered;const started=new Promise(resolve=>{entered=resolve;});
  stub(t,CloudProviders,'chatJSON',async(config,system,payload,bindings,options)=>{await options.onContent('{"body":"旧任务草稿','{"body":"旧任务草稿');entered();await new Promise(resolve=>{release=resolve;});return response(answer());});
  const job=await call(env,'/api/jobs',{kind:'script',project_id:p.id});const advancing=call(env,`/api/jobs/${job.id}/advance`);await started;
  const newer=await CloudDB.get(env,'jobs',job.id);newer._lease='newer-lease';newer.progress=77;newer.live_preview={phase:'streaming',body:'较新任务的内容'};await CloudDB.put(env,'jobs',newer);release();const returned=await advancing;
  assert.equal(returned.status,'running');assert.equal(returned.progress,77);assert.equal(returned.live_preview.body,'较新任务的内容');const saved=await CloudDB.get(env,'jobs',job.id);assert.equal(saved._lease,'newer-lease');assert.equal(saved.error,null);assert.deepEqual(await CloudDB.get(env,'projects',p.id),p);
});

test('discussion streams advice and records the reply without changing the script, storyboard or revision',async t=>{
  const env=await fixture(t),p=await project(env,{name:'我已有的作品',script:{body:answer().body,title:answer().title,source_ids:[],mode:'manual'}});let calls=0;
  const reply='这个开头先回应客户询价的场景，适合刚开始接单的小店经营者。\n如果你更想突出服务，可以把第二段改成真实服务范围的例子。';
  stub(t,CloudProviders,'chatJSON',async(config,system,payload,bindings,options)=>{calls++;assert.match(system,/讨论不会修改文案/);assert.equal(payload.question,'为什么这样开头，适合谁看？');assert.match(payload.current_work.script,/客户问多少钱/);assert.deepEqual(payload.conversation_context,[{role:'user',content:'想让合适的客户了解服务。'}]);await options.onContent('{"body":"这个开头先回应客户询价','{"body":"这个开头先回应客户询价');return response({assistant_note:'结合当前这份稿来说明。',body:reply});});
  stub(t,CloudProviders,'speech',async()=>{throw new Error('discussion must not synthesize speech');});stub(t,CloudProviders,'submitHappyWan',async()=>{throw new Error('discussion must not make video');});
  const request={kind:'discussion',project_id:p.id,expected_revision:p.revision,request_id:'read-only-discussion-001',options:{user_message:'为什么这样开头，适合谁看？',conversation_context:[{role:'user',content:'想让合适的客户了解服务。'}]}};
  const job=await drive(env,await call(env,'/api/jobs',request));assert.equal(job.status,'completed',job.error);assert.equal(job.result.reply,reply);assert.equal(job.result.assistant_note,'结合当前这份稿来说明。');assert.equal(job.result.project_patch,undefined);assert.equal(job.result.output_revision,p.revision);assert.equal(job.live_preview.phase,'saved');assert.equal(job.live_preview.body,reply);assert.equal(job.model_usage.model,'simple-engine-model');assert.equal(job.model_usage.usage.total_tokens,32);assert.deepEqual(await CloudDB.get(env,'projects',p.id),p);
  assert.equal((await call(env,'/api/jobs',request)).id,job.id);assert.equal(calls,1);
  for(const options of [{user_message:'讨论内容',video:true},{user_message:'讨论内容',render:true},{user_message:'x'.repeat(2001)},{user_message:'讨论内容',conversation_context:[{role:'system',content:'not a user message'}]}])await assert.rejects(call(env,'/api/jobs',{kind:'discussion',project_id:p.id,options}),error=>error.status===400);
  assert.equal(calls,1);
});

test('cached real-world unprefixed paragraphs keep internal colons and only request one duration repair',async t=>{
  const env=await fixture(t),p=await project(env);let calls=0;
  const observed='小都：刚开公司找代账，别一上来只问多少钱。同样一个报价，有的只帮你记账，有的还包含开票沟通、报表解释，事情不一样。\n\n你可以先让对方把服务范围一项项说清：每个月做什么，哪些要另外收费，谁跟你对接。先把边界问明白，价格才好比较。\n\n如果你也在几家代账之间犹豫，就把对方发来的服务内容放一起看，哪项不清楚，直接问出来。';
  const shortened=['小都：刚开公司找代账，别只比价格。同样的报价，服务范围可能不同。','先问清这三件事：每月做什么，哪些另收费，谁负责对接。','几家的服务内容放一起，不清楚的直接问，边界清楚再比较。'];
  const raw=answer({body:observed}),initial=await call(env,'/api/jobs',{kind:'script',project_id:p.id});
  const old=await CloudDB.get(env,'jobs',initial.id);old.status='failed';old.error='对白包含未知或不唯一的说话人';old.steps[0].status='failed';old._script_responses={initial:{...raw,_generation:{model:'observed-model',request_id:'already-paid-initial',usage:{total_tokens:32}}}};await CloudDB.put(env,'jobs',old);
  stub(t,CloudProviders,'chatJSON',async(config,system,payload)=>{
    calls++;assert.equal(payload.repair?.attempt,1,'the already paid initial response must never be requested again');assert.equal(payload.speech_budget.body_character_budget,105);
    const original=payload.original_script.body.split('\n');assert.equal(original.length,3);assert.match(original[1],/^xiaodu：你可以先.*说清：每个月/);assert.match(original[2],/^xiaodu：如果你也/);
    assert.equal(original[1].slice('xiaodu：'.length),observed.split('\n\n')[1]);return response({...raw,body:shortened.join('\n\n')},2);
  });
  const job=await drive(env,await call(env,`/api/jobs/${initial.id}/retry`));assert.equal(job.status,'completed',job.error);assert.equal(calls,1);assert.equal(job.model_usage.repair_count,1);assert.deepEqual(job.model_usage.attempts.map(item=>item.kind),['initial','budget_repair']);assert.equal(job.model_usage.attempts[0].request_id,'already-paid-initial');
  const saved=await CloudDB.get(env,'projects',p.id);assert.equal(saved.scenes.length,3);assert.ok(saved.scenes.every(scene=>scene.actor_id==='xiaodu'));assert.equal(saved.scenes[1].text,shortened[1]);assert.equal(saved.scenes[2].text,shortened[2]);assert.deepEqual(saved.script.scene_directions.map(item=>item.line),[1,2,3]);assert.equal((await CloudDB.get(env,'jobs',job.id))._script_responses.initial.body,observed);
});

test('single-host AI normalization keeps genuine other-speaker labels strict and does not change advanced or manual parsing',async t=>{
  const env=await fixture(t);let body;
  stub(t,CloudProviders,'chatJSON',async()=>response(answer({body,scene_directions:answer().scene_directions.slice(0,2),story_design:{hook:'先问什么',payoff:'说清服务范围'}})));
  for(const label of ['店主','老板','张三','made_up_actor']){
    body=`小都：报价前先说清楚服务范围。\n${label}：我还想问具体包括哪些服务。`;const p=await project(env);
    const job=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:p.id}));assert.equal(job.status,'failed',label);assert.match(job.error,/说话人|参演名单/);assert.deepEqual(await CloudDB.get(env,'projects',p.id),p);
  }
  body='小都：报价前先说清楚服务范围。\n你可以先把服务内容说清：每月做什么，谁负责对接。';
  const advanced=await project(env,{settings:{creator_mode:'advanced'}}),advancedJob=await drive(env,await call(env,'/api/jobs',{kind:'script',project_id:advanced.id}));assert.equal(advancedJob.status,'failed');assert.match(advancedJob.error,/说话人/);
  const manual=await project(env,{script:{body,source_ids:[],mode:'manual'}});await assert.rejects(call(env,'/api/jobs',{kind:'storyboard',project_id:manual.id}),error=>error.status===400&&/说话人/.test(error.message));
});
