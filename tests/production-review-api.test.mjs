import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudWorkflow} from '../worker/workflow.js';

async function api(env,path,data,method=data===undefined?'GET':'POST'){
  const response=await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})}),env,{});
  assert.ok(response,path);assert.ok(response.ok,`${method} ${path}: ${response.status}`);
  return response.json();
}
const reviewPath=project=>`/api/projects/${project.id}/production-review`;
const workflowPath=project=>`/api/projects/${project.id}/workflow`;
const issueInput=(project,changes={})=>({stage:'edit',clip_id:project.clips.find(clip=>clip.track==='video').id,time_seconds:2,severity:'must_fix',message:'递单之后给对方留一点反应时间。',...changes});
const add=(env,project,reviewRevision,changes={})=>api(env,reviewPath(project),{expected_revision:project.revision,expected_review_revision:reviewRevision,action:'add',issue:issueInput(project,changes)});
const transition=(env,project,review,action,resolution)=>api(env,reviewPath(project),{expected_revision:project.revision,expected_review_revision:review.review_revision,action,issue_id:review.issues[0].id,...(resolution===undefined?{}:{resolution})});
const approve=(env,project,stage='final')=>api(env,workflowPath(project),{expected_revision:project.revision,stage,action:'approve'});
const rejectsStatus=(promise,status,message)=>assert.rejects(promise,error=>error.status===status&&(!message||message.test(error.message)));

async function fixture(t,{final=false}={}){
  const directory=await mkdtemp(join(tmpdir(),'production-review-api-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);
  let project=await api(env,'/api/projects',{name:'留在柜台的退款单',format:'情景剧'});
  const scenes=['owner','xiaodu'].map((actor_id,index)=>({
    id:'review_scene_'+index,title:index?'递回单据':'柜台争执',actor_id,visible_actor_ids:['owner','xiaodu'],
    text:index?'先别急，背面写着给你留到明天。':'这单不是退了吗，怎么还留着？',duration:4,planned_duration:4,
    asset_id:'review_video_'+index,video_asset_id:'review_video_'+index,generated_video:true,media_stale:false,active_take_id:'take_'+index,
    takes:[{id:'take_'+index,asset_id:'review_video_'+index,created_at:'2026-12-12T04:00:00Z'}],
    prompt:'柜台前双人中景，店主在左，小都在右，共同看向退款单。',
    direction:{visible_actor_ids:['owner','xiaodu'],blocking:'店主左侧，小都右侧，隔柜台相对。',interaction:'店主递单，小都读背面并抬头。',setting:'下班前的小店',action:'递还退款单',camera:'稳定双人中景',shot_size:'双人中景',beat:index?'兑现':'铺垫',scene_cut:false}
  }));
  for(const [index,scene] of scenes.entries())await CloudDB.put(env,'assets',{id:scene.asset_id,name:'已保存的镜头 '+index,kind:'video',mime:'video/mp4',duration:4,has_audio:true,pipeline_audio:'native_happywan',url:'/media/outputs/fixture-'+index+'.mp4'});
  const clips=scenes.map((scene,index)=>({id:'review_clip_'+index,track:'video',scene_id:scene.id,asset_id:scene.asset_id,start:4*index,duration:4,trim_start:0,volume:1,native_audio:true,enabled:true}));
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,scenes,clips,script:{title:project.name,hook:'',body:scenes.map(scene=>scene.actor_id+'：'+scene.text).join('\n'),cta:'',source_ids:[],story_design:{stake:'店主以为一天白忙，关系要闹僵。',hook:'已退款的订单为何留着？',setup:'单据背面露出一行字。',turn:'客人要的是留货，不是退钱。',payoff:'单据被重新压在柜台上。'}}},'PATCH');
  project=await approve(env,project,'script');project=await approve(env,project,'storyboard');
  if(final)project=await approve(env,project);
  return {env,project};
}

