import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudWorkflow} from '../worker/workflow.js';

async function api(env,path,data,method=data===undefined?'GET':'POST'){
  const response=await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(data===undefined?{}:{body:JSON.stringify(data)})}),env,{});
  assert.ok(response,path);assert.ok(response.ok,`${method} ${path}: ${response.status}`);
  return response.json();
}
const path=project=>`/api/projects/${project.id}`;
const prepare=(env,project,extra={})=>api(env,path(project)+'/simple-prepare',{expected_revision:project.revision,accept_script:true,delegate_visuals:true,...extra});
const rejectsStatus=(promise,status,message)=>assert.rejects(promise,error=>error.status===status&&(!message||message.test(error.message)));

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'simple-flow-')),env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);
  let project=await api(env,'/api/projects',{name:'给会计发资料，怎样少问几趟',format:'口播',settings:{creator_mode:'simple',business_goal:'吸引有需要的客户咨询',production_brief:'讲清给会计交接资料的一个实用方法',content_type:'business_story',planned_duration:30},script:{title:'给会计发资料，怎样少问几趟',hook:'',body:'小都：给会计发一张付款截图，他还会追问什么？\n小都：把日期、交易对方、用途和对应凭据放在一起。这样少来回问几趟。\n小都：遇到具体处理问题，先把这笔业务说清楚，再一起核对。',cta:'',mode:'manual',source_ids:[]}});
  const [actors,assets,knowledge]=await Promise.all(['actors','assets','knowledge'].map(collection=>CloudDB.list(env,collection)));
  const plan=CloudJobs.storyboard(project,{actors,assets,knowledge},{duration:30});
  project=await api(env,path(project),{expected_revision:project.revision,...plan},'PATCH');
  return {env,project};
}

function beforePrepareWrite(t,env,compete){
  const original=env.DB.prepare.bind(env.DB);let fired=false;
  const wrap=statement=>({...statement,bind(...args){return wrap(statement.bind(...args));},async run(){
    if(!fired&&/^UPDATE records SET payload=\?,updated_at=\? WHERE collection='projects' AND id=\? AND payload=\?/.test(statement._query)&&statement._query.includes('AS jobs')){fired=true;await compete();}
    return statement.run();
  }});
  env.DB.prepare=query=>wrap(original(query));t.after(()=>{env.DB.prepare=original;});
  return ()=>assert.equal(fired,true,'Competing operation ran at the simple confirmation commit boundary');
}

test('one confirmation accepts text and delegates visuals without claiming a human storyboard or final review',async t=>{
  const {env,project}=await fixture(t),before=await CloudDB.get(env,'projects',project.id),versions=await CloudDB.list(env,'versions');
  assert.equal(project.scenes.length,3);assert.ok(project.scenes.every(scene=>scene.actor_id==='xiaodu'));
  const ready=await prepare(env,project);
  assert.equal(ready.revision,project.revision);assert.equal(ready.workflow.stages.script.status,'approved');assert.equal(ready.workflow.stages.storyboard.status,'approved');assert.notEqual(ready.workflow.stages.final.status,'approved');
  assert.equal(ready.workflow.stages.script.mode,'user_confirmed');assert.equal(ready.workflow.stages.storyboard.mode,'delegated');
  assert.match(ready.workflow.approvals.storyboard.note,/未记录人工逐镜审阅/);assert.match(ready.workflow.approvals.storyboard.reviewer,/授权 AI/);
  assert.deepEqual(ready.scenes,before.scenes);assert.deepEqual(ready.clips,before.clips);assert.deepEqual(ready.script,before.script);
  assert.deepEqual(await CloudDB.list(env,'versions'),versions);assert.deepEqual(await CloudDB.list(env,'jobs'),[]);await CloudWorkflow.requireApproved(ready);
  const repeated=await prepare(env,ready);assert.deepEqual(repeated.workflow.approvals,ready.workflow.approvals);assert.equal(repeated.updated_at,ready.updated_at);
});

test('confirmation requires explicit booleans and the current saved revision',async t=>{
  const {env,project}=await fixture(t),before=await CloudDB.get(env,'projects',project.id);
  for(const extra of [{accept_script:false},{accept_script:'true'},{delegate_visuals:false},{delegate_visuals:1},{expected_revision:String(project.revision)},{surprise:true}])await rejectsStatus(prepare(env,project,extra),400);
  await rejectsStatus(prepare(env,project,{expected_revision:project.revision-1}),409,/变化/);
  await rejectsStatus(api(env,path(project)+'/simple-prepare',{accept_script:true,delegate_visuals:true}),428,/保存/);
  assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
});

