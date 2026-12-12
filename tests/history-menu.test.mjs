import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,project,job,plain,deferred,reached} from './creative-ui-harness.mjs';

const metadataCalls=h=>h.requests.filter(request=>request.path.endsWith('/conversation'));
const originalContent=h=>h.plain('({name:state.project.name,revision:state.project.revision,script:state.project.script,settings:state.project.settings,clips:state.project.clips,workflow:state.project.workflow})');

test('history offers an accessible more button per row and a context menu for the selected conversation',()=>{
  const h=harness();h.run('renderHeader()');
  const list=h.node('#recentConversations').innerHTML;
  assert.match(list,/class="[^"]*history-row/);
  assert.match(list,/data-history-id="current"/);
  assert.match(list,/data-history-id="other"/);
  assert.equal((list.match(/data-action="history-menu"/g)||[]).length,2,'Touch devices need the same menu through a visible button');
  h.run("openHistoryMenu('other',{x:120,y:240})");
  const menu=h.node('#conversationMenu');
  assert.equal(menu.hidden,false);
  assert.match(menu.innerHTML,/修改标题|重命名/);
  assert.match(menu.innerHTML,/置顶/);assert.match(menu.innerHTML,/删除/);
  assert.equal(h.box.document.activeElement,menu.querySelector('button'),'The open menu receives keyboard focus');
  assert.equal(h.run('state.project.id'),'current','Opening a row menu must not switch the active work');
  assert.equal(h.requests.length,0,'Opening a menu is read-only');
  h.run('closeHistoryMenu()');assert.equal(menu.hidden,true);
  assert.equal(h.box.document.activeElement,h.node('#recentConversations').querySelector('[data-action="history-menu"][data-id="other"]'),'Closing returns focus to the row that opened it');
});

test('Escape closes the conversation menu without discarding the current draft',()=>{
  const h=harness();h.run("state.chatDrafts.current='还在输入的修改要求';initEvents();openHistoryMenu('other',{x:100,y:200});");
  const menu=h.node('#conversationMenu');let prevented=false;
  h.events.get('keydown')({key:'Escape',target:menu,preventDefault(){prevented=true;}});
  assert.equal(menu.hidden,true);assert.equal(prevented,true);
  assert.equal(h.run('state.chatDrafts.current'),'还在输入的修改要求');
  assert.equal(h.run('state.project.id'),'current');
});

test('right-click and the touch more action open the same row menu without opening a conversation',async()=>{
  const h=harness();h.run('initEvents()');
  const row=h.node('right-click-row');row.dataset.historyId='other';
  row.closest=selector=>selector.includes('history')?row:null;
  let prevented=false;
  const contextmenu=h.events.get('contextmenu');assert.equal(typeof contextmenu,'function');
  contextmenu({target:row,clientX:150,clientY:220,preventDefault(){prevented=true;}});
  assert.equal(prevented,true);assert.equal(h.node('#conversationMenu').hidden,false);
  assert.equal(h.run('state.project.id'),'current');assert.equal(h.requests.length,0);
  h.run('closeHistoryMenu()');
  const anchor=h.node('touch-more');anchor.dataset={id:'other',action:'history-menu'};h.box.touchMore=anchor;
  await h.run("handleAction('history-menu',touchMore)");
  assert.equal(h.node('#conversationMenu').hidden,false);
  assert.equal(h.run('state.project.id'),'current');assert.equal(h.requests.length,0);
});

test('renaming history persists the conversation title without editing the creative project',async()=>{
  const h=harness(),before=originalContent(h);
  await h.run("renameConversation('current','  对账的三个问题  ')");
  const calls=metadataCalls(h);assert.equal(calls.length,1);
  assert.equal(calls[0].path,'/projects/current/conversation');
  assert.equal(calls[0].method,'PATCH');assert.equal(calls[0].data.title,'对账的三个问题');
  assert.equal(calls[0].data.expected_version,0);
  assert.equal(h.run('state.project.conversation_title'),'对账的三个问题');
  assert.equal(h.run('state.project.conversation_version'),1);
  assert.deepEqual(originalContent(h),before);
  assert.equal(h.posts('/jobs').length,0);
  h.run('renderHeader()');assert.match(h.node('#recentConversations').innerHTML,/对账的三个问题/);
});

