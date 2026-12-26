import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,project,job,deferred} from './creative-ui-harness.mjs';

function setup(){
  const h=harness({reducedMotion:true});
  h.box.files=Array.from({length:56},(_,i)=>project('p'+i,{
    name:"原名 "+i,conversation_title:'票据 '+(i+1),scenes:[{text:'台词第'+i+'集'}],
    script:{body:'老板，钱收了吗？'},
  }));
  h.box.tasks=h.box.files.map((p,i)=>job('task_'+i,{project_id:p.id,status:i%2?'failed':'completed',error:i%2?'余额不足':'',kind:'video'}));
  h.run("state.view='works';state.projects=files;state.project=files[0];state.jobs=tasks;state.worksFilter='tasks';state.jobsScope='all';renderWorksPage()");
  h.fire=(sel,event,data={})=>h.events.get(h.node(sel).key+':'+event)({target:h.node(sel),...data});
  h.search=(text,composing=false)=>{
    h.node('#worksSearch').value=text;h.fire('#worksSearch','input',{isComposing:composing});
  };
  h.click=sel=>h.fire('#worksResults','click',{target:h.node('#worksResults').querySelector(sel)});
  h.jobList=()=>h.node('#worksResults').querySelectorAll('[data-job-id]').map(el=>el.dataset.jobId);
  return h;
}

test('task filters support multi-term search, Chinese composition, polling and reset without replacing the input',()=>{
  const h=setup(),field=h.node('#worksSearch');
  assert.equal(h.jobList().length,12);
  h.click('[data-work-page="2"]');
  assert.equal(h.jobList()[0],'task_12');
  h.search('票据 余额不足 TASK_５５',true);
  assert.equal(h.jobList().length,12);
  h.fire('#worksSearch','compositionend');
  assert.deepEqual(h.jobList(),['task_55']);
  h.node('#worksStatus').value='需处理';
  h.fire('#worksStatus','change');
  assert.deepEqual(h.jobList(),['task_55']);
  h.run("state.jobs[55].status='completed';refreshWorksJobs()");
  assert.match(h.node('#worksResults').textContent,/没有匹配的任务/);
  assert.equal(h.node('#worksSearch'),field);
  h.click('[data-work-reset]');
  assert.equal(h.jobList()[0],'task_0');
  assert.equal(field.value,'');
  assert.equal(h.requests.length,0);
});

test('pending browser export is separate from completed tasks, deleted projects stay hidden across refreshes',()=>{
  const h=setup();
  h.run("state.jobs[2].result={awaiting_browser_render:true};state.jobs[4].result={awaiting_browser_render:true};state.deletedProjectIds.add('p4')");
  h.node('#worksStatus').value='等待导出';
  h.fire('#worksStatus','change');
  assert.deepEqual(h.jobList(),['task_2']);
  h.run("state.jobs[2].result.final_render_job_id='done';refreshWorksJobs()");
  assert.deepEqual(h.jobList(),[]);
});

test('works and deleted works use the renamed title and find earlier names or scene dialogue with one search',()=>{
  const h=setup();
  h.run("state.worksFilter='all';renderWorksPage()");
  assert.equal(h.node('#projectGrid').querySelectorAll('article').length,12);
  h.search('原名 票据 台词第５３集');
  assert.equal(h.node('#projectGrid').querySelectorAll('article').length,1);
  assert.match(h.node('#projectGrid').textContent,/票据 54/);
  h.run("state.deletedProjects=[{...files[53],deleted_at:'2026-11-12'}];state.worksFilter='deleted';renderWorksPage()");
  assert.match(h.node('#projectGrid').textContent,/票据 54/);
  assert.equal(h.node('#projectGrid').querySelector('[data-action=restore-project]').dataset.id,'p53');
});

test('a stale or unsaved video cannot be offered as the current download in the management grid',()=>{
  const h=setup();
  h.run("state.jobs=[{project_id:'p0',kind:'render',status:'completed',result:{video_url:'/media/old.mp4',output_revision:2}}]");
  assert.doesNotMatch(h.run("workCard(files[0])"),/下载成片|\/media\/old/);
  assert.match(h.run("workCard(files[0])"),/仅有旧版/);
  assert.match(h.run("state.jobs[0].result.output_revision=4;workCard(files[0])"),/下载成片/);
  assert.doesNotMatch(h.run("state.dirty=true;workCard(files[0])"),/下载成片/);
});

test('shelf pages only render 18 works but search, totals and progress include the full collection',async()=>{
  const h=setup();
  h.setTransport(()=>({project_id:'p0',others:[]}));
  await h.run('openStudioLibrary()');
  const el=h.node('#studioProjects');
  assert.equal(el.querySelectorAll('article').length,18);
  assert.match(h.node('#studioCount').textContent,/56/);
  h.fire('#studioProjects','click',{target:el.querySelector('[data-work-page="2"]')});
  assert.match(el.querySelector('.works-pages').textContent,/2 \/ 4/);
  h.node('#studioSearch').value='台词第５３集';
  h.fire('#studioSearch','input');
  assert.equal(el.querySelectorAll('article').length,1);
  assert.equal(el.querySelector('.studio-title').textContent,'票据 54');
  assert.equal(h.requests.length,1);
});

test('restore arriving after navigation keeps the new page, the current project and unsent input',async()=>{
  const h=setup(),gate=deferred();
  h.run("state.worksFilter='deleted';state.deletedProjects=[{...files[3],id:'recover',deleted_at:'2026-11-12'}];state.deletedProjectIds.add('recover')");
  h.setTransport(()=>gate.promise);
  const pending=h.run("restoreProject('recover')");
  h.run("state.view='create';state.chatDrafts.p0='老板，钱收了吗？'");
  gate.resolve(project('recover'));
  await pending;
  assert.equal(h.run('state.view'),'create');
  assert.equal(h.run('state.project.id'),'p0');
  assert.equal(h.run('state.chatDrafts.p0'),'老板，钱收了吗？');
  assert.equal(h.run("state.deletedProjectIds.has('recover')"),false);
  assert.equal(h.run("state.projects.some(p=>p.id==='recover')"),true);
});

test('deleting a conversation warns about unsent text and a save conflict blocks deletion',async()=>{
  const h=harness();
  h.run("state.chatDrafts.current='还没发';confirmAction=async(title,copy)=>{window.notice=copy;return false}");
  await h.run("deleteConversation('current')");
  assert.match(h.run('window.notice'),/未发送的文字/);
  h.run("confirmAction=async()=>true;saveNow=async()=>{state.conflict=true}");
  for(const name of ['deleteConversation','deleteProject'])await assert.rejects(h.run(name+"('current')"),/重新核对/);
  assert.equal(h.requests.length,0);
  assert.equal(h.run("state.chatDrafts.current"),'还没发');
});
