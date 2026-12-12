import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,job,project,deferred,reached} from './creative-ui-harness.mjs';

const info={target_seconds:30,body_characters:120,budget_characters:105,extend_seconds:35};
const body='本次修订文案'.repeat(20);
const failed=changes=>job('job_length',{
  kind:'script',status:'failed',retry_count:2,project_revision:4,text_response_saved:true,
  options:{creator_mode:'simple',duration:30},steps:[{kind:'script',status:'failed'},{kind:'storyboard'}],
  error:'已进行 1 次字数修订，仍未满足时长要求。',script_recovery:info,
  live_preview:{phase:'failed',body,title:'这次保留的稿件'},...changes
});
const render=(record=failed())=>{
  const h=harness({jobs:[record]});
  h.run('renderEditor()');
  h.button=choice=>h.node('#simpleChatMessages').querySelector('[data-script-action="'+choice+'"]');
  h.click=choice=>{
    h.box.button=h.button(choice);assert.ok(h.box.button);
    return h.run('handleAction(button.dataset.action,button)');
  };
  return h;
};

test('existing overlong draft offers two concrete choices across chat, simple tasks and job history',()=>{
  const h=render();
  for(const html of [h.node('#simpleChatMessages').innerHTML,h.run('simpleTaskMarkup(state.jobs[0])'),h.run('jobCard(state.jobs[0])')]){
    assert.match(html,/120 个净字，30 秒最多 105 个/);
    assert.match(html,/继续精简文案/);assert.match(html,/保留原文，延长至 35 秒/);
    assert.doesNotMatch(html,/继续整理|从可恢复步骤重试|重新写文案|已进行 1 次字数修订/);
  }
  assert.equal(h.requests.length,0);
  const tooLong=render(failed({script_recovery:{...info,body_characters:178,extend_seconds:null}}));
  assert.equal(tooLong.button('extend'),null);
  assert.match(tooLong.node('#simpleChatMessages').textContent,/45 秒/);
  assert.ok(tooLong.button('shorten'));
});

test('a repaired draft immediately replaces a different streamed response, including its old paint queue',async()=>{
  const h=render(job('job_length',{kind:'script',live_preview:{phase:'streaming',body:'第一稿'.repeat(50)}}));
  await h.tick(120);
  assert.ok(h.run("state.chatPresentations.has('job_length')"));
  h.event('final',failed());
  assert.equal(h.run("state.chatPresentations.has('job_length')"),false);
  assert.ok(h.button('extend'));
  await h.tick(5000);
  for(const id of ['#simpleChatMessages','#simpleResultContent']){
    assert.ok(h.node(id).textContent.includes(body));
    assert.doesNotMatch(h.node(id).textContent,/第一稿|正在写入草稿/);
  }
  assert.equal(h.requests.filter(item=>item.method==='POST').length,0);
});

for(const action of ['extend','shorten'])test('one '+action+' request owns the existing job even with competing clicks',async()=>{
  const h=render(),pending=deferred(),endpoint='/jobs/job_length/retry';
  h.run("state.chatDrafts.current='下条消息';state.chatStreamStopped.add('job_length')");
  h.node('#simpleChatInput').value='下条消息';
  h.setTransport(async(path,options,normal)=>{
    if(path!==endpoint)return normal(path,options);
    await pending.promise;
    const next=h.serverJobs[0];
    next.retry_count++;next.status='queued';delete next.script_recovery;
    next.options.duration=action==='extend'?35:30;
    return structuredClone(next);
  });
  const first=h.click(action);
  await reached(()=>h.posts(endpoint).length===1);
  assert.ok(h.button('shorten').disabled&&h.button('extend').disabled);
  await h.click(action==='extend'?'shorten':'extend');
  pending.resolve();await first;
  assert.deepEqual(h.requests.filter(item=>item.method==='POST'),[{path:endpoint,method:'POST',data:{script_action:action,expected_retry_count:2}}]);
  assert.equal(h.button('extend'),null);
  assert.equal(h.run('state.chatResultView'),'script');
  assert.equal(h.run("state.chatStreamStopped.has('job_length')"),false);
  assert.equal(h.node('#simpleChatInput').value,'下条消息');
  assert.equal(h.run('state.project.settings.planned_duration'),30,'the server owns the duration until the recovered script commits');
  const saved=h.serverProjects.get('current');saved.revision++;
  saved.settings.planned_duration=action==='extend'?35:30;
  saved.script.body=action==='extend'?body:'精简后的正文';
  h.event('final',{...h.serverJobs[0],status:'completed',result:{output_revision:saved.revision,project_patch:{script:saved.script}}});
  await reached(()=>h.run('state.project.revision')===5);
  await h.tick(3000);
  assert.equal(h.run('state.project.settings.planned_duration'),saved.settings.planned_duration);
  assert.equal(h.button('shorten'),null);
  assert.ok(h.node('#simpleChatMessages').textContent.includes(saved.script.body));
});

test('an outdated choice is rejected, and a failed POST re-enables both buttons',async()=>{
  const h=render();
  const old=h.button('extend');
  h.setTransport((path,options,normal)=>{
    if(path.endsWith('/retry')){h.serverJobs[0].retry_count++;throw new Error('这份文案刚刚调整过');}
    return normal(path,options);
  });
  await assert.rejects(h.click('shorten'),/文案刚刚调整过/);
  assert.equal(h.button('shorten').disabled,false);
  assert.equal(h.button('extend').disabled,false);
  h.box.old=old;
  await assert.rejects(h.run("handleAction(old.dataset.action,old)"),/已更新/);
  assert.equal(h.posts('/jobs/job_length/retry').length,1);
});

test('a project conflict forks with the selected action and never overwrites the current project',async()=>{
  const h=render(failed({project_revision:3}));
  assert.match(h.node('#simpleChatMessages').textContent,/另存为新作品/);
  const copy=project('copy'),endpoint='/jobs/job_length/fork';
  h.setTransport((path,options,normal)=>{
    if(path!==endpoint)return normal(path,options);
    h.serverProjects.set('copy',copy);
    const source=h.serverJobs[0];
    source.recovery_project_id=copy.id;source.recovery_job_id='copy_job';delete source.script_recovery;
    const next=job('copy_job',{project_id:'copy',kind:'script',status:'queued'});
    h.serverJobs.unshift(next);return next;
  });
  await h.click('extend');
  assert.deepEqual(h.posts(endpoint),[{path:endpoint,method:'POST',data:{script_action:'extend',expected_retry_count:2}}]);
  assert.equal(h.posts('/jobs/job_length/retry').length,0);
  assert.equal(h.run('state.project.id'),'copy');
  const prior=h.run("chatAssistantMarkup(state.jobs.find(j=>j.id==='job_length'))");
  assert.match(prior,/打开已另存的作品/);
  assert.doesNotMatch(prior,/继续整理|继续精简文案/);
});

test('pipeline and saved duration controls reflect the recovery choice',async()=>{
  const h=render(failed({kind:'pipeline'}));
  assert.ok(h.button('shorten')&&h.button('extend'));
  for(const seconds of [25,35,37]){
    h.run('state.project.settings.planned_duration='+seconds);
    for(const panel of ['renderTopicStep','renderDirectorTopic','simpleBriefMarkup']){
      const html=h.run(panel+'()');
      assert.ok(html.includes('<option value="'+seconds+'" selected>'),panel+' '+seconds);
    }
  }
});
