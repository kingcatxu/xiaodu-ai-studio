import assert from 'node:assert/strict';
import test from 'node:test';
import {harness,job,project} from './creative-ui-harness.mjs';

const ask='“千里接单”的建筑公司之谜 #税务普法短剧，讲的是税务代理拆分业务、用空壳公司虚开发票，最终被稽查查处。\n三家公司注册在深圳，业务全在两千多公里外，开票额都挨着500万，开票IP相同。\n资金回流。代理人移送公安机关，139家下游企业同步立案检查。';
const options={mode:'ai',format:'短剧',content_type:'business_story',user_message:ask,adaptive_polish:true};
function home(){
  const h=harness({reducedMotion:true});
  h.box.ask=ask;
  h.setTransport((path,o,normal)=>{
    if(path!=='/projects')return normal(path,o);
    const p=project('draft',{...o.data,script:{body:''},scenes:[]});
    h.serverProjects.set('draft',p);return p;
  });
  h.run("state.view='home';state.homeDirectorMode='trend';state.homeDraft=ask;renderEditor()");
  return h;
}
test('a concrete case in trending mode writes and boards once, respecting the polish switch',async()=>{
  for(const polish of [true,false]){
    const h=home();
    assert.match(h.node('#chatSubmitControls').textContent,/写剧本、精修并分镜/);
    assert.match(h.node('#polishChoice').textContent,/多 1 次文字调用/);
    assert.doesNotMatch(h.node('#homeChatNotice').textContent,/多角色短剧|5 次/);
    if(!polish)h.run('state.homePolish=false;refreshWritingHint()');
    if(!polish)assert.match(h.node('#chatSubmitControls').textContent,/写剧本和分镜/);
    await Promise.all([h.run('sendChatMessage()'),h.run('sendChatMessage()')]);
    assert.equal(h.posts('/projects').length,1);
    assert.match(h.posts('/projects')[0].data.settings.business_goal,/调查经过和处理结果/);
    assert.equal(h.posts('/jobs').length,1,h.run('state.homeError'));
    const payload=h.posts('/jobs')[0].data;
    assert.equal(payload.kind,'script');
    assert.deepEqual(payload.options,{...options,adaptive_polish:polish});
  }
});
test('an inquiry, request for ideas, reference or series keeps the creative discussion',async()=>{
  for(const setup of ["state.homeDraft='只讨论，不写稿。'+ask","state.homeDraft='帮我想三条选题，参考材料如下。'+ask",
    "state.homeDraft='先核实案情。'+ask","state.homeReferences=['image']","state.homeDirectorMode='series'",
    "state.homeSeriesId='past'","state.homeDraft=ask+' 改成口播。'","state.homeDraft='普法短剧，给我做三个选题。'"]){
    const h=home();
    h.run(setup+';refreshWritingHint()');
    assert.doesNotMatch(h.node('#chatSubmitControls').textContent,/写剧本/,setup);
    assert.equal(h.run('homeCaseAvailable()'),false,setup);
    await h.run('sendHomeMessage()');
    assert.equal(h.posts('/jobs')[0].data.kind,'creative',setup);
  }
});

const wrong='店主：这票能不能开？\n小都：把单子拿来。\n店主：这就拿。';
const original=job('proposal',{status:'completed',created_at:'2026-12-12T01:30:00Z',options:{user_message:ask},result:{reply:wrong}});
const failed=job('failed',{kind:'script',project_revision:4,status:'failed',drama_requires_rewrite:true,
  live_preview:{phase:'failed',title:'店主问票',body:wrong},options:{source_creative_job_id:original.id,original_drama_text:wrong}});
