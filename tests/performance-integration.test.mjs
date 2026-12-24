import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudWorkflow} from '../worker/workflow.js';
import {CloudPerformance} from '../worker/performance.js';
import {CloudNoirCast} from '../worker/noir-cast.js';

const cast=['owner','xiaodu'];
const lines=[
  ['owner','整整八十六份，牛肉怎么只剩这么点了？','惊讶',4,'想找出少掉的牛肉','老板翻开空盒，愣了半拍','小都低头看核销单'],
  ['xiaodu','先看这行小字，加量三成的钱，算进去了吗？','疑惑',2,'让老板自己看清加量规则','小都指尖停在加量二字上','老板凑近小票，抿住嘴'],
  ['owner','我算的是老价格。明天的活动，我得先改。','坚定',3,'赶在开门前止损','老板收起笑，按住核销单','小都松开手，等他改价']
];
function screenplay(){
  return {title:'空了的牛肉盒',hook:'',cta:'',source_ids:[],
    body:lines.map(([id,line])=>id+'：'+line).join('\n'),
    casting:cast.map(actor_id=>({actor_id,reason:'一起看小票'})),
    scene_directions:lines.map(([actor_id,,emotion,intensity,motivation,action,interaction],i)=>({
      line:i+1,actor_id,emotion,intensity,motivation,action,interaction,
      setting:'柜台',camera:'双人中景',visible_actor_ids:cast,scene_cut:false
    })),
    story_design:{hook:'卖了八十六份却没赚到钱',payoff:'重算加量的钱'}
  };
}

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'actor-direction-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('Unexpected network request'));
  await CloudDB.ensureSeed(env);
  const call=async(path,data,method='POST')=>(await CloudAPI.handle(new Request('https://studio.example/api/'+path,{
    method,headers:{'content-type':'application/json'},body:JSON.stringify(data)
  }),env,{})).json();
  await call('settings',{
    llm:{api_key:'fixture',model:'mock-drama'},
    tts:{api_key:'fixture',model:'doubao-seed-tts-3.0'},
    happywan:{api_key:'fixture',base_url:'https://test-workspace.cn-beijing.maas.aliyuncs.com',model:'happywan-prime'}
  },'PATCH');
  const requests=[];
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push({system,payload});
    return {data:screenplay(),model:config.model,request_id:'mock-script'};
  });
  const initial=await call('projects',{name:'小餐馆',format:'短剧',settings:{
    creator_mode:'simple',content_type:'business_story',production_brief:'两人同框，拍一场小餐馆的经营短剧'
  }});
  const drive=async(job,stop=()=>false)=>{
    for(let i=0;i<10&&['running','queued'].includes(job.status)&&!stop();i++)job=await call('jobs/'+job.id+'/advance');
    return job;
  };
  const job=await drive(await call('jobs',{kind:'script',project_id:initial.id,expected_revision:initial.revision,
    options:{mode:'ai',format:'短剧',content_type:'business_story',casting_mode:'auto',duration:30}}));
  assert.equal(job.status,'completed',job.error);
  assert.equal(requests.length,1);
  const project=await CloudDB.get(env,'projects',initial.id),actors=await CloudDB.list(env,'actors');
  return {env,project,actors,call,drive,...requests[0]};
}

test('the screenplay request, saved direction and transient preview agree on acting beats',async t=>{
  const {project,actors,system,payload}=await fixture(t);
  assert.match(system,/角色目标/);
  assert.match(system,/无声反应/);
  assert.deepEqual(payload.actors.find(a=>a.id==='owner').acting,CloudNoirCast.profile('owner'));
  // The writer now delivers playable action cues. Camera, expression and
  // intensity are requested by the director only after the dialogue is locked.
  assert.equal(payload.writing_stage,'writer_draft');
  assert.equal(payload.output_schema.properties.scene_directions,undefined);
  assert.deepEqual(payload.output_schema.properties.gestures.items.required,['line','action']);
  assert.deepEqual(project.scenes.map(s=>[s.actor_id,s.text]),lines.map(line=>line.slice(0,2)));
  const before=structuredClone(project),preview=CloudJobs.withPerformance(project,actors);
  assert.deepEqual(project,before);
  assert.equal(preview.revision,project.revision);
  assert.equal(preview.workflow.performance_plan.length,lines.length);
  for(const [i,scene] of project.scenes.entries()){
    const entry=preview.workflow.performance_plan[i];
    assert.equal(entry.scene_id,scene.id);
    for(const source of [entry,scene.direction,project.script.scene_directions[i]]){
      assert.deepEqual([source.emotion,source.intensity,source.motivation],lines[i].slice(2,5));
    }
    assert.ok(entry.action&&entry.reaction&&entry.tone);
    assert.equal(entry.prompt,undefined);
    assert.equal(CloudWorkflow.mediaSignature(scene,project),CloudWorkflow.mediaSignature(preview.scenes[i],preview));
  }
});

