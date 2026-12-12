import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {harness} from './creative-ui-harness.mjs';

const origin='https://private-studio.example';
const metaPath=id=>`/api/projects/${id}/conversation`;
async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'xiaodu-history-'));
  const env=await createLocalEnv({directory,memory:true});
  await CloudDB.ensureSeed(env);
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  return {env,project:await CloudDB.get(env,'projects','project_demo')};
}
async function request(env,path,method='GET',data){
  const response=await CloudAPI.handle(new Request(origin+path,{method,headers:{'content-type':'application/json',origin},...(data===undefined?{}:{body:JSON.stringify(data)})}),env,{});
  assert.ok(response,`Route is present: ${method} ${path}`);
  const result=await response.json();
  assert.ok(response.ok,`${response.status}: ${JSON.stringify(result)}`);
  return result;
}
const patch=(env,id,data)=>request(env,metaPath(id),'PATCH',data);
const fails=(promise,status)=>assert.rejects(promise,error=>error.status===status);
const metadata=value=>Object.fromEntries(['conversation_title','pinned_at','conversation_version','conversation_updated_at'].map(key=>[key,value[key]]));

test('renaming changes only durable conversation metadata, never the production project or versions',async t=>{
  const {env,project}=await fixture(t);
  const before=await env.DB.prepare("SELECT * FROM records WHERE collection IN ('projects','versions','jobs') ORDER BY collection,id").all();
  const saved=await patch(env,project.id,{title:'  这周\n给老板讲的小故事  ',expected_version:0});
  assert.equal(saved.project_id,project.id);
  assert.equal(saved.conversation_title,'这周 给老板讲的小故事');
  assert.equal(saved.conversation_version,1);
  assert.equal(saved.pinned_at,null);
  assert.ok(Number.isFinite(Date.parse(saved.conversation_updated_at)));
  assert.deepEqual(await env.DB.prepare("SELECT * FROM records WHERE collection IN ('projects','versions','jobs') ORDER BY collection,id").all(),before);
  const stored=await CloudDB.get(env,'conversation_metadata',project.id);
  assert.equal(stored.title,saved.conversation_title);
  assert.equal(stored.project_id,project.id);
  assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
});

test('bootstrap, project list, single-project reads and creation receipts carry consistent metadata',async t=>{
  const {env,project}=await fixture(t);
  const empty=await request(env,`/api/projects/${project.id}`);
  assert.deepEqual(metadata(empty),{conversation_title:null,pinned_at:null,conversation_version:0,conversation_updated_at:null});
  const saved=await patch(env,project.id,{title:'我给这段对话起的名字',pinned:true,expected_version:0});
  const single=await request(env,`/api/projects/${project.id}`);
  const list=await request(env,'/api/projects');
  const boot=await request(env,`/api/bootstrap?project_id=${project.id}`);
  for(const value of [single,list.find(row=>row.id===project.id),boot.project,boot.projects.find(row=>row.id===project.id)])assert.deepEqual(metadata(value),metadata(saved));
  assert.equal(boot.conversation_metadata,undefined,'The private storage shape is not an extra bootstrap collection');
  const created=await request(env,'/api/projects','POST',{name:'下一条内容',format:'口播',request_id:'history-new-project-01'});
  assert.deepEqual(metadata(created),{conversation_title:null,pinned_at:null,conversation_version:0,conversation_updated_at:null});
  await patch(env,created.id,{title:'用户标题',expected_version:0});
  const replay=await request(env,'/api/projects','POST',{name:'下一条内容',format:'口播',request_id:'history-new-project-01'});
  assert.equal(replay.conversation_title,'用户标题');
});

test('pin and unpin persist independently, retain title and never change content revision or activity order',async t=>{
  const {env,project}=await fixture(t);
  const noOp=await patch(env,project.id,{pinned:false,expected_version:0});
  assert.equal(noOp.conversation_version,0);
  assert.equal(await CloudDB.get(env,'conversation_metadata',project.id),null);
  const renamed=await patch(env,project.id,{title:'长期保留的灵感',expected_version:0});
  const pinned=await patch(env,project.id,{pinned:true,expected_version:renamed.conversation_version});
  assert.match(pinned.pinned_at,/^\d{4}-\d{2}-\d{2}T.*Z$/);
  const again=await patch(env,project.id,{pinned:true,expected_version:pinned.conversation_version});
  assert.deepEqual(again,pinned,'Repeated pin preserves its original position and metadata version');
  const unpinned=await patch(env,project.id,{pinned:false,expected_version:pinned.conversation_version});
  assert.equal(unpinned.pinned_at,null);
  assert.equal(unpinned.conversation_title,'长期保留的灵感');
  assert.equal(unpinned.conversation_version,pinned.conversation_version+1);
  assert.deepEqual(await CloudDB.get(env,'projects',project.id),project,'Pin changes must not make old content appear newly edited');
});