function open(jobs=[original,failed],data={}){
  const h=harness({jobs,reducedMotion:true});
  h.box.data=data;
  h.run("Object.assign(state.project,{format:'短剧',script:{body:''}},data);state.project.settings.content_type='business_story';state.actors=[{id:'owner',name:'店主'},{id:'taxGu',name:'顾姐'},{id:'xiaodu',name:'小都'}];renderEditor()");
  h.canvas=h.node('#simpleResultContent');h.chat=h.node('#simpleChatMessages');
  h.click=button=>{assert.ok(button);h.box.button=button;return h.run('handleAction(button.dataset.action,button)');};
  return h;
}
const recover='[data-action="case-rewrite"]';
test('the old failed draft recovers from the original user brief across chat, script and empty board',async()=>{
  const h=open();
  assert.match(h.canvas.querySelector(recover).textContent,/按原案重写、精修并分镜/);
  assert.equal(h.canvas.querySelector('[data-action="original-drama"]'),null);
  assert.equal(h.chat.querySelector('[data-action="original-drama"]'),null);
  assert.equal(h.canvas.querySelector('[data-action="simple-video"]'),null);
  const chatButton=h.chat.querySelector(recover);
  await h.click(h.canvas.querySelector('[data-id="scenes"]'));
  const boardButton=h.canvas.querySelector(recover);
  assert.equal(h.posts('/jobs').length,0);
  await Promise.all([h.click(boardButton),h.click(chatButton)]);
  assert.equal(h.posts('/jobs').length,1);
  const post=h.posts('/jobs')[0].data;
  assert.equal(post.kind,'script');
  assert.deepEqual(post.options,options);
  assert.equal(h.run('state.chatResultView'),'script');
  assert.equal(h.run('state.jobs.find(j=>j.id==="proposal").result.reply'),wrong);
});
test('recovery does not mix sources, reuse a stale button, or silently strip a reference',async()=>{
  for(const patch of [{project_id:'other'},{status:'cancelled'},{options:{user_message:ask,reference_asset_ids:['img']}},
    {result:{stale:true}},{options:{user_message:'聊聊这个想法。'}}]){
    const h=open([{...original,...patch},failed]);
    assert.equal(h.canvas.querySelector(recover),null);
    assert.equal(h.chat.querySelector(recover),null);
  }
  const h=open(),button=h.canvas.querySelector(recover);
  h.run('state.project.revision++');
  await assert.rejects(h.click(button),/重新选择/);
  assert.equal(h.posts('/jobs').length,0);
});
test('a forked retry uses only its preserved user turn and uncertain charges are never retried here',async()=>{
  const fork={...failed,options:{original_drama_text:wrong,conversation_context:[{role:'user',content:ask}],user_message:'以这份短剧原稿为准'}};
  const h=open([fork]);
  await h.click(h.canvas.querySelector(recover));
  assert.deepEqual(h.posts('/jobs')[0].data.options,options);
  const uncertain=open([{...fork,diagnostics:{uncertain_external_request:true}}]);
  assert.equal(uncertain.canvas.querySelector(recover),null);
});
test('interrupted polish, storyboard and final storage resume the paid case in place without a new script',async()=>{
  const resume='[data-action="simple-retry"]';
  for(const patch of [
    {phase:'script',step_index:0,diagnostics:{skipped_writer_stage:'case_polish'},steps:[{kind:'script',status:'running'},{kind:'storyboard',status:'pending'}]},
    {phase:'storyboard',step_index:1,steps:[{kind:'script',status:'completed'},{kind:'storyboard',status:'failed'}]},
    {phase:'completed',step_index:2,steps:[{kind:'script',status:'completed'},{kind:'storyboard',status:'completed'}]}
  ]){
    const cached=job('existing',{kind:'script',status:'failed',text_response_saved:true,project_revision:4,options,
      live_preview:{title:'千里接单',body:'xiaodu：工程是谁干的？\ntaxGu：您问这个干什么？'},...patch});
    const h=open([cached]);
    for(const container of [h.chat,h.canvas]){
      assert.equal(container.querySelector(recover),null);
      assert.match(container.textContent,/不会重复请求文字模型/);
      assert.doesNotMatch(container.textContent,/未采用的草稿|按原案重写/);
      assert.equal(container.querySelector(resume).dataset.id,cached.id);
    }
    const chatButton=h.chat.querySelector(resume);
    await h.click(h.canvas.querySelector('[data-id="scenes"]'));
    assert.equal(h.canvas.querySelector(recover),null);
    h.setTransport((path,o,normal)=>{
      if(path!=='/jobs/existing/retry')return normal(path,o);
      h.serverJobs[0].status='queued';return h.serverJobs[0];
    });
    await Promise.all([h.click(chatButton),h.click(h.canvas.querySelector(resume))]);
    assert.deepEqual(h.requests.filter(r=>r.method==='POST'),[{method:'POST',path:'/jobs/existing/retry'}]);
  }
});
test('a stale rewrite action cannot replace a newly recoverable case, even before the page repaints',async()=>{
  const h=open([{...failed,options,text_response_saved:true,drama_requires_rewrite:false}]);
  const stale=h.canvas.querySelector(recover);
  h.run("state.jobs[0].diagnostics={skipped_writer_stage:'case_polish'}");
  await assert.rejects(h.click(stale),/重新选择/);
  assert.equal(h.posts('/jobs').length,0);
});
test('the approved screenplay displays roles and honest polish status, with a one-click directed board',async()=>{
  const scenes=[{actor_id:'xiaodu',text:'工程是谁干的？'},{actor_id:'taxGu',text:'这是客户的要求。'}]
    .map((s,i)=>({...s,id:'shot'+i,duration:4,direction:{source:'llm',setting:'询问室',camera:'过肩近景',action:'xiaodu推过流水单。',interaction:'taxGu停笔。'}}));
  const script={title:'千里接单',body:scenes.map(s=>s.actor_id+'：'+s.text).join('\n'),drama_plan:{duration_seconds:8,parts:[{first_line:1,last_line:2,duration_seconds:8}]},
    case_drama:{polish:'accepted',roles:{xiaodu:'稽查员',taxGu:'税务代理'}}};
  script.generation={attempts:[{kind:'initial',usage:{total_tokens:900}},{kind:'case_polish',usage:{total_tokens:300}}]};
  const saved=job('done',{status:'completed',kind:'script',options,result:{project_patch:{script}}});
  const h=open([saved],{script,scenes});
  assert.match(h.chat.textContent,/查看演员对白/);
  assert.match(h.chat.textContent,/按镜头生成并计费/);
  assert.match(h.run('screenplayReading(state.project).usage'),/逐镜精修/);
  assert.deepEqual(h.plain('screenplayReading(state.project).speakers'),['稽查员','税务代理']);
  assert.match(h.canvas.textContent,/已采用精修稿/);
  assert.match(h.canvas.textContent,/税务代理：这是客户的要求/);
  assert.match(h.canvas.textContent,/稽查员推过流水单/);
  assert.equal(h.canvas.querySelectorAll('.creative-copy-paragraph [data-type="scene"]').length,2);
  await h.click(h.canvas.querySelector('.drama-summary [data-id="scenes"]'));
  assert.equal(h.canvas.querySelectorAll('.scene-performance[open]').length,2);
  assert.match(h.canvas.textContent,/税务代理（顾姐 饰）/);
  assert.match(h.canvas.textContent,/过肩近景/);
  assert.match(h.canvas.textContent,/税务代理停笔/);
  assert.deepEqual(h.plain('state.project.script'),script);
  for(const [key,label] of [['kept','保留首稿'],['skipped','未完成精修'],['off','未开启自动精修']]){
    h.box.key=key;const html=h.run('state.project.script.case_drama.polish=key;dramaSummaryMarkup()');
    assert.ok(html.includes(label));assert.doesNotMatch(html,/已采用精修稿/);
  }
  assert.equal(h.posts('/jobs').length,0);
});
