import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudDrama} from '../worker/drama.js';
import {CloudWorkflow} from '../worker/workflow.js';
import {CloudDuo} from '../worker/duo.js';
import {harness} from './creative-ui-harness.mjs';
const get=f=>new URL(f,import.meta.url);
const rows=[
 [
  "老板",
  4.6,
  "小都，上周咱女装直播卖了八十万！今晚再投十二万！",
  "左手捧酒，右手撕起瓶口的金箔，冲小都一挑眉。重音落在“再”。"
 ],
 [
  "小都",
  3.5,
  "上回那场的账对完了。酒先别开。",
  "她把结算表推到瓶子旁。老板看她一眼，手还在撕。"
 ],
 [
  "老板",
  2.6,
  "怎么，赚的还不够买瓶酒啊？",
  "他故意把酒标转向她，等她笑。她没笑。"
 ],
 [
  "小都",
  3.8,
  "退了四十万。没退的衣服，进价三十万。",
  "顺着同一张表，手指从退款一行移到留货成本。老板的手停住。"
 ],
 [
  "老板",
  2,
  "那我还赚十万呢！",
  "他算得快，松口气，用拇指往上顶了一下瓶塞。"
 ],
 [
  "小都",
  2.9,
  "上回投流那十二万，谁出的？",
  "手指落到推广费，她抬眼，声音放轻。别切走，等他自己算。"
 ],
 [
  "老板",
  4,
  "我出……我还倒贴两万？今晚先别投了！",
  "他僵了半拍，低头把金箔往回按。说到“别投了”时嗓门小了一半。"
 ],
 [
  "小都",
  4.1,
  "我按款查了，这条裙子卖得最多，退得也最多。",
  "她翻到款式明细，指向背景里挂在最前的那件样衣。老板把酒往她那边推。"
 ],
 [
  "老板",
  3.1,
  "那我这瓶……就撕了个角，能退吗？",
  "他把瓶口凑近，郑重其事地请她看。小都抿住笑，停半拍，收。"
 ]
];
const scriptText = rows.map(r=>r[0]+'：'+r[2]).join('\n');
const actors = ['owner','xiaodu'];
const title='这酒能退吗？';
test('小都 8.3.0 试镜 · 本机假配音、假视频，不请求外部模型',async t=>{
  const env=await createLocalEnv({memory:true});
  t.after(()=>env.DB.close());
  const url='https://dashscope-a717.oss-accelerate.aliyuncs.com/drama.mp4';
  const bytes=await readFile(get('./fixtures/native-audio.mp4'));
  const speech=[],shots=[];
  t.mock.method(globalThis,'fetch',async target=>{
    assert.equal(String(target),url);
    return new Response(bytes,{headers:{'content-type':'video/mp4','content-length':String(bytes.length)}});
  });
  t.mock.method(CloudProviders,'speech',async(config,{actor,text})=>{
    const row=rows.find(r=>r[2]===text);
    assert.equal(row[2],text);
    assert.equal(actor.id,actors[rows.indexOf(row)%2]);
    speech.push(actor.id);
    return {bytes:new Uint8Array([1,2,3]),mime:'audio/mpeg',duration:row[1],voice_id:actor.voice.voiceId,model:config.model};
  });
  t.mock.method(CloudProviders,'submitHappyWan',async(config,input)=>{
    shots.push(input);
    return {id:'dry_'+shots.length,status:'pending',model:config.model};
  });
  t.mock.method(CloudProviders,'pollHappyWan',async(config,id)=>({id,status:'succeeded',url,model:config.model}));
  const call=async(path,data,method='POST')=>{
    const res=await CloudAPI.handle(new Request('https://studio.example/api/'+path,{
      method,headers:{'content-type':'application/json'},body:JSON.stringify(data)
    }),env,{});
    const value=await res.json();
    assert(res.ok,JSON.stringify(value).slice(0,288));
    return value;
  };
  await CloudDB.ensureSeed(env);
  await call('settings',{
    happywan:{base_url:'https://test-workspace.cn-beijing.maas.aliyuncs.com',api_key:'fixture',model:'happywan-prime'},
    tts:{model:'doubao-seed-tts-3.0',api_key:'fixture'}
  },'PATCH');
  for(const id of actors){
    const actor=await CloudDB.get(env,'actors',id);
    const portrait=await CloudDB.get(env,'assets',actor.portrait_asset_id);
    const key='uploads/test/'+id+'.jpg';
    await env.BUCKET.put(key,await readFile(get('../assets/seed/actors/noir-v8/'+id+'.jpg')));
    await CloudDB.put(env,'assets',{...portrait,url:'/media/'+key,mime:'image/jpeg'});
  }
  const frameKey='uploads/test/duo.png',frame=await readFile(get('../assets/seed/actors/xiaodu-cinema-v6.png'));
  await env.BUCKET.put(frameKey,frame);
  await CloudDB.put(env,'assets',{id:'studio_duo',kind:'image',name:'双人试镜',url:'/media/'+frameKey,mime:'image/png',size:frame.length,width:frame.readUInt32BE(16),height:frame.readUInt32BE(20)});
  const scenes=rows.map(([role,duration,text,interaction],i)=>({
    reference_asset_ids:['studio_duo'],
    id:'shot_'+i,title:'庆功酒 '+(i+1),actor_id:actors[i%2],visible_actor_ids:actors,
    text,duration,prompt:'女装直播间旁的办公室，老板与小都坐在同一张桌前。'+interaction,
    direction:{line:i+1,setting:'女装直播间旁的办公室',visible_actor_ids:actors,blocking:'老板在左手持庆功酒，小都在右手指结算表',interaction}
  }));
  const script={title,body:scriptText,drama_plan:CloudDrama.plan(scenes.map(s=>({text:s.text,speaker:s.actor_id})))};
  let p=await call('projects',{name:title,width:1920,height:1080,format:'短剧',settings:{creator_mode:'simple',comedy_mode:'duo',aspect_ratio:'16:9'},script,scenes});
  assert(CloudWorkflow.enabled(p));
  assert(p.width>p.height);
  CloudJobs.buildTimeline(p,{assets:await CloudDB.list(env,'assets')});
  p=await CloudDB.put(env,'projects',p);
  await call('projects/'+p.id+'/simple-prepare',{expected_revision:p.revision,accept_script:true,delegate_visuals:true});
  let j=await call('jobs',{project_id:p.id,kind:'video',expected_revision:p.revision,request_id:'dry-rehearsal-jiu',options:{generation_scope:'whole'}});
  for(let k=0;k<45&&['queued','running'].includes(j.status);k++) j=await call('jobs/'+j.id+'/advance');
  assert.equal(j.status,'completed',j.error);
  const out=await CloudDB.get(env,'projects',p.id);
  const result={testMode:'离线模拟，假配音、假视频，未调用模型，不检验真实口型与连贯性',title,version:'8.3.0',inputScope:'whole',actualScope:out.settings.generation_scope,
    requestedShots:shots.length,voiceClips:speech.length,plannedTime:rows.reduce((n,r)=>n+r[1],0).toFixed(1),editClips:out.clips.filter(c=>c.track==='video').length,
    shots:shots.map((s,i)=>({index:i+1,seconds:s.duration,ratio:s.ratio,images:s.media.filter(m=>m.type==='reference_image').length,tracks:s.media.filter(m=>m.type==='reference_audio').length,sameFrame:s.prompt.includes('同一镜头的同一空间'),correctSpeech:rows.filter(r=>s.prompt.includes(r[2])).length===s.media.filter(m=>m.type==='reference_audio').length,conflictingVertical:s.prompt.includes('竖屏')}))};
  assert.equal(result.actualScope,'scenes');
  assert.equal(result.requestedShots,2);
  assert.equal(result.editClips,rows.length);
  assert.equal(result.voiceClips,rows.length);
  assert(result.shots.every(s=>s.images===3&&s.tracks>=4&&s.ratio==='16:9'&&s.sameFrame&&s.correctSpeech&&!s.conflictingVertical));
  const clips=out.clips.filter(c=>c.track==='video');
  assert.equal(new Set(clips.map(c=>c.asset_id)).size,2);
  assert.deepEqual(result.shots.map(s=>s.tracks),[5,4]);
  for(const id of new Set(clips.map(c=>c.asset_id))){
    let end=0;
    for(const clip of clips.filter(c=>c.asset_id===id)){
      assert(Math.abs(clip.trim_start-end)<.001);
      end=clip.trim_start+clip.duration;
    }
    assert(Math.abs(end-1)<.001);
  }
  assert(shots.every(s=>s.media[2].url.endsWith(frame.toString('base64'))&&s.prompt.includes('@图3是第')));
  // Partial retake only touches the chosen line. Restoring it rejoins the
  // original source using the saved local trim, never the entire recording.
  const chosen=out.scenes[2],before=clips[2];
  let repeat=await call('jobs',{project_id:p.id,kind:'video',expected_revision:out.revision,request_id:'retake-one-line-now',options:{scene_ids:[chosen.id]}});
  for(let k=0;k<15&&['queued','running'].includes(repeat.status);k++)repeat=await call('jobs/'+repeat.id+'/advance');
  assert.equal(repeat.status,'completed',repeat.error);assert.equal(shots.length,3);
  assert.equal(shots[2].media.filter(m=>m.type==='reference_audio').length,1);
  const revised=await CloudDB.get(env,'projects',p.id);
  assert.notEqual(revised.scenes[2].asset_id,chosen.asset_id);
  assert.equal(revised.scenes[3].asset_id,out.scenes[3].asset_id);
  await call('projects/'+p.id+'/takes',{expected_revision:revised.revision,scene_id:chosen.id,take_id:chosen.active_take_id});
  const after=await CloudDB.get(env,'projects',p.id);
  const restored=after.clips.find(c=>c.track==='video'&&c.scene_id===chosen.id);
  assert.equal(restored.trim_start,before.trim_start);assert.equal(restored.duration,before.duration);
  assert.equal(after.scenes[2].media_stale,false);
});
const sample=()=>({title,summary:'直播间里的爆款，真的赚到了钱吗？',setting:'直播间隔壁',prop:'金箔',premise:'老板问能不能加投',evidence:'对同一批订单查退款和投流费',turn:6,decision:7,
  audit:[{terms:[80,-40,-30,-12],result:-2}],
  turns:rows.map(([name,sec,say,action],i)=>({actor:actors[i%2],say,action:i===8?'把金箔按回去':action,reaction:'另一人挑眉看过去'}))});
