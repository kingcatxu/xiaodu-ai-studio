import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,job,plain} from './creative-ui-harness.mjs';

const body='给小店老板的第一条内容，可以从关门后对账的真实动作说起。别急着讲一堆专业术语，先让他认出自己的处境。客户问报价时，你可以先问清楚要做哪些事。把一个问题讲明白，再给一个马上能用的小动作。👩‍💻这是最后一句，也要完整出现。'.repeat(3);
const preview={phase:'streaming',title:'三个能开口聊的方向',body,assistant_note:'先对准老板实际遇到的问题，再给出容易理解的切入点。',activity:'正在整理三个创作方向'};
const entry=h=>h.run("state.chatPresentations.get('job_reply')");
const answer=h=>h.run("chatAssistantMarkup(state.jobs.find(row=>row.id==='job_reply'))");
function mounted(options={}){
  const h=harness({jobs:[job()],...options});
  h.run('renderCreatePage()');
  h.node('#simpleChatMessages').dataset.projectId='current';
  h.node('#simpleChatInput').value='下一条修改先留在这里';
  h.run("state.chatDrafts.current='下一条修改先留在这里'");
  h.node('#simpleChatInput').selectionStart=4;h.node('#simpleChatInput').selectionEnd=4;h.node('#simpleChatInput').focus();
  return h;
}

test('a coarse SSE snapshot is revealed incrementally without modifying the saved job or composer',async()=>{
  const h=mounted(),next=job('job_reply',{updated_at:'2026-12-12T03:00:01Z',live_preview:preview});
  h.event('job',next,'packet-1');
  assert.equal(entry(h).targetBody,body);
  assert.notEqual(entry(h).body,body,'Receiving one buffered packet must not instantly print the whole answer');
  await h.tick(160);
  assert(entry(h).body.length>0&&entry(h).body.length<body.length,'Text must advance between server snapshots');
  assert(body.startsWith(entry(h).body),'The display is a prefix of the actual model text');
  const bodyNode=h.node('#simpleChatMessages').querySelector('[data-chat-body="job_reply"]');
  assert(bodyNode,'The live answer has a real element inside its message');
  assert.equal(bodyNode.textContent,entry(h).body,'Timer ticks must paint the visible DOM, not just an internal buffer');
  assert.equal(h.run('state.jobs[0].live_preview.body'),body,'Presentation must never truncate authoritative data');
  await h.tick(12000);
  assert.equal(entry(h).body,body,'The complete tail, including Unicode, must arrive');
  assert.equal(bodyNode.textContent,body);assert(bodyNode.textWrites>0);
  assert(!entry(h).body.includes('\ufffd'));
  assert.equal(h.node('#simpleChatInput').value,'下一条修改先留在这里');
  assert.equal(h.node('#simpleChatInput').selectionStart,4);
  assert.equal(h.box.document.activeElement,h.node('#simpleChatInput'));
  assert.equal(h.posts('/jobs').length,0);
});

test('a terminal receipt keeps the remaining text in the display queue and then drains completely',async()=>{
  const h=mounted();
  h.event('job',job('job_reply',{live_preview:{...preview,body:body.slice(0,40)}}),'start');
  await h.tick(96);
  const before=entry(h).body;
  const finished=job('job_reply',{status:'completed',progress:100,updated_at:'2026-12-12T03:00:02Z',live_preview:{...preview,phase:'saved'},result:{reply:body}});
  h.event('final',finished,'done');
  assert.equal(h.run('state.jobs[0].status'),'completed','Completion is real even while display catches up');
  assert.notEqual(entry(h).body,body,'Final status must not bypass the presentation buffer');
  assert(entry(h).body.startsWith(before));
  assert.equal(h.run("chatPresentationPending(state.jobs[0])"),true);
  await h.tick(12000);
  assert.equal(entry(h).body,body);
  assert.equal(h.run("chatPresentationPending(state.jobs[0])"),false);
  assert.match(answer(h),/这是最后一句/);
  assert(h.streams[0].closed>0);
});

