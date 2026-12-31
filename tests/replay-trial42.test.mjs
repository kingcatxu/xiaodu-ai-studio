import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {runInNewContext} from 'node:vm';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';

const window={};
runInNewContext(await readFile(new URL('../web/replay-example.js',import.meta.url),'utf8'),{window});
const sample=window.ReplayExample;
const options={mode:'ai',video_engine:'happywan',happywan_mode:'audio_track',generation_scope:'scenes',
  voice:true,video:true,render:false,resolution:'720P',replay_limit:8};

function silence(seconds){
  const bytes=Math.round(seconds*16000),wav=Buffer.alloc(44+bytes);
  wav.write('RIFF');wav.writeUInt32LE(bytes+36,4);wav.write('WAVEfmt ',8);wav.writeUInt32LE(16,16);
  wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(8000,24);wav.writeUInt32LE(16000,28);
  wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(bytes,40);
  return wav;
}

async function fixture(t,spoken=6.25,{shortVideo=false,providerFails=false}={}){
  const directory=await mkdtemp(join(tmpdir(),'replay-trial42-'));
  const env=await createLocalEnv({memory:true,directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'root',role:'admin',username:'xiaodu',enabled:true};
  const speech=[],shots=[],url='https://dashscope-a717.oss-accelerate.aliyuncs.com/trial.mp4';
  // Exercise the container inspector with a mock 8-second presentation clock.
  const mp4=await readFile(new URL('./fixtures/native-audio.mp4',import.meta.url));
  const scale=mp4.indexOf('mvhd')+16;
  if(!shortVideo)mp4.writeUInt32BE(mp4.readUInt32BE(scale)/8,scale);
  t.mock.method(globalThis,'fetch',async target=>{
    assert.equal(String(target),url);
    return new Response(mp4,{headers:{'content-type':'video/mp4'}});
  });
  t.mock.method(CloudProviders,'speech',async(config,{actor,text})=>{
    speech.push([actor.id,actor.voice.voiceId,text]);
    // Deliberately underreport the duration. The WAV data must win.
    return {bytes:silence(spoken),mime:'audio/wav',duration:2,voice_id:actor.voice.voiceId,model:config.model};
  });
  t.mock.method(CloudProviders,'submitHappyWan',async(config,input)=>{
    shots.push(input);
    return {id:'trial_'+shots.length,status:'pending',model:config.model};
  });
  t.mock.method(CloudProviders,'pollHappyWan',async(config,id)=>({id,status:providerFails?'failed':'succeeded',url,model:config.model}));
  const origin='https://studio.test';
  async function call(path,data,status=200,method=data?'POST':'GET'){
    const pending=CloudAPI.handle(new Request(origin+'/api/'+path,{
      method,headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)
    }),env,{});
    if(status>=400){
      let detail;
      await assert.rejects(pending,error=>{detail=error.message;return error.status===status;});
      return {detail};
    }
    const res=await pending;
    const result=await res.json();
    assert.equal(res.status,status,path+' '+(result.detail||''));
    return result;
  }
  await CloudDB.ensureSeed(env);
  await call('settings',{
    happywan:{base_url:'https://test-workspace.cn-beijing.maas.aliyuncs.com',api_key:'fixture',model:'happywan-prime'},
    tts:{model:'doubao-seed-tts-3.0',api_key:'fixture'}
  },200,'PATCH');
  const actor=await CloudDB.get(env,'actors','xiaodu'),image=await CloudDB.get(env,'assets',actor.portrait_asset_id);
  const key='uploads/trial42.png';
  await env.BUCKET.put(key,new Uint8Array([137,80,78,71]));
  await CloudDB.put(env,'assets',{...image,url:'/media/'+key,mime:'image/png'});
  const basis=await call('knowledge',{title:'测试依据',url:sample.sources[0],content:sample.basis,
    region:'全国',status:'verified',effective_date:'2025-07-01'},201);
  async function board(count=1){
    const source={kind:'chapters',id:sample.id,title:sample.sourceTitle,caption:sample.sourceCaption,seconds:185};
    const lines=sample.lines.slice(0,count).map(([start,end,text,action,visual,sound,at])=>
      ({actor_id:actor.id,start,end,text,action,visual,sound,at}));
    const receipt=await call('reference-board',{request_id:'board_trial42_'+count,source,source_ids:[basis.id],
      title:sample.title,caption:sample.caption,lines},201);
    return call('projects/'+receipt.id);
  }
  const approve=p=>call('projects/'+p.id+'/simple-prepare',{expected_revision:p.revision,accept_script:true,delegate_visuals:true});
  const payload=p=>({kind:'video',request_id:'trial42-one-scene',project_id:p.id,expected_revision:p.revision,
    options:{...options,scene_ids:[p.scenes[0].id]}});
  async function drive(job){
    for(let n=0;n<8&&['queued','running'].includes(job.status);n++)job=await call('jobs/'+job.id+'/advance',{});
    return job;
  }
  return {actor,env,call,board,approve,payload,drive,speech,shots};
}

