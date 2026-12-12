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
import {asLegacyProject} from './legacy-fixtures.mjs';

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
  const editorial_brief={audience_situation:'正在打烊前处理重复询问的餐馆店主',viewer_question:'为什么菜单换了客人仍然看错',opening_image:'店主把新菜单转向客人，客人的视线仍越过柜台',turn_or_change:'发现墙上还留着旧菜单',payoff:'摘下旧菜单，让指引不再冲突',production_note:'柜台两侧双人同框，收银员在后景摘菜单'};
  const project=await call(env,'/api/projects',{name:'被偷偷换掉的菜单',format:'漫剧',settings:{planned_duration:30,narrative_style:'dry_comedy',editorial_brief}});
  const lines=['小都：菜单明明换了三遍，怎么客人还是问同一个菜。','店主：他问的是墙上旧菜单，我一直让他看桌上的新菜单。','小都：先把旧菜单摘下来，别让客人替我们猜今天卖什么。'];
  let requests=0;stub(t,{chatJSON:async(config,system,payload)=>{requests++;assert.equal(payload.speech_budget.bookends_seconds,0);assert.equal(payload.speech_budget.body_character_budget,105);assert.match(payload.requirements,/同一画面互动/);assert.match(system,/天降身份/);assert.equal(payload.craft_policy.style,'dry_comedy');assert.deepEqual(payload.editorial_brief,editorial_brief);assert.match(payload.writing_guide.shot_translation,/scene_directions.action/);assert.match(payload.task,/audience_situation.*beats/);return{model:'test-craft-model',data:{title:'被偷偷换掉的菜单',hook:'',body:lines.join('\n'),cta:'',casting:[{actor_id:'xiaodu',reason:'发现顾客视线偏移'},{actor_id:'owner',reason:'守着柜台解释'},{actor_id:'cashierTao',reason:'默默摘下旧菜单'}],story_design:{premise:'同一道菜的点单误会',stake:'客人等急了，店主以为解释无效',hook:'为什么菜单越改客人越糊涂',setup:'客人的视线一直越过桌上的新菜单',turn:'原来墙上还挂着旧菜单',payoff:'收银员摘掉旧菜单，解释不再打转',ending:'用一个动作解决问题',viewer_promise:'找到反复误会的具体原因',audience_situation:editorial_brief.audience_situation,beats:[{line:1,role:'hook',action:'店主把新菜单转过来，客人仍抬头看墙上',change:'新菜单没有改变客人的注意方向',because:''},{line:3,role:'payoff',action:'小陶摘下墙上旧菜单',change:'客人终于只看向桌上的新菜单',because:'开场已经看见客人一直抬头看墙上'}]},scene_directions:lines.map((line,index)=>({line:index+1,actor_id:index===1?'owner':'xiaodu',visible_actor_ids:['xiaodu','owner','cashierTao'],setting:'街边小店柜台',action:index===2?'小陶摘下墙上旧菜单':'小都顺着客人视线看向旧菜单',camera:'保持柜台同一侧，双人中景带出后景小陶',blocking:'小都画面左、店主画面右，小陶在后景墙边',interaction:'说话人看向旧菜单，另一人顺视线回头',shot_size:'三人中景',beat:index===0?'疑问':index===1?'发现':'兑现',setup:index===0?'墙上露出旧菜单一角':'',payoff:index===2?'摘掉旧菜单':'',scene_cut:false,continuity:'菜单位置与人物左右方位保持一致'})),source_ids:[]}};}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'completed',job.error);assert.equal(requests,1);
  const saved=await CloudDB.get(env,'projects',project.id);assert.equal(saved.scenes.length,3);assert.equal(saved.script.hook,'');assert.equal(saved.script.cta,'');assert.equal(saved.settings.brand_bookends,false);assert.ok(saved.script.casting.actor_ids.includes('cashierTao'));assert.ok(saved.scenes.every(scene=>scene.visible_actor_ids.includes('cashierTao')&&scene.direction.blocking.includes('画面左')));assert.match(saved.scenes[0].prompt,/同一连续构图/);assert.match(saved.scenes[0].prompt,/本镜铺垫：墙上露出旧菜单一角/);assert.match(saved.scenes[2].prompt,/本镜兑现：摘掉旧菜单/);assert.equal(saved.script.story_design.turn,'原来墙上还挂着旧菜单');assert.deepEqual(saved.settings.editorial_brief,editorial_brief);assert.equal(saved.script.story_design.audience_situation,editorial_brief.audience_situation);assert.deepEqual(saved.scenes[2].direction.story_beat,saved.script.story_design.beats[1]);assert.equal(saved.script.scene_directions[2].story_beat.change,'客人终于只看向桌上的新菜单');assert.equal(saved.script.scene_directions[2].story_beat.because,'开场已经看见客人一直抬头看墙上');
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
  project.scenes=[{id:'craft_shot',title:'共同看订单',actor_id:'xiaodu',visible_actor_ids:['xiaodu','owner'],text,caption:text,duration:3.24,audio_asset_id:'craft_dialogue',audio_duration:3,direction:{line:1,story_beat:{line:1,role:'hook',action:'旧记录中小都把账本举起',change:'旧记录只看到封面',because:''},visible_actor_ids:['xiaodu','owner'],setting:'店内柜台',action:'小都把订单放在两人中间',camera:'稳定双人中景',blocking:'小都在左，店主在右',interaction:'店主低头看订单'},prompt:'柜台前同镜对话'}];
  project.script={body:`小都：${text}`,mode:'manual',source_ids:[],story_design:{beats:[{line:1,role:'payoff',action:'小都把订单翻到背面',change:'店主看见背面留到明天的约定',because:'刚才店主一直想把箱子撤走'}]}};CloudBranding.ensure(project,ctx,{snapshot:true});project.workflow={approvals:{}};
  for(const stage of ['script','storyboard'])project.workflow.approvals[stage]={status:'approved',fingerprint:await CloudWorkflow.fingerprint(project,stage),approved_at:CloudDB.now()};
  await CloudDB.put(env,'projects',project);let captured;
  stub(t,{submitHappyWan:async(config,input)=>{captured=input;return{id:'craft_pending_task',status:'pending',model:config.model};},pollHappyWan:async()=>({id:'craft_pending_task',status:'running'}),speech:async()=>{throw new Error('matching reference should be reused');}});
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'video',options:{generation_scope:'scenes',scene_ids:['craft_shot']}});
  for(let n=0;n<6&&!captured&&['queued','running'].includes(job.status);n++)job=await call(env,`/api/jobs/${job.id}/advance`);
  assert.ok(captured,job.error||job.message);assert.equal(captured.media.filter(item=>item.type==='reference_image').length,2);assert.equal(captured.media.filter(item=>item.type==='reference_audio').length,1);assert.match(captured.prompt,/无声出镜角色/);assert.match(captured.prompt,/以上人物必须同时出现在同一镜头/);assert.match(captured.prompt,/不补片头、片尾、新情节或额外台词/);assert.doesNotMatch(captured.prompt,/@(?:图|音频)undefined/);assert.match(captured.prompt,/小都把订单翻到背面/);assert.match(captured.prompt,/店主看见背面留到明天的约定/);assert.match(captured.prompt,/刚才店主一直想把箱子撤走/);assert.doesNotMatch(captured.prompt,/旧记录中小都把账本举起|旧记录只看到封面/);
});

