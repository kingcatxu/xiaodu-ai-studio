import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudStoryCraft as craft} from '../worker/story-craft.js';
import {CloudWorkflow as workflow} from '../worker/workflow.js';
import {CloudProductionReview as review} from '../worker/production-review.js';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudJobs} from '../worker/jobs.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

function episode(){
  const cast=['owner','xiaodu'],scenes=['钱怎么少了？','您看这两张回单。','原来扣的是同一笔。','这份清单请您收好。'].map((text,i)=>({
    id:'shot'+i,title:'镜头 0'+(i+1),actor_id:cast[i%2],text,caption:text,duration:4,visible_actor_ids:cast,
    direction:{line:i+1,visible_actor_ids:cast,blocking:'owner在画面左侧，xiaodu在右侧',setting:'档口',
      action:['店主推开抽屉','小都把蓝色回单转向店主','店主对照订单号','小都合上资料袋'][i],
      interaction:'两人互看一眼'}
  }));
  const script={title:'退回的那笔钱',body:scenes.map(s=>s.actor_id+'：'+s.text).join('\n'),
    drama_plan:{parts:[{first_line:1,last_line:2},{first_line:3,last_line:4}]}};
  const settings={story_workflow_version:2,creator_mode:'simple',content_type:'business_story',director_mode:'series',
    production_brief:'内部备注 参考样本 7708194951012510377',series:{id:'loss',episode:3,threads:'私密伏笔'}};
  return {name:'内部备注 参考样本 7708194951012510377',format:'短剧',script,settings,scenes};
}

test('review follows the current board, including handoffs across parts, without updating the approved source',async()=>{
  const p=episode(),before=structuredClone(p);
  const q=(await workflow.describe(p)).quality;
  assert.equal(q.direction.shots,4);
  assert.equal(q.direction.shared,4);
  assert.equal(q.direction.verified,false);
  assert.deepEqual(q.direction.parts.map(x=>[x.number,x.first,x.last]),[[1,1,2],[2,3,4]]);
  assert.match(q.direction.parts[0].exit,/蓝色回单/);
  assert.match(q.direction.parts[1].watch,/2、3 镜/);
  assert.doesNotMatch(JSON.stringify(q.direction),/内部备注|私密伏笔|77081949/);
  assert.deepEqual(p,before);
  const first=craft.directorPlan(p);
  assert.match(first.cue(1,true),/保留动作末态/);
  assert.match(first.cue(2,true),/第3集.*第2\/2段.*蓝色回单/);
  assert.doesNotMatch(first.cue(2,true),/您看这两张回单|私密伏笔/);
  assert.doesNotMatch(first.cue(2,false),/第2\/2段|蓝色回单/);
  p.scenes.pop();
  assert.deepEqual(craft.quality(p).direction.parts.map(x=>[x.first,x.last]),[[1,3]]);
  assert.equal(craft.quality({...p,format:'口播'}).direction,undefined);
  assert.equal(craft.quality({...p,settings:{}}).direction,undefined);
});

test('live reset beats prevent leaked action or dialogue from the first ending',()=>{
  const p=episode();p.settings.series.id='fork';
  p.script.story_design={beats:[{line:3,role:'bridge',action:'从钥匙重新开始'}]};
  const reset=craft.directorPlan(p).cue(2,true);
  assert.match(reset,/回到选择前/);
  assert.doesNotMatch(reset,/同场接戏|蓝色回单|两张回单/);
  p.scenes[2].direction.story_beat=p.script.story_design.beats[0];
  p.script.story_design.beats=[];
  p.scenes[1].direction.action='听到“您看这两张回单”时，把回单压住';
  const cue=craft.directorPlan(p).cue(2,true);
  assert.match(cue,/回单压住/);
  assert.doesNotMatch(cue,/回到选择前|您看这两张/);
});

test('a deliberate close-up keeps screen direction, never inserts an offscreen actor or crosses a scene cut',()=>{
  const p=episode(),detail=p.scenes[1];
  detail.visible_actor_ids=['xiaodu'];detail.direction.camera='单人近景';
  const plan=craft.directorPlan(p);
  assert.equal(plan.summary.shared,3);
  assert.match(plan.cue(1,true),/沿原视线轴/);
  assert.doesNotMatch(plan.cue(1,true),/owner|小都把蓝色回单|店主/);
  assert.match(plan.cue(2,true),/从近景回到两人原先的位置/);
  p.scenes[2].scene_cut=true;
  assert.doesNotMatch(craft.directorPlan(p).cue(2,true),/回到两人/);
});

test('only explicit bilateral swaps signal an axis risk, not the ordering of cast IDs or an intentional move',()=>{
  const p=episode(),risk=()=>craft.quality(p).checks.find(c=>c.code==='CRAFT_AXIS_JUMP');
  p.scenes.at(-1).visible_actor_ids=['xiaodu','owner'];
  assert.equal(risk(),undefined);
  p.scenes.at(-1).direction.blocking='店主在右侧，小都在左侧';
  assert.equal(risk().scene_id,'shot3');
  p.scenes.at(-1).direction.action='小都绕到店主的左边';
  assert.equal(risk(),undefined);
  p.scenes.at(-1).direction.action='收起单据';
  p.scenes.at(-1).direction.scene_cut=true;
  assert.equal(risk(),undefined);
});