// Inject a fully executed competing request immediately before the tested
// write. Both requests use the real endpoints and SQLite CAS statements.
function beforeReviewWrite(t,env,compete){
  const original=env.DB.batch.bind(env.DB);let fired=false;
  env.DB.batch=async statements=>{
    if(!fired&&statements.some(statement=>/^(UPDATE|INSERT)\b/.test(statement._query)&&statement._query.includes("'production_reviews'"))){fired=true;await compete();}
    return original(statements);
  };
  t.after(()=>{env.DB.batch=original;});
  return ()=>assert.equal(fired,true,'The competing request ran at the review write boundary');
}
function beforeFinalWrite(t,env,compete){
  const original=env.DB.prepare.bind(env.DB);let fired=false;
  const wrap=statement=>({...statement,bind(...args){return wrap(statement.bind(...args));},async run(){
    if(!fired&&/^UPDATE records SET payload=\?,updated_at=\? WHERE collection='projects' AND id=\? AND payload=\?/.test(statement._query)&&statement._query.includes("'production_reviews'")){fired=true;await compete();}
    return statement.run();
  }});
  env.DB.prepare=query=>wrap(original(query));
  t.after(()=>{env.DB.prepare=original;});
  return ()=>assert.equal(fired,true,'The competing request ran after final review and before its SQL commit');
}

test('review endpoint exposes a current report and workflow without creating records or jobs',async t=>{
  const {env,project}=await fixture(t),before=await CloudDB.get(env,'projects',project.id),review=await api(env,reviewPath(project));
  assert.equal(review.project_id,project.id);assert.equal(review.project_revision,project.revision);assert.equal(review.review_revision,0);assert.deepEqual(review.issues,[]);
  assert.equal(review.report.ready_for_final,true);assert.equal(review.report.assets_checked,true);assert.equal(review.report.forecast,false);assert.equal(review.report.summary.blocking,0);assert.equal(review.report.summary.open_must_fix,0);
  assert.equal(review.workflow.stages.script.status,'approved');assert.equal(review.workflow.stages.storyboard.status,'approved');assert.equal(review.workflow.stages.final.status,'pending');
  assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);assert.equal(await CloudDB.get(env,'production_reviews',project.id),null);assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
  // Review notes remain available to historical projects, while phased paid
  // approvals remain exclusive to director projects.
  const legacy={...before,settings:{...before.settings}};delete legacy.settings.story_workflow_version;await CloudDB.put(env,'projects',legacy);
  const legacyReview=await add(env,legacy,0,{severity:'note'});assert.equal(legacyReview.review_revision,1);
  await rejectsStatus(approve(env,legacy),409,/另存为导演稿/);
});

test('must-fix notes withdraw only final approval without invalidating paid media or creative revisions',async t=>{
  const {env,project}=await fixture(t,{final:true}),before=await CloudDB.get(env,'projects',project.id),versions=await CloudDB.list(env,'versions');
  const fingerprints=await Promise.all(['script','storyboard','final'].map(stage=>CloudWorkflow.fingerprint(before,stage))),review=await add(env,project,0),saved=await CloudDB.get(env,'projects',project.id);
  assert.equal(review.project_revision,project.revision);assert.equal(review.review_revision,1);assert.equal(review.issues[0].scene_id,project.scenes[0].id);assert.equal(review.issues[0].time_seconds,2);
  assert.equal(review.workflow.stages.final.status,'pending');assert.equal(review.report.summary.open_must_fix,1);assert.equal(review.report.ready_for_final,false);
  assert.equal(saved.revision,before.revision);assert.equal(saved.workflow.approvals.final,undefined);assert.deepEqual(saved.workflow.approvals.script,before.workflow.approvals.script);assert.deepEqual(saved.workflow.approvals.storyboard,before.workflow.approvals.storyboard);
  assert.deepEqual(saved.scenes,before.scenes);assert.deepEqual(saved.clips,before.clips);assert.deepEqual(saved.settings.actor_visual_snapshots,before.settings.actor_visual_snapshots);assert.deepEqual(await CloudDB.list(env,'versions'),versions);
  assert.deepEqual(await Promise.all(['script','storyboard','final'].map(stage=>CloudWorkflow.fingerprint(saved,stage))),fingerprints);await CloudWorkflow.requireApproved(saved);
  assert.ok((await CloudDB.get(env,'production_reviews',project.id)).issues[0]._anchor_signature);assert.equal(JSON.stringify(review).includes('_anchor_signature'),false);assert.equal(JSON.stringify(review).includes('_resolved_signature'),false);
  await rejectsStatus(approve(env,project),422,/反应时间/);assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
});