test('story design preserves causal beats while rejecting malformed supplied plans',()=>{
  const raw={hook:'为什么货还留着',audience_situation:'打烊前仍在处理订单的店主',beats:[{line:3,role:'payoff',action:'把货放回留货架',change:'店主兑现原先的承诺',because:'第一句已经说好替客人留到明天',noise:'ignored'},{line:1,role:'hook',action:'手停在要撤下的货物上',change:'观众看见退单与留货的矛盾'}]};
  const saved=CloudStoryCraft.design(raw,{lineCount:3});
  assert.deepEqual(saved.beats.map(beat=>beat.line),[1,3]);assert.equal(saved.beats[0].because,'');assert.equal(saved.beats[1].because,raw.beats[0].because);assert.equal(Object.hasOwn(saved.beats[1],'noise'),false);
  assert.equal(raw.beats[0].line,3,'normalization does not reorder the source array');
  assert.equal(Object.hasOwn(CloudStoryCraft.design({hook:'老稿'}),'beats'),false,'old drafts do not receive fabricated beats');
  for(const beats of [null,{},[{line:1,role:'unknown'}],[{line:0,role:'hook'}],[{line:1,role:'hook'},{line:1,role:'turn'}],[{line:1,role:'hook',action:7}],[{line:1,role:'hook',because:'x'.repeat(601)}]])assert.throws(()=>CloudStoryCraft.design({beats}),error=>error.status===502&&error.code==='EDITORIAL_SCHEMA');
  assert.throws(()=>CloudStoryCraft.design({beats:[{line:4,role:'turn'}]},{status:400,lineCount:3}),error=>error.status===400&&/正文只有 3 句/.test(error.message));
});