test('pin and unpin are durable metadata and pinned conversations sort before newer unpinned work',async()=>{
  const h=harness(),before=originalContent(h);
  await h.run("toggleConversationPin('other')");
  assert.equal(metadataCalls(h)[0].data.pinned,true);
  assert.equal(metadataCalls(h)[0].data.expected_version,0);
  assert(h.run("state.projects.find(p=>p.id==='other').pinned_at"));
  h.run('renderHeader()');let list=h.node('#recentConversations').innerHTML;
  assert(list.indexOf('data-history-id="other"')<list.indexOf('data-history-id="current"'));
  h.run("openHistoryMenu('other',{x:40,y:80})");assert.match(h.node('#conversationMenu').innerHTML,/取消置顶/);
  await h.run("toggleConversationPin('other')");
  assert.equal(metadataCalls(h)[1].data.pinned,false);
  assert.equal(metadataCalls(h)[1].data.expected_version,1);
  assert.equal(h.run("state.projects.find(p=>p.id==='other').pinned_at"),null);
  assert.deepEqual(originalContent(h),before);
  assert.equal(h.run('state.project.id'),'current');
});

test('history title markup escapes HTML and never substitutes that title into the script',async()=>{
  const h=harness();
  await h.run(`renameConversation('other',${JSON.stringify('<img src=x onerror=alert(1)>')})`);
  h.run('renderHeader()');const list=h.node('#recentConversations').innerHTML;
  assert(!list.includes('<img src=x'));
  assert(list.includes('&lt;img'));
  assert.equal(h.run("state.projects.find(p=>p.id==='other').script.title"),'原文案 other');
  h.run("openHistoryMenu('other',{x:120,y:200})");assert(!h.node('#conversationMenu').innerHTML.includes('<img src=x'));
});

test('a late rename receipt merges only metadata into its own row and preserves newer local edits',async()=>{
  const h=harness(),gate=deferred();
  h.setTransport(async(path,options,normal)=>{if(path.endsWith('/conversation')){await gate.promise;return normal(path,options);}return normal(path,options);});
  const pending=h.run("renameConversation('current','新对话名')");
  await reached(()=>metadataCalls(h).length===1);
  h.run("state.project={...state.project,id:'other',script:{title:'另一稿',body:'用户刚修改的新内容'},revision:9};state.chatDrafts.other='新输入';state.view='create';");
  gate.resolve();await pending;
  assert.equal(h.run('state.project.id'),'other');
  assert.equal(h.run('state.project.script.body'),'用户刚修改的新内容');
  assert.equal(h.run('state.project.revision'),9);
  assert.equal(h.run('state.chatDrafts.other'),'新输入');
  assert.equal(h.run("state.projects.find(p=>p.id==='current').conversation_title"),'新对话名');
});

test('metadata failure keeps the previous title and original content',async()=>{
  const h=harness(),before=originalContent(h);
  h.setTransport(async(path,options,normal)=>{if(path.endsWith('/conversation'))throw Object.assign(new Error('网络暂时中断'),{status:503});return normal(path,options);});
  try{await h.run("renameConversation('current','没有保存的名字')");}catch(error){assert.match(error.message,/网络/);}
  assert.equal(h.run('state.project.conversation_title'),null);
  assert.equal(h.run('state.project.conversation_version'),0);
  assert.deepEqual(originalContent(h),before);
});

test('deleting another conversation removes only that row and keeps the open conversation and draft',async()=>{
  const h=harness(),before=originalContent(h);
  h.run("state.chatDrafts.current='继续改这条';confirmAction=async()=>true;");
  await h.run("deleteConversation('other')");
  const deletes=h.requests.filter(request=>request.method==='DELETE');assert.equal(deletes.length,1);
  assert.equal(deletes[0].path,'/projects/other');assert.equal(deletes[0].data.expected_revision,4);
  assert.equal(h.run('state.project.id'),'current');assert.equal(h.run('state.view'),'create');
  assert.equal(h.run('state.chatDrafts.current'),'继续改这条');
  assert(!h.run("state.projects.some(p=>p.id==='other')"));
  assert.deepEqual(originalContent(h),before);
});

test('deleting the open conversation returns home without creating a replacement empty project',async()=>{
  const h=harness();h.run("state.homeDraft='首页中已有的下一条想法';confirmAction=async()=>true;");
  await h.run("deleteConversation('current')");
  assert.equal(h.run('state.view'),'home');
  assert.equal(h.run('state.homeDraft'),'首页中已有的下一条想法');
  assert(!h.run("state.projects.some(p=>p.id==='current')"));
  assert.equal(h.posts('/projects').length,0);assert.equal(h.posts('/jobs').length,0);
});