test('optional notes and their transitions preserve final approval and do not block confirmation',async t=>{
  const {env,project}=await fixture(t,{final:true}),before=await CloudDB.get(env,'projects',project.id);
  let review=await add(env,project,0,{severity:'note',stage:'topic',message:'后续可尝试同一主题的温情版本。'});
  assert.equal(review.report.summary.open_must_fix,0);assert.equal(review.report.ready_for_final,true);assert.equal(review.workflow.stages.final.status,'approved');
  review=await transition(env,project,review,'resolve','当前故事保持克制，温情版本另起选题。');review=await transition(env,project,review,'reopen');
  assert.equal(review.issues[0].display_status,'open');assert.equal(review.review_revision,3);assert.equal(review.workflow.stages.final.status,'approved');assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);
  const approved=await approve(env,project);assert.equal(approved.workflow.stages.final.status,'approved');
});

test('resolving a required correction needs an explanation and reopening withdraws final again',async t=>{
  const {env,project}=await fixture(t);let review=await add(env,project,0),stored=await CloudDB.get(env,'production_reviews',project.id);
  for(const resolution of [undefined,'','   ','x'.repeat(2001)])await rejectsStatus(transition(env,project,review,'resolve',resolution),400,/处理说明/);
  assert.deepEqual(await CloudDB.get(env,'production_reviews',project.id),stored);assert.equal((await CloudDB.get(env,'projects',project.id)).revision,project.revision);
  review=await transition(env,project,review,'resolve','已复看：递单动作后保留了完整的抬眼反应。');assert.equal(review.issues[0].display_status,'resolved');assert.equal(review.report.ready_for_final,true);assert.equal(review.review_revision,2);
  assert.equal(JSON.stringify(review).includes('_resolved_signature'),false);const approved=await approve(env,project);assert.equal(approved.workflow.stages.final.status,'approved');
  review=await transition(env,project,review,'reopen');assert.equal(review.issues[0].display_status,'open');assert.equal(review.review_revision,3);assert.equal(review.workflow.stages.final.status,'pending');
  await rejectsStatus(approve(env,project),422,/反应时间/);
});

test('both revisions, ownership and action payloads are checked before any review mutation',async t=>{
  const {env,project}=await fixture(t),base={expected_revision:project.revision,expected_review_revision:0,action:'add',issue:issueInput(project)};
  const invalid=[{...base,expected_revision:project.revision-1},{...base,expected_review_revision:1},{...base,expected_revision:String(project.revision)},{...base,expected_review_revision:-1},{...base,action:'delete'},{...base,issue_id:'foreign'},{...base,issue:{...base.issue,clip_id:'foreign'}},{...base,issue:{...base.issue,scene_id:'foreign'}},{...base,issue:{...base.issue,time_seconds:99}},{...base,issue:{...base.issue,status:'resolved'}},{...base,admin:true}];
  for(const payload of invalid)await assert.rejects(api(env,reviewPath(project),payload),error=>[400,409].includes(error.status));
  assert.equal(await CloudDB.get(env,'production_reviews',project.id),null);
  const review=await add(env,project,0),stored=await CloudDB.get(env,'production_reviews',project.id);
  await rejectsStatus(add(env,project,0),409,/审片记录/);await rejectsStatus(api(env,reviewPath(project),{expected_revision:project.revision,expected_review_revision:review.review_revision,action:'resolve',issue_id:'other',resolution:'已处理。'}),404);
  assert.deepEqual(await CloudDB.get(env,'production_reviews',project.id),stored);
});

test('a competing first review writer wins without losing its note or accepting stale revision zero',async t=>{
  const {env,project}=await fixture(t);let winner;
  const verify=beforeReviewWrite(t,env,async()=>{winner=await add(env,project,0,{severity:'note',message:'第二个页面先保存的审阅意见。'});});
  await rejectsStatus(add(env,project,0),409,/刚有更新/);verify();
  const current=await api(env,reviewPath(project));assert.equal(current.review_revision,1);assert.equal(current.issues.length,1);assert.equal(current.issues[0].id,winner.issues[0].id);assert.equal(current.report.summary.open_must_fix,0);
});

test('an existing review record uses payload CAS and cannot lose another editor’s change',async t=>{
  const {env,project}=await fixture(t);let review=await add(env,project,0,{severity:'note'}),winner;
  const verify=beforeReviewWrite(t,env,async()=>{winner=await add(env,project,1,{severity:'note',message:'并发保存的另一条意见。'});});
  await rejectsStatus(transition(env,project,review,'resolve','已按意见调整。'),409,/刚有更新/);verify();
  review=await api(env,reviewPath(project));assert.equal(review.review_revision,2);assert.equal(review.issues.length,2);assert.equal(review.issues[0].display_status,'open');assert.deepEqual(review.issues,winner.issues);
});