test('causal review locates late hooks, missing causes and deleted dialogue lines without claiming semantic proof',()=>{
  const project={...modern(),script:{body:'店主：先把这一箱放回货架上。\n小都：这张单不是已经退了吗。\n店主：我答应替他留到明天的。',story_design:{stake:'守住已经许下的承诺',hook:'退单为何还留货',viewer_promise:'解释反常行为',setup:'纸条写着留到明天',turn:'退单只是重选支付方式',audience_situation:'打烊前仍要处理客人承诺的店主',beats:[{line:2,role:'hook',action:'把纸条翻过来',change:'看见退单与留货不一致'},{line:3,role:'payoff',action:'货又摆回架上',change:'兑现替客人留货的承诺',because:''},{line:4,role:'bridge',action:'已经删除的一句'}]}},scenes:[{id:'a',actor_id:'owner',visible_actor_ids:['owner','xiaodu'],direction:{line:1,blocking:'柜台两侧',interaction:'两人看同一张纸'}},{id:'b',actor_id:'xiaodu',visible_actor_ids:['owner','xiaodu'],direction:{line:2,blocking:'柜台两侧',interaction:'递出纸条'}},{id:'c',actor_id:'owner',visible_actor_ids:['owner','xiaodu'],direction:{line:3,blocking:'柜台两侧',interaction:'收起争辩'}}]};
  const report=CloudStoryCraft.quality(project),get=code=>report.checks.find(item=>item.code===code);
  assert.equal(get('CRAFT_HOOK_LATE').scene_id,'b');assert.equal(get('CRAFT_HOOK_LATE').line,2);assert.match(get('CRAFT_HOOK_LATE').evidence,/已经退了/);
  assert.equal(get('CRAFT_BEAT_CAUSE_MISSING').scene_id,'c');assert.equal(get('CRAFT_BEAT_LINE_MISSING').line,4);assert.equal(get('CRAFT_PROMISE_WITHOUT_PAYOFF').field,'story_design.payoff');
  assert.deepEqual(report.coverage,{beat_count:3,mapped_beat_count:2,dialogue_lines:3,hook_line:2,payoff_line:3});assert.equal(report.forecast,false);assert.equal(report.probability,undefined);
});

test('knowledge and brand beat sheets organize explanations without compulsory dramatic turns',()=>{
  for(const content_type of ['knowledge_explainer','brand_intro']){
    const project={...modern('口播',{content_type,editorial_brief:{audience_situation:'正在判断内容是否与自己有关的经营者'}}),script:{body:'小都：先说清楚你现在想了解哪件事。\n小都：这一期我们只介绍已经确认的范围。',story_design:{hook:'本期介绍什么',payoff:'明确说明这期的范围',beats:[{line:1,role:'hook',action:'指向本期问题',change:'观众知道要认识什么'},{line:2,role:'payoff',action:'展示已给范围',change:'回答这期能讲什么'}]}},scenes:[{id:'one',actor_id:'xiaodu',direction:{line:1}},{id:'two',actor_id:'xiaodu',direction:{line:2}}]};
    const report=CloudStoryCraft.quality(project);
    assert.equal(report.checks.some(item=>['CRAFT_NO_RELATION_SHOT','CRAFT_TURN_WITHOUT_SETUP','CRAFT_BEAT_CAUSE_MISSING','CRAFT_STAKES_MISSING','CRAFT_NO_CHANGE'].includes(item.code)),false);
    assert.equal(report.assessment,'ready_for_review');
    assert.match(CloudStoryCraft.writingGuide(project).causality,/不要强加冲突/);
  }
  assert.match(CloudStoryCraft.writingGuide(modern()).dialogue,/短回答、停顿/);
  assert.match(CloudStoryCraft.writingGuide(modern()).silence,/不.*导演说明.*台词/);
  assert.match(CloudStoryCraft.writingGuide(modern()).shot_translation,/beat.action.*同一 line.*scene_directions.action/);
  assert.match(CloudStoryCraft.writingGuide(modern()).shot_translation,/前文线索.*镜头/);
  assert.match(CloudStoryCraft.writingGuide(modern('口播')).purpose,/单人讲述.*经营故事/);
  assert.doesNotMatch(CloudStoryCraft.writingGuide(modern('口播')).causality,/适用依据/);
});

