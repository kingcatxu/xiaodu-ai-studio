import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {CloudStoryCraft} from '../worker/story-craft.js';
import {CloudBranding} from '../worker/branding.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudWorkflow} from '../worker/workflow.js';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const modern=(format='情景剧',extra={})=>({id:'story',format,settings:{story_workflow_version:2,video_engine:'happywan',happywan_mode:'audio_track',...extra}});
async function fixture(t){const directory=await mkdtemp(join(tmpdir(),'xiaodu-craft-')),env=await createLocalEnv({directory,memory:true});t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);return env;}
async function call(env,path,data={},method='POST'){return(await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(data)})}),env,{})).json();}
function stub(t,methods){for(const[name,method]of Object.entries(methods)){const previous=CloudProviders[name];CloudProviders[name]=method;t.after(()=>{CloudProviders[name]=previous;});}}
async function drive(env,job){for(let n=0;n<20&&['queued','running'].includes(job.status);n++)job=await call(env,`/api/jobs/${job.id}/advance`);return job;}

test('five formats choose their own opening and ending without a seven-second fixed wrapper',()=>{
  const expected={'漫剧':['cold_open','payoff'],'短剧':['cold_open','payoff'],'情景剧':['cold_open','payoff'],'口播':['question','soft_cta'],'小故事':['cold_open','reflection']};
  for(const[format,[opening,ending]]of Object.entries(expected)){const policy=CloudStoryCraft.policy(modern(format));assert.equal(policy.opening,opening);assert.equal(policy.ending,ending);assert.equal(policy.bookends_seconds,0);}
  const knowledge=CloudStoryCraft.policy(modern('情景剧',{content_type:'knowledge_explainer'}));assert.equal(knowledge.narrative,false);assert.doesNotMatch(knowledge.direction,/正在发生的冲突/);assert.match(knowledge.direction,/不另编剧情/);
  assert.equal(CloudStoryCraft.policy(modern('漫剧',{opening_strategy:'question',ending_strategy:'cliffhanger',narrative_style:'dry_comedy'})).style,'dry_comedy');
});

test('v2 drops legacy wrappers while preserving reviewed visuals and generated shots',()=>{
  const project={...modern(),settings:{...modern().settings,actor_visual_snapshots:{xiaodu:{portrait_asset_id:'accepted',look:'reviewed'}}},script:{story_design:{hook:'账单为什么被揉皱？'}},scenes:[{id:'intro',actor_id:'xiaodu',text:CloudBranding.intro,brand_role:'intro'},{id:'main',actor_id:'xiaodu',text:'先看看桌上的这张订单是谁改过的。',duration:4,visible_actor_ids:['xiaodu','owner'],generated_video:true,asset_id:'paid_take'},{id:'outro',actor_id:'xiaodu',text:CloudBranding.outro,brand_role:'outro'}]};
  const ctx={actors:[{id:'xiaodu',name:'小都',portrait_asset_id:'new_unreviewed',look:'new'},{id:'owner',name:'店主',portrait_asset_id:'owner_portrait'}],assets:[]};
  CloudBranding.ensure(project,ctx,{snapshot:true});assert.equal(project.scenes.length,1);assert.equal(project.scenes[0].asset_id,'paid_take');assert.equal(project.settings.actor_visual_snapshots.xiaodu.portrait_asset_id,'accepted');assert.equal(project.settings.actor_visual_snapshots.owner.portrait_asset_id,'owner_portrait');assert.equal(project.settings.brand_bookends,false);assert.equal(project.script.hook,'');assert.equal(project.script.cta,'');assert.equal(project.script.story_design.hook,'账单为什么被揉皱？');
  const before=JSON.stringify(project);CloudBranding.ensure(project,ctx,{snapshot:true});assert.equal(JSON.stringify(project),before);
  const explicitGreeting={...modern('口播'),scenes:[{id:'custom',actor_id:'xiaodu',text:CloudBranding.intro,duration:3}]};CloudBranding.ensure(explicitGreeting,ctx);assert.equal(explicitGreeting.scenes.length,1,'a user-authored greeting is not deleted merely for matching old words');
});

test('legacy scripts keep their old bookends and quality never invents a viral score',()=>{
  const legacy=CloudBranding.script({body:'小都：我们先把今天要做的事情说清楚。'});assert.equal(legacy.hook,`小都：${CloudBranding.intro}`);assert.equal(legacy.cta,`小都：${CloudBranding.outro}`);
  const project={...modern(),script:{story_design:{turn:'旧订单揭开误会'}},scenes:[{id:'solo',actor_id:'xiaodu',text:'先看看桌上的这张订单是谁改过的。',visible_actor_ids:['xiaodu']}]};
  const report=CloudStoryCraft.quality(project);assert.ok(report.checks.some(check=>check.code==='CRAFT_NO_RELATION_SHOT'&&check.severity==='error'));assert.ok(report.checks.some(check=>check.code==='CRAFT_TURN_WITHOUT_SETUP'));assert.equal(report.forecast,false);assert.equal(report.probability,undefined);
  assert.ok(!CloudStoryCraft.quality({...project,format:'口播'}).checks.some(check=>check.code==='CRAFT_NO_RELATION_SHOT'));
});