test('a project edit during review save rejects the stale anchor without creating review data',async t=>{
  const {env,project}=await fixture(t);let newer;
  const verify=beforeReviewWrite(t,env,async()=>{newer=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,name:'新标题已保存'},'PATCH');});
  await rejectsStatus(add(env,project,0),409,/刚有更新/);verify();
  assert.equal(await CloudDB.get(env,'production_reviews',project.id),null);assert.equal((await CloudDB.get(env,'projects',project.id)).revision,newer.revision);assert.equal(newer.revision,project.revision+1);
});

test('resolved notes recheck only changed local content and the final gate respects that state',async t=>{
  const context=await fixture(t),{env}=context;let {project}=context,review=await add(env,project,0);
  review=await transition(env,project,review,'resolve','已复看递单动作和反应时长。');
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{...project.settings,theme:'light'}},'PATCH');
  assert.equal((await api(env,reviewPath(project))).issues[0].display_status,'resolved');
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,clips:project.clips.map(clip=>clip.id==='review_clip_1'?{...clip,scale:1.05}:clip)},'PATCH');
  assert.equal((await api(env,reviewPath(project))).issues[0].display_status,'resolved');
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,clips:project.clips.map(clip=>clip.id==='review_clip_0'?{...clip,scale:1.1}:clip)},'PATCH');
  review=await api(env,reviewPath(project));assert.equal(review.issues[0].status,'resolved');assert.equal(review.issues[0].display_status,'needs_recheck');assert.equal(review.report.summary.open_must_fix,1);assert.equal(review.report.ready_for_final,false);assert.equal(review.review_revision,2);
  await rejectsStatus(approve(env,project),422,/反应时间/);review=await transition(env,project,review,'resolve','已复看新构图，双人反应均保留。');assert.equal(review.review_revision,3);assert.equal(review.report.ready_for_final,true);
  assert.equal((await approve(env,project)).workflow.stages.final.status,'approved');
});

test('objective source and subtitle errors block final approval with a usable timeline location',async t=>{
  const context=await fixture(t),{env}=context;let {project}=context;
  project=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{...project.settings,auto_caption:true},clips:[...project.clips.map(clip=>clip.id==='review_clip_0'?{...clip,trim_start:.5}:clip),{id:'late_caption',track:'text',scene_id:'review_scene_1',start:7,duration:2,text:'明天见',timing_source:'manual'}]},'PATCH');
  const review=await api(env,reviewPath(project)),overrun=review.report.findings.find(item=>item.code==='DELIVERY_SOURCE_OVERRUN'),caption=review.report.findings.find(item=>item.code==='DELIVERY_CAPTION_OUTSIDE');
  assert.equal(overrun.clip_id,'review_clip_0');assert.equal(overrun.time_seconds,0);assert.equal(caption.clip_id,'late_caption');assert.equal(caption.time_seconds,7);assert.equal(review.report.ready_for_final,false);
  await rejectsStatus(approve(env,project),422,/源素材长度|字幕/);assert.equal((await CloudDB.get(env,'projects',project.id)).workflow.approvals.final,undefined);
});

test('final approval CAS detects a concurrently created review record even when project content is identical',async t=>{
  const {env,project}=await fixture(t),before=await CloudDB.get(env,'projects',project.id);
  const verify=beforeFinalWrite(t,env,async()=>{await add(env,project,0,{severity:'note',message:'审批期间新提交的观感记录。'});assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);});
  await rejectsStatus(approve(env,project),409,/审阅期间/);verify();
  assert.equal((await CloudDB.get(env,'projects',project.id)).workflow.approvals.final,undefined);assert.equal((await api(env,reviewPath(project))).review_revision,1);
  assert.equal((await approve(env,project)).workflow.stages.final.status,'approved');
});