test('a result-first opening and a meaningful bridge are not forced into one dramatic sequence',()=>{
  const project={...modern('小故事'),script:{body:'店主：他最后还是把剩下那箱货带走了。\n小都：先看刚才他留下的这张便签。\n店主：原来那句约定，他一直记得。',story_design:{stake:'守住小小的承诺',hook:'为何留下又带走',setup:'便签上是昨天的约定',turn:'来客一直在等承诺兑现',payoff:'店主终于把这份承诺交到手上',audience_situation:'担心答应的小事被忘记的人',beats:[{line:1,role:'turn',action:'带走整箱货',change:'先让观众看见最后的结果'},{line:2,role:'setup',action:'展示昨天留下的便签',change:'补足昨天的约定',because:'回到拿货之前'},{line:3,role:'payoff',action:'店主把箱子交到手上',change:'约定终于兑现',because:'对方一直记得昨天的约定'}]}},scenes:[1,2,3].map(line=>({id:'shot'+line,actor_id:'xiaodu',visible_actor_ids:['xiaodu','owner'],direction:{line,blocking:'人物站在门的两侧',interaction:'递物与接物'}}))};
  const codes=CloudStoryCraft.quality(project).checks.map(item=>item.code);
  assert.equal(codes.includes('CRAFT_SETUP_AFTER_TURN'),false,'a deliberately result-first first line is not labelled as a causal ordering error');
  const bridge=structuredClone(project);bridge.script.story_design.beats[1]={line:2,role:'bridge',action:'店主看了一眼空货架，停住手',change:'',because:''};
  assert.equal(CloudStoryCraft.quality(bridge).checks.some(item=>item.code==='CRAFT_BEAT_CHANGE_MISSING'&&item.line===2),false,'an explicitly marked reaction beat may preserve a pause');
});

test('repeated causal beats and generic shot directions remain editable findings with exact locations',()=>{
  const project={...modern(),script:{body:'小都：客人只说要一箱，怎么留下了两箱。\n店主：客人只说要一箱，怎么留下了两箱。',story_design:{beats:[{line:1,role:'hook',action:'把两箱货推到柜台中间',change:'观众发现订单数量与箱数不同'},{line:2,role:'pressure',action:'把两箱货推到柜台中间',change:'观众发现订单数量与箱数不同'}]}},scenes:[{id:'first',actor_id:'xiaodu',direction:{line:1,action:'人物根据本句对白自然交流，用即时反应推动剧情'}},{id:'second',actor_id:'owner',direction:{line:2,action:'店主把另一张便签抽出来'}}]};
  const findings=CloudStoryCraft.quality(project).checks,repeated=findings.find(item=>item.code==='CRAFT_REPEATED_BEAT'),generic=findings.find(item=>item.code==='CRAFT_GENERIC_ACTION');
  assert.equal(repeated.line,2);assert.equal(repeated.scene_id,'second');assert.equal(repeated.stage,'script');
  assert.equal(generic.scene_id,'first');assert.equal(generic.stage,'storyboard');assert.equal(generic.field,'direction.action');
  assert.equal(findings.filter(item=>item.code==='CRAFT_GENERIC_ACTION').length,1);
});

test('editorial API validation preserves drafts and a changed proposal invalidates the approved story',async t=>{
  const env=await fixture(t),brief={audience_situation:'临打烊仍在替客人留货的店主',viewer_question:'退单之后为什么还在留货',opening_image:'店主把待撤的箱子推回货架',turn_or_change:'他在兑现早先答应的小事',payoff:'留货纸条重新贴好',production_note:'共同看见纸条的双人中景'};
  let project=await call(env,'/api/projects',{name:'留下的那一箱',format:'情景剧',settings:{editorial_brief:brief}});
  const scenes=[{id:'brief_first',actor_id:'xiaodu',visible_actor_ids:['xiaodu','owner'],text:'已经退了，怎么还留着这一箱？',duration:4,asset_id:'portrait_xiaodu',direction:{line:1,blocking:'柜台两侧',interaction:'小都指向纸条，店主将箱子推回架上'}},{id:'brief_second',actor_id:'owner',visible_actor_ids:['xiaodu','owner'],text:'我答应过替他留到明天，总不能先忘了。',duration:4,asset_id:'portrait_owner',direction:{line:2,blocking:'柜台两侧',interaction:'店主贴好纸条，小都把手收回'}}];
  const story_design={hook:'退单为什么留货',stake:'让已经答应的小事算数',payoff:'纸条重新贴回箱子',audience_situation:brief.audience_situation,beats:[{line:1,role:'hook',action:'手停在要撤下的纸条前',change:'退单和留货不一致',because:''},{line:2,role:'payoff',action:'把留货纸条重新贴好',change:'兑现已经许下的小承诺',because:'第一句发现纸条还没被撤走'}]};
  project=await call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,script:{title:project.name,body:scenes.map(scene=>scene.actor_id+'：'+scene.text).join('\n'),mode:'manual',source_ids:[],story_design},scenes},'PATCH');
  const before=await CloudDB.get(env,'projects',project.id),jobsBefore=await CloudDB.list(env,'jobs');
  for(const patch of [{script:{...project.script,story_design:{...story_design,beats:[{line:1,role:'hook'},{line:1,role:'payoff'}]}}},{settings:{editorial_brief:{payoff:7}}}]){
    await assert.rejects(call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,...patch},'PATCH'),error=>error.status===400&&error.code==='EDITORIAL_SCHEMA');
    assert.deepEqual(await CloudDB.get(env,'projects',project.id),before,'invalid editorial data cannot partially replace the saved draft');
  }
  project=await call(env,`/api/projects/${project.id}/workflow`,{expected_revision:project.revision,stage:'script',action:'approve'});
  assert.equal(project.workflow.stages.script.status,'approved');
  const approvedFingerprint=await CloudWorkflow.fingerprint(project,'script');
  project=await call(env,`/api/projects/${project.id}`,{expected_revision:project.revision,settings:{editorial_brief:{...brief,viewer_question:'这份承诺对打烊前的店主意味着什么'}}},'PATCH');
  assert.notEqual(await CloudWorkflow.fingerprint(project,'script'),approvedFingerprint);
  assert.equal(project.workflow.stages.script.status,'stale');assert.equal(project.settings.script_needs_rewrite,true);
  assert.deepEqual(project.script.story_design,CloudStoryCraft.design(story_design),'changing a proposal preserves the previous script for review');
  assert.deepEqual(await CloudDB.list(env,'jobs'),jobsBefore,'an editorial save or failed validation never creates paid work');
});

