import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudBranding} from '../worker/branding.js';
import {CloudDrama} from '../worker/drama.js';
import {CloudStoryCraft} from '../worker/story-craft.js';

async function fixture(t,count=12,duration=4.5){
  const directory=await mkdtemp(join(tmpdir(),'drama-media-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  const url='https://dashscope-a717.oss-accelerate.aliyuncs.com/drama.mp4';
  const sample=await readFile(new URL('./fixtures/native-audio.mp4',import.meta.url));
  const speech=[],shots=[],polls=[];
  t.mock.method(globalThis,'fetch',async target=>{
    assert.equal(String(target),url);
    return new Response(sample,{headers:{'content-type':'video/mp4','content-length':String(sample.length)}});
  });
  t.mock.method(CloudProviders,'speech',async(config,{actor,text})=>{
    speech.push([actor.id,text]);
    return {bytes:new Uint8Array([1,2,3]),mime:'audio/mpeg',duration,voice_id:actor.voice.voiceId,model:config.model};
  });
  t.mock.method(CloudProviders,'submitHappyWan',async(config,input)=>{
    shots.push(input);
    return {id:'shot_'+shots.length,status:'pending',model:config.model};
  });
  t.mock.method(CloudProviders,'pollHappyWan',async(config,id)=>{
    polls.push(id);return {id,status:'succeeded',url,model:config.model};
  });
  const call=async(path,data,method='POST')=>{
    const res=await CloudAPI.handle(new Request('https://studio.example/api/'+path,{
      method,headers:{'content-type':'application/json'},body:JSON.stringify(data)
    }),env,{});
    return res.json();
  };
  await CloudDB.ensureSeed(env);
  await call('settings',{
    happywan:{base_url:'https://test-workspace.cn-beijing.maas.aliyuncs.com',api_key:'fixture',model:'happywan-prime'},
    tts:{model:'doubao-seed-tts-3.0',api_key:'fixture'}
  },'PATCH');
  const cast=['owner','xiaodu'];
  for(const id of cast){
    const actor=await CloudDB.get(env,'actors',id),portrait=await CloudDB.get(env,'assets',actor.portrait_asset_id);
    const key='uploads/drama-test/'+id+'.png';
    await env.BUCKET.put(key,new Uint8Array([137,80,78,71]));
    await CloudDB.put(env,'assets',{...portrait,url:'/media/'+key,mime:'image/png'});
  }
  const scenes=Array.from({length:count},(_,i)=>({
    id:'shot_'+i,title:'柜台前 '+(i+1),actor_id:cast[i%2],visible_actor_ids:cast,
    text:i%2?'看第'+(i+1)+'张单，这里写了加量。':'第'+(i+1)+'张小票，套餐怎么又便宜了？',
    duration:4,prompt:'收银台，两人一起查小票。',
    direction:{line:i+1,setting:'小餐馆',visible_actor_ids:cast,blocking:'老板左，小都右',interaction:'老板递小票，小都低头看。'}
  }));
  const script={title:'算算到底赚没赚',body:scenes.map(s=>s.actor_id+'：'+s.text).join('\n'),
    drama_plan:CloudDrama.plan(scenes.map(s=>({text:s.text,speaker:s.actor_id})))};
  let project=await call('projects',{name:script.title,format:'短剧',settings:{creator_mode:'simple'},script,scenes});
  CloudJobs.buildTimeline(project,{assets:await CloudDB.list(env,'assets')});
  project=await CloudDB.put(env,'projects',project);
  const approve=()=>call('projects/'+project.id+'/simple-prepare',{expected_revision:project.revision,accept_script:true,delegate_visuals:true});
  const read=()=>CloudDB.get(env,'projects',project.id);
  const drive=async job=>{
    for(let i=0;i<count*3+4&&['queued','running'].includes(job.status);i++)job=await call('jobs/'+job.id+'/advance');
    return job;
  };
  return {env,call,drive,read,approve,project,speech,shots,polls};
}

test('a long drama survives delegated review, real duration checks, per-shot submission and assembly',async t=>{
  const {env,call,drive,read,approve,project,speech,shots,polls}=await fixture(t);
  await approve();
  const payload={project_id:project.id,kind:'video',expected_revision:project.revision,
    request_id:'drama-media-first-pass',options:{generation_scope:'scenes',scene_ids:project.scenes.map(s=>s.id)}};
  const done=await drive(await call('jobs',payload));
  assert.equal(done.status,'completed',done.error);
  assert.deepEqual(speech,project.scenes.map(s=>[s.actor_id,s.text]));
  assert.equal(shots.length,12);
  for(const [i,shot] of shots.entries()){
    assert.equal(shot.duration,5);
    assert.equal(shot.media.filter(m=>m.type==='reference_audio').length,1);
    assert.equal(shot.media.filter(m=>m.type==='reference_image').length,2);
    assert.ok(shot.prompt.includes(project.scenes[i].text));
    assert.ok(shot.prompt.includes('说话人为@图'+(i%2+1)+'中的'));
    if(i)assert.match(shot.prompt,/同场接戏[\s\S]*老板递小票，小都低头看/);
    else assert.doesNotMatch(shot.prompt,/同场接戏/);
  }
  assert.equal(new Set(polls).size,12);
  assert.equal((await call('jobs',payload)).id,done.id);
  const out=await read();
  assert.equal(out.script.body,project.script.body);
  assert.equal(out.settings.generation_scope,'scenes');
  assert.deepEqual(out.clips.filter(c=>c.track==='video').map(c=>[c.scene_id,c.start,c.duration,c.native_audio]),project.scenes.map((s,i)=>[s.id,i,1,true]));
  assert.ok(out.scenes.every(s=>s.reference_audio_asset_id&&!s.audio_asset_id&&s.takes.length===1));
  await CloudAPI.validateProject(env,{name:out.name,settings:out.settings,script:out.script,scenes:out.scenes,clips:out.clips},true);
  // A single retake uses the existing reference track and leaves every other shot intact.
  const last=out.scenes.at(-1);
  const retake=await drive(await call('jobs',{project_id:out.id,kind:'video',expected_revision:out.revision,options:{scene_ids:[last.id]}}));
  assert.equal(retake.status,'completed',retake.error);
  assert.equal(speech.length,12);
  assert.equal(shots.length,13);
  assert.deepEqual((await read()).scenes.slice(0,-1),out.scenes.slice(0,-1));
});

test('a second-shot retake uses the real frame, current action once and no disabled effects',async t=>{
  const {env,call,drive,project,approve,speech,shots}=await fixture(t,3);
  const target=project.scenes[1],d=target.direction;
  project.width=1280;project.height=720;
  project.settings.effects_style='off';
  target.title='镜头 02 · 小都';
  Object.assign(d,{camera:'平视双人中景',blocking:'owner在左，xiaodu在右',
    action:'小都把两张银行回单摊在桌面上',interaction:'店主的笑容慢慢收住',effect_hint:'转场使用传送门'});
  project.script.story_design={beats:[{line:2,role:'turn',action:d.action,change:'店主发现重复扣款',because:'两张回单号码相同'}]};
  // A pre-upgrade edit repeated three cues before the formatted direction.
  target.prompt=[d.setting,d.action,d.camera,CloudStoryCraft.directionPrompt(d)].join('。')+'\n导演要求：柜台边保留一盏暖色台灯。';
  await CloudDB.put(env,'projects',project);
  await approve();
  const done=await drive(await call('jobs',{project_id:project.id,kind:'video',expected_revision:project.revision,
    options:{generation_scope:'scenes',scene_ids:[target.id]}}));
  assert.equal(done.status,'completed',done.error);
  assert.equal(shots.length,1);
  assert.deepEqual(speech,[[target.actor_id,target.text]]);
  const [{prompt,duration,ratio}]=shots;
  assert.equal(duration,5);assert.equal(ratio,'16:9');
  for(const once of [d.action,d.camera,'柜台边保留一盏暖色台灯',target.text])
    assert.equal(prompt.split(once).length,2,once);
  assert.match(prompt,/镜头 02 · 小都/);
  assert.match(prompt,/横屏 16:9/);
  assert.match(prompt,/@图1中的店主在左，@图2中的小都在右/);
  assert.match(prompt,/关键细节出现以后.*听者神态/);
  assert.match(prompt,/不靠读屏或纸面小字/);
  assert.doesNotMatch(prompt,/竖屏 9:16|传送门|owner|xiaodu|镜头 01 ·/);
  assert.ok(!prompt.includes(project.scenes[0].text));
  assert.ok(!prompt.includes(project.scenes[2].text));
});

test('five 45-second parts fit a single editable timeline, including all dialogue and native audio',async t=>{
  const {env,call,project,approve}=await fixture(t,50);
  await approve();
  const job=await call('jobs',{project_id:project.id,kind:'voice',expected_revision:project.revision});
  assert.equal(job.status,'queued');
  const assets=[],ids=new Set();
  for(const s of project.scenes){
    ids.add(s.id);
    s.caption='对过小票才发现，牛肉一斤贵了四块，平台补贴也到期了，今天到手少了两块六。';
    s.video_asset_id='result_'+s.id;s.generated_video=true;s.duration=4.5;
    assets.push(await CloudDB.put(env,'assets',{id:s.video_asset_id,kind:'video',has_audio:true,duration:s.duration,pipeline_audio:'native_happywan'}));
  }
  CloudJobs.assembleShots(project,{assets},ids);
  const video=project.clips.filter(c=>c.track==='video');
  assert.ok(video.every((c,i)=>c.start===i*4.5&&c.native_audio));
  assert.equal(video.at(-1).start+video.at(-1).duration,225);
  assert.ok(project.clips.length<=240);
  for(const scene of project.scenes){
    const words=project.clips.filter(c=>c.track==='text'&&c.scene_id===scene.id).map(c=>c.text).join('');
    assert.equal(words,scene.caption);
  }
  await CloudAPI.validateProject(env,{name:project.name,settings:project.settings,script:project.script,scenes:project.scenes,clips:project.clips},true);
});

test('a single reference above 45s cannot be truncated or cause another paid submission',async t=>{
  const {call,drive,approve,project,speech,shots}=await fixture(t,12,46);
  await approve();
  const job=await drive(await call('jobs',{project_id:project.id,kind:'video'}));
  assert.equal(job.status,'failed');
  assert.match(job.error,/45 秒/);
  await assert.rejects(call('jobs/'+job.id+'/retry'),e=>e.status===409);
  assert.equal(speech.length,1);
  assert.equal(shots.length,0);
});

test('an approved long drama render can exceed the ordinary upload budget only on the render route',async t=>{
  const {env,project,approve,call}=await fixture(t);
  await approve();
  const talk=await call('projects',{name:'口播',format:'口播',settings:{creator_mode:'simple'}});
  // Exercise the two size gates without allocating a 96 MB blob per case.
  // The multipart parser is stubbed, the revision and registration are real.
  const upload=async(p,megabytes,path='jobs/client-render')=>{
    const size=megabytes*1024*1024;
    const req=new Request('https://studio.example/api/'+path,{method:'POST',headers:{
      'content-type':'multipart/form-data; boundary=mock','content-length':String(size+512)
    }});
    const form=new Map([
      ['project_id',p.id],['expected_revision',String(p.revision)],
      ['metadata',JSON.stringify({renderer:'browser-mp4',has_audio:true,duration:225,width:720,height:1280,fps:25})],
      ['file',{size,arrayBuffer:async()=>new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109]).buffer}]
    ]);
    t.mock.method(req,'formData',async()=>form);
    return CloudAPI.handle(req,env,{});
  };
  const response=await upload(project,96);
  assert.equal(response.status,201);
  const saved=await response.json();
  assert.equal(saved.result.duration,225);
  assert.equal(saved.result.assets.length,1);
  await assert.rejects(upload(project,97),e=>e.status===413);
  await assert.rejects(upload(talk,50),e=>e.status===413);
  await assert.rejects(upload(project,50,'assets/upload'),e=>e.status===413);
});