test('replayed and out-of-date snapshots never rewind or duplicate the visible answer',async()=>{
  const h=mounted();
  const full=job('job_reply',{updated_at:'2026-12-12T03:00:02Z',live_preview:preview});
  h.event('job',full,'kept');await h.tick(160);
  const shown=entry(h).body;
  h.event('job',job('job_reply',{updated_at:'2026-12-12T03:00:03Z',live_preview:{...preview,body:'重复事件不能覆盖'}}),'kept');
  assert.equal(entry(h).targetBody,body);
  h.event('job',job('job_reply',{updated_at:'2026-12-12T03:00:01Z',live_preview:{...preview,body:'迟到的旧文本'}}),'old');
  assert.equal(entry(h).targetBody,body);
  await h.tick(160);
  assert(entry(h).body.startsWith(shown));
  await h.tick(12000);assert.equal(entry(h).body,body);
});

test('reconnecting the event stream keeps the displayed prefix and does not replay or dump the next snapshot',async()=>{
  const h=mounted();
  h.event('job',job('job_reply',{updated_at:'2026-12-12T03:00:01Z',live_preview:preview}),'before-reconnect');
  await h.tick(96);
  const before=entry(h).body,original=h.streams[0];
  original.onerror();
  await h.tick(1600);
  assert.equal(h.streams.length,2,'The read-only event connection should reopen once');
  assert(original.closed>0);
  assert(entry(h).body.startsWith(before),'Reopening transport must not restart the displayed reply');
  const resumed=body+'重新连接后收到的结尾也应逐步补齐。'.repeat(12);
  h.event('job',job('job_reply',{updated_at:'2026-12-12T03:00:03Z',live_preview:{...preview,body:resumed}}),'after-reconnect');
  assert.equal(entry(h).targetBody,resumed);
  assert.notEqual(entry(h).body,resumed,'Reconnect snapshots use the same presentation queue');
  await h.tick(12000);
  assert.equal(entry(h).body,resumed);
  assert.equal(h.posts('/jobs').length,0,'Reconnecting must never submit another generation');
});

test('the polling fallback uses the same gradual presentation without opening a new model job',async()=>{
  const h=harness({jobs:[job()]});h.box.window.EventSource=undefined;
  h.run('renderCreatePage()');h.node('#simpleChatMessages').dataset.projectId='current';
  h.serverJobs[0]=plain(job('job_reply',{updated_at:'2026-12-12T03:00:01Z',live_preview:preview}));
  await h.run('poll()');
  assert.equal(entry(h).targetBody,body);assert.notEqual(entry(h).body,body);
  await h.tick(160);
  assert(entry(h).body.length>0&&entry(h).body.length<body.length);
  await h.tick(12000);assert.equal(entry(h).body,body);
  assert.equal(h.streams.length,0);assert.equal(h.posts('/jobs').length,0);
});

test('switching to home or another project stops the old display loop and rejects late packets',async()=>{
  const h=mounted();
  h.event('job',job('job_reply',{live_preview:preview}),'first');await h.tick(96);
  const currentStream=h.streams[0];
  h.run("state.view='home';stopChatStream();");
  const shown=entry(h)?.body;
  const writes=h.node('#simpleChatMessages').htmlWrites;
  await h.tick(800);
  assert.equal(entry(h)?.body,shown,'Hidden conversations do not continue painting');
  assert.equal(h.node('#simpleChatMessages').htmlWrites,writes);
  h.run("state.project={...state.project,id:'other'};state.view='create';state.dataEpoch++;");
  currentStream.events.job({lastEventId:'late',data:JSON.stringify({job:job('job_reply',{live_preview:{...preview,body:'旧对话的迟到内容'}})})});
  assert.notEqual(entry(h)?.targetBody,'旧对话的迟到内容');
  assert.equal(h.run('state.project.id'),'other');
});

test('old completed messages are shown in full without replaying a typewriter animation',()=>{
  const h=harness({jobs:[job('job_reply',{status:'completed',result:{reply:body}})]});
  const markup=answer(h);
  assert(markup.includes(body.slice(-80)),'Existing history must be immediately readable');
  assert.equal(h.run('chatPresentationPending(state.jobs[0])'),false);
  assert.equal(h.timers.size,0,'Opening saved history must not schedule a fake live stream');
});

