import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,job} from './creative-ui-harness.mjs';

const original='把这段镜头的台词缩短一些';
const revisionRequired=job('job_old_scene',{
  status:'failed',error:'要修改的镜头已经不存在。',creative_requires_revision:true,text_response_saved:true,
  project_revision:1,options:{user_message:original,target:{type:'scene',id:'removed',scene_index:1,project_revision:1},
    reference_asset_ids:['old_asset'],quotes:[{id:'old_quote',text:'过去的台词'}]}
});

function open(record,{scene=false}={}){
  const h=harness({jobs:[record]});
  if(scene)h.run("state.project.scenes=[{id:'current_scene',text:'新的台词',duration:3}]");
  h.run('renderEditor()');
  const recovery=h.node('#simpleChatMessages').querySelector('.chat-recovery');
  assert.ok(recovery);
  const button=recovery.querySelector('button');
  assert.ok(button);
  h.box.recoveryButton=button;
  return {h,recovery,button,click:()=>h.run('handleAction(recoveryButton.dataset.action,recoveryButton)')};
}

test('a saved replacement story can be recovered without falsely asking for a shot selection',()=>{
  const record=job('job_saved_story',{status:'failed',creative_requires_revision:true,text_response_saved:true,
    options:{user_message:'重写整集'},error:'镜头修改包含不支持的操作，原作品未改动。',project_revision:4,saved_rewrite_available:true});
  const {button,recovery}=open(record,{scene:true});
  assert.equal(button.dataset.action,'simple-retry');
  assert.match(button.textContent,/找回完整改稿/);
  assert.doesNotMatch(recovery.textContent,/重新选择/);
  const blocked=open({...record,saved_rewrite_available:false},{scene:true});
  assert.equal(blocked.button.dataset.action,'creative-revise');
  assert.doesNotMatch(blocked.recovery.textContent,/重新选择/);
});

test('editing an obsolete shot request restores only its words and never retries the old job',async()=>{
  const {h,recovery,button,click}=open(revisionRequired,{scene:true});
  assert.equal(button.textContent,'编辑需求');
  assert.equal(button.dataset.action,'creative-revise');
  assert.match(recovery.textContent,/重新选择要修改的镜头/);
  assert.doesNotMatch(recovery.textContent,/继续整理|文案已经收到/);
  const before=h.plain('state.project');
  await click();
  assert.equal(h.node('#simpleChatInput').value,original);
  assert.equal(h.run('state.chatDrafts.current'),original);
  assert.equal(h.box.document.activeElement,h.node('#simpleChatInput'));
  assert.equal(h.run('state.chatResultView'),'scenes');
  assert.deepEqual(h.plain('state.project'),before);
  assert.equal(h.run('state.chatTargets.current'),undefined);
  assert.equal(h.run('state.chatQuotes.current?.length||0'),0);
  assert.equal(h.run('state.chatReferences.current?.length||0'),0);
  assert.equal(h.run('state.chatPending.length+state.creativeFollowups.size'),0);
  assert.equal(h.requests.length,0);
  await h.run("setChatTarget({type:'scene',id:'current_scene'});sendChatMessage()");
  assert.equal(h.posts('/jobs').length,1);
  const sent=h.posts('/jobs')[0].data;
  assert.equal(sent.expected_revision,before.revision);
  assert.equal(sent.options.user_message,original);
  assert.deepEqual(sent.options.target,{type:'scene',id:'current_scene',scene_index:1,project_revision:before.revision});
  assert.ok(!sent.options.quotes&&!sent.options.reference_asset_ids);
  assert.equal(h.posts('/jobs/job_old_scene/retry').length,0);
});

test('editing an obsolete request preserves unsent text, the current selection and drafts in other conversations',async()=>{
  const {h,click}=open(revisionRequired,{scene:true});
  h.run("state.chatDrafts.other='另一个会话的草稿';setChatTarget({type:'scene',id:'current_scene'},'我还没有写完')");
  const before=h.plain('[state.chatDrafts,state.chatTargets]');
  await click();
  assert.deepEqual(h.plain('[state.chatDrafts,state.chatTargets]'),before);
  assert.equal(h.node('#simpleChatInput').value,'我还没有写完');
  assert.equal(h.requests.length,0);
});