test('natural two-character and one-character replies pass modern scripts while legacy keeps its twelve-character rule',async t=>{
  for(const legacy of [false,true])await t.test(legacy?'legacy':'director',async t=>{
    const env=await fixture(t);await call(env,'/api/settings',{llm:{api_key:'test-short-key',model:'test-short-model'}},'PATCH');
    let project=await call(env,'/api/projects',{name:'打烊前的回应',format:'情景剧',settings:{planned_duration:15}});if(legacy)project=await asLegacyProject(env,project);
    const before=await CloudDB.get(env,'projects',project.id);let calls=0;
    stub(t,{chatJSON:async(config,system,payload)=>{calls++;assert.equal(payload.speech_budget.minimum_segment_characters,legacy?12:1);return{model:'test-short-model',data:{title:'打烊前的回应',body:'店主：还留？\n小都：留。',casting:[{actor_id:'xiaodu',reason:'回应承诺'},{actor_id:'owner',reason:'正在收摊'}],source_ids:[],story_design:{hook:'撤还是留',stake:'已经答应过',payoff:'继续留货',beats:[{line:1,role:'hook',action:'店主按住纸条',change:'要不要守约变成此刻选择'},{line:2,role:'payoff',action:'小都把箱子推回架上',change:'继续兑现承诺',because:'店主手中的纸条写着留货'}]}}};},speech:async()=>{throw new Error('script preparation must not synthesize');},submitHappyWan:async()=>{throw new Error('script preparation must not generate video');}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));
    assert.equal(job.status,legacy?'failed':'completed',job.error);assert.equal(calls,legacy?2:1);
    if(legacy){assert.match(job.error,/每段至少需 12 净字/);assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);}
    else{const saved=await CloudDB.get(env,'projects',project.id);assert.deepEqual(saved.scenes.map(scene=>scene.text),['还留？','留。']);assert.equal(saved.script.generation.repair_count,0);assert.deepEqual(saved.script.generation.attempts[0].validation.segment_characters,[2,1]);}
  });
});