test('deleting the last conversation leaves a usable empty home with no replacement project',async()=>{
  const h=harness();h.serverProjects.delete('other');
  h.run("state.projects=[state.project];state.homeDraft='下一条先留在首页';confirmAction=async()=>true;");
  await h.run("deleteConversation('current')");
  assert.equal(h.run('state.view'),'home');assert.equal(h.run('state.project'),null);
  assert.deepEqual(h.plain('state.projects'),[]);
  assert.equal(h.run('state.homeDraft'),'下一条先留在首页');
  assert.match(h.node('#pageContent').innerHTML,/simpleChatInput/);
  assert.equal(h.posts('/projects').length,0);
});

test('the last conversation with pending exports can be deleted from history or works after confirmation',async()=>{
  for(const action of ['deleteConversation','deleteProject']){
    const h=harness();h.serverProjects.delete('other');
    h.box.waiting=job('job_pending01',{kind:'pipeline',status:'completed',result:{awaiting_browser_render:true}});
    h.run(`state.projects=[state.project];state.jobs=[waiting];state.autoExportJobs.add(waiting.id);
      rememberCurrentProject('current');state.creativeFollowups.add(waiting.id);persistCreativeFollowups();
      confirmAction=async(title,message)=>{globalThis.notice=message;return false;}`);
    await h.run(action+"('current')");
    assert.match(h.box.notice,/自动导出.*停止.*原片/);
    assert.equal(h.requests.length,0);assert(h.run('state.autoExportJobs.has(waiting.id)'));
    h.run('confirmAction=async()=>true');
    await h.run(action+"('current')");
    assert.deepEqual(h.requests.filter(r=>r.method==='DELETE'),[{method:'DELETE',path:'/projects/current',data:{expected_revision:4,stop_pending_exports:true}}]);
    assert.equal(h.run('state.autoExportJobs.size'),0);
    assert.equal(h.run('rememberedProjectId()'),null);
    assert.equal(h.run('state.creativeFollowups.size'),0);
    assert.equal(h.run('state.view'),'home');assert.equal(h.run('state.project'),null);
    assert.match(h.node('#pageContent').innerHTML,/simpleChatInput/);
    assert.equal(h.posts('/projects').length,0);
  }
});

test('an export starting during deletion confirmation prevents the write',async()=>{
  const h=harness();
  h.run("confirmAction=async()=>{state.browserExport={project_id:'current'};return true;}");
  await assert.rejects(h.run("deleteConversation('current')"),/正在导出/);
  assert.equal(h.requests.length,0);assert.equal(h.run('state.projectActionBusy'),false);
});

test('cancelled deletion performs no mutation and running generation remains protected',async()=>{
  const h=harness(),before=h.plain('state.projects');
  h.run('confirmAction=async()=>false');await h.run("deleteConversation('other')");
  assert.equal(h.requests.length,0);assert.deepEqual(h.plain('state.projects'),before);
  h.run('confirmAction=async()=>true');h.box.busyJob=job('busy',{project_id:'other'});h.run('state.jobs=[busyJob]');
  try{await h.run("deleteConversation('other')");}catch(error){assert.match(error.message,/制作|任务|完成|停止/);}
  assert.equal(h.requests.filter(request=>request.method==='DELETE').length,0);
  assert(h.run("state.projects.some(p=>p.id==='other')"));
});

test('a delayed delete receipt does not navigate away from a different conversation opened meanwhile',async()=>{
  const h=harness(),gate=deferred();h.run('confirmAction=async()=>true');
  h.setTransport(async(path,options,normal)=>{if(options.method==='DELETE'){await gate.promise;return normal(path,options);}return normal(path,options);});
  const pending=h.run("deleteConversation('current')");
  await reached(()=>h.requests.some(request=>request.method==='DELETE'));
  h.box.otherProject=project('other');h.run("state.project=otherProject;state.view='create';state.chatDrafts.other='正在继续另一条';state.dataEpoch++;");
  gate.resolve();await pending;
  assert.equal(h.run('state.project.id'),'other');assert.equal(h.run('state.view'),'create');
  assert.equal(h.run('state.chatDrafts.other'),'正在继续另一条');
  assert(!h.run("state.projects.some(p=>p.id==='current')"));
});