test('directing one shot in chat preserves dialogue and validates the new fields atomically',async t=>{
  const {project,actors}=await fixture(t);
  const scene=project.scenes[1],context={actors,assets:[],versions:[]};
  scene.prompt='拍摄时保留柜台前玻璃中的暖灯倒影。';
  const options={user_message:'只改小都的演法。让她停一下，再坚定地指出问题。',target:{type:'scene',id:scene.id}};
  const request=CloudCreative.request(project,options,context);
  assert.equal(request.current_work.scenes[1].direction.emotion,'疑惑');
  const edit=values=>CloudCreative.apply(project,{intent:'edit',body:'调整这一句。',operations:[
    {type:'scene',id:scene.id,values}
  ],next_action:null},options,context);
  const {project_patch:patch,next_action}=edit({emotion:'坚定',intensity:3,motivation:'让他先停掉错误的活动'});
  assert.equal(next_action,null);
  assert.equal(patch.script.body,project.script.body);
  assert.equal(patch.script.scene_directions[1].emotion,'坚定');
  assert.equal(patch.scenes[1].direction.intensity,3);
  assert.equal(patch.scenes[1].prompt,scene.prompt);
  assert.deepEqual(patch.scenes[0],project.scenes[0]);
  assert.notEqual(CloudWorkflow.mediaSignature(scene,project),CloudWorkflow.mediaSignature(patch.scenes[1],project));
  for(const invalid of [{emotion:'无效'},{intensity:0},{intensity:2.5},{intensity:6},{motivation:'长'.repeat(101)}]){
    assert.throws(()=>edit(invalid),e=>e.status===502);
  }
  assert.equal(scene.direction.emotion,'疑惑');
});

for(const version of ['xiaodu_noir_v8','xiaodu_cinema_v6','xiaodu_comic_v5','uploaded_portrait']){
  test('single-shot HappyWan uses the complete scene history and frozen cast — '+version,async t=>{
    const {env,project,actors,call,drive}=await fixture(t);
    const portraits=project.settings.actor_visual_snapshots;
    for(const actorId of cast){
      const snapshot=portraits[actorId];
      if(version!=='uploaded_portrait'){
        snapshot.visual_version_id=actorId==='xiaodu'?version:version==='xiaodu_noir_v8'?'owner_noir_v8':'owner_urban_v3';
        snapshot.portrait_asset_id='portrait_'+snapshot.visual_version_id;
      }
      const asset=await CloudDB.get(env,'assets',snapshot.portrait_asset_id);
      // Replacing the image alone can leave the previous version ID on an actor.
      if(version==='uploaded_portrait'&&actorId==='xiaodu')snapshot.portrait_asset_id='uploaded_portrait';
      const key='uploads/acting/'+actorId+'.png';
      await env.BUCKET.put(key,new Uint8Array([137,80,78,71]));
      await CloudDB.put(env,'assets',{...asset,id:snapshot.portrait_asset_id,url:'/media/'+key,mime:'image/png'});
      snapshot.look=actorId==='xiaodu'?'本片小都的固定造型':'本片店主的固定造型';
    }
    // An old script can have no explicit directions for the selected shot.
    const target=project.scenes[2];
    if(version!=='xiaodu_cinema_v6'){
      for(const key of ['emotion','intensity','motivation'])delete target.direction[key];
    }
    await CloudDB.put(env,'projects',project);
    await call('projects/'+project.id+'/simple-prepare',{expected_revision:project.revision,accept_script:true,delegate_visuals:true});
    const calls=[],speech=[];
    t.mock.method(CloudProviders,'speech',async(config,{actor,text})=>{
      speech.push(text);
      return {bytes:new Uint8Array([1,2,3]),mime:'audio/mpeg',duration:4,voice_id:actor.voice.voiceId,model:config.model};
    });
    t.mock.method(CloudProviders,'submitHappyWan',async(config,input)=>{
      calls.push(input);
      return {id:'mock-video',status:'pending',model:config.model};
    });
    const job=await drive(await call('jobs',{project_id:project.id,kind:'video',expected_revision:project.revision,
      options:{generation_scope:'scenes',scene_ids:[target.id]}}),()=>calls.length>0);
    assert.equal(calls.length,1,job.error);
    assert.deepEqual(speech,[target.text]);
    const {prompt}=calls[0],plan=CloudPerformance.plan(project.scenes,actors,project.settings,project);
    assert.ok(prompt.includes(plan[2].prompt));
    assert.ok(prompt.includes(plan[2].tone));
    assert.ok(prompt.includes('台词「'+target.text+'」'));
    assert.ok(!prompt.includes(lines[0][1]));
    assert.match(prompt,/不抢口型/);
    assert.match(prompt,/本片小都的固定造型/);
    assert.ok(prompt.length<5000);
    assert.equal(prompt.includes('统一电影级 3D 动画质感'),version==='xiaodu_cinema_v6'||version==='xiaodu_noir_v8');
  });
}

