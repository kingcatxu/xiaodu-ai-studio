import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,job,project,deferred,reached} from './creative-ui-harness.mjs';

const old='此段配音不足 HappyWan 要求的 2 秒，已保存音频且不会自动重做。请调整该句或句尾停顿后只重做此镜头配音，再检查真实时长。';
const render=(changes={})=>{
  const failed=job('short_voice',{kind:'video',status:'failed',project_revision:4,retry_count:0,
    options:{video_engine:'happywan',happywan_mode:'audio_track',generation_scope:'scenes',scene_ids:['first','last']},
    error:old,steps:[{kind:'voice',status:'failed',message:old},{kind:'video',status:'pending'}],...changes});
  const h=harness({jobs:[failed]});
  h.run("state.project.scenes=[{id:'first',text:'来了。'},{id:'last',text:'我等你好久了！'}];renderEditor()");
  h.button=()=>h.node('#simpleChatMessages').querySelector('[data-action="voice-recovery"]');
  h.click=(button=h.button())=>{
    assert.ok(button);
    h.box.recoverButton=button;
    return h.run('handleAction(recoverButton.dataset.action,recoverButton)');
  };
  return h;
};

test('saved short speech offers an explicit billed continuation without stale redo instructions',()=>{
  for(const voice_padding of [undefined,'pending','ready']){
    const h=render({voice_padding});
    for(const html of [h.node('#simpleChatMessages').innerHTML,h.run('chatResultMarkup()'),h.run('directorDesk(state.project)'),h.run('simpleVideoMarkup()'),h.run('jobCard(state.jobs[0])')]){
      assert.match(html,/沿用原声.*按量计费/);
      assert.match(html,voice_padding==='ready'?/已补足句尾停顿.*>继续制作</:/补停顿并继续制作/);
      assert.doesNotMatch(html,/只重做此镜头|从可恢复步骤重试|重新写文案|data-action="simple-video"|> 生成视频</);
    }
    assert.equal(h.requests.length,0);
  }
});

test('a continuation retries only the saved job, once, and retains the automatic merge',async()=>{
  const h=render({voice_padding:'ready'}),wait=deferred(),endpoint='/jobs/short_voice/retry';
  h.setTransport(async(path,options,normal)=>{
    if(path!==endpoint)return normal(path,options);
    await wait.promise;
    return Object.assign(h.serverJobs[0],{retry_count:1,status:'queued',error:null});
  });
  const oldButton=h.button(),first=h.click();
  await reached(()=>h.posts(endpoint).length===1);
  await h.click(oldButton);
  wait.resolve();await first;
  assert.equal(h.run("state.simpleExportJobs.has('short_voice')"),true);
  await assert.rejects(h.click(oldButton),/已更新/);
  assert.deepEqual(h.requests.filter(r=>r.method==='POST'),[{path:endpoint,method:'POST'}]);
});

test('other failures, retakes and older revisions never replace generation for the current shot list',async()=>{
  for(const error of ['配音超过 45 秒','请求超时','余额不足']){
    const h=render({error});
    assert.equal(h.button(),null);
  }
  const partial=render({options:{scene_ids:['first']}});
  assert.equal(partial.run('pausedVoiceVideo()'),null);
  const h=render({project_revision:3,voice_padding:'ready'});
  assert.equal(h.run('pausedVoiceVideo()'),null);
  assert.match(h.node('#simpleChatMessages').textContent,/另存为新作品/);
  const endpoint='/jobs/short_voice/fork';
  h.setTransport((path,options,normal)=>{
    if(path!==endpoint)return normal(path,options);
    h.serverProjects.set('copy',project('copy'));
    h.serverJobs[0].recovery_project_id='copy';
    const next=job('copy_job',{project_id:'copy',kind:'video',status:'queued'});
    h.serverJobs.unshift(next);
    return next;
  });
  await h.click();
  assert.equal(h.run('state.project.id'),'copy');
  assert.deepEqual(h.requests.filter(r=>r.method==='POST'),[{path:endpoint,method:'POST'}]);
  assert.match(h.run("jobCard(state.jobs.find(j=>j.id==='short_voice'))"),/打开已另存的作品/);
});