test('only public activity and concise notes are rendered; hidden reasoning is never printed',async()=>{
  const h=mounted();
  h.event('job',job('job_reply',{live_preview:{...preview,reasoning_content:'PRIVATE_REASONING',analysis:'SYSTEM_ANALYSIS',thinking:'HIDDEN_THOUGHT',raw_json:'RAW_JSON'}}),'safe');
  await h.tick(12000);
  const markup=answer(h);
  assert(markup.includes('先对准老板实际遇到的问题'));
  assert(!/PRIVATE_REASONING|SYSTEM_ANALYSIS|HIDDEN_THOUGHT|RAW_JSON/.test(markup));
});

test('topics show their real streamed introduction before saved choices appear',async()=>{
  const h=mounted();h.run("state.jobs[0].kind='topics'");
  const intro='先给你三个能直接开口聊的方向，分别围绕客户咨询、报价和交接。';
  h.event('job',job('job_reply',{kind:'topics',live_preview:{phase:'streaming',body:intro,assistant_note:'从客户常问的问题里找切入点。',activity:'正在准备选题'}}),'topics-start');
  await h.tick(3000);
  assert(answer(h).includes(intro),'The introduction must be visible before the structured result is complete');
  const topics=[{id:'one',title:'客户说回头再聊',conflict:'不知道卡在哪里'},{id:'two',title:'报价多一行会怎样',conflict:'没说清服务范围'},{id:'three',title:'交接前先问一句',conflict:'双方理解不同'}];
  h.event('final',job('job_reply',{kind:'topics',status:'completed',updated_at:'2026-12-12T03:00:03Z',result:{topics},live_preview:{phase:'saved',body:intro}}),'topics-end');
  const firstCards=entry(h).cardsVisible;
  assert(firstCards<3,'Final receipt must not dump all three cards at once');
  await h.tick(3000);
  assert.equal(entry(h).cardsVisible,3);
  for(const topic of topics)assert(answer(h).includes(topic.title));
});

test('paint updates preserve the user scroll position and do not replace the whole conversation each frame',async()=>{
  const h=mounted({jobs:[job('old_reply',{created_at:'2026-12-12T02:00:00Z',status:'completed',result:{reply:'上一轮已经完成的内容，正在阅读。'}}),job()]}),messages=h.node('#simpleChatMessages');
  messages.scrollHeight=1400;messages.clientHeight=300;messages.scrollTop=20;
  const older=messages.querySelector('[data-chat-job="old_reply"]'),current=messages.querySelector('[data-chat-job="job_reply"]'),currentBody=current.querySelector('[data-chat-body="job_reply"]');
  h.event('job',job('job_reply',{live_preview:preview}),'paint');
  const initialWrites=messages.htmlWrites;
  await h.tick(800);
  assert.equal(messages.scrollTop,20,'Reading older text must not be dragged back to the bottom');
  assert(messages.htmlWrites-initialWrites<=2,'Text ticks should patch the current message rather than rebuild history');
  assert.equal(messages.querySelector('[data-chat-job="old_reply"]'),older,'Earlier bubbles retain their DOM identity');
  assert.equal(messages.querySelector('[data-chat-job="job_reply"]'),current,'The live bubble is updated in place');
  assert.equal(current.querySelector('[data-chat-body="job_reply"]'),currentBody,'Streaming never swaps the selected text element');
  assert.equal(currentBody.textContent,entry(h).body);
  assert.equal(h.node('#simpleChatInput').value,'下一条修改先留在这里');
});

test('a failed generation drains received text and shows a genuine failure without inventing content',async()=>{
  const h=mounted();
  const partial='已经收到这一段，后面由于网络中断没有继续返回。';
  h.event('job',job('job_reply',{live_preview:{phase:'streaming',body:partial}}),'partial');
  h.event('final',job('job_reply',{status:'failed',error:'模型网络连接中断',updated_at:'2026-12-12T03:00:03Z',live_preview:{phase:'failed',body:partial}}),'failed');
  await h.tick(4000);
  assert.equal(entry(h).body,partial);
  assert(answer(h).includes('模型网络连接中断'));
  assert.equal(h.posts('/jobs').length,0,'Viewing an error must not automatically rerun the provider');
});