test('a model save and a conversation rename can succeed concurrently without lost content or labels',async t=>{
  const {env,project}=await fixture(t);
  const [saved,label]=await Promise.all([
    CloudDB.updateProject(env,project.id,{name:'模型生成的新标题',script:{...project.script,body:'小都：这一版正文由模型生成。'}},project.revision),
    patch(env,project.id,{title:'用户自己的分类名称',pinned:true,expected_version:0})
  ]);
  assert.equal(saved.revision,project.revision+1);
  assert.equal(label.conversation_version,1);
  const after=await request(env,`/api/projects/${project.id}`);
  assert.equal(after.name,'模型生成的新标题');
  assert.equal(after.script.body,'小都：这一版正文由模型生成。');
  assert.equal(after.conversation_title,'用户自己的分类名称');
  assert.equal(after.pinned_at,label.pinned_at);
  // An older production snapshot must not be the authority for conversation labels.
  await CloudDB.put(env,'projects',{...saved,name:'之后又生成了另一版标题'});
  assert.deepEqual(metadata(await request(env,`/api/projects/${project.id}`)),metadata(label));
});

test('concurrent metadata edits are compared against their own version and cannot overwrite one another',async t=>{
  const {env,project}=await fixture(t);
  const results=await Promise.allSettled([
    patch(env,project.id,{title:'第一处修改',expected_version:0}),
    patch(env,project.id,{title:'第二处修改',expected_version:0})
  ]);
  assert.equal(results.filter(row=>row.status==='fulfilled').length,1);
  const failed=results.find(row=>row.status==='rejected');
  assert.equal(failed.reason.status,409);
  const winner=results.find(row=>row.status==='fulfilled').value;
  assert.deepEqual(metadata(await request(env,`/api/projects/${project.id}`)),metadata(winner));
  await fails(patch(env,project.id,{pinned:true,expected_version:0}),409);
  const latest=await patch(env,project.id,{pinned:true,expected_version:1});
  assert.equal(latest.conversation_title,winner.conversation_title);
});

test('invalid fields, booleans, empty titles and stale types fail without writes',async t=>{
  const {env,project}=await fixture(t);
  await fails(patch(env,project.id,{title:'缺少版本'}),428);
  for(const value of [
    {expected_version:0},{expected_version:'0',title:'标题'},{expected_version:-1,title:'标题'},
    {expected_version:0,pinned:'true'},{expected_version:0,pinned:1},{expected_version:0,pinned:null},
    {expected_version:0,title:''},{expected_version:0,title:' \n '},{expected_version:0,title:null},
    {expected_version:0,title:'长'.repeat(81)},{expected_version:0,title:'不可\u001b见'},
    {expected_version:0,title:'普通标题',name:'修改源作品'},
    {expected_version:0,pinned_at:'2099-01-01T00:00:00Z'},
    {expected_version:0,title:'标题',project_id:'another'},
    {expected_version:0,title:'标题',script:{body:'不应写入'}}
  ])await fails(patch(env,project.id,value),400);
  assert.equal(await CloudDB.get(env,'conversation_metadata',project.id),null);
  assert.deepEqual(await CloudDB.get(env,'projects',project.id),project);
  await fails(request(env,`/api/projects/${project.id}`,'PATCH',{expected_revision:project.revision,conversation_title:'绕过接口'}),400);
});

test('missing or deleted conversations cannot be relabeled, and soft restore retains the saved title and pin',async t=>{
  const {env,project}=await fixture(t);
  await fails(patch(env,'project_unknown',{title:'不存在',expected_version:0}),404);
  const saved=await patch(env,project.id,{title:'删除后仍可恢复的对话',pinned:true,expected_version:0});
  const removed=await request(env,`/api/projects/${project.id}`,'DELETE',{expected_revision:project.revision});
  assert.ok(removed.project.deleted_at);
  assert.deepEqual(metadata(removed.project),metadata(saved));
  await fails(patch(env,project.id,{title:'不能修改已删除的对话',expected_version:1}),410);
  assert.ok(!(await request(env,'/api/projects')).some(row=>row.id===project.id));
  assert.deepEqual(metadata((await request(env,'/api/projects?scope=deleted')).find(row=>row.id===project.id)),metadata(saved));
  const restored=await request(env,`/api/projects/${project.id}/restore`,'POST',{expected_revision:project.revision});
  assert.deepEqual(metadata(restored),metadata(saved));
  assert.equal(restored.revision,project.revision);
  assert.deepEqual(restored.script,project.script);
  assert.deepEqual(restored.clips,project.clips);
});

test('a deletion racing with the metadata write does not create an orphan label or resurrect a conversation',async t=>{
  const {env,project}=await fixture(t),original=env.DB.prepare.bind(env.DB);
  let intercepted=false;
  env.DB.prepare=query=>{
    const statement=original(query);
    if(!query.includes("SELECT 'conversation_metadata'"))return statement;
    return {...statement,bind(...args){const bound=statement.bind(...args);return {...bound,async run(){
      if(!intercepted){intercepted=true;await CloudDB.setProjectDeleted(env,project.id,project.revision,true);}
      return bound.run();
    }};}};
  };
  await fails(patch(env,project.id,{title:'晚到的修改',expected_version:0}),410);
  assert.equal(intercepted,true);
  assert.equal(await CloudDB.get(env,'conversation_metadata',project.id),null);
  assert.ok((await CloudDB.get(env,'projects',project.id)).deleted_at);
});

