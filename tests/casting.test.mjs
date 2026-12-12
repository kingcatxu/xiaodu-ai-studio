import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {variedTopics} from './casting-topic-fixtures.mjs';
import {asLegacyProject} from './legacy-fixtures.mjs';

async function call(env,path,data={},method='POST') {
  const response=await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{});
  return response.json();
}
async function fixture(t,{format='情景剧',settings={},legacy=true}={}) {
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-casting-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);
  await call(env,'/api/settings',{llm:{model:'casting-test-model',api_key:'test-casting-key'}},'PATCH');
  const project=await call(env,'/api/projects',{name:'按故事自动匹配演员',format,settings});
  return {env,project:legacy?await asLegacyProject(env,project):project};
}
function stub(t,methods) {for(const [name,method]of Object.entries(methods)){const previous=CloudProviders[name];CloudProviders[name]=method;t.after(()=>{CloudProviders[name]=previous;});}}
async function advance(env,job){return call(env,`/api/jobs/${job.id}/advance`);}
async function drive(env,job){for(let n=0;n<30&&['queued','running'].includes(job.status);n++)job=await advance(env,job);return job;}
function response(actorId='doctorTang',speaker='唐医生（诊所负责人）') {
  return {title:'诊所设备维修的误会',hook:'小都：大家好，我是小都。',body:`${speaker}：设备修好了却又停机，我们该先联系谁来处理？\n小都：先说清故障和维修约定，再联系负责这项服务的人。`,cta:'小都：关注小都，企业经营不迷路。',casting:[{actor_id:'xiaodu',reason:'固定主持人推进问题。'},{actor_id:actorId,reason:'角色职业与故事中的经营场景一致。'}],source_ids:[]};
}
const result=data=>({data,model:'casting-test-model',request_id:'casting-test-request'});

test('topic generation persists one diverse six-topic batch with real generation metadata',async t=>{
  const {env,project}=await fixture(t);let calls=0;
  stub(t,{chatJSON:async(config,system,payload)=>{calls++;assert.equal(payload.count,6);assert.equal(payload.topic_scope,'broad');assert.match(system,/短视频选题编辑/);assert.ok(payload.existing_topics.length);return result({topics:variedTopics()});}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'topics'}));
  assert.equal(job.status,'completed',job.error);assert.equal(calls,1);assert.equal(job.result.topics.length,6);
  assert.equal(new Set(job.result.topics.map(topic=>topic.batch_id)).size,1);assert.equal(new Set(job.result.topics.map(topic=>topic.category)).size,6);
  for(const topic of job.result.topics){assert.ok(topic.conflict);assert.ok(topic.story_structure);assert.ok(topic.hook_type);assert.equal(topic.generation.request_id,'casting-test-request');const saved=await CloudDB.get(env,'topics',topic.id);assert.deepEqual(saved,{...topic,updated_at:saved.updated_at});}
  const total=(await CloudDB.list(env,'topics')).length;
  const duplicate=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'topics'}));assert.equal(duplicate.status,'failed');assert.match(duplicate.error,/历史题目/);assert.equal(calls,2,'one requested batch makes one text call; no hidden correction charge');assert.equal((await CloudDB.list(env,'topics')).length,total);
});

test('same-plot topic responses fail atomically and do not append a partial batch',async t=>{
  const {env,project}=await fixture(t),before=await CloudDB.list(env,'topics');let calls=0;
  const data=variedTopics();for(const topic of data)topic.angle=data[0].angle;
  stub(t,{chatJSON:async()=>{calls++;return result({topics:data});}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'topics'}));
  assert.equal(job.status,'failed');assert.match(job.error,/多样性|近似/);assert.equal(calls,1);assert.deepEqual(await CloudDB.list(env,'topics'),before);
});

test('new projects default to auto without adding the former three-person cast',async t=>{
  const {env,project}=await fixture(t,{legacy:false});
  assert.equal(project.settings.casting_mode,'auto');assert.equal(project.settings.cast_actor_ids,undefined);
  assert.deepEqual(Object.keys(project.settings.actor_visual_snapshots),['xiaodu']);
  await assert.rejects(call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{...project.settings,casting_mode:'random'}},'PATCH'),error=>error.status===400&&/选角模式/.test(error.message));
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'script',options:{casting_mode:'random'}}),error=>error.status===400);
});

