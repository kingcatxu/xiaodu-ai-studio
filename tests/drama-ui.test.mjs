import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,job,project,deferred,reached} from './creative-ui-harness.mjs';

const title='第一笔款，往哪儿收？';
const dialogue='shop_owner: 先用我手机收？\nxiaodu：等等，看下这份合同。\n老板：那我换公司账户。';
const talk='小都：先别转账。\nxiaodu：看下这份合同。\nxiaodu：确认后再收款。';
const script=(body=talk)=>job('first',{kind:'script',status:'completed',options:{user_message:'你先做一集'},result:{project_patch:{script:{title,body}}}});
const idea=job('idea',{status:'completed',created_at:'2026-12-12T02:00:00Z',options:{user_message:'你整个短剧思路'},result:{reply:'老板准备收款，小都及时提醒。'}});
const failed=opts=>job('draft',{kind:'script',status:'failed',text_response_saved:true,project_revision:4,retry_count:1,
  live_preview:{phase:'failed',title,body:talk},...opts});
const selector='[data-action="drama-rewrite"]';
function mount(jobs=[idea,script()],body=talk){
  const h=harness({jobs});
  h.box.seed={title,body};
  h.run("state.project.script=seed;state.actors=[{id:'xiaodu',name:'小都'},{id:'shop_owner',name:'老板'}];renderEditor()");
  h.chat=h.node('#simpleChatMessages');h.canvas=h.node('#simpleResultContent');
  h.click=button=>{assert.ok(button);h.box.button=button;return h.run('handleAction(button.dataset.action,button)');};
  return h;
}

test('live script and saved chat/canvas resolve partial speaker IDs without changing the source',async()=>{
  const packet=body=>job('first',{kind:'script',live_preview:{phase:'streaming',title,body}});
  const h=mount([packet('shop_')]);
  await h.tick(300);
  assert.equal(h.run("state.chatPresentations.get('first').targetBody"),'');
  h.event('job',packet(dialogue),'packet-2');
  await h.tick(1700);
  for(const node of [h.chat,h.canvas]){
    assert.match(node.textContent,/老板：先用我手机收？\n小都：等等，看下这份合同。\n老板：那我换公司账户。/);
    assert.doesNotMatch(node.textContent,/shop_|xiaodu/);
  }
  assert.equal(h.run('state.jobs[0].live_preview.body'),dialogue);
  h.run('state.project.script.body=state.jobs[0].live_preview.body');
  h.event('final',script(dialogue),'packet-3');await h.tick(3000);
  for(const node of [h.chat,h.canvas]){
    assert.deepEqual(Array.from(node.querySelectorAll('.simple-speaker'),item=>item.textContent),['老板：','小都：','老板：']);
    assert.equal(node.querySelector(selector),null);
  }
  assert.equal(h.run('state.jobs[0].result.project_patch.script.body'),dialogue);
});

test('a single presenter is shown without repeated labels, quoted IDs and discussion text stay intact',()=>{
  const h=mount();
  for(const node of [h.chat,h.canvas]){
    assert.doesNotMatch(node.querySelector('.chat-answer-copy')?.textContent||'',/xiaodu：|小都：/);
    assert.match(node.textContent,/看下这份合同/);assert.match(node.textContent,/改成双人短剧/);
  }
  h.box.prose='小都：这是名字。\n镜头：他写下“xiaodu：不要改动”。\n无关字段：xxx\n引文里 xiaodu：保留';
  assert.match(h.run("chatAssistantMarkup({kind:'discussion',status:'completed',result:{reply:prose}})"),/小都：这是名字。/);
  assert.equal(h.run('publicScriptBody(prose)'),h.box.prose);
  assert.match(h.run('chatBodyMarkup(prose)'),/镜头：他写下“xiaodu：不要改动”。/);
});