function fakeAudio(t){
  const requests=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    const data=btoa('ID3mock'),body=JSON.parse(init.body);
    requests.push({url,body});
    if(url==='https://openspeech.bytedance.com/api/v3/tts/unidirectional'){
      const chunk={code:0,data,sentence:{words:[{word:'模拟',startTime:0,endTime:3}]}};
      return new Response(JSON.stringify(chunk)+'\n'+JSON.stringify({code:20000000,data:null})+'\n');
    }
    assert.ok(url.startsWith('https://voice.cn-beijing.volces.com/api/v3/text-to-speech/'));
    return new Response(JSON.stringify({event:'audio',audio:data})+'\n'+JSON.stringify({
      event:'final',reason:'TTS_STREAM_FINAL_REASON_CLOSED',duration:3
    })+'\n');
  });
  return requests;
}

for(const legacy of [true,false])for(const v2 of [true,false]){
  test((legacy?'legacy':'paced')+' TTS '+(v2?'2.0':'3.0')+' profiles match the wire and only changed delivery costs a new take',async t=>{
    const {env,project,actors,call,drive}=await fixture(t),requests=fakeAudio(t);
    assert.equal(project.settings.delivery_style,'lively');
    if(legacy){
      delete project.settings.delivery_style;
      await CloudDB.put(env,'projects',project);
    }
    const actor=actors.find(item=>item.id==='xiaodu'),target=project.scenes[1];
    if(v2){
      Object.assign(actor.voice,{voiceId:'zh_female_vv_uranus_bigtts',model:'doubao-seed-tts-2.0'});
      await CloudDB.put(env,'actors',actor);
    }
    const read=()=>CloudDB.get(env,'projects',project.id);
    async function take(){
      const {revision}=await read();
      await call('projects/'+project.id+'/simple-prepare',{expected_revision:revision,accept_script:true,delegate_visuals:true});
      const created=await call('jobs',{project_id:project.id,kind:'voice',expected_revision:revision,options:{scene_id:target.id}});
      const job=await drive(created);
      assert.equal(job.status,'completed',job.error);
      return CloudDB.get(env,'jobs',job.id);
    }
    const plan=CloudPerformance.plan(project.scenes,actors,project.settings)[1];
    const first=await take();
    assert.equal(requests.length,1);
    const saved=await CloudDB.get(env,'assets',first._media.voice[target.id].asset_id);
    const profile=saved.voice_profile,body=requests[0].body;
    assert.equal(profile.voice_id,actor.voice.voiceId);
    assert.equal(profile.voice_settings.pitch,actor.voice.pitch);
    assert.equal(profile.voice_settings.volume,actor.voice.volume);
    assert.equal(profile.voice_settings.speed,Math.round(actor.voice.speed*plan.tts.speed*100)/100);
    assert.equal(profile.silence_duration,plan.tts.pause_ms);
    if(v2){
      const req=body.req_params;
      assert.equal(req.text,target.text);
      assert.deepEqual(req.audio_params,profile.audio_params);
      assert.deepEqual(JSON.parse(req.additions),profile.additions);
      assert.deepEqual(profile.additions.context_texts,[plan.tone]);
      assert.deepEqual(profile.additions.pronunciation_dict.tone,['小都/(xiao3)(du1)','子都/(zi3)(du1)']);
    }else{
      assert.equal(body.text,target.text);
      assert.deepEqual(body.voice_settings,profile.voice_settings);
      assert.equal(body.silence_duration,profile.silence_duration);
      assert.ok(!JSON.stringify(body).includes('context_texts'));
    }
    const replay=await take();
    assert.equal(requests.length,1);
    assert.equal(replay._media.voice[target.id].reused,true);
    if(!legacy){
      assert.equal(saved.delivery_style,'lively');
      assert.equal(saved.delivery_version,2);
      assert.ok(plan.tts.speed>1);
      const faster=await read();
      faster.settings.delivery_style='punchy';
      await CloudDB.put(env,'projects',faster);
      const retake=await take();
      assert.equal(requests.length,2);
      const updated=await CloudDB.get(env,'assets',retake._media.voice[target.id].asset_id);
      assert.equal(updated.delivery_style,'punchy');
      assert.ok(updated.voice_profile.voice_settings.speed>profile.voice_settings.speed);
      assert.equal(updated.voice_profile.voice_settings.pitch,profile.voice_settings.pitch);
      assert.equal(updated.voice_profile.voice_settings.volume,profile.voice_settings.volume);
      assert.notEqual(updated.voice_fingerprint,saved.voice_fingerprint);
    }
    const edited=await read();
    Object.assign(edited.scenes[1].direction,{emotion:'悲伤',intensity:5});
    await CloudDB.put(env,'projects',edited);
    const changed=await take();
    assert.equal(requests.length,legacy?2:3);
    assert.notEqual(changed._media.voice[target.id].voice_fingerprint,saved.voice_fingerprint);
    const manual=await read();
    manual.settings.actor_voice_overrides={xiaodu:{speed:1.17}};
    await CloudDB.put(env,'projects',manual);
    const fixed=await take();
    const fixedTrack=await CloudDB.get(env,'assets',fixed._media.voice[target.id].asset_id);
    assert.equal(fixedTrack.voice_profile.voice_settings.speed,1.17);
    if(legacy){
      assert.equal(fixedTrack.voice_profile.silence_duration,undefined);
      assert.equal(fixedTrack.voice_profile.additions?.context_texts,undefined);
    }else{
      const preview=CloudJobs.withPerformance(manual,actors).workflow.performance_plan[1];
      assert.equal(preview.delivery.fixed_speed,true);
      assert.equal(preview.tts.speed,1);
      assert.equal(fixedTrack.voice_profile.silence_duration,preview.tts.pause_ms);
      assert.equal(fixedTrack.voice_profile.voice_settings.pitch,profile.voice_settings.pitch);
      const wire=requests.at(-1).body;
      if(v2){
        const additions=JSON.parse(wire.req_params.additions);
        assert.equal(wire.req_params.audio_params.speech_rate,17);
        assert.deepEqual(additions.context_texts,[preview.tone]);
        assert.equal(additions.silence_duration,preview.tts.pause_ms);
      }else{
        assert.equal(wire.voice_settings.speed,1.17);
        assert.equal(wire.silence_duration,preview.tts.pause_ms);
        assert.ok(!JSON.stringify(wire).includes('context_texts'));
      }
    }
  });
}