function edit(){
  const p=episode();
  p.settings.generation_scope='scenes';
  p.clips=p.scenes.map((scene,i)=>{
    const id='v'+i;
    Object.assign(scene,{generated_video:true,video_asset_id:id,asset_id:id});
    return {id:'clip'+i,track:'video',asset_id:id,scene_id:scene.id,start:i*5,duration:5,volume:1,native_audio:true};
  });
  return {p,assets:p.clips.map(c=>({id:c.asset_id,kind:'video',duration:5,has_audio:true}))};
}

test('cut points use edited timeline positions. Music cannot confirm dialogue and swaps stay reviewable',async()=>{
  const {p,assets}=edit(),clean=await review.report(p,{assets});
  assert.deepEqual(clean.direction.parts.map(x=>[x.clip_id,x.time_seconds]),[['clip0',0],['clip2',10]]);
  assert.equal(clean.direction.verified,false);
  p.clips[2].start=15;p.clips[3].start=10;p.clips[2].volume=0;
  assets.push({id:'bed',kind:'audio',duration:20});
  p.clips.push({id:'music',asset_id:'bed',track:'audio',volume:1,start:0,duration:20});
  const marked=await review.report(p,{assets});
  assert.equal(marked.ready_for_final,true);
  assert.equal(marked.findings.find(x=>x.code==='DELIVERY_SCENE_ORDER').clip_id,'clip2');
  assert.equal(marked.findings.find(x=>x.code==='DELIVERY_DIALOGUE_MUTED').time_seconds,15);
  assert.equal(marked.direction.parts[1].time_seconds,15);
  p.clips.push({id:'retake',asset_id:'bed',track:'audio',volume:1,start:15,duration:5,scene_id:'shot2'});
  assert.ok(!(await review.report(p,{assets})).findings.some(x=>x.code==='DELIVERY_DIALOGUE_MUTED'));
});

test('a single generated film is not credited with precise internal cuts or misreported as missing every other scene',async()=>{
  const {p,assets}=edit();
  p.settings.happywan_output_asset_id='v0';delete p.settings.generation_scope;
  for(const scene of p.scenes){scene.asset_id='v0';delete scene.video_asset_id;}
  p.clips=p.clips.slice(0,1);
  const report=await review.report(p,{assets});
  assert.ok(!report.findings.some(x=>x.code==='DELIVERY_SCENE_OMITTED'));
  assert.equal(report.direction.parts[1].time_seconds,undefined);
});

test('the real shot submission path binds client and consultant to image numbers with a clean title and one audio track',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'film-direction-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  t.mock.method(globalThis,'fetch',async()=>{throw Error('No network in test');});
  const shots=[],audio=[];
  t.mock.method(CloudProviders,'speech',async(config,{actor,text})=>{
    audio.push(text);return {bytes:new Uint8Array([1,2,3]),mime:'audio/mpeg',duration:4,voice_id:actor.voice.voiceId,model:config.model};
  });
  t.mock.method(CloudProviders,'submitHappyWan',async(config,input)=>{
    shots.push(input);return {id:'fixture-shot',status:'pending',model:config.model};
  });
  const call=async(path,data,method='POST')=>{
    const res=await CloudAPI.handle(new Request('https://studio.example/api/'+path,{
      method,headers:{'content-type':'application/json'},body:JSON.stringify(data)
    }),env,{});
    const json=await res.json();assert.ok(res.ok,json.detail);return json;
  };
  await CloudDB.ensureSeed(env);
  await call('settings',{
    happywan:{base_url:'https://test-workspace.cn-beijing.maas.aliyuncs.com',api_key:'fixture',model:'happywan-prime'},
    tts:{model:'doubao-seed-tts-3.0',api_key:'fixture'}
  },'PATCH');
  for(const id of ['owner','xiaodu']){
    const actor=await CloudDB.get(env,'actors',id),portrait=await CloudDB.get(env,'assets',actor.portrait_asset_id);
    const key='uploads/film-fixture/'+id+'.png';
    await env.BUCKET.put(key,new Uint8Array([137,80,78,71]));
    await CloudDB.put(env,'assets',{...portrait,url:'/media/'+key,mime:'image/png'});
  }
  const draft=episode();
  delete draft.settings.series;
  // One shot lists the listener first. It should still bind the two actors
  // to the original board order and keep their lines and identities separate.
  draft.scenes[2].visible_actor_ids=['xiaodu','owner'];
  draft.scenes[2].direction.visible_actor_ids=['xiaodu','owner'];
  let p=await call('projects',draft);
  p.settings.series=episode().settings.series;
  CloudJobs.buildTimeline(p,{assets:await CloudDB.list(env,'assets')});
  p=await CloudDB.put(env,'projects',p);
  await call('projects/'+p.id+'/simple-prepare',{expected_revision:p.revision,accept_script:true,delegate_visuals:true});
  let job=await call('jobs',{project_id:p.id,kind:'video',expected_revision:p.revision,options:{scene_ids:['shot2']}});
  for(let n=0;n<6&&!shots.length&&['queued','running'].includes(job.status);n++)job=await call('jobs/'+job.id+'/advance');
  assert.equal(shots.length,1,job.error);
  assert.deepEqual(audio,[p.scenes[2].text]);
  const {prompt,media}=shots[0];
  assert.equal(media.filter(m=>m.type==='reference_audio').length,1);
  assert.match(prompt,/退回的那笔钱/);
  assert.match(prompt,/第3集.*第2\/2段/);
  assert.match(prompt,/@图2中的小都是受托的外部顾问，@图1中的店主是来办事的客户/);
  assert.match(prompt,/小都把蓝色回单转向店主/);
  assert.doesNotMatch(prompt,/owner|xiaodu|内部备注|参考样本|私密伏笔|您看这两张回单/);
});