test('one click uses the previous story and current draft in one script-only request, even on double click',async()=>{
  const h=mount(),gate=deferred();
  h.setTransport(async(path,options,normal)=>{if(path==='/jobs'&&options.method==='POST')await gate.promise;return normal(path,options);});
  const button=h.canvas.querySelector(selector),first=h.click(button);
  await reached(()=>h.posts('/jobs').length===1);
  await h.click(button);gate.resolve();await first;
  assert.equal(h.requests.filter(x=>x.method==='POST').length,1);
  const {kind,options,project_id}=h.posts('/jobs')[0].data;
  assert.equal(kind,'script');assert.equal(project_id,'current');assert.equal(options.angle,title);
  assert.equal(options.format,'短剧');assert.equal(options.content_type,'business_story');
  assert.equal(options.casting_mode,'auto');assert.equal(options.source_creative_job_id,undefined);
  assert.match(options.user_message,/改成双人短剧.*老板和小都.*先不制作视频/);
  assert.equal(options.revision_note,options.user_message);
  assert.ok(options.conversation_context.some(item=>item.content===idea.result.reply));
  assert.match(options.conversation_context.at(-1).content,/先别转账/);
  assert.equal(h.run('state.project.format'),'口播');
});

test('overlength and rejected monologues use the checked draft instead of the previous saved version',async()=>{
  for(const retry of [false,true]){
    const latest=failed(retry?{drama_requires_rewrite:true}:{script_recovery:{target_seconds:30,body_characters:120,budget_characters:105,extend_seconds:35}});
    const h=mount([latest],'上一版的文案。');
    for(const node of [h.chat,h.canvas]){
      assert.ok(node.querySelector(selector));
      assert.equal(node.querySelector(selector).textContent,retry?'重新写双人短剧':'改成双人短剧');
      assert.doesNotMatch(node.textContent,/继续整理|xiaodu：/);
    }
    if(!retry)assert.match(h.chat.textContent,/继续精简文案.*延长至 35 秒/);
    await h.click(h.chat.querySelector(selector));
    const req=h.posts('/jobs')[0].data;
    assert.equal(req.kind,'script');assert.match(req.options.conversation_context.at(-1).content,/先别转账/);
  }
});

test('video in progress, a local export and a stale page cannot trigger a rewrite',async()=>{
  const h=mount([job('video',{kind:'video'}),script()]);
  const button=h.canvas.querySelector(selector);
  assert.equal(button.disabled,true);
  await h.click(button);
  h.run("state.jobs.shift();state.browserExport={};renderEditor()");
  assert.equal(h.canvas.querySelector(selector).disabled,true);
  await h.click(button);
  h.run('state.browserExport=null;state.project.revision++');
  await assert.rejects(h.click(button),/这稿已更新/);
  assert.equal(h.requests.filter(r=>r.method==='POST').length,0);
});

test('existing video and voice tracks stay on the original, only the copy gets a new script',async()=>{
  for(const video of [false,true]){
    const jobs=[idea,script()];
    if(video)jobs.push(job('movie',{kind:'render',status:'completed',result:{video_url:'/media/out.mp4',output_revision:4}}));
    const h=mount(jobs);
    if(!video)h.run("state.project.scenes=[{id:'scene',actor_id:'xiaodu',text:'先别转账。',reference_audio_asset_id:'voice'}];renderEditor()");
    const before=h.plain('state.project');
    h.serverProjects.set('current',before);
    h.setTransport(async(path,options,normal)=>{
      if(path==='/projects/current/happywan-b'){
        const copy=project('copy',{script:before.script});h.serverProjects.set(copy.id,copy);return {project:copy};
      }
      return normal(path,options);
    });
    await h.click(h.canvas.querySelector(selector));
    assert.equal(h.posts('/projects/current/happywan-b').length,1);
    assert.equal(h.posts('/jobs').length,1);
    assert.equal(h.posts('/jobs')[0].data.project_id,'copy');
    assert.equal(h.posts('/jobs')[0].data.kind,'script');
    assert.ok(h.posts('/jobs')[0].data.options.conversation_context.some(row=>row.content===idea.result.reply));
    assert.deepEqual(h.serverProjects.get('current'),before);
    assert.equal(h.run('state.chatResultView'),'script');
  }
});