test('a custom 2.0 speaker never receives a system-voice-only context parameter',()=>{
  const config={model:'doubao-seed-tts-2.0',base_url:'https://voice.cn-beijing.volces.com'};
  const actor={voice:{voiceId:'S_customSpeaker'}};
  const profile=CloudProviders.speechProfile(config,actor,{}, {tone:'语气坚定'});
  assert.equal(profile.additions.context_texts,undefined);
});

test('resuming a pre-upgrade video retains its paid audio and adds visual direction only',async t=>{
  const {env,project,call,drive}=await fixture(t),requests=fakeAudio(t),videos=[];
  const target=project.scenes[1];
  for(const id of cast){
    const portrait=await CloudDB.get(env,'assets',project.settings.actor_visual_snapshots[id].portrait_asset_id);
    const key='uploads/acting/retry-'+id+'.png';
    await env.BUCKET.put(key,new Uint8Array([137,80,78,71]));
    await CloudDB.put(env,'assets',{...portrait,url:'/media/'+key,mime:'image/png'});
  }
  t.mock.method(CloudProviders,'submitHappyWan',async(config,input)=>{
    videos.push(input);
    return {id:'resumed-shot',status:'pending',model:config.model};
  });
  await call('projects/'+project.id+'/simple-prepare',{expected_revision:project.revision,accept_script:true,delegate_visuals:true});
  const created=await call('jobs',{project_id:project.id,kind:'video',expected_revision:project.revision,
    options:{generation_scope:'scenes',scene_ids:[target.id]}});
  const old=await CloudDB.get(env,'jobs',created.id);
  delete old._performances;
  await CloudDB.put(env,'jobs',old);
  const path='jobs/'+old.id;
  await call(path+'/advance');
  const checkpoint=await CloudDB.get(env,'jobs',old.id);
  assert.ok(checkpoint._media.voice[target.id].completed);
  assert.equal(requests.length,1);
  assert.equal(videos.length,0);
  await call(path+'/cancel',{});
  const resumed=await drive(await call(path+'/retry',{}),()=>videos.length>0);
  assert.equal(videos.length,1,resumed.error);
  assert.match(videos[0].prompt,/表演指导/);
  assert.equal(requests.length,1);
  const after=await CloudDB.get(env,'jobs',old.id);
  assert.equal(after._media.voice[target.id].asset_id,checkpoint._media.voice[target.id].asset_id);
});