test('auto gives one script call all 25 professional candidates and ignores stale cast IDs',async t=>{
  const {env,project}=await fixture(t,{settings:{casting_mode:'manual',cast_actor_ids:['xiaodu','owner','accountantChen'],production_brief:'诊所更换设备，维修约定引发误会'}});let calls=0;
  stub(t,{chatJSON:async(config,system,payload)=>{
    calls++;assert.equal(payload.casting_mode,'auto');assert.equal(payload.actors.length,25);
    const doctor=payload.actors.find(actor=>actor.id==='doctorTang');assert.equal(doctor.role,'诊所负责人');assert.match(doctor.scenes,/医疗设备/);assert.ok(doctor.performance);
    assert.equal(payload.production_brief,'诊所更换设备，维修约定引发误会');assert.equal(payload.topic.angle,payload.production_brief);
    return result(response());
  }});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script',options:{casting_mode:'auto',actor_ids:['owner','accountantChen']}}));
  assert.equal(job.status,'completed',job.error);assert.equal(calls,1);
  const saved=await CloudDB.get(env,'projects',project.id);
  assert.deepEqual(saved.script.casting.actor_ids,['xiaodu','doctorTang']);assert.equal(saved.script.casting.source,'llm');assert.equal(saved.script.casting.inferred,undefined);
  assert.deepEqual(saved.settings.cast_actor_ids,['xiaodu','doctorTang']);assert.deepEqual(Object.keys(saved.settings.actor_visual_snapshots).sort(),['doctorTang','xiaodu']);
  assert.ok(JSON.stringify(saved.settings).length<10000);await CloudAPI.validateProject(env,{script:saved.script,settings:saved.settings});
  assert.equal(saved.scenes.length,4,'script preparation atomically includes matching dialogue and fixed bookends');
  assert.deepEqual(job.steps.map(step=>step.kind),['script','storyboard']);
});

test('full names, short names and IDs select the same non-default actor without round-robin fallback',async t=>{
  for(const [actorId,speaker]of [['doctorTang','唐医生（诊所负责人）'],['engineerLin','林工'],['chefZhou','chefZhou']])await t.test(actorId,async t=>{
    const {env,project}=await fixture(t);stub(t,{chatJSON:async()=>result(response(actorId,speaker))});
    const scripted=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(scripted.status,'completed',scripted.error);
    const boarded=await call(env,'/api/jobs',{project_id:project.id,kind:'storyboard'});assert.equal(boarded.status,'completed',boarded.error);
    const saved=await CloudDB.get(env,'projects',project.id);
    assert.deepEqual(saved.scenes.map(scene=>scene.actor_id),['xiaodu',actorId,'xiaodu','xiaodu']);
    assert.deepEqual(saved.settings.cast_actor_ids,['xiaodu',actorId]);assert.equal(saved.scenes[1].text,'设备修好了却又停机，我们该先联系谁来处理？');
  });
});

test('professional candidates keep their own work context, dialogue, cast ID and portrait in auto mode',async t=>{
  const stories=[
    ['taxGu','顾老师','税务局','这张发票和收款记录上的日期怎么不一样？'],
    ['marketLuo','罗科长','工商局','申请变更的门店是哪一家，旧地址也能给我看看吗？'],
    ['policeShen','沈警官','公安','别着急，从你接到第一个冒名电话开始说。'],
    ['cityGao','高队长','城管','你从这边走一遍，推着婴儿车能过去吗？'],
    ['lawyerLin','林律师','律师','你们合同里的交付时间，后来是谁说可以改的？'],
    ['laborQin','秦老师','劳动局','请先说清楚，你们争议的工资是哪个月的？'],
    ['socialSu','苏老师','人社局','你指的是哪一段参保记录，中间换过工作吗？']
  ];
  for(const [id,speaker,place,question] of stories)await t.test(id,async t=>{
    const {env,project}=await fixture(t,{settings:{production_brief:place+'现场对话'}});
    stub(t,{chatJSON:async(config,system,payload)=>{
      const professional=payload.actors.find(a=>a.id===id);
      assert.ok(professional.scenes.includes(place));
      assert.ok(professional.performance);
      assert.equal(payload.production_brief,place+'现场对话');
      return result({...response(id,speaker),title:place+'现场对话',body:speaker+'：'+question+'\n小都：我来帮你把当时发生的事按顺序说清楚。'});
    }});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));
    assert.equal(job.status,'completed',job.error);
    const saved=await CloudDB.get(env,'projects',project.id);
    assert.deepEqual(saved.script.casting.actor_ids,['xiaodu',id]);
    assert.equal(saved.scenes[1].actor_id,id);
    assert.equal(saved.scenes[1].text,question);
    assert.equal(saved.settings.actor_visual_snapshots[id].portrait_asset_id,'portrait_'+id+'_cinema_v6');
  });
});

