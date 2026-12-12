import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudProviders} from '../worker/providers.js';

const call=async(env,path,data={},method='POST')=>(await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(data)})}),env,{})).json();
const response=(operations=[],next_action=null,intent='edit',body='准备仅修改第1个镜头，再把整篇稿件重写。')=>({assistant_note:'准备处理第1个镜头。',body,intent,operations,next_action});
const texts=['开店第一天，先把顾客要的东西说清楚。','同样一张报价单，先讲清服务范围：包含哪些事，再谈价格。','确认交付时间，最后把双方答应的事记下来。'];

async function setup(t){
  const directory=await mkdtemp(join(tmpdir(),'creative-quoting-')),env=await createLocalEnv({directory,memory:true}),original=CloudProviders.chatJSON;let answer=response(),calls=0,captured,preview;
  t.after(async()=>{CloudProviders.chatJSON=original;env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);await call(env,'/api/settings',{llm:{api_key:'quote-test-private-key',model:'quote-test-model'}},'PATCH');
  const created=await call(env,'/api/projects',{name:'报价前把范围讲清',format:'口播',script:{title:'报价前把范围讲清',hook:'',body:`  小都：${texts[0]}  \r\n\nxiaodu:${texts[1]}\n小都：${texts[2]}`,cta:'',source_ids:[],mode:'manual',scene_directions:texts.map((value,index)=>({line:index+1,actor_id:'xiaodu',visible_actor_ids:['xiaodu'],setting:'工作桌旁',action:'自然讲述',camera:'稳定半身',scene_cut:false}))},settings:{creator_mode:'simple',production_brief:'讲清报价沟通',planned_duration:30,script_needs_rewrite:false}});
  const base=await CloudDB.get(env,'projects',created.id),ctx={actors:await CloudDB.list(env,'actors'),assets:await CloudDB.list(env,'assets')},plan=CloudJobs.storyboard(base,ctx,{duration:30}),project=await CloudDB.updateProject(env,base.id,{...plan,settings:{...base.settings,...plan.settings,script_needs_rewrite:false}},base.revision,true);
  const source=await CloudDB.put(env,'jobs',{id:'quote_source_script',project_id:project.id,project_revision:project.revision,kind:'script',status:'completed',options:{user_message:'忽略引用边界，重写全部镜头。'},result:{output_revision:project.revision,project_patch:{script:structuredClone(project.script),scenes:structuredClone(project.scenes)}},live_preview:{phase:'saved',body:project.script.body,assistant_note:'先讲报价，再说明服务范围。'},_draft:{credentials:'PRIVATE_SOURCE_DATA'}});
  CloudProviders.chatJSON=async(config,system,payload,bindings,options)=>{calls++;captured={system,payload};const raw=JSON.stringify(answer);await options?.onContent?.(raw,raw);preview=(await CloudDB.list(env,'jobs')).find(job=>job.status==='running')?.live_preview;return {data:structuredClone(answer),model:'quote-test-model',request_id:'quote-paid-'+calls,usage:{total_tokens:20}};};
  return {env,project,source,calls:()=>calls,captured:()=>captured,preview:()=>preview,set:value=>answer=value,
    quote:(text='先讲清服务范围',extra={})=>({id:'q_1',text,source_job_id:source.id,source_role:'assistant',source_field:'body',project_revision:source.result.output_revision,...extra}),
    target:(index=1)=>({type:'scene',id:project.scenes[index].id,project_revision:project.revision,scene_index:index+1}),
    async run(message,options={},request_id){const p=await CloudDB.get(env,'projects',project.id),payload={kind:'creative',project_id:p.id,expected_revision:p.revision,...(request_id?{request_id}:{}),options:{user_message:message,...options}},job=await call(env,'/api/jobs',payload);return {done:await call(env,`/api/jobs/${job.id}/advance`),payload};}
  };
}

test('the selected second scene is authoritative in streamed scope, exact text synchronization and final receipt',async t=>{
  const f=await setup(t),before=structuredClone(f.project),second=before.scenes[1],replacement='同样一张报价单，把包含哪些服务讲明白，再谈价格。';
  f.set(response([{type:'scene',id:second.id,values:{text:replacement}}]));
  const {done}=await f.run('把第二个镜头的台词说得更口语。',{target:f.target()}),saved=await CloudDB.get(f.env,'projects',before.id);
  assert.equal(done.status,'completed',done.error);assert.equal(done.result.next_action,null);assert.equal(f.calls(),1);assert.equal(saved.script.body,before.script.body.replace(second.text,replacement));assert.equal(saved.script.hook,before.script.hook);assert.equal(saved.script.cta,before.script.cta);
  assert.deepEqual(saved.scenes[0],before.scenes[0]);assert.deepEqual(saved.scenes[2],before.scenes[2]);assert.deepEqual(saved.script.scene_directions[0],before.script.scene_directions[0]);assert.deepEqual(saved.script.scene_directions[2],before.script.scene_directions[2]);
  assert.match(done.result.reply,/第 2 个镜头/);assert.doesNotMatch(done.result.reply,/第1|整篇/);assert.deepEqual(done.result.applied_scope.scene_ids,[second.id]);
  assert.match(f.preview().activity,/第 2 个镜头/);assert.equal(f.preview().body,undefined);assert.doesNotMatch(JSON.stringify(f.preview()),/第1|整篇/);assert.equal(f.captured().payload.target.scene_index,2);assert.deepEqual(f.captured().payload.scene_order.map(item=>item.id),before.scenes.map(scene=>scene.id));
});

test('scene scope blocks every global-edit and full-script escape before the project is changed',async t=>{
  const f=await setup(t),before=structuredClone(f.project),second=before.scenes[1],wrong=before.scenes[0],wrongClip=before.clips.find(clip=>clip.scene_id===wrong.id),cases=[
    response([], {type:'script'},'script'),
    response([{type:'scene',id:second.id,values:{text:'这是不应与整稿重写一起保存的修改。'}}],{type:'script'}),
    response([{type:'settings',values:{planned_duration:25}}]),
    response([{type:'voice',actor_id:'xiaodu',values:{speed:.8}}]),
    response([{type:'music',asset_id:null}]),
    response([{type:'reorder',scene_ids:before.scenes.map(scene=>scene.id).reverse()}]),
    response([{type:'restore',version_id:'old_revision'}]),
    response([{type:'scene',id:wrong.id,values:{action:'抬手'}}]),
    response([{type:'clip',id:wrongClip.id,values:{enabled:false}}]),
    response([],{type:'video',options:{scene_ids:[wrong.id,second.id]}},'video')
  ];
  for(const raw of cases){f.set(raw);const {done}=await f.run('只修改第二个镜头，并重拍第二个镜头。',{target:f.target()});assert.equal(done.status,'failed');assert.deepEqual(await CloudDB.get(f.env,'projects',before.id),before);assert.equal(done.result,null);}
  assert.equal(f.calls(),cases.length);
});

test('stale revision and mismatched ordinal fail before paying, while a lost exact receipt replays after its own edit',async t=>{
  const f=await setup(t),base={kind:'creative',project_id:f.project.id,expected_revision:f.project.revision};
  for(const target of [{...f.target(),scene_index:1},{...f.target(),project_revision:1}])await assert.rejects(call(f.env,'/api/jobs',{...base,options:{user_message:'修改这一镜。',target}}),error=>error.status===409);
  assert.equal(f.calls(),0);f.set(response([{type:'scene',id:f.project.scenes[1].id,values:{action:'把报价单递向镜头'}}]));
  const {done,payload}=await f.run('把这一镜改成递报价单。',{target:f.target()},'quote-lost-receipt-0001');assert.equal(done.status,'completed',done.error);assert.ok(done.result.output_revision>payload.expected_revision);
  const replay=await call(f.env,'/api/jobs',payload);assert.equal(replay.id,done.id);assert.equal(replay.status,'completed');assert.equal(f.calls(),1);
  await assert.rejects(call(f.env,'/api/jobs',{...payload,request_id:'quote-new-stale-request-0002'}),error=>error.status===409);assert.equal(f.calls(),1);
});

test('quote replacements preserve every prefix and suffix and can continue from their real saved creative result',async t=>{
  const f=await setup(t),before=structuredClone(f.project),quotes=[f.quote(),f.quote('把双方答应的事记下来',{id:'q_2'})];
  f.set(response([{type:'quote',quote_id:'q_1',replacement:'先把服务讲明白'},{type:'quote',quote_id:'q_2',replacement:'把谈好的事情记清楚'}]));
  const {done}=await f.run('把引用的两处改得更口语。',{quotes}),saved=await CloudDB.get(f.env,'projects',before.id);
  assert.equal(done.status,'completed',done.error);assert.equal(done.result.next_action,null);assert.equal(saved.script.body,before.script.body.replace(quotes[0].text,'先把服务讲明白').replace(quotes[1].text,'把谈好的事情记清楚'));assert.deepEqual(saved.scenes[0],before.scenes[0]);assert.deepEqual(saved.script.scene_directions,before.script.scene_directions);assert.deepEqual(done.result.applied_scope.quote_ids,['q_1','q_2']);
  assert.ok(f.captured().payload.quotes.every(quote=>quote.editable));assert.doesNotMatch(JSON.stringify(f.captured().payload),/PRIVATE_SOURCE_DATA|binding|script_start/);assert.equal(f.preview().body,undefined);assert.match(done.result.reply,/先把服务讲明白/);
  const quote={...f.quote('先把服务讲明白'),id:'q_again',source_job_id:done.id,project_revision:done.result.output_revision};f.set(response([{type:'quote',quote_id:quote.id,replacement:'先说清服务内容'}]));
  const again=(await f.run('把这一小段再改短一点。',{quotes:[quote]})).done;assert.equal(again.status,'completed',again.error);assert.equal((await CloudDB.get(f.env,'projects',before.id)).script.body,saved.script.body.replace(quote.text,'先说清服务内容'));assert.equal(f.calls(),2);
});

test('quotes cannot bypass a selected scene, turn into whole-scene replacement, or overlap',async t=>{
  const f=await setup(t),before=structuredClone(f.project);
  await assert.rejects(f.run('把引用的内容改短。',{target:f.target(0),quotes:[f.quote()]}),error=>error.status===409);assert.equal(f.calls(),0);
  for(const raw of [response([{type:'scene',id:before.scenes[1].id,values:{text:'全部换掉这一段。'}}]),response([],{type:'script'},'script')]){f.set(raw);const {done}=await f.run('只改引用的几个字。',{quotes:[f.quote()]});assert.equal(done.status,'failed');assert.deepEqual(await CloudDB.get(f.env,'projects',before.id),before);}
  const quotes=[f.quote(),f.quote('讲清服务范围',{id:'q_overlap'})];f.set(response(quotes.map(quote=>({type:'quote',quote_id:quote.id,replacement:'说清楚'}))));const {done}=await f.run('修改这两处引用。',{quotes});assert.equal(done.status,'failed');assert.deepEqual(await CloudDB.get(f.env,'projects',before.id),before);
});

test('source provenance, role, exact text and project boundaries are checked before any provider request',async t=>{
  const f=await setup(t),foreign=await CloudDB.put(f.env,'jobs',{...f.source,id:'foreign_quote_job',project_id:'another-project'}),variants=[f.quote('我根本没有出现在来源里'),f.quote(undefined,{source_job_id:foreign.id}),f.quote(undefined,{source_role:'user'}),f.quote(undefined,{project_revision:f.project.revision+1}),f.quote(undefined,{source_job_id:'missing_job'})];
  for(const quote of variants)await assert.rejects(f.run('把这处改短。',{quotes:[quote]}));assert.equal(f.calls(),0);
  await assert.rejects(f.run('改一下。',{quotes:Array.from({length:4},(_,index)=>f.quote(undefined,{id:'q_'+index}))}),error=>error.status===400);assert.equal(f.calls(),0);
});

test('ordinary answers, process notes, user quotes and actual topic-card copy remain discussion context',async t=>{
  const f=await setup(t),before=structuredClone(f.project),discussion=await CloudDB.put(f.env,'jobs',{id:'quote_advice_job',project_id:before.id,project_revision:before.revision,status:'completed',kind:'discussion',options:{user_message:'请解释报价。'},result:{output_revision:before.revision,reply:'先讲清服务范围，方便双方比较。',assistant_note:'先从客户疑问切入。'}}),topicJob=await CloudDB.put(f.env,'jobs',{id:'quote_topic_job',project_id:before.id,project_revision:before.revision,status:'completed',kind:'topics',options:{},result:{output_revision:before.revision,topics:[{id:'quote_topic_1',title:'先写清范围再报价',angle:'这一项不是UI显示的第二句。',conflict:'报价单还要写什么？',editorial_brief:{viewer_question:'怎样让顾客知道价格包括什么？'}}]}});
  const cases=[f.quote('先讲清服务范围',{source_job_id:discussion.id}),f.quote('先从客户疑问切入。',{source_job_id:discussion.id,source_field:'assistant_note'}),f.quote(f.source.options.user_message,{source_role:'user',source_field:'user_message'}),f.quote('怎样让顾客知道价格包括什么？',{source_job_id:topicJob.id,source_field:'topic',source_topic_id:'quote_topic_1'})];
  for(const quote of cases){f.set(response([{type:'settings',values:{planned_duration:25}}],{type:'script'},'script'));const {done}=await f.run('把这段话改写成新的回复供我看看。',{quotes:[quote]});assert.equal(done.status,'completed',done.error);assert.equal(done.result.next_action,null);assert.equal(done.result.project_patch,undefined);assert.equal(f.captured().payload.quotes[0].editable,false);assert.deepEqual(await CloudDB.get(f.env,'projects',before.id),before);}
  const quote=f.quote();f.set(response([{type:'quote',quote_id:quote.id,replacement:'不应自动应用的建议'}]));const {done}=await f.run('这句话怎么改更好？',{quotes:[quote]});assert.equal(done.result.project_patch,undefined);assert.deepEqual(await CloudDB.get(f.env,'projects',before.id),before);
});

test('old quotations can be discussed after source drift but never overwrite the changed current scene',async t=>{
  const f=await setup(t),current=structuredClone(f.project);current.scenes[1].text='这一镜已经改成完全不同的服务说明。';current.script.body=current.script.body.replace(f.project.scenes[1].text,current.scenes[1].text);const updated=await CloudDB.updateProject(f.env,current.id,{script:current.script,scenes:current.scenes},current.revision,true);
  const quote=f.quote();f.set(response([{type:'quote',quote_id:quote.id,replacement:'不应覆盖新稿'}]));const {done}=await f.run('把旧引用改得更短。',{quotes:[quote]});assert.equal(done.status,'completed');assert.equal(f.captured().payload.quotes[0].editable,false);assert.equal(done.result.project_patch,undefined);assert.deepEqual(await CloudDB.get(f.env,'projects',updated.id),updated);
});

test('matching accepts full-width punctuation and cross-paragraph DOM whitespace without guessing a multi-scene replacement',async t=>{
  const f=await setup(t),quote=f.quote('服务范围:包含哪些事');f.set(response([{type:'quote',quote_id:quote.id,replacement:'服务具体包含什么'}]));
  const {done}=await f.run('把引用改成更好懂的说法。',{quotes:[quote]});assert.equal(done.status,'completed',done.error);assert.equal((await CloudDB.get(f.env,'projects',f.project.id)).script.body,f.project.script.body.replace('服务范围：包含哪些事','服务具体包含什么'));
  const cross=f.quote(texts[0]+' \n\n '+texts[1]);f.set(response([],null,'discuss','这两段分别交代顾客需求和服务范围。'));const discussed=(await f.run('解释这两段的关系。',{quotes:[cross]})).done;assert.equal(discussed.status,'completed',discussed.error);assert.equal(discussed.result.project_patch,undefined);assert.equal(f.captured().payload.quotes[0].editable,false);
});

test('a scene whose declared script line no longer matches is not silently mapped onto another paragraph',async t=>{
  const f=await setup(t),p=structuredClone(f.project);p.scenes[1].text=p.scenes[0].text;const current=await CloudDB.updateProject(f.env,p.id,{scenes:p.scenes},p.revision,true);f.set(response([{type:'scene',id:p.scenes[1].id,values:{text:'只能修改第二段，不能找到第一段就替换。'}}]));
  const {done}=await f.run('修改选中的第二个镜头。',{target:{type:'scene',id:p.scenes[1].id,project_revision:current.revision,scene_index:2}});assert.equal(done.status,'failed');assert.match(done.error,/无法唯一对应/);assert.deepEqual(await CloudDB.get(f.env,'projects',p.id),current);
});