test('comedy has an independent writing and inspiration entry',async()=>{
 const h=harness();h.run("state.view='home';state.homeIdeaKind='';state.homeDirectorMode='single';state.homeReferences=[];state.capabilities.llm={configured:true}");
 await h.run("handleSimpleAction('practical-switch',{dataset:{id:'duo'}})");
 const p=h.plain("homeProjectData('营业款对账','demo')");
 assert.equal(p.width,1920);assert.equal(p.height,1080);assert.equal(p.settings.comedy_mode,'duo');assert.equal(p.format,'短剧');
 assert.equal(h.plain("homeProjectData('竖屏','demo').width"),1080);
 assert.match(h.run('studioOverview()'),/直播庆功酒/);
 assert.match(h.run('homeSubmitMarkup()'),/写反转喜剧/);
 await h.run("handleSimpleAction('practical-switch',{dataset:{id:'guide'}})");
 assert.equal(h.plain("homeProjectData('账','demo').settings.practical_mode"),'guide');
});
test('demand a clear turn, callback, arithmetic and a decision',()=>{
 const raw=sample();
 assert.equal(CloudDuo.prepare(raw,30).scene_directions.length,9);
 for(const bad of [{turn:7},{decision:5},{prop:'假道具'},{audit:[{terms:[80,-40,-30,-12],result:2}]}])assert.throws(()=>CloudDuo.prepare({...raw,...bad},30));
});
test('real API keeps comedy through a bounded text repair and an approved board',async t=>{
 const env=await createLocalEnv({memory:true});t.after(()=>env.DB.close());await CloudDB.ensureSeed(env);
 async function call(path,data,method='POST'){
   const r=await CloudAPI.handle(new Request('https://studio.example/api/'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{});
   const result=await r.json();assert.ok(r.ok,result.detail||r.status);return result;
 }
 await call('settings',{llm:{api_key:'test-only',model:'local-test'}},'PATCH');
 let calls=0;
 t.mock.method(CloudProviders,'chatJSON',async(_config,system,payload)=>{
   assert.equal(payload.task,'duo_comedy');calls++;
   if(calls===2)assert.match(payload.repair,/算式/);
   return {model:'local-test',usage:{total_tokens:2},data:calls===1?{...sample(),audit:[{terms:[1,1],result:3}]}:sample()};
 });
 const p=await call('projects',{name:title,format:'短剧',settings:{creator_mode:'simple',comedy_mode:'duo',planned_duration:30}});
 let j=await call('jobs',{project_id:p.id,expected_revision:p.revision,kind:'script',options:{mode:'ai',user_message:'女装直播开庆功酒'}});
 for(let k=0;k<9&&['queued','running'].includes(j.status);k++)j=await call('jobs/'+j.id+'/advance');
 assert.equal(j.status,'completed',j.error);assert.equal(calls,2);
 const saved=await CloudDB.get(env,'projects',p.id);
 assert.equal(saved.scenes.length,9);assert.equal(saved.script.generation.usage.total_tokens,4);
 assert.equal(saved.script.drama_plan.parts.length,2);
 assert.ok(saved.scenes.every(s=>s.visible_actor_ids.join(',')==='owner,xiaodu'));
 await call('projects/'+p.id+'/simple-prepare',{expected_revision:saved.revision,accept_script:true,delegate_visuals:true});
});
for(const mode of ['accepted','altered','timeout'])test('second reading '+mode+' retains source numbers and saves a usable script',async t=>{
 const env=await createLocalEnv({memory:true});t.after(()=>env.DB.close());await CloudDB.ensureSeed(env);
 async function call(path,data,method='POST'){
   const response=await CloudAPI.handle(new Request('https://studio.example/api/'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{});
   const result=await response.json();assert.ok(response.ok,result.detail);return result;
 }
 await call('settings',{llm:{api_key:'test-only',model:'local-test'}},'PATCH');
 let n=0;
 t.mock.method(CloudProviders,'chatJSON',async(_config,system,payload)=>{
   const data=sample();n++;
   if(n>1){
     assert.equal(payload.task,'duo_polish');
     if(mode==='timeout')throw new Error('reading timed out');
     if(mode==='altered')data.turns[0].say='小都，上周咱女装直播卖了七百万！今晚再投十二万！';
     data.title='酒瓶上的小秘密';
   }
   return {model:'local-test',usage:{total_tokens:2},data};
 });
 const p=await call('projects',{name:title,format:'短剧',settings:{comedy_mode:'duo',planned_duration:30}});
 let job=await call('jobs',{project_id:p.id,expected_revision:p.revision,kind:'script',options:{mode:'ai',user_message:'女装直播开庆功酒',adaptive_polish:true}});
 for(let k=0;k<10&&['queued','running'].includes(job.status);k++)job=await call('jobs/'+job.id+'/advance');
 assert.equal(job.status,'completed',job.error);assert.equal(n,2);
 const saved=await CloudDB.get(env,'projects',p.id);
 assert.equal(saved.script.duo.polish,mode==='accepted'?'accepted':'kept');
 assert.equal(saved.script.title,mode==='accepted'?'酒瓶上的小秘密':title);
 assert.match(saved.script.body,/八十万/);
});
test('no recording crosses a cut, a nonselected line, or real audio limit',()=>{
 const scenes=rows.map((r,i)=>({id:'s'+i,actor_id:actors[i%2],duration:13}));
 scenes[2].scene_cut=true;
 const ids=scenes.map(s=>s.id).filter(id=>id!=='s5');
 const groups=CloudDuo.groups(scenes,ids,6);
 assert.deepEqual(groups.flat(),ids);assert.ok(groups.every(g=>g.length<=3));
 assert.ok(groups.find(g=>g.includes('s2'))[0]==='s2');
 assert.ok(!groups.some(g=>g.includes('s4')&&g.includes('s6')));
});