test('preparing media preserves an approved v2 script text and its review fingerprints',async()=>{
  const project={...modern(),name:'订单上的记号',script:{title:'订单上的记号',hook:'',body:'xiaodu： 先看看桌上的这张订单是谁改过的。',cta:'',mode:'manual',source_ids:[]},scenes:[{id:'shot',actor_id:'xiaodu',text:'先看看桌上的这张订单是谁改过的。',duration:3,visible_actor_ids:['xiaodu','owner'],asset_id:'accepted'}],settings:{...modern().settings,actor_visual_snapshots:{xiaodu:{portrait_asset_id:'accepted',look:'reviewed'},owner:{portrait_asset_id:'owner',look:'owner'}}}};
  const ctx={actors:[{id:'xiaodu',name:'小都',portrait_asset_id:'changed'},{id:'owner',name:'店主',portrait_asset_id:'changed_owner'}],assets:[]};
  const body=project.script.body,scriptBefore=await CloudWorkflow.fingerprint(project,'script'),boardBefore=await CloudWorkflow.fingerprint(project,'storyboard');
  CloudBranding.ensure(project,ctx,{snapshot:true});assert.equal(project.script.body,body);assert.equal(await CloudWorkflow.fingerprint(project,'script'),scriptBefore);assert.equal(await CloudWorkflow.fingerprint(project,'storyboard'),boardBefore);
});

test('AI v2 script has a full duration budget, grounded design, silent cast and persistent group blocking',async t=>{
  const env=await fixture(t);await call(env,'/api/settings',{llm:{api_key:'test-craft-key',model:'test-craft-model'}},'PATCH');
  const project=await call(env,'/api/projects',{name:'被偷偷换掉的菜单',format:'漫剧',settings:{planned_duration:30,narrative_style:'dry_comedy'}});
  const lines=['小都：菜单明明换了三遍，怎么客人还是问同一个菜。','店主：他问的是墙上旧菜单，我一直让他看桌上的新菜单。','小都：先把旧菜单摘下来，别让客人替我们猜今天卖什么。'];
  let requests=0;stub(t,{chatJSON:async(config,system,payload)=>{requests++;assert.equal(payload.speech_budget.bookends_seconds,0);assert.equal(payload.speech_budget.body_character_budget,105);assert.match(payload.requirements,/同一画面互动/);assert.match(system,/天降身份/);assert.equal(payload.craft_policy.style,'dry_comedy');return{model:'test-craft-model',data:{title:'被偷偷换掉的菜单',hook:'',body:lines.join('\n'),cta:'',casting:[{actor_id:'xiaodu',reason:'发现顾客视线偏移'},{actor_id:'owner',reason:'守着柜台解释'},{actor_id:'cashierTao',reason:'默默摘下旧菜单'}],story_design:{premise:'同一道菜的点单误会',stake:'客人等急了，店主以为解释无效',hook:'为什么菜单越改客人越糊涂',setup:'客人的视线一直越过桌上的新菜单',turn:'原来墙上还挂着旧菜单',payoff:'收银员摘掉旧菜单，解释不再打转',ending:'用一个动作解决问题',viewer_promise:'找到反复误会的具体原因'},scene_directions:lines.map((line,index)=>({line:index+1,actor_id:index===1?'owner':'xiaodu',visible_actor_ids:['xiaodu','owner','cashierTao'],setting:'街边小店柜台',action:index===2?'小陶摘下墙上旧菜单':'小都顺着客人视线看向旧菜单',camera:'保持柜台同一侧，双人中景带出后景小陶',blocking:'小都画面左、店主画面右，小陶在后景墙边',interaction:'说话人看向旧菜单，另一人顺视线回头',shot_size:'三人中景',beat:index===0?'疑问':index===1?'发现':'兑现',setup:index===0?'墙上露出旧菜单一角':'',payoff:index===2?'摘掉旧菜单':'',scene_cut:false,continuity:'菜单位置与人物左右方位保持一致'})),source_ids:[]}};}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'completed',job.error);assert.equal(requests,1);
  const saved=await CloudDB.get(env,'projects',project.id);assert.equal(saved.scenes.length,3);assert.equal(saved.script.hook,'');assert.equal(saved.script.cta,'');assert.equal(saved.settings.brand_bookends,false);assert.ok(saved.script.casting.actor_ids.includes('cashierTao'));assert.ok(saved.scenes.every(scene=>scene.visible_actor_ids.includes('cashierTao')&&scene.direction.blocking.includes('画面左')));assert.match(saved.scenes[0].prompt,/同一连续构图/);assert.match(saved.scenes[0].prompt,/本镜铺垫：墙上露出旧菜单一角/);assert.match(saved.scenes[2].prompt,/本镜兑现：摘掉旧菜单/);assert.equal(saved.script.story_design.turn,'原来墙上还挂着旧菜单');
});

test('unknown same-frame actor cannot enter a generated storyboard',async t=>{
  const env=await fixture(t);await call(env,'/api/settings',{llm:{api_key:'test-craft-key',model:'test-craft-model'}},'PATCH');const project=await call(env,'/api/projects',{name:'镜头身份检查',format:'短剧'});
  stub(t,{chatJSON:async()=>({model:'test-craft-model',data:{title:'身份检查',hook:'',body:'小都：先看看桌上的这张订单是谁改过的。',cta:'',casting:[{actor_id:'xiaodu',reason:'查找问题'}],scene_directions:[{line:1,actor_id:'xiaodu',visible_actor_ids:['xiaodu','invented_character']}],source_ids:[]}})});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'failed');assert.match(job.error,/同镜可见角色/);assert.equal((await CloudDB.get(env,'projects',project.id)).scenes.length,0);
});