test('final approval CAS detects a concurrently changed existing review record without project changes',async t=>{
  const {env,project}=await fixture(t),review=await add(env,project,0,{severity:'note'}),before=await CloudDB.get(env,'projects',project.id);
  const verify=beforeFinalWrite(t,env,async()=>{await transition(env,project,review,'resolve','审批期间保存了处理结论。');assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);});
  await rejectsStatus(approve(env,project),409,/审阅期间/);verify();
  const latest=await api(env,reviewPath(project));assert.equal(latest.review_revision,2);assert.equal(latest.issues[0].display_status,'resolved');assert.equal(latest.workflow.stages.final.status,'pending');
  assert.equal((await approve(env,project)).workflow.stages.final.status,'approved');
});

test('a must-fix arriving during final approval remains open and cannot be overwritten by the old decision',async t=>{
  const {env,project}=await fixture(t);
  const verify=beforeFinalWrite(t,env,async()=>{await add(env,project,0);});
  await rejectsStatus(approve(env,project),409,/审阅期间/);verify();
  const review=await api(env,reviewPath(project));assert.equal(review.report.ready_for_final,false);assert.equal(review.report.summary.open_must_fix,1);assert.equal(review.workflow.stages.final.status,'pending');
  await rejectsStatus(approve(env,project),422,/反应时间/);await CloudWorkflow.requireApproved(await CloudDB.get(env,'projects',project.id));
});

test('a concurrent preferences save cannot restore final approval withdrawn by a required correction',async t=>{
  const {env,project}=await fixture(t,{final:true}),original=env.DB.prepare.bind(env.DB);let fired=false;
  const wrap=statement=>({...statement,bind(...args){return wrap(statement.bind(...args));},async run(){
    if(!fired&&/^UPDATE records SET payload=\?,updated_at=\? WHERE collection='projects'/.test(statement._query)&&statement._query.includes("json_extract(payload,'$.revision')")){
      fired=true;await add(env,project,0);
    }
    return statement.run();
  }});
  env.DB.prepare=query=>wrap(original(query));t.after(()=>{env.DB.prepare=original;});
  let saved;
  try{saved=await api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{...project.settings,theme:'light'}},'PATCH');}
  catch(error){assert.equal(error.status,409,'Only a real save conflict may reject this otherwise valid preference update');}
  if(saved)assert.equal(saved.workflow.stages.final.status,'pending');
  assert.equal(fired,true);const review=await api(env,reviewPath(project));assert.equal(review.workflow.stages.final.status,'pending');assert.equal(review.report.summary.open_must_fix,1);assert.equal(review.project_revision,project.revision);
  assert.deepEqual((await CloudDB.get(env,'projects',project.id)).scenes,project.scenes);
});

test('a conflicted content save preserves the current review and does not create a false automatic version',async t=>{
  const {env,project}=await fixture(t,{final:true}),versions=await CloudDB.list(env,'versions'),original=env.DB.batch.bind(env.DB);let fired=false;
  env.DB.batch=async statements=>{
    if(!fired&&statements.some(statement=>statement._query.includes("SELECT 'versions'"))){fired=true;await add(env,project,0);}
    return original(statements);
  };
  t.after(()=>{env.DB.batch=original;});
  await rejectsStatus(api(env,`/api/projects/${project.id}`,{expected_revision:project.revision,clips:project.clips.map(clip=>clip.id==='review_clip_0'?{...clip,scale:1.1}:clip)},'PATCH'),409,/版本冲突/);
  assert.equal(fired,true);assert.deepEqual(await CloudDB.list(env,'versions'),versions);
  const current=await CloudDB.get(env,'projects',project.id);assert.equal(current.revision,project.revision);assert.equal(current.workflow.approvals.final,undefined);assert.deepEqual(current.clips,project.clips);await CloudWorkflow.requireApproved(current);
});

test('malformed persisted review data never becomes an empty successful review or final approval',async t=>{
  const {env,project}=await fixture(t);
  for(const issues of [null,'',{},[{id:'broken',message:'需要修改',status:'open',stage:'edit',severity:'unknown'}]]){
    await CloudDB.put(env,'production_reviews',{id:project.id,project_id:project.id,revision:1,issues});
    await rejectsStatus(api(env,reviewPath(project)),400,/审片/);await rejectsStatus(approve(env,project),400,/审片/);
    await rejectsStatus(add(env,project,1),400,/审片/);
    assert.equal((await CloudDB.get(env,'production_reviews',project.id)).revision,1);assert.equal((await CloudDB.get(env,'projects',project.id)).workflow.approvals.final,undefined);
  }
});