test('empty content and script edits with an old spoken plan cannot be accepted',async t=>{
  const {env,project}=await fixture(t),empty=await api(env,'/api/projects',{name:'新视频',format:'口播',settings:{creator_mode:'simple'}});
  await rejectsStatus(prepare(env,empty),409,/先生成文案/);
  const changed=await api(env,path(project),{expected_revision:project.revision,script:{...project.script,body:project.script.body.replace('付款截图','采购单据')}},'PATCH');
  await rejectsStatus(prepare(env,changed),409,/未同步/);
  assert.equal((await CloudDB.get(env,'projects',project.id)).workflow?.approvals?.storyboard,undefined);
});

test('missing director notes do not block a useful single speaker explanation but actual unverified claims do',async t=>{
  const {env,project}=await fixture(t);
  assert.equal(project.settings.editorial_brief,undefined);assert.equal(project.script.story_design,undefined);
  const accepted=await prepare(env,project);assert.equal(accepted.workflow.stages.storyboard.status,'approved');
  const script={...accepted.script,body:'小都：我们保证合规，包过。'};
  const [actors,assets,knowledge]=await Promise.all(['actors','assets','knowledge'].map(collection=>CloudDB.list(env,collection)));
  const plan=CloudJobs.storyboard({...accepted,script},{actors,assets,knowledge},{duration:30});
  const claim=await api(env,path(accepted),{expected_revision:accepted.revision,...plan,script},'PATCH');
  await rejectsStatus(prepare(env,claim),422,/绝对化承诺/);await rejectsStatus(CloudWorkflow.requireApproved(claim),409);
});

test('changing text or the acquisition goal expires approval and requires a fresh matching script',async t=>{
  const {env,project}=await fixture(t);let accepted=await prepare(env,project);
  let changed=await api(env,path(accepted),{expected_revision:accepted.revision,script:{...accepted.script,body:accepted.script.body+'\n小都：最后再把资料按月份放好。'}},'PATCH');
  assert.equal(changed.workflow.stages.script.status,'stale');assert.equal(changed.workflow.stages.storyboard.status,'stale');await rejectsStatus(CloudWorkflow.requireApproved(changed),409);
  changed=await api(env,path(changed),{expected_revision:changed.revision,settings:{business_goal:'让已有客户知道我们提供工商代办服务'}},'PATCH');
  assert.equal(changed.settings.script_needs_rewrite,true);await rejectsStatus(prepare(env,changed),409,/更新文案/);
  await rejectsStatus(api(env,'/api/jobs',{project_id:changed.id,expected_revision:changed.revision,kind:'video',options:{}}),409);
  assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
});

test('current running work blocks confirmation without overwriting approvals',async t=>{
  const {env,project}=await fixture(t),before=await CloudDB.get(env,'projects',project.id);
  await CloudDB.put(env,'jobs',{id:'running_simple',project_id:project.id,kind:'script',status:'running'});
  await rejectsStatus(prepare(env,project),409,/正在制作/);assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);
});

test('a task starting at the commit boundary prevents a late confirmation write',async t=>{
  const {env,project}=await fixture(t),before=await CloudDB.get(env,'projects',project.id);
  const ran=beforePrepareWrite(t,env,()=>CloudDB.put(env,'jobs',{id:'racing_simple',project_id:project.id,kind:'script',status:'running'}));
  await rejectsStatus(prepare(env,project),409,/状态已变化/);ran();assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);
});

test('concurrent text saves survive a late confirmation and equivalent confirmation retries converge',async t=>{
  const {env,project}=await fixture(t);let saved;
  const ran=beforePrepareWrite(t,env,async()=>{saved=await api(env,path(project),{expected_revision:project.revision,name:'新文案的标题'},'PATCH');});
  await rejectsStatus(prepare(env,project),409,/已变化/);ran();assert.equal((await CloudDB.get(env,'projects',project.id)).name,saved.name);
  assert.equal((await CloudDB.get(env,'projects',project.id)).workflow?.approvals?.script,undefined);
});

test('equivalent simultaneous confirmations return one preserved decision',async t=>{
  const {env,project}=await fixture(t);let other;
  const ran=beforePrepareWrite(t,env,async()=>{other=await prepare(env,project);});
  const current=await prepare(env,project);ran();assert.deepEqual(current.workflow.approvals,other.workflow.approvals);
  assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
});