test('从 185 秒原稿另存首镜，报 8 秒，保留演员、固定音色与声画效果，重复请求只拍一次',async t=>{
  const {actor,call,board,approve,payload,drive,speech,shots}=await fixture(t);
  const full=await board(18),p=await approve(await board()),req=payload(p);
  const first=await call('jobs',req,201);
  assert.equal((await call('jobs',req,201)).id,first.id);
  const job=await drive(first);
  assert.equal(job.status,'completed',job.error);
  assert.equal(job.result.shot_outputs.length,1);
  assert.equal(job.result.shot_outputs[0].requested_duration,8);
  assert.equal((await call('jobs',req,201)).id,first.id);
  await call('jobs',{...req,options:{...req.options,replay_limit:9}},409);
  assert.deepEqual(speech,[[actor.id,actor.voice.voiceId,p.scenes[0].text]]);
  assert.equal(shots.length,1);
  assert.equal(shots[0].duration,8);
  assert.equal(shots[0].resolution,'720P');
  assert.deepEqual(shots[0].media.map(m=>m.type),['reference_image','reference_audio']);
  assert.equal(shots[0].media[1].duration,6.25);
  assert.match(shots[0].prompt,/0\.00–8\.00秒/);
  assert.ok(shots[0].prompt.includes(p.scenes[0].direction.action));
  const result=await call('projects/'+p.id);
  assert.equal(result.scenes[0].duration,8);
  assert.equal(result.clips.find(c=>c.track==='video').volume,0);
  assert.equal(result.clips.find(c=>c.track==='audio').asset_id,result.scenes[0].reference_audio_asset_id);
  assert.deepEqual(result.settings.effects_plan.scenes[0].effects.filter(e=>e.scope==='reference').map(e=>[e.kind,e.at]),
    [['punch_zoom',.12],['paper',.12]]);
  assert.deepEqual((await call('projects/'+full.id)).scenes,full.scenes);
});

test('配音实测超出上限 1 毫秒时拒绝视频调用，重试仍保留配音和原上限',async t=>{
  const {call,board,approve,payload,drive,speech,shots}=await fixture(t,8.001);
  const p=await approve(await board()),req=payload(p);
  const job=await drive(await call('jobs',req,201));
  assert.equal(job.status,'failed');
  assert.match(job.error,/配音后需要 9 秒.*试拍上限 8 秒.*未提交视频/);
  const again=await drive(await call('jobs/'+job.id+'/retry',{},201));
  assert.equal(again.status,'failed');assert.equal(again.error,job.error);
  assert.equal(speech.length,1);assert.equal(shots.length,0);
  assert.equal((await call('projects/'+p.id)).revision,p.revision);
});

test('试拍不能扩大服务器预算、改模型或跳过制作确认',async t=>{
  const {call,board,approve,payload,env,speech,shots}=await fixture(t);
  const p=await board();
  await call('jobs',payload(p),409);
  const req=payload(await approve(p));
  const plan={parallel:3,seconds:7,model:'happywan-prime',resolution:'720P',reaction:0};
  env.XIAODU_SHOOT_PLAN=plan;
  assert.match((await call('jobs',req,409)).detail,/上限 7 秒/);
  env.XIAODU_SHOOT_PLAN={...plan,seconds:12,reaction:1};
  assert.match((await call('jobs',req,409)).detail,/上限 8 秒/);
  assert.equal(env.XIAODU_SHOOT_PLAN.seconds,12);
  env.XIAODU_SHOOT_PLAN={...plan,seconds:12,model:'happywan'};
  assert.match((await call('jobs',req,409)).detail,/模型/);
  assert.equal(speech.length+shots.length,0);
});