test('a single duration repair keeps the agreed story design and rejects changed opening or payoff before persistence',async t=>{
  for(const changedField of [null,'hook','payoff'])await t.test(changedField?'changed '+changedField:'same story with shorter dialogue',async t=>{
    const env=await fixture(t);await call(env,'/api/settings',{llm:{api_key:'test-repair-key',model:'test-repair-model'}},'PATCH');
    const project=await call(env,'/api/projects',{name:'关门前的留货',format:'情景剧',settings:{planned_duration:15},script:{body:'小都：原稿一直保留到新剧本和分镜都准备成功。',mode:'manual',source_ids:[]}}),before=await CloudDB.get(env,'projects',project.id);
    const design={premise:'关门前的一次留货选择',stake:'答应过的事情是否算数',hook:'已经退单为何还留货',setup:'箱子上贴着留到明天的便签',turn:'退单只是在重新支付',payoff:'箱子重新放回留货架',ending:'店主把便签抚平',viewer_promise:'解释这份留货的来由',audience_situation:'要在生意和承诺之间作小决定的店主'};
    let calls=0;stub(t,{chatJSON:async(config,system,payload)=>{calls++;if(calls===2){assert.equal(payload.repair.attempt,1);assert.deepEqual(Object.fromEntries(CloudStoryCraft.DESIGN_FIELDS.map(key=>[key,payload.original_script.story_design[key]])),design);}
      return{model:'test-repair-model',data:{title:'关门前的留货',body:calls===1?'店主：'+'留'.repeat(35)+'\n小都：'+'货'.repeat(25):'店主：已经退了，还要留吗？\n小都：答应留到明天，就先留着。',casting:[{actor_id:'xiaodu',reason:'守住约定'},{actor_id:'owner',reason:'准备打烊'}],source_ids:[],story_design:{...design,...(calls===2&&changedField?{[changedField]:'换成了完全不同的开场与结局'}:{}),beats:[{line:1,role:'hook',action:'店主指向箱子上的便签',change:'留货与退单不一致',because:''},{line:2,role:'payoff',action:'把箱子重新放回留货架',change:'约定继续有效',because:'便签已经写好留到明天'}]}}};},speech:async()=>{throw new Error('must not synthesize during repair');},submitHappyWan:async()=>{throw new Error('must not generate video during repair');}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(calls,2);assert.equal(job.status,changedField?'failed':'completed',job.error);assert.equal(job.model_usage.repair_count,1);
    if(changedField){assert.match(job.error,/已确定的剧情设计/);assert.ok(job.error.includes(changedField));assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);}
    else{const saved=await CloudDB.get(env,'projects',project.id);for(const key of CloudStoryCraft.DESIGN_FIELDS)assert.equal(saved.script.story_design[key],design[key]);assert.equal(saved.script.generation.attempts[1].validation.ok,true);assert.equal(saved.scenes[1].direction.story_beat.line,2);}
  });
});

test('a changed causal beat expires only its matching generated shot while the overall script review changes',async()=>{
  const project={...modern(),script:{body:'小都：留吗？\n店主：留。',story_design:{beats:[{line:1,role:'hook',action:'小都伸手拿便签',change:'是否守约成了一个选择',because:''},{line:2,role:'payoff',action:'店主压住便签',change:'约定仍然有效',because:'已经答应替对方留着'}]}},scenes:[1,2].map(line=>({id:'beat_shot_'+line,actor_id:line===1?'xiaodu':'owner',text:line===1?'留吗？':'留。',visible_actor_ids:['xiaodu','owner'],direction:{line,action:line===1?'小都伸手拿便签':'店主压住便签'},asset_id:'take_'+line,generated_video:true}))};
  const next=structuredClone(project);next.script.story_design.beats[0].action='小都停住拿便签的手，等店主回应';
  const revised=CloudWorkflow.reconcile(project,next);
  assert.equal(revised.scenes[0].media_stale,true);assert.equal(revised.scenes[1].media_stale,undefined);
  assert.notEqual(await CloudWorkflow.fingerprint(project,'script'),await CloudWorkflow.fingerprint(revised,'script'));
  assert.equal(CloudWorkflow.mediaSignature(project.scenes[1],project),CloudWorkflow.mediaSignature(revised.scenes[1],revised));
  const removed=structuredClone(project);removed.script.story_design.beats=removed.script.story_design.beats.slice(0,1);
  const withoutPayoff=CloudWorkflow.reconcile(project,removed);assert.equal(withoutPayoff.scenes[0].media_stale,undefined);assert.equal(withoutPayoff.scenes[1].media_stale,true,'deleting a planned beat also changes the matching shot input');
});

test('script jobs adopt a changed topic proposal, clear absent proposals, and preserve edits for the same topic',async t=>{
  const chosenBrief={audience_situation:'关门前正在兑现承诺的店主',viewer_question:'为什么还替退单客人留货'},manualBrief={audience_situation:'店主手工细化的观众处境',viewer_question:'手工确认要兑现的问题'},manualAngle='用户保存在工程里的手工剧情角度';
  for(const scenario of [{name:'new topic',same:false,brief:chosenBrief,snapshot:manualBrief,expected:chosenBrief},{name:'new historical topic without brief',same:false,snapshot:manualBrief,expected:{}},{name:'same topic edited snapshot',same:true,brief:chosenBrief,snapshot:manualBrief,expected:manualBrief},{name:'same topic without snapshot',same:true,brief:chosenBrief,expected:chosenBrief},{name:'new topic explicit task angle',same:false,brief:chosenBrief,snapshot:manualBrief,expected:chosenBrief,angle:'本次任务明确改用店主收回手的角度'},{name:'same topic explicit task angle',same:true,brief:chosenBrief,snapshot:manualBrief,expected:manualBrief,angle:'本次任务暂用另一种表达'}])await t.test(scenario.name,async t=>{
    const env=await fixture(t);await call(env,'/api/settings',{llm:{api_key:'test-adopt-key',model:'test-adopt-model'}},'PATCH');
    const old={id:'prior_topic',title:'原来的题目',angle:'旧的提案',format:'情景剧',source_ids:[]},chosen={id:'chosen_topic',title:'留下的那一箱',angle:'打烊前，店主仍把箱子放回留货架，小都发现便签写着昨天答应的事。',format:'情景剧',source_ids:[],...(scenario.brief?{editorial_brief:scenario.brief}:{})};
    await CloudDB.put(env,'topics',old);await CloudDB.put(env,'topics',chosen);
    const project=await call(env,'/api/projects',{name:'题目提案采用',format:'情景剧',topic_id:scenario.same?chosen.id:old.id,settings:{production_brief:manualAngle,...(scenario.snapshot?{editorial_brief:scenario.snapshot}:{})}});
    const storedAngle=scenario.same?manualAngle:scenario.angle||chosen.angle,payloadAngle=scenario.angle||storedAngle;
    stub(t,{chatJSON:async(config,system,payload)=>{assert.equal(payload.topic.id,chosen.id);assert.deepEqual(payload.editorial_brief,scenario.expected);assert.equal(payload.topic.angle,payloadAngle);assert.equal(payload.production_brief,payloadAngle);return{model:'test-adopt-model',data:{title:chosen.title,body:'小都：这张便签怎么还贴着？\n店主：我答应替他留到明天。',casting:[{actor_id:'xiaodu',reason:'发现便签'},{actor_id:'owner',reason:'决定留货'}],source_ids:[]}};}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script',options:{topic_id:chosen.id,...(scenario.angle?{angle:scenario.angle}:{})}}));assert.equal(job.status,'completed',job.error);
    const saved=await CloudDB.get(env,'projects',project.id);assert.equal(saved.topic_id,chosen.id);assert.deepEqual(saved.settings.editorial_brief,scenario.expected);assert.equal(saved.settings.production_brief,storedAngle);
  });
});

test('an automatic topic step snapshots the newly adopted proposal before the script step',async t=>{
  const env=await fixture(t);await call(env,'/api/settings',{llm:{api_key:'test-topic-step-key',model:'test-topic-step-model'},tts:{api_key:'test-topic-voice-key',model:'doubao-seed-tts-3.0'},happywan:{base_url:'https://adopt-topic.cn-beijing.maas.aliyuncs.com',api_key:'test-topic-video-key',model:'happywan-prime'}},'PATCH');
  let project=await call(env,'/api/projects',{name:'自动选题的旧提案',format:'情景剧',settings:{production_brief:'上一个故事的角度',editorial_brief:{viewer_question:'上一个故事的问题'}}});project=await asLegacyProject(env,project);
  const editorial_brief={audience_situation:'营业结束仍在交代承诺的店主',viewer_question:'退单为何还留货',opening_image:'箱子被推回货架',turn_or_change:'便签上的约定还在',payoff:'店主把便签抚平',production_note:'两个人在同一柜台前看便签'};
  stub(t,{chatJSON:async()=>({model:'test-topic-step-model',data:{topics:[{title:'留下来的那一箱',angle:'打烊时店主把待撤的箱子推回货架，小都看到客人已退单，追问为何还留着。店主抚平箱子上留到明天的便签，原来退单只是重新支付，昨天说好的约定还得算数。',format:'情景剧',audience:'小店经营者',source_ids:[],category:'operations',conflict:'店主面对已退订单，仍然选择兑现昨天答应的留货承诺',story_structure:'choice',hook_type:'object_clue',cast_hint:['小都','店主'],editorial_brief}]}})});
  let job=await call(env,'/api/jobs',{project_id:project.id,kind:'pipeline',options:{generate_topic:true,count:1}});job=await call(env,`/api/jobs/${job.id}/advance`);
  assert.equal(job.status,'running',job.error);const internal=await CloudDB.get(env,'jobs',job.id);
  assert.deepEqual(internal._draft.settings.editorial_brief,editorial_brief);assert.equal(internal._draft.settings.production_brief,internal._topics[0].angle);assert.equal(internal._draft.topic_id,internal._topics[0].id);assert.equal(internal._settings_changed,true);
  assert.equal((await CloudDB.get(env,'projects',project.id)).settings.editorial_brief.viewer_question,'上一个故事的问题','the current project remains intact until the full draft commits');
});

test('normalization maps every body beat to its current dialogue through folded openings, repeated replies and removed wrappers',async t=>{
  const scenarios=[{name:'opening without directions',hook:'小都：箱子别动。',body:'店主：还留？\n小都：留。',rawLines:[1,2],expected:[2,3]},{name:'opening with directions',hook:'小都：箱子别动。',body:'店主：还留？\n小都：留。',rawLines:[1,2],expected:[2,3],directions:true},{name:'intentional identical replies',hook:'',body:'小都：留。\n小都：留。\n店主：好。',rawLines:[1,2,3],expected:[1,2,3],directions:true},{name:'retired opening removed from body',hook:'',body:`小都：${CloudBranding.intro}\n店主：还留？\n小都：留。`,rawLines:[2,3],expected:[1,2],directions:true},{name:'same mapping during budget repair',hook:'小都：箱子别动。',body:'店主：还留？\n小都：留。',rawLines:[1,2],expected:[2,3],repair:true}];
  for(const scenario of scenarios)await t.test(scenario.name,async t=>{
    const env=await fixture(t);await call(env,'/api/settings',{llm:{api_key:'test-map-key',model:'test-map-model'}},'PATCH');
    const project=await call(env,'/api/projects',{name:scenario.name,format:'情景剧',settings:{planned_duration:15}});let calls=0;
    const beats=scenario.rawLines.map((line,index)=>({line,role:index===scenario.rawLines.length-1?'payoff':index?'pressure':'hook',action:'第'+line+'句独有的动作',change:'第'+line+'句改变了观众理解',because:index?'前一句的选择':''}));
    stub(t,{chatJSON:async(config,system,payload)=>{calls++;if(scenario.repair&&calls===2)assert.deepEqual(payload.original_script.story_design.beats.map(beat=>beat.line),scenario.expected);
      const body=scenario.repair&&calls===1?'店主：'+'留'.repeat(35)+'\n小都：'+'货'.repeat(25):scenario.body,lines=body.split('\n');
      return{model:'test-map-model',data:{title:scenario.name,hook:scenario.hook,body,cta:'',casting:[{actor_id:'xiaodu',reason:'推进留货选择'},{actor_id:'owner',reason:'决定怎样收摊'}],source_ids:[],story_design:{hook:'为什么仍然留货',payoff:'履行答应的小事',beats},...(scenario.directions?{scene_directions:scenario.rawLines.map(line=>({line,actor_id:lines[line-1].startsWith('店主')?'owner':'xiaodu',action:'第'+line+'句独有的镜头动作',visible_actor_ids:['xiaodu','owner']}))}:{})}};}});
    const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'completed',job.error);assert.equal(calls,scenario.repair?2:1);
    const saved=await CloudDB.get(env,'projects',project.id);assert.deepEqual(saved.script.story_design.beats.map(beat=>beat.line),scenario.expected);
    for(const[index,line]of scenario.expected.entries()){const scene=saved.scenes[line-1];assert.equal(scene.direction.story_beat.action,beats[index].action);if(scenario.directions)assert.equal(scene.direction.action,'第'+scenario.rawLines[index]+'句独有的镜头动作');}
    if(scenario.name==='intentional identical replies')assert.deepEqual(saved.scenes.map(scene=>scene.text),['留。','留。','好。']);
  });
});

test('a beat attached to a removed legacy wrapper fails visibly without replacing the prior draft',async t=>{
  const env=await fixture(t);await call(env,'/api/settings',{llm:{api_key:'test-wrapper-key',model:'test-wrapper-model'}},'PATCH');
  const project=await call(env,'/api/projects',{name:'需要重新关联的节拍',format:'口播'}),before=await CloudDB.get(env,'projects',project.id);let calls=0;
  stub(t,{chatJSON:async()=>{calls++;return{model:'test-wrapper-model',data:{title:project.name,body:`小都：${CloudBranding.intro}\n小都：先把这张留货纸条看清楚。`,casting:[{actor_id:'xiaodu',reason:'提出问题'}],story_design:{beats:[{line:1,role:'hook',action:'拿起纸条',change:'出现新的疑问'}]},source_ids:[]}};}});
  const job=await drive(env,await call(env,'/api/jobs',{project_id:project.id,kind:'script'}));assert.equal(job.status,'failed');assert.match(job.error,/节拍.*已移除固定首尾/);assert.equal(calls,1);assert.deepEqual(await CloudDB.get(env,'projects',project.id),before);
});