test('same-frame silent actor receives an image reference without an invented voice anchor',async t=>{
  const env=await fixture(t),ctx={actors:await CloudDB.list(env,'actors'),assets:await CloudDB.list(env,'assets')};
  await call(env,'/api/settings',{happywan:{base_url:'https://craft-test.cn-beijing.maas.aliyuncs.com',api_key:'test-craft-video',model:'happywan-prime'}},'PATCH');
  const project=CloudDB.createProject('柜台前的两个人','情景剧');Object.assign(project,modern());project.id='project_craft_silent';
  const speaker=ctx.actors.find(actor=>actor.id==='xiaodu'),text='先看看桌上的这张订单是谁改过的。';
  for(const id of ['xiaodu','owner']){const actor=ctx.actors.find(actor=>actor.id===id),portrait=ctx.assets.find(asset=>asset.id===actor.portrait_asset_id),key=`uploads/craft/${id}.png`;await env.BUCKET.put(key,new Uint8Array([137,80,78,71]),{httpMetadata:{contentType:'image/png'}});await CloudDB.put(env,'assets',{...portrait,url:'/media/'+key,mime:'image/png'});}
  const key='uploads/craft/dialogue.wav';await env.BUCKET.put(key,new Uint8Array([82,73,70,70]),{httpMetadata:{contentType:'audio/wav'}});
  const voice_profile=CloudProviders.speechProfile({base_url:'https://voice.cn-beijing.volces.com',model:'doubao-seed-tts-3.0'},speaker),voice_fingerprint='sha256:'+createHash('sha256').update(CloudWorkflow.stable(voice_profile)).digest('hex');
  await CloudDB.put(env,'assets',{id:'craft_dialogue',actor_id:'xiaodu',text,voice_id:speaker.voice.voiceId,model:voice_profile.model,voice_profile,voice_fingerprint,kind:'audio',mime:'audio/wav',url:'/media/'+key,duration:3});
  project.scenes=[{id:'craft_shot',title:'共同看订单',actor_id:'xiaodu',visible_actor_ids:['xiaodu','owner'],text,caption:text,duration:3.24,audio_asset_id:'craft_dialogue',audio_duration:3,direction:{visible_actor_ids:['xiaodu','owner'],setting:'店内柜台',action:'小都把订单放在两人中间',camera:'稳定双人中景',blocking:'小都在左，店主在右',interaction:'店主低头看订单'},prompt:'柜台前同镜对话'}];
  project.script={body:`小都：${text}`,mode:'manual',source_ids:[]};CloudBranding.ensure(project,ctx,{snapshot:true});project.workflow={approvals:{}};
  for(const stage of ['script','storyboard'])project.workflow.approvals[stage]={status:'approved',fingerprint:await CloudWorkflow.fingerprint(project,stage),approved_at:CloudDB.now()};
  await CloudDB.put(env,'projects',project);let captured;
  stub(t,{submitHappyWan:async(config,input)=>{captured=input;return{id:'craft_pending_task',status:'pending',model:config.model};},pollHappyWan:async()=>({id:'craft_pending_task',status:'running'}),speech:async()=>{throw new Error('matching reference should be reused');}});
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{generation_scope:'scenes',scene_ids:['craft_shot']}});
  for(let n=0;n<6&&!captured&&['queued','running'].includes(job.status);n++)job=await call(env,`/api/jobs/${job.id}/advance`);
  assert.ok(captured,job.error||job.message);assert.equal(captured.media.filter(item=>item.type==='reference_image').length,2);assert.equal(captured.media.filter(item=>item.type==='reference_audio').length,1);assert.match(captured.prompt,/无声出镜角色/);assert.match(captured.prompt,/以上人物必须同时出现在同一镜头/);assert.match(captured.prompt,/不补片头、片尾、新情节或额外台词/);assert.doesNotMatch(captured.prompt,/@(?:图|音频)undefined/);
});