test('配音正好 8 秒时保留全句，不因可选的尾部停顿多报一秒',async t=>{
  const {call,board,approve,payload,drive,shots}=await fixture(t,8);
  const req=payload(await approve(await board()));
  const job=await drive(await call('jobs',req,201));
  assert.equal(job.status,'completed',job.error);
  assert.equal(shots[0].duration,8);
  assert.equal(shots[0].media[1].duration,8);
  const output=await call('projects/'+req.project_id);
  assert.equal(output.clips.find(c=>c.track==='audio').duration,8);
});

test('回传画面太短时不切掉配音，不替换成模型原声，重试不重复付费',async t=>{
  const {call,board,approve,payload,drive,shots,speech}=await fixture(t,6.25,{shortVideo:true});
  const req=payload(await approve(await board()));
  const job=await drive(await call('jobs',req,201));
  assert.equal(job.status,'failed');
  assert.match(job.error,/无法完整保留/);
  await drive(await call('jobs/'+job.id+'/retry',{},201));
  assert.equal(shots.length,1);assert.equal(speech.length,1);
  assert.equal((await call('projects/'+req.project_id)).revision,req.expected_revision);
});

test('失败回执换号重试仍累计已提交秒数，另存也不能放宽服务器上限',async t=>{
  const {call,env,board,approve,payload,drive,shots,speech}=await fixture(t,6.25,{providerFails:true});
  env.XIAODU_SHOOT_PLAN={parallel:1,seconds:16,resolution:'720P',model:'happywan-prime',reaction:0};
  const req=payload(await approve(await board()));
  req.options.replay_limit=45;
  let job=await drive(await call('jobs',req,201));
  assert.equal(job.status,'failed');
  for(let i=0;i<2;i++)job=await drive(await call('jobs/'+job.id+'/retry',{},201));
  assert.equal(job.status,'failed');assert.match(job.error,/预算/);
  assert.deepEqual(shots.map(s=>s.duration),[8,8]);
  assert.equal(speech.length,1);
  const fork=await call('jobs/'+job.id+'/fork',{},201);
  assert.equal((await CloudDB.get(env,'jobs',fork.id))._shoot.seconds,16);
});

test('试拍只接受单镜复拍请求，正常长片按原有流程和配音时长拍摄',async t=>{
  const {call,board,approve,payload,drive,speech,shots}=await fixture(t);
  const p=await approve(await board()),req=payload(p);
  for(const replay_limit of [null,'8',1,8.5,46])await call('jobs',{...req,options:{...req.options,replay_limit}},400);
  for(const changes of [{resolution:'1080P'},{generation_scope:'whole'},{scene_ids:['wrong']},
    {scene_ids:['first','second']},{scene_ids:undefined},{scene_id:p.scenes[0].id},{render:true}])
    await call('jobs',{...req,options:{...req.options,...changes}},400);
  for(const kind of ['voice','pipeline','storyboard'])await call('jobs',{...req,kind},400);
  for(const field of ['request_id','expected_revision'])await call('jobs',{...req,[field]:undefined},400);
  const ordinary=await call('rework/board',{title:'普通口播',request_id:'board_not_replay42',format:'口播',
    lines:[{actor_id:'xiaodu',text:'这是一段没有视频来源的口播。'}]},201);
  await call('jobs',payload(await call('projects/'+ordinary.id)),400);
  const whole=payload(await approve(await board(18)));
  await call('jobs',whole,400);
  assert.equal(speech.length+shots.length,0);
  delete whole.options.replay_limit;
  const job=await drive(await call('jobs',whole,201));
  assert.equal(job.status,'completed',job.error);
  assert.equal(shots.length,1);
  assert.equal(shots[0].duration,7);
});