test('long-shot allowance does not apply to host scripts, older modes or other production types',()=>{
  const base={format:'情景剧',settings:{creator_mode:'simple',story_workflow_version:2,video_engine:'happywan',happywan_mode:'audio_track'},scenes:Array.from({length:60},()=>({actor_id:'xiaodu'}))};
  assert.equal(CloudBranding.ensure(structuredClone(base)).scenes.length,60);
  assert.throws(()=>CloudBranding.ensure({...base,scenes:[...base.scenes,{}]}),/60/);
  assert.throws(()=>CloudBranding.ensure({...base,format:'口播'}),/10/);
  for(const settings of [{creator_mode:'advanced'},{content_type:'knowledge_explainer'}]){
    assert.throws(()=>CloudBranding.ensure({...base,settings:{...base.settings,...settings}}),/10/);
  }
});

test('a terminal storage fault reuses paid voices without synthesis',async t=>{
  const {env,call,drive,read,approve,project,speech}=await fixture(t,4);
  await approve();
  assert.equal((await env.DB.prepare('PRAGMA temp_store').first()).temp_store,2);
  const post=await call('jobs',{project_id:project.id,kind:'voice',expected_revision:project.revision,request_id:'voice-disk-test-repeat',options:{}});
  const batch=env.DB.batch;let armed=true;
  env.DB.batch=async statements=>{
    if(armed&&statements[0]._query.startsWith('UPDATE records SET payload=')&&statements[0]._query.includes("collection='jobs'")){
      armed=false;throw Error('disk I/O error');
    }
    return batch(statements);
  };
  let j=await drive(post);
  assert.equal(j.status,'failed');assert.equal(j.error,'disk I/O error');assert.equal(speech.length,4);
  j=await drive(await call('jobs/'+j.id+'/retry',{}));
  assert.equal(j.status,'completed',j.error);assert.equal(speech.length,4);
  assert.ok((await read()).scenes.every(s=>s.audio_asset_id));
});
for(const cap of [24,17])test('bounded server shooting with delayed reactions and a receipt cap of '+cap,async t=>{
  const {env,call,drive,approve,project,shots,polls,read}=await fixture(t,4);
  env.XIAODU_STANDALONE=true;
  env.XIAODU_SHOOT_PLAN={parallel:2,seconds:cap,model:'happywan-prime',resolution:'720P',reaction:1};
  await approve();
  let job=await call('jobs',{project_id:project.id,kind:'video',expected_revision:project.revision,request_id:'real-drama-shot-cap',options:{generation_scope:'scenes',resolution:'720P'}});
  for(let i=0;i<6;i++)job=await call('jobs/'+job.id+'/advance');
  assert.equal(shots.length,2,job.error);assert.equal(polls.length,0);
  job=await drive(job);assert.ok(shots.every(s=>s.duration===6));
  if(cap<24){
    assert.equal(shots.length,2);assert.equal(job.status,'failed');assert.match(job.error,/预算/);
  }else{
    assert.equal(job.status,'completed',job.error);assert.equal(shots.length,4);
    assert.equal(new Set(polls).size,4);
    assert.deepEqual((await read()).scenes.map(s=>s.id),project.scenes.map(s=>s.id));
  }
});
