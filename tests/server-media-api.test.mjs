import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {advanceMediaQueue} from '../scripts/media-queue.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';

const origin='https://studio.example',worker={fetch:CloudAPI.handle};
async function fixture(t,{standalone=true,queue=true}={}){
  const directory=await mkdtemp(join(tmpdir(),'server-media-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=standalone;
  env.XIAODU_MEDIA_QUEUE=queue;
  const api=async(path,data,method=data===undefined?'GET':'POST')=>{
    const response=await worker.fetch(new Request(origin+'/api/'+path,{
      method,headers:{'content-type':'application/json'},body:JSON.stringify(data)
    }),env,{});
    assert.ok(response.ok,path);
    return response.json();
  };
  const lines=[],tasks=[],polls=[];
  const audio=await readFile(new URL('../assets/seed/演员/店主/台词试听.mp3',import.meta.url));
  const video=await readFile(new URL('./fixtures/native-audio.mp4',import.meta.url));
  const url='https://dashscope-a717.oss-accelerate.aliyuncs.com/fixture.mp4';
  t.mock.method(globalThis,'fetch',async input=>{
    assert.equal(String(input),url);
    return new Response(video,{headers:{'content-type':'video/mp4','content-length':String(video.length)}});
  });
  t.mock.method(CloudProviders,'speech',async(config,input)=>{
    lines.push(input.text);
    const profile=CloudProviders.speechProfile(config,input.actor,env,input);
    return {bytes:audio,mime:'audio/mpeg',voice_id:profile.voice_id,model:profile.model};
  });
  t.mock.method(CloudProviders,'submitHappyWan',async(config,input)=>{
    assert.ok(input.media.find(m=>m.type==='reference_audio').duration>=2);
    const id='task_'+tasks.length;
    tasks.push(id);
    return {id,status:'pending',model:config.model};
  });
  t.mock.method(CloudProviders,'pollHappyWan',async(config,id)=>{
    polls.push(id);
    return {id,status:'succeeded',url,model:config.model};
  });
  await api('settings',{
    happywan:{api_key:'fixture',model:'happywan-prime',base_url:'https://test-workspace.cn-beijing.maas.aliyuncs.com',poll_interval:1},
    tts:{api_key:'fixture'},llm:{api_key:'fixture',model:'test'}
  },'PATCH');
  const cast=['owner','xiaodu'];
  for(const id of cast){
    const actor=await CloudDB.get(env,'actors',id),portrait=await CloudDB.get(env,'assets',actor.portrait_asset_id);
    const key='uploads/test/'+id+'.png';
    await env.BUCKET.put(key,new Uint8Array([137,80,78,71]));
    await CloudDB.put(env,'assets',{...portrait,url:'/media/'+key,mime:'image/png'});
  }
  const scenes=cast.map((actor_id,index)=>({
    id:'line_'+index,title:'核对奖金表',text:index?'他上回说哪天打？':'下周五老秦一打钱，咱就发。',
    duration:4,actor_id,visible_actor_ids:cast,asset_id:'portrait_'+actor_id,prompt:'两人在侧幕旁讨论奖金。',
    direction:{line:index+1,actor_id,visible_actor_ids:cast,setting:'年会侧幕旁',blocking:'老板左，小都右',interaction:'小都挑眉，老板收回手。'}
  }));
  const script={mode:'manual',body:scenes.map(s=>s.actor_id+'：'+s.text).join('\n'),source_ids:[]};
  let project=await api('projects',{name:'奖金表',format:'短剧',script,scenes});
  for(const stage of ['script','storyboard'])
    project=await api('projects/'+project.id+'/workflow',{expected_revision:project.revision,stage,action:'approve'});
  const submit=kind=>api('jobs',{kind,project_id:project.id,expected_revision:project.revision});
  return {api,submit,env,project,lines,tasks,polls};
}

test('only enabled standalone deployments advertise a media queue, and script requests stay outside it',async t=>{
  const {api,submit}=await fixture(t);
  assert.equal((await api('bootstrap')).server_media_queue,true);
  for(const kind of ['script','voice','video','pipeline']){
    const job=await submit(kind);
    assert.equal(job.status,'queued');
    assert.equal(Boolean(job.server_managed),kind!=='script');
    assert.equal((await api('jobs/'+job.id)).server_managed,job.server_managed);
    assert.equal((await api('jobs/'+job.id+'/cancel',{})).status,'cancelled');
  }
});

for(const flags of [{standalone:false},{queue:false}])test('no media queue claim with '+JSON.stringify(flags),async t=>{
  const {api,submit}=await fixture(t,flags);
  assert.ok(!(await api('bootstrap')).server_media_queue);
  assert.ok(!(await submit('video')).server_managed);
});

for(const action of ['retry','fork'])test('a new '+action+' of a saved browser job enters the active server queue',async t=>{
  const {api,env,submit,lines,tasks}=await fixture(t,{queue:false});
  const source=await submit('video');
  assert.ok(!source.server_managed);
  await api('jobs/'+source.id+'/cancel',{});
  env.XIAODU_MEDIA_QUEUE=true;
  const active=await api('jobs/'+source.id+'/'+action,{});
  assert.equal(active.status,'queued');
  assert.equal(active.server_managed,true);
  assert.equal(active.id===source.id,action==='retry');
  assert.equal((await CloudDB.get(env,'jobs',active.id)).server_managed,true);
  assert.equal((await api('jobs')).find(job=>job.id===active.id).server_managed,true);
  assert.equal(lines.length+tasks.length,0);
});

test('cancellation between dialogue lines stops all following charges and disabled retry clears queue ownership',async t=>{
  const {api,env,submit,lines,tasks}=await fixture(t);
  const tick=()=>advanceMediaQueue({env,worker,origin,ctx:{}});
  const job=await submit('video');
  await tick();
  assert.equal(lines.length,1);
  await api('jobs/'+job.id+'/cancel',{});
  await tick();
  assert.equal(lines.length,1);
  assert.equal(tasks.length,0);
  env.XIAODU_MEDIA_QUEUE=false;
  const retried=await api('jobs/'+job.id+'/retry',{});
  assert.equal(retried.status,'queued');
  assert.ok(!retried.server_managed);
});

test('a detached browser leaves paid receipts intact as the server saves each shot and assembles the timeline',async t=>{
  const {api,env,project,submit,lines,tasks,polls}=await fixture(t);
  const tick=()=>advanceMediaQueue({env,worker,origin,ctx:{}});
  const job=await submit('video'),read=()=>CloudDB.get(env,'jobs',job.id);
  // The browser already submitted the first shot before becoming hidden.
  for(let i=0;i<3;i++)await api('jobs/'+job.id+'/advance',{});
  assert.deepEqual(tasks,['task_0']);
  assert.deepEqual(lines,project.scenes.map(s=>s.text));
  assert.equal((await read())._media.video[project.scenes[0].id].id,tasks[0]);
  for(let i=0;i<8&&(await read()).status==='running';i++)await tick();
  const done=await read();
  assert.equal(done.status,'completed',done.error);
  assert.equal(done.result.shot_outputs.length,2);
  assert.equal((await CloudDB.get(env,'projects',project.id)).clips.filter(c=>c.track==='video').length,2);
  await tick();
  assert.deepEqual(tasks,['task_0','task_1']);
  assert.deepEqual(polls,tasks);
  assert.equal(lines.length,2);
});