test('missing casting uses only known dialogue names, marks inference and invents no reasons',async t=>{
  const {env,project}=await fixture(t),data=response();delete data.casting;
  stub(t,{chatJSON:async()=>result(data)});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'completed',job.error);
  const saved=await CloudDB.get(env,'projects',project.id);
  assert.deepEqual(saved.script.casting,{mode:'auto',actor_ids:['xiaodu','doctorTang'],reasons:[],source:'llm',inferred:true});
});

test('oral presentation may use XiaoDu alone without inventing supporting actors',async t=>{
  const {env,project}=await fixture(t,{format:'口播'});let payload;
  stub(t,{chatJSON:async(config,system,input)=>{payload=input;return result({title:'一次沟通先讲清楚三件事',body:'今天介绍一次沟通前可以准备的具体问题。',casting:[{actor_id:'xiaodu',reason:'单人讲解无需额外角色。'}],source_ids:[]});}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'completed',job.error);assert.equal(payload.actors.length,25);
  const saved=await CloudDB.get(env,'projects',project.id);assert.deepEqual(saved.script.casting.actor_ids,['xiaodu']);
});

test('explicit manual IDs override settings while an explicit auto mode has higher priority',async t=>{
  for(const [options,settings,expectedMode,expectedIds]of [
    [{actor_ids:['engineerLin']},{casting_mode:'auto'},'manual',['xiaodu','engineerLin']],
    [{casting_mode:'manual'},{casting_mode:'auto',cast_actor_ids:['doctorTang']},'manual',['xiaodu','doctorTang']],
    [{casting_mode:'manual'},{casting_mode:'auto'},'manual',['xiaodu']],
    [{},{casting_mode:'manual',cast_actor_ids:['engineerLin']},'manual',['xiaodu','engineerLin']],
    [{casting_mode:'auto',actor_id:'missing_actor'},{casting_mode:'manual',cast_actor_ids:['owner']},'auto',null],
  ])await t.test(JSON.stringify(options)+JSON.stringify(settings),async t=>{
    const {env,project}=await fixture(t,{settings});let payload;
    stub(t,{chatJSON:async(config,system,input)=>{payload=input;return result({title:'小都说明',body:'小都：把经营中的问题说清楚，再决定接下来怎样处理。',casting:[{actor_id:'xiaodu',reason:'主持人说明问题。'}],source_ids:[]});}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script',options}));assert.equal(job.status,'completed',job.error);assert.equal(payload.casting_mode,expectedMode);
    if(expectedIds)assert.deepEqual(payload.actors.map(actor=>actor.id),expectedIds);else assert.equal(payload.actors.length,25);
  });
});

test('unknown or unauthorized model cast fails without changing the saved project or making media calls',async t=>{
  const cases=[
    ['unknown casting ID',()=>({...response(),casting:[{actor_id:'imaginaryDoctor',reason:'not in roster'}]}),{}],
    ['unknown speaker',()=>({...response(),body:'陌生医生：我们来看看这个设备。\n小都：请先把这次发生的情况介绍清楚。'}),{}],
    ['known speaker outside declared cast',()=>({...response(),casting:[{actor_id:'xiaodu'},{actor_id:'owner'}]}),{}],
    ['manual cannot be bypassed by a known speaker',()=>{const data=response();delete data.casting;return data;},{casting_mode:'manual',actor_ids:['owner']}],
    ['manual cannot be bypassed in casting',()=>response(),{casting_mode:'manual',actor_ids:['owner']}],
    ['duplicate actor ID',()=>({...response(),casting:[{actor_id:'xiaodu'},{actor_id:'doctorTang'},{actor_id:'doctorTang'}]}),{}],
    ['too many auto actors',()=>({...response(),casting:[{actor_id:'xiaodu'},{actor_id:'doctorTang'},{actor_id:'engineerLin'},{actor_id:'chefZhou'}]}),{}],
    ['unlabelled drama dialogue',()=>({...response(),body:'设备又坏了，请大家来讨论这个问题。'}),{}],
  ];
  for(const [name,build,options]of cases)await t.test(name,async t=>{
    const {env,project}=await fixture(t);let calls=0;
    stub(t,{chatJSON:async()=>{calls++;return result(build());},speech:async()=>{throw new Error('must not synthesize');},submitHappyWan:async()=>{throw new Error('must not submit video');}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script',options}));assert.equal(job.status,'failed');assert.ok(job.error);assert.equal(calls,1);
    assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
  });
});

test('unknown manual ID is rejected before any text call',async t=>{
  const {env,project}=await fixture(t);let calls=0;stub(t,{chatJSON:async()=>{calls++;return result(response());}});
  await assert.rejects(call(env,'/api/jobs',{project_id:project.id,kind:'script',options:{casting_mode:'manual',actor_ids:['unknownActor']}}),error=>error.status===400&&/不存在/.test(error.message));
  assert.equal(calls,0);assert.equal((await CloudDB.list(env,'jobs')).length,0);
});

test('long dialogue is assigned before splitting so every chunk retains the same actor',async t=>{
  const {env,project}=await fixture(t),long='这次设备维修出现了新的情况，我们需要说明问题并讨论下一步安排。'.repeat(5);
  await CloudDB.updateProject(env,project.id,{script:{...project.script,body:`唐医生：${long}\n小都：先介绍事情经过，再由负责双方沟通具体安排。`}},project.revision);
  const job=await call(env,'/api/jobs',{project_id:project.id,kind:'storyboard'});assert.equal(job.status,'completed',job.error);
  const saved=await CloudDB.get(env,'projects',project.id),doctor=saved.scenes.filter(scene=>!scene.brand_role&&scene.actor_id==='doctorTang');
  assert.ok(doctor.length>1);assert.equal(doctor.map(scene=>scene.text).join(''),long);assert.equal(saved.scenes.filter(scene=>!scene.brand_role).at(-1).actor_id,'xiaodu');
});

function wav(seconds=2.5){const bytes=new Uint8Array(44+seconds*24000*2),view=new DataView(bytes.buffer);for(const [offset,value]of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])bytes.set(new TextEncoder().encode(value),offset);view.setUint32(4,bytes.length-8,true);view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,24000,true);view.setUint32(28,48000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);view.setUint32(40,bytes.length-44,true);return bytes;}

test('auto doctor pipeline freezes candidates and binds only selected images and voices to one HappyWan submission',async t=>{
  const {env,project}=await fixture(t,{settings:{cast_actor_ids:['xiaodu','owner','accountantChen']}});
  await call(env,'/api/settings',{tts:{api_key:'test-casting-tts'},happywan:{base_url:'https://casting-test.cn-beijing.maas.aliyuncs.com',model:'happywan-prime',api_key:'test-casting-video'}},'PATCH');
  const doctor=await CloudDB.get(env,'actors','doctorTang'),xiaodu=await CloudDB.get(env,'actors','xiaodu');
  for(const id of ['xiaodu','doctorTang']){const actor=await CloudDB.get(env,'actors',id),asset=await CloudDB.get(env,'assets',actor.portrait_asset_id),key=`uploads/casting/${id}.png`;await env.BUCKET.put(key,new Uint8Array([137,80,78,71]),{httpMetadata:{contentType:'image/png'}});await CloudDB.put(env,'assets',{...asset,url:'/media/'+key,mime:'image/png'});}
  let textCalls=0,submits=0;const speechActors=[];
  stub(t,{chatJSON:async(config,system,payload)=>{textCalls++;assert.equal(payload.actors.length,25);assert.equal(payload.actors.find(actor=>actor.id==='doctorTang').name,doctor.name);return result({...response(),scene_directions:[{line:1,actor_id:'doctorTang',setting:'诊所设备检修台',action:'唐医生按下设备按钮，再望向故障灯',camera:'设备特写切中景'},{line:2,actor_id:'xiaodu',setting:'同一诊所设备检修台',action:'小都示意先停止设备再联系维修方',camera:'双人中景'}]});},speech:async(config,{actor})=>{speechActors.push(actor.id);return{bytes:wav(),mime:'audio/wav',voice_id:actor.voice.voiceId,model:actor.voice.model||config.model,request_id:'casting-voice-'+speechActors.length};},submitHappyWan:async(config,input)=>{submits++;assert.equal(input.media.filter(item=>item.type==='reference_image').length,2);assert.equal(input.media.filter(item=>item.type==='reference_audio').length,4);assert.match(input.prompt,/唐医生/);assert.match(input.prompt,/诊所设备检修台/);assert.match(input.prompt,/按下设备按钮/);assert.doesNotMatch(input.prompt,/财税咨询工作室/);return{id:'test-casting-paid-receipt',status:'pending',model:config.model};}});
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{casting_mode:'auto',duration:30,render:false}});
  const queued=await CloudDB.get(env,'jobs',job.id);assert.equal(Object.keys(queued._draft.settings.actor_visual_snapshots).length,25);assert.equal(queued.options.actor_ids,undefined);
  assert.deepEqual(await CloudDB.get(env,'projects',project.id),project,'queuing leaves the saved project untouched');
  await CloudDB.put(env,'actors',{...doctor,look:'changed after queue',portrait_asset_id:'missing_new_portrait',active_visual_version_id:'changed_later'});
  for(let n=0;n<15&&submits===0&&['queued','running'].includes(job.status);n++)job=await advance(env,job);
  assert.notEqual(job.status,'failed',job.error);assert.equal(textCalls,1);assert.equal(submits,1);assert.deepEqual(speechActors,['xiaodu','doctorTang','xiaodu','xiaodu']);
  const stored=await CloudDB.get(env,'jobs',job.id),draft=stored._draft,references=draft.settings.happywan_reference_sources;
  assert.deepEqual(draft.script.casting.actor_ids,['xiaodu','doctorTang']);assert.deepEqual(draft.settings.cast_actor_ids,['xiaodu','doctorTang']);assert.equal(Object.keys(draft.settings.actor_visual_snapshots).length,2);
  assert.equal(draft.settings.actor_visual_snapshots.doctorTang.portrait_asset_id,doctor.portrait_asset_id);assert.equal(draft.settings.actor_visual_snapshots.doctorTang.look,doctor.look);
  assert.deepEqual(references.filter(item=>item.kind==='image').map(item=>[item.actor_id,item.asset_id]),[['xiaodu',xiaodu.portrait_asset_id],['doctorTang',doctor.portrait_asset_id]]);
  assert.deepEqual(references.filter(item=>item.kind==='dialogue_track').map(item=>[item.actor_id,item.image_index]),[['xiaodu',1],['doctorTang',2],['xiaodu',1],['xiaodu',1]]);
  assert.equal(stored._media.video.happywan_story.id,'test-casting-paid-receipt');
});

test('existing queued legacy snapshots and completed films are not rewritten into auto casts',async t=>{
  const {env,project}=await fixture(t),actors=await CloudDB.list(env,'actors');
  const legacy={...project,settings:{...project.settings,actor_visual_snapshots:Object.fromEntries(actors.filter(actor=>['xiaodu','owner','accountantChen'].includes(actor.id)).map(actor=>[actor.id,{portrait_asset_id:actor.portrait_asset_id,visual_version_id:actor.active_visual_version_id,look:actor.look}]))}};
  delete legacy.settings.casting_mode;
  await CloudDB.put(env,'jobs',{id:'legacy-queued-casting',project_id:project.id,project_revision:project.revision,kind:'script',options:{mode:'ai'},status:'queued',step_index:0,steps:[{kind:'script',status:'pending'}],_draft:legacy,_media:{voice:{},video:{}}});
  stub(t,{chatJSON:async(config,system,payload)=>{assert.deepEqual(payload.actors.map(actor=>actor.id).sort(),['accountantChen','owner','xiaodu']);const data=response('owner','店主');return result(data);}});
  const job=await drive(env,await CloudDB.get(env,'jobs','legacy-queued-casting'));assert.equal(job.status,'completed',job.error);
  const current=await CloudDB.get(env,'projects',project.id);assert.equal(current.settings.actor_visual_snapshots.xiaodu.portrait_asset_id,legacy.settings.actor_visual_snapshots.xiaodu.portrait_asset_id);
  const completed=await CloudDB.put(env,'projects',{...current,id:current.id+'_finished',settings:{...current.settings,happywan_output_asset_id:'existing_final_video'}});
  await assert.rejects(call(env,'/api/jobs',{project_id:completed.id,kind:'script',options:{casting_mode:'auto'}}),error=>error.status===409&&/已有成片/.test(error.message));
  assert.deepEqual(await CloudDB.get(env,'projects',completed.id),completed);
});
