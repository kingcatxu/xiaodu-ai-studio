import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudWorkflow} from '../worker/workflow.js';

const origin='https://studio.example';
const styles=['natural','lively','punchy'];

async function workspace(t,id='studio'){
  const directory=await mkdtemp(join(tmpdir(),'delivery-api-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id,company:'公司'+id,role:id==='studio'?'admin':'user'};
  await CloudDB.ensureSeed(env);
  async function call(path,data,method=data===undefined?'GET':'POST'){
    const form=data instanceof FormData;
    const result=await CloudAPI.handle(new Request(origin+'/api/'+path,{
      method,headers:{origin,...(!form&&{'content-type':'application/json'})},
      body:form?data:JSON.stringify(data)
    }),env,{waitUntil(){assert.fail('A preview or edit must not queue generation');}});
    assert.ok(result.ok);
    return result.json();
  }
  const read=p=>CloudDB.get(env,'projects',p.id);
  const patch=(p,delivery_style)=>call('projects/'+p.id,{expected_revision:p.revision,settings:{delivery_style}},'PATCH');
  const fork=(p,options)=>call('projects/'+p.id+'/fork',{request_id:'retake',expected_revision:p.revision,...options});
  return {env,call,read,patch,fork};
}

function draft(settings={}){
  const scenes=[
    {id:'s1',actor_id:'xiaodu',text:'谁签的字？',duration:3,direction:{camera:'近景',emotion:'疑惑'}},
    {id:'s2',actor_id:'owner',text:'原来签字的是我。',duration:4,direction:{action:'低头看签名'}}
  ];
  return {name:'那张回单',format:'短剧',settings:{creator_mode:'simple',...settings},
    scenes,script:{title:'那张回单',body:'小都：谁签的字？\n店主：原来签字的是我。',mode:'manual'}};
}

test('new work defaults to lively, style edits preserve the script and the next episode follows the chosen style',async t=>{
  const {call,read,patch}=await workspace(t);
  const first=await call('projects',draft());
  assert.equal(first.settings.delivery_style,'lively');
  const second=await patch(first,'natural');
  assert.equal(second.revision,first.revision+1);
  assert.equal(second.settings.delivery_style,'natural');
  assert.equal((await read(second)).settings.delivery_style,'natural');
  assert.equal(second.script.body,first.script.body);
  assert.ok(!second.settings.script_needs_rewrite);
  assert.equal(await CloudWorkflow.fingerprint(first,'script'),await CloudWorkflow.fingerprint(second,'script'));
  assert.equal(await CloudWorkflow.fingerprint(first,'storyboard'),await CloudWorkflow.fingerprint(second,'storyboard'));
  assert.notEqual(await CloudWorkflow.fingerprint(first,'final'),await CloudWorkflow.fingerprint(second,'final'));
  await assert.rejects(patch(first,'punchy'),{status:409});
  const next=await call('projects/'+second.id+'/next-episode',{
    request_id:'episode_two',series_id:'risk',expected_revision:second.revision
  });
  assert.equal(next.settings.delivery_style,'natural');
  assert.equal(next.settings.series.parent_id,second.id);
  assert.equal((await call('projects',draft({delivery_style:'punchy'}))).settings.delivery_style,'punchy');
});

test('invalid styles are rejected on create, edit and fork without touching saved work',async t=>{
  const {env,call,read,patch,fork}=await workspace(t);
  const p=await call('projects',draft());
  const original=await read(p);
  for(const delivery_style of [null,false,0,{},['lively'],'','shout','__proto__']){
    await assert.rejects(call('projects',draft({delivery_style})),{status:400});
    await assert.rejects(patch(p,delivery_style),{status:400});
    await assert.rejects(fork(p,{delivery_style}),{status:400});
  }
  assert.deepEqual(await read(p),original);
  assert.equal((await CloudDB.list(env,'projects')).length,1);
});

test('import keeps legacy delivery untouched until a creator opts into a new take',async t=>{
  const {call,read,fork}=await workspace(t);
  const upload=settings=>{
    const data=new FormData();
    data.set('file',new Blob([JSON.stringify(draft(settings))],{type:'application/json'}),'legacy.json');
    return call('projects/import',data);
  };
  const source=await upload({story_workflow_version:2,video_engine:'happywan',happywan_mode:'audio_track'});
  assert.equal(source.settings.delivery_style,undefined);
  const before=await read(source);
  const original=CloudWorkflow.mediaSignature(before.scenes[0],before);
  assert.doesNotMatch(original,/delivery_style/);
  const preview=await call('projects/'+source.id+'/delivery');
  assert.equal(preview.styles.lively.length,2);
  assert.equal((await fork(source,{request_id:'normal'})).settings.delivery_style,undefined);
  const copy=await fork(source,{delivery_style:'lively'});
  assert.equal(copy.settings.delivery_style,'lively');
  assert.notEqual(CloudWorkflow.mediaSignature(copy.scenes[0],copy),original);
  assert.deepEqual(await read(source),before);
  assert.equal((await upload({delivery_style:'natural'})).settings.delivery_style,'natural');
  await assert.rejects(upload({delivery_style:'unknown'}),{status:400});
});

test('three read-only plans preserve a fixed actor speed, expose no project data and stay in one company',async t=>{
  t.mock.method(globalThis,'fetch',async()=>assert.fail('Planning must be local'));
  const a=await workspace(t,'a'),b=await workspace(t,'b');
  const p=await a.call('projects',draft({actor_voice_overrides:{owner:{speed:.94}}}));
  const path='projects/'+p.id+'/delivery';
  const saved=await a.read(p);
  const preview=await a.call(path);
  assert.equal(preview.revision,p.revision);
  assert.deepEqual(Object.keys(preview.styles).sort(),[...styles].sort());
  for(const style of styles){
    const [question,answer]=preview.styles[style];
    assert.deepEqual(Object.keys(question).sort(),['delivery','scene_id','tone','tts']);
    assert.equal(question.scene_id,'s1');
    assert.equal(question.delivery.style,style);
    assert.equal(question.delivery.beat,'question');
    assert.equal(question.delivery.fixed_speed,false);
    assert.equal(answer.scene_id,'s2');
    assert.equal(answer.delivery.fixed_speed,true);
    assert.equal(answer.tts.speed,1);
    assert.ok(answer.tone&&answer.tts.pause_ms>0);
  }
  const [natural,lively,punchy]=styles.map(s=>preview.styles[s][0].tts.speed);
  assert.ok(natural<lively&&lively<punchy);
  assert.doesNotMatch(JSON.stringify(preview),/谁签的字|那张回单|voiceId|api_key|prompt|asset_id/);
  assert.deepEqual(await a.call(path),preview);
  assert.deepEqual(await a.read(p),saved);
  assert.equal((await CloudDB.list(a.env,'jobs')).length,0);
  await assert.rejects(b.call(path),{status:404});
  await assert.rejects(b.fork(p,{delivery_style:'punchy'}),{status:404});
  await a.call('projects/'+p.id,{expected_revision:p.revision},'DELETE');
  await assert.rejects(a.call(path),{status:410});
});

test('recipes persist, validate and isolate delivery choices while accepting old recipes',async t=>{
  const a=await workspace(t,'a'),b=await workspace(t,'b');
  const recipe={name:'追问开场',brief:'先问后答',kind:'短剧',shape:'portrait',tone:'warm',cast:['owner','xiaodu']};
  const saved=await a.call('recipes',{...recipe,delivery_style:'punchy'});
  assert.equal(saved.delivery_style,'punchy');
  assert.deepEqual((await b.call('recipes')).items,[]);
  const edit=(account,delivery_style)=>account.call('recipes/'+saved.id,{...recipe,revision:saved.revision,delivery_style},'PATCH');
  await assert.rejects(b.call('recipes/'+saved.id,{revision:saved.revision},'DELETE'),{status:404});
  await assert.rejects(edit(a,'unknown'),{status:400});
  await assert.rejects(a.call('recipes',{...recipe,delivery_style:null}),{status:400});
  const edited=await edit(a,'natural');
  assert.equal(edited.revision,saved.revision+1);
  assert.equal((await a.call('recipes')).items[0].delivery_style,'natural');
  await assert.rejects(edit(a,'lively'),{status:409});
  const legacy=await a.call('recipes',recipe);
  assert.ok(!legacy.delivery_style||styles.includes(legacy.delivery_style));
});

test('a delivery retake preserves direction and references without inheriting the previous recording or timeline',async t=>{
  const {env,call,read,patch,fork}=await workspace(t);
  const p=await call('projects',draft());
  const movie=await CloudDB.put(env,'assets',{id:'old_video',kind:'video',url:'/media/movie.mp4',duration:8});
  const audio=await CloudDB.put(env,'assets',{id:'old_audio',kind:'audio',url:'/media/audio.mp3',duration:6});
  const image=await CloudDB.put(env,'assets',{id:'ref_image',kind:'image',url:'/media/ref.png'});
  const source=await read(p);
  source.settings.happywan_output_asset_id=movie.id;
  const [spoken,other]=source.scenes;
  Object.assign(spoken,{duration:8,planned_duration:3,asset_id:movie.id,video_asset_id:movie.id,video_duration:8,
    generated_video:true,reference_audio_asset_id:audio.id,active_take_id:'old_take',reference_asset_ids:[image.id],
    pipeline_audio:'native_happywan',takes:[{id:'old_take',asset_id:movie.id,duration:8}]});
  Object.assign(other,{duration:6.2,happywan_planned_duration:4,audio_duration:6,audio_asset_id:audio.id});
  source.clips=[{id:'old_cut',track:'video',duration:8,start:0,scene_id:spoken.id,asset_id:movie.id}];
  await CloudDB.put(env,'projects',source);
  const before=await read(p);
  const options={delivery_style:'punchy'};
  const copy=await fork(p,options);
  assert.notEqual(copy.id,p.id);
  assert.equal(copy.settings.delivery_style,'punchy');
  assert.equal(copy.settings.happywan_output_asset_id,undefined);
  assert.deepEqual(copy.clips,[]);
  assert.deepEqual(copy.scenes.map(s=>s.duration),[3,4]);
  assert.deepEqual(copy.scenes[0].direction,spoken.direction);
  assert.deepEqual(copy.scenes[0].reference_asset_ids,[image.id]);
  assert.equal(copy.script.body,source.script.body);
  assert.deepEqual(copy.workflow.approvals,{});
  assert.doesNotMatch(JSON.stringify(await read(copy)),/old_video|old_audio|old_take|old_cut|pipeline_audio|generated_video|media_stale/);
  assert.equal((await fork(p,options)).id,copy.id);
  await assert.rejects(fork(p,{delivery_style:'natural'}),{status:409});
  assert.deepEqual(await read(p),before);
  assert.deepEqual((await fork(p,{request_id:'ordinary'})).clips,source.clips);
  const changed=await patch(p,'natural');
  assert.equal(changed.scenes[0].media_stale,true);
  assert.equal(changed.scenes[0].video_asset_id,movie.id);
  assert.notEqual(CloudWorkflow.mediaSignature(spoken,source),CloudWorkflow.mediaSignature(changed.scenes[0],changed));
});