test('an empty storyboard offers guidance and protects text typed before the input event',async()=>{
  const {h,recovery,click}=open(revisionRequired);
  assert.match(recovery.textContent,/还没有镜头/);
  h.run("state.chatDrafts.current='  '");
  h.node('#simpleChatInput').value='刚输入的内容';
  await click();
  assert.equal(h.node('#simpleChatInput').value,'刚输入的内容');
  assert.notEqual(h.run('state.chatResultView'),'scenes');
  assert.equal(h.requests.length,0);
});

test('a stale edit button cannot populate a different conversation',async()=>{
  const {h,click}=open(revisionRequired);
  h.run("state.project=state.projects.find(p=>p.id==='other');renderEditor()");
  await click();
  assert.equal(h.node('#simpleChatInput').value,'');
  assert.equal(h.run('state.chatDrafts.other'),undefined);
  assert.equal(h.requests.length,0);
});

test('an invalid non-shot request asks for edits and leaves an in-flight composer untouched',async()=>{
  const broken=job('job_bad_action',{status:'failed',text_response_saved:true,creative_requires_revision:true,
    error:'后续动作参数包含不支持的操作，原作品未改动。'});
  const {h,recovery,button,click}=open(broken,{scene:true});
  assert.match(recovery.textContent,/调整需求后再发送/);
  assert.doesNotMatch(recovery.textContent,/选择要修改的镜头|继续整理/);
  assert.equal(button.textContent,'编辑需求');
  h.run('state.chatSending=true');
  await click();
  assert.equal(h.node('#simpleChatInput').value,'');
  assert.equal(h.requests.length,0);
});

test('a recoverable cached creative reply retries its own job once without submitting a new draft',async()=>{
  const cached=job('job_cached_plan',{status:'failed',text_response_saved:true,error:'后续动作参数包含不支持的操作，原作品未改动。'});
  const {h,button,recovery,click}=open(cached);
  assert.equal(button.textContent,'继续整理');
  assert.equal(button.dataset.action,'simple-retry');
  assert.match(recovery.textContent,/已保留本次创作回复/);
  assert.doesNotMatch(recovery.textContent,/文案已经收到|编辑需求/);
  h.run('initEvents()');
  const input=h.node('#simpleChatInput');
  input.value='另一个还没发出的想法';
  h.events.get('input')({target:input});
  assert.equal(h.run('state.chatDrafts.current'),input.value);
  h.setTransport((path,options,normal)=>{
    if(path==='/jobs/job_cached_plan/retry'){
      h.serverJobs[0].status='queued';
      return h.serverJobs[0];
    }
    return normal(path,options);
  });
  await Promise.all([click(),click()]);
  assert.deepEqual(h.requests.filter(r=>r.method==='POST'),[{method:'POST',path:'/jobs/job_cached_plan/retry'}]);
  assert.equal(h.run("state.creativeFollowups.has('job_cached_plan')"),true);
  assert.equal(h.node('#simpleChatInput').value,'另一个还没发出的想法');
  assert.equal(h.run('state.chatDrafts.current'),'另一个还没发出的想法');
});

test('ordinary script recovery distinguishes saved text from an unfinished request',()=>{
  const saved=open(job('job_saved',{kind:'script',status:'failed',text_response_saved:true}));
  assert.match(saved.recovery.textContent,/文案已经收到/);
  assert.equal(saved.button.textContent,'继续整理');
  assert.equal(saved.button.dataset.action,'simple-retry');
  const fresh=open(job('job_fresh',{kind:'script',status:'failed',text_response_saved:false}));
  assert.equal(fresh.button.textContent,'重新写一稿');
  assert.equal(fresh.button.dataset.action,'chat-send');
  assert.doesNotMatch(fresh.recovery.textContent,/文案已经收到|继续整理|编辑需求/);
  assert.equal(saved.h.requests.length+fresh.h.requests.length,0);
});

test('a saved script displays its completion status without recovery controls',()=>{
  const complete=job('job_done',{kind:'script',status:'completed',text_response_saved:true,
    result:{output_revision:4,project_patch:{script:{body:'已经保存的文案。'}}}});
  const h=harness({jobs:[complete],reducedMotion:true});
  h.run('renderEditor()');
  const messages=h.node('#simpleChatMessages');
  assert.match(messages.textContent,/这一稿已保存/);
  assert.equal(messages.querySelector('.chat-recovery'),null);
  assert.equal(h.requests.length,0);
});
