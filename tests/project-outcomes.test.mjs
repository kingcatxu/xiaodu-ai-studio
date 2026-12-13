import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {harness,job,deferred} from './creative-ui-harness.mjs';

const origin='https://studio.invalid';
const counts={views:2000,inquiries:17,appointments:6,contracts:1};
const empty={views:0,inquiries:0,appointments:0,contracts:0};
async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'outcomes-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);
  const project=await CloudDB.get(env,'projects','project_demo');
  await CloudDB.put(env,'projects',{...project,id:'second'});
  const query=(id,data,opts={})=>CloudAPI.handle(new Request(origin+'/api/projects/'+id+'/outcomes',{
    method:data?'PATCH':'GET',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data),...opts
  }),env,{});
  const request=async(id,data)=>(await query(id,data)).json();
  return {env,project,query,request};
}

test('outcome totals persist independently from story content, revisions and approval',async t=>{
  const {env,query,request,project}=await fixture(t),id=project.id;
  const fresh=await query(id);
  assert.equal(fresh.headers.get('cache-control'),'no-store');
  assert.deepEqual(await fresh.json(),{project_id:id,version:0,...empty,others:[]});
  assert.deepEqual(await CloudDB.list(env,'project_outcomes'),[]);
  assert.deepEqual(await request(id,{expected_version:0,...counts}),{project_id:id,version:1,...counts});
  assert.deepEqual(await CloudDB.get(env,'projects',id),project);
  assert.deepEqual((await request('second')).others,[{project_id:id,version:1,...counts}]);
  const updated=await request(id,{expected_version:1,...counts,views:2400});
  assert.equal(updated.version,2);
  assert.equal((await request(id)).views,2400);
  const deleted=await CloudDB.setProjectDeleted(env,id,project.revision,true);
  await assert.rejects(request(id),{status:410});
  await assert.rejects(request(id,{expected_version:2,...counts}),{status:410});
  assert.deepEqual((await request('second')).others,[]);
  await CloudDB.setProjectDeleted(env,id,deleted.revision,false);
  assert.equal((await request(id)).views,2400);
});

test('only complete nonnegative integer totals are accepted, never client details or stale writes',async t=>{
  const {env,project,query,request}=await fixture(t),id=project.id;
  const data={expected_version:0,...counts};
  for(const patch of [{views:-1},{appointments:null},{contracts:1.4},{inquiries:'50'},{views:1e18},{contracts:false},{appointments:undefined},{expected_version:undefined},{customer:'private'}]){
    await assert.rejects(request(id,{...data,...patch}),{status:400});
  }
  await assert.rejects(query(id,data,{headers:{origin:'https://other.invalid','Content-Type':'application/json'}}),{status:403});
  await assert.rejects(request('missing',data),{status:404});
  assert.deepEqual(await CloudDB.list(env,'project_outcomes'),[]);
  const races=await Promise.allSettled([request(id,data),request(id,{...data,views:20})]);
  assert.equal(races.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(races.find(r=>r.status==='rejected').reason.status,409);
  const saved=await request(id);
  await assert.rejects(request(id,data),{status:409});
  assert.deepEqual(await request(id),saved);
});

test('video and history menu expose the report, with live per-thousand rates for the selected work',async()=>{
  const h=harness({jobs:[job('ready',{kind:'render',status:'completed',result:{video_url:'/media/outputs/ready/video.mp4',output_revision:4}})]});
  h.run("state.chatResultView='video';state.chatDrafts.current='待修改';state.projects[0].name='<img onerror=x>';openHistoryMenu('other',{x:10,y:80})");
  assert.match(h.run('chatResultMarkup()'),/data-action="project-outcomes" data-id="current"/);
  const button=h.node('#conversationMenu').querySelector('[data-action="project-outcomes"]');
  assert.equal(button.dataset.id,'other');
  h.box.button=button;
  h.setTransport(async(path,opts)=>{
    assert.equal(path,'/projects/other/outcomes');
    if(opts.method==='PATCH')return {project_id:'other',version:3,...counts};
    return {project_id:'other',version:2,...empty,others:[{project_id:'current',...counts}]};
  });
  await h.run("handleAction('project-outcomes',button)");
  const form=h.node('#outcomesForm');
  h.box.form=form;
  const results=()=>form.querySelectorAll('[data-rate]').map(n=>n.textContent);
  assert.deepEqual(results(),['无','无','无']);
  assert.match(form.innerHTML,/8\.50/);
  assert.doesNotMatch(form.innerHTML,/<img onerror/);
  for(const [key,value] of Object.entries(counts))form.querySelector('input[name="'+key+'"]').value=String(value);
  form.oninput();
  assert.deepEqual(results(),['8.50','3.00','0.50']);
  const views=form.querySelector('input[name="views"]');
  views.value='1e5';
  form.oninput();
  assert.deepEqual(results(),['—','—','—']);
  await assert.rejects(h.run('handleSubmit(form)'),/正整数/);
  assert.equal(h.requests.length,1);
  views.value='2000';
  await h.run('handleSubmit(form)');
  assert.deepEqual(h.requests[1],{path:'/projects/other/outcomes',method:'PATCH',data:{...counts,expected_version:2}});
  assert.equal(h.run('state.dialogView'),null);
  assert.equal(h.run('state.project.id'),'current');
  assert.equal(h.run('state.chatDrafts.current'),'待修改');
  assert.equal(h.run('state.project.revision'),4);
});

test('a conflict retains the entered totals, and a late request cannot replace a different dialog',async()=>{
  const h=harness(),call=deferred();
  h.setTransport(()=>call.promise);
  const pending=h.run("openProjectOutcomes('current')");
  h.run("state.dialogView='series'");
  call.resolve({project_id:'current',version:0,...empty,others:[]});
  await pending;
  assert.equal(h.run('state.dialogView'),'series');
  h.run('state.dialogView=null');
  h.setTransport(async(path,opts)=>{
    if(opts.method==='PATCH')throw Object.assign(new Error('复盘数据已变化'),{status:409});
    return {project_id:'current',...counts,version:2,others:[]};
  });
  await h.run("openProjectOutcomes('current')");
  const form=h.node('#outcomesForm'),input=form.querySelector('input[name="inquiries"]');
  input.value='34';
  await assert.rejects(h.run("handleSubmit($('#outcomesForm'))"),/已变化/);
  assert.equal(input.value,'34');
  assert.equal(input.disabled,false);
  assert.equal(h.run('state.dialogView'),'outcomes');
});