test('confirmed trash stops all pending exports in that project, preserving originals on restore',async t=>{
  const {env,project}=await fixture(t),path=`/api/projects/${project.id}`;
  const payload={expected_revision:project.revision,stop_pending_exports:true};
  const waiting={project_id:project.id,kind:'pipeline',status:'completed',phase:'awaiting_browser_render',
    result:{awaiting_browser_render:true,video_url:'/media/original.mp4',output_revision:project.revision}};
  await CloudDB.put(env,'jobs',{...waiting,id:'current'});
  await CloudDB.put(env,'jobs',{...waiting,id:'older',result:{...waiting.result,stale:true}});
  const other=await CloudDB.put(env,'jobs',{...waiting,id:'other',project_id:'unrelated'});
  await fails(request(env,path,'DELETE',{...payload,stop_pending_exports:'true'}),400);
  await fails(request(env,path,'DELETE',{...payload,expected_revision:project.revision+1}),409);
  for(const status of ['queued','running']){
    await CloudDB.put(env,'jobs',{id:'busy',project_id:project.id,status});
    await fails(request(env,path,'DELETE',payload),409);
    assert.equal((await CloudDB.get(env,'projects',project.id)).deleted_at,undefined);
    assert.equal((await CloudDB.get(env,'jobs','current')).result.awaiting_browser_render,true);
  }
  await CloudDB.put(env,'jobs',{id:'busy',project_id:project.id,status:'cancelled'});
  const trashed=await request(env,path,'DELETE',payload);
  assert.ok(trashed.project.deleted_at);
  assert.deepEqual(await CloudDB.get(env,'jobs','other'),other);
  const restored=await request(env,path+'/restore','POST',{expected_revision:project.revision});
  assert.equal(restored.revision,project.revision);
  for(const id of ['current','older']){
    const job=await CloudDB.get(env,'jobs',id);
    assert.equal(job.status,'completed');assert.equal(job.phase,'export_cancelled');
    assert.equal(job.result.awaiting_browser_render,false);
    assert.equal(job.result.video_url,waiting.result.video_url);
  }
});

test('deleting the only conversation clears waits outside the 100-job bootstrap window and survives reload',async t=>{
  const {env,project}=await fixture(t),h=harness();
  for(const p of await CloudDB.list(env,'projects'))if(p.id!==project.id)await CloudDB.setProjectDeleted(env,p.id,p.revision,true);
  const finished={project_id:project.id,kind:'pipeline',status:'completed'};
  await CloudDB.put(env,'jobs',{...finished,id:'old_wait',created_at:'2020-01-01',result:{awaiting_browser_render:true,stale:true}});
  await CloudDB.batchPut(env,Array.from({length:100},(_,i)=>({collection:'jobs',value:{...finished,id:'done_'+i}})));
  await CloudDB.put(env,'jobs',{...finished,id:'latest_wait',created_at:'2099-01-01',result:{awaiting_browser_render:true}});
  h.setTransport((path,{method,data})=>request(env,'/api'+path,method,data));
  await h.run("state.view='home';confirmAction=async()=>true;boot()");
  assert.equal(h.run('state.project.id'),project.id);
  assert.equal(h.run("state.jobs.some(j=>j.id==='old_wait')"),false);
  assert.equal(h.run("state.jobs.some(j=>j.id==='latest_wait')"),true);
  await h.run('deleteConversation(state.project.id)');
  await h.run('boot()');
  assert.equal(h.run('state.project'),null);assert.equal(h.run('state.view'),'home');
  assert.match(h.node('#pageContent').innerHTML,/simpleChatInput/);
  for(const id of ['old_wait','latest_wait'])assert.equal((await CloudDB.get(env,'jobs',id)).result.awaiting_browser_render,false);
});

test('deleting a running conversation remains blocked while renaming and pinning do not disturb its job',async t=>{
  const {env,project}=await fixture(t);
  const job=await CloudDB.put(env,'jobs',{id:'job_history_running',project_id:project.id,kind:'creative',status:'running',progress:30,options:{user_message:'继续写这份文案'},result:{partial:'仍在生成'}});
  const saved=await patch(env,project.id,{title:'正在写的文案',pinned:true,expected_version:0});
  assert.equal(saved.conversation_version,1);
  assert.deepEqual(await CloudDB.get(env,'jobs',job.id),job);
  await fails(request(env,`/api/projects/${project.id}`,'DELETE',{expected_revision:project.revision}),409);
  assert.equal((await CloudDB.get(env,'projects',project.id)).deleted_at,undefined);
  assert.deepEqual(metadata(await request(env,`/api/projects/${project.id}`)),metadata(saved));
});
