import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudSeries} from '../worker/series.js';
import {CloudGuestCast} from '../worker/guest-cast.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudStoryCraft} from '../worker/story-craft.js';
import {CloudDramaWriting} from '../worker/drama-writing.js';
import {CloudInspiration} from '../worker/inspiration.js';
import {CloudJobs} from '../worker/jobs.js';
import {buildTopicRequest,validateTopicBatch} from '../worker/topic-planning.js';
import {variedTopics} from './casting-topic-fixtures.mjs';

test('series pair a commissioning business owner with one external Zidu adviser while keeping existing series and supporting roles available',()=>{
  assert.deepEqual(CloudSeries.catalog.map(s=>s.id),['risk','loss','ledger','partners','family','work','trap','audit','trade','countdown','comeback','choice','fork']);
  assert.match(CloudSeries.relationship('accountantChen'),/子都.*外部.*受托/);
  for(const {id,cast,premise,engine} of CloudSeries.catalog){
    assert.equal(cast.length,2,id);
    const [client,adviser]=cast;
    assert.match(CloudSeries.relationship(client),/老板/,id);
    assert.match(CloudSeries.relationship(adviser),/子都.*外部.*受.*托/,id);
    assert.match(premise,/子都/,id);
    assert.equal(adviser,'xiaodu',id);
    assert.match(engine,/小都/,id);
  }
  assert.ok(CloudSeries.catalog.some(s=>s.examples.some(title=>title.includes('跨境'))));
  assert.match(CloudSeries.instructions,/不加第三人对白/);
  assert.match(CloudSeries.instructions,/拒绝/);
  const saved={settings:{series:{id:'work',episode:2,facts:'旧厂迁址'}}};
  const prior=[{episode:1,cast:['laborQin','hrNing'],facts:'周宁拿到了记录'}];
  const continuation=CloudSeries.context(saved,prior);
  assert.deepEqual(continuation.previous,prior);
  assert.ok(prior[0].cast.every(id=>continuation.characters.some(c=>c.id===id)));
});

test('home ideas use fresh six-slot briefs, never literal series examples, stored episodes or model-supplied series',async t=>{
  const calls=[];
  t.mock.method(CloudJobs,'llmJSON',async(_env,payload,prompt)=>{
    calls.push({payload,prompt});
    const kinds=calls.length===1?[...payload.kinds,'短剧','短剧']:Array(6).fill('短剧');
    return {items:kinds.map((kind,i)=>({kind,title:'新想法'+calls.length+'-'+i,note:'回到决定前',message:'写一条有角色互动的对话短剧。',series_id:'forged'}))};
  });
  const batch=await CloudInspiration.feed({});
  const {slots,characters}=calls[0].payload;
  assert.equal(slots.length,6);
  assert.equal(new Set(slots.map(s=>s.id)).size,6);
  assert.deepEqual(batch.items.map(item=>item.series_id),slots.map(s=>s.id));
  assert.ok(slots.every(s=>s.engine&&!s.examples&&!s.season));
  assert.ok(!calls[0].payload.series_context);
  const checkCast=({slots,characters})=>{
    const clients={餐饮门店:'chefZhou',商超零售:'owner',农业种植:'growerDu',医疗诊所:'doctorTang'};
    const expected=new Set(['xiaodu']);
    for(const slot of slots){
      const client=clients[slot.industry]||'founderZhe';
      assert.deepEqual(slot.cast,[client,'xiaodu']);
      expected.add(client);
      assert.doesNotMatch(slot.engine,/陈姐/);
    }
    assert.deepEqual(characters.map(c=>c.id).sort(),[...expected].sort());
    for(const actor of characters){
      assert.equal(actor.name,CloudSeries.characters.find(c=>c.id===actor.id).name);
      assert.match(actor.relationship,actor.id==='xiaodu'?/外部.*子都.*受托/:/客户老板.*委托子都/);
    }
  };
  checkCast({slots,characters});
  assert.match(calls[0].prompt,/不编造法条/);
  const avoid=batch.items.map(i=>i.title);
  for(const series of CloudSeries.catalog){
    const only=await CloudInspiration.feed({},{series_id:series.id,avoid});
    const last=calls.at(-1).payload;
    checkCast(last);
    assert.ok(only.items.every(x=>x.kind==='短剧'&&x.series_id===series.id));
    assert.ok(last.slots.every(s=>s.id===series.id));
    assert.deepEqual(last.avoid,avoid);
  }
  for(const id of [null,0,true,{},'','__proto__','unknown']){
    await assert.rejects(CloudInspiration.feed({},{series_id:id}),e=>e.status===400);
  }
  assert.equal(calls.length,CloudSeries.catalog.length+1);
});

const project={id:'story',revision:1,format:'短剧',settings:{story_workflow_version:2,creator_mode:'simple',series:{id:'fork',episode:2}},scenes:[],clips:[]};
const context={series_context:{series:CloudSeries.find('fork'),episode:2,previous:[{facts:'店主答应保留旧券',threads:'六号桌的单据'}],characters:CloudSeries.characters}};
test('creative and topic briefs treat prior facts as context and keep multiple proposals independent',()=>{
  const creative=CloudCreative.request(project,{user_message:'先讨论第二集的双结局短剧思路'},context);
  assert.equal(creative.read_only,true);
  assert.deepEqual(creative.series_context,context.series_context);
  assert.match(creative.task,/同一组角色/);
  assert.match(creative.task,/只作背景/);
  const opts={format:'短剧',content_type:'business_story',count:6,topic_scope:'broad'};
  const topics=buildTopicRequest(context,opts);
  assert.equal(topics.topic_scope,'focused');
  assert.match(topics.task,/同一集的备选/);
  assert.match(topics.diversity_requirements.scene_detail,/同一组角色/);
  assert.deepEqual(topics.series_context,context.series_context);
  const batch=variedTopics().map(item=>({...item,category:'operations'}));
  assert.equal(validateTopicBatch(batch,context,opts).length,6);
  assert.throws(()=>validateTopicBatch(batch,{},opts),/业务处境重复/);
  const normal=buildTopicRequest(context,{...opts,content_type:'brand_intro'});
  assert.ok(!normal.series_context);
  assert.doesNotMatch(normal.task,/双结局/);
});

test('both endings survive multi-part writing and shot-level review without imposing a second ending on ordinary stories',()=>{
  const guide=CloudStoryCraft.writingGuide(project);
  assert.match(guide.branches,/payoff.*bridge.*payoff/);
  const payload={task:'完整打磨',craft_policy:CloudStoryCraft.policy(project),...context,
    output_schema:{properties:{scene_directions:{items:{properties:{line:{}}}},story_design:{properties:{beats:{items:{properties:{line:{}}}}}}}}};
  CloudDramaWriting.configure(payload,'原来的剧本');
  assert.equal(payload.drama_production.dual_ending,true);
  assert.equal(payload.drama_production.episode,2);
  assert.equal(payload.original_drama_text,'原来的剧本');
  assert.match(payload.task,/payoff.*bridge.*payoff.*scene_cut=true/);
  const beats=['hook','payoff','bridge','payoff'].map((role,i)=>({role,line:i+1,action:'发生变化'+i,change:'不同结果'+i,because:'此前作出决定'}));
  const script={body:'店主：要签吗？\n小都：晚了。\n店主：这一次等等。\n小都：还有时间。',story_design:{beats}};
  const scenes=beats.map(({line})=>({id:'s'+line,direction:{line,scene_cut:line===3}}));
  const review=(settings=project.settings)=>CloudStoryCraft.quality({...project,settings,scenes,script}).checks.filter(c=>c.code.startsWith('CRAFT_FORK_'));
  assert.deepEqual(review(),[]);
  scenes[2].direction.scene_cut=false;
  assert.equal(review()[0].scene_id,'s3');
  beats[2].role='pressure';
  assert.equal(review()[0].code,'CRAFT_FORK_BRIDGE');
  beats.pop();
  assert.equal(review()[0].code,'CRAFT_FORK_OUTCOMES');
  assert.deepEqual(review({...project.settings,series:undefined}),[]);
});

test('branch headings are not speakers and professional aliases resolve to the original voiced roles',()=>{
  assert.equal(CloudDramaWriting.isDraft('第一集：开店。\n第二集：缺钱。\n第三集：散伙。'),false);
  const draft='共同起点：门店。\n律师：合同上写的什么？\n结局一：翻开旧合同。\n工商局：抬头怎么变了？\n回到起点：桌上还是那张纸。\n结局 B：再看一眼。\n律师：这张是草稿。';
  const lines=CloudDramaWriting.exactCast(draft,CloudGuestCast.actors);
  assert.deepEqual(lines,[
    {speaker:'lawyerLin',text:'合同上写的什么？'},
    {speaker:'marketLuo',text:'抬头怎么变了？'},
    {speaker:'lawyerLin',text:'这张是草稿。'}
  ]);
  assert.ok(CloudDramaWriting.check(draft,lines,CloudGuestCast.actors).ok);
  const scene={id:'s',actor_id:'lawyerLin',text:'合同上写的什么？',direction:{line:1}};
  const p={...project,script:{body:'律师：'+scene.text},scenes:[scene]};
  const source={project_id:p.id,status:'completed',project_revision:p.revision,id:'reply',result:{project_patch:p}};
  const quotes=[{id:'q',source_field:'body',source_role:'assistant',source_job_id:source.id,project_revision:p.revision,text:scene.text}];
  const [match]=CloudCreative.resolveQuotes(p,{quotes},{actors:CloudGuestCast.actors,quote_sources:[source]});
  assert.equal(match.binding.scene_id,'s');
  assert.equal(match.binding.script.prefix,'律师：');
});

test('HTTP mock from transient fork inspiration through approved script keeps both outcomes, cast and reset shot, without a media job',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'series-writing-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock-drama',XIAODU_LLM_API_KEY:'fake',XIAODU_STANDALONE:true});
  const cast=['xiaodu','lawyerLin','founderZhe'];
  const lines=[
    ['founderZhe','这一批先发了，验收的事以后再说。','阿哲按住运单。','hook'],
    ['lawyerLin','明天谁验货？这一格可还空着。','林律师指向空白。','setup'],
    ['founderZhe','先发！库房腾出来我才能接下一单。','阿哲签字。','turn'],
    ['xiaodu','车回来了，客户那头没安排人收货。','小都把退回的运单摊在桌上。','payoff'],
    ['lawyerLin','明天谁验货？这一格可还空着。','镜头回到阿哲签字前，林律师再次指向空白。','bridge'],
    ['founderZhe','先等一下，我给他们仓库打个电话。','阿哲放下笔。','turn'],
    ['xiaodu','库房得再占一天，明早倒是有人接货了。','小都把签收时间圈出来。','payoff']
  ];
  const original=lines.map(([id,text],i)=>(i===2?'结局一：直接发货。\n':i===4?'结局 B：回到签字前。\n':'')+
    ({founderZhe:'阿哲',lawyerLin:'律师',xiaodu:'小都'})[id]+'：'+text).join('\n');
  const script={title:'空着的验收栏',body:lines.map(([id,text])=>id+'：'+text).join('\n'),hook:'',cta:'',source_ids:[],
    casting:cast.map(actor_id=>({actor_id,reason:'共同商议发货'})),
    scene_directions:lines.map(([actor_id,,action],i)=>({line:i+1,actor_id,action,interaction:'另两人听完才点头。',visible_actor_ids:cast,
      setting:'仓库门口',camera:'中景',scene_cut:i===4,emotion:'担忧',intensity:2,motivation:'争取按时交货'})),
    story_design:{hook:'今天发不发',stake:'多占一天库房',setup:'空着的验收栏',turn:'阿哲决定确认时间',payoff:'有人接货',
      beats:lines.map(([,change,action,role],i)=>({line:i+1,role,action,change,because:'验收栏没有名字'}))}};
  const requests=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(String(url),'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
    const {messages}=JSON.parse(init.body),request=JSON.parse(messages.find(x=>x.role==='user').content);
    requests.push(request);
    let data;
    if(request.task==='home_inspiration'){
      assert.ok(request.slots.every(slot=>slot.id==='fork'&&slot.dual));
      data={items:Array.from({length:6},(_,i)=>({title:'谁来验收'+i,note:'验收栏少了一个名字',kind:'短剧',message:'请写一个双结局短剧，阿哲和林律师讨论要不要发货。'}))};
    }else if(request.question){
      data={intent:'script',body:original,operations:[],next_action:{type:'script',options:{revision_note:'保留运单和两种后果，打磨对话。'}}};
    }else data=script;
    return Response.json({model:'mock-drama',choices:[{finish_reason:'stop',message:{content:JSON.stringify(data)}}]});
  });
  async function call(path,data){
    const response=await CloudAPI.handle(new Request('https://test.example/api/'+path,data?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{}),env,{});
    assert.ok(response.ok);return response.json();
  }
  async function finish(job){
    for(let i=0;i<8&&['running','queued'].includes(job.status);i++)job=await call('jobs/'+job.id+'/advance',{});
    assert.equal(job.status,'completed',job.error);
    return job;
  }
  const {items:[idea]}=await call('inspiration',{series_id:'fork'});
  assert.equal((await env.DB.prepare('SELECT count(*) AS n FROM records').first()).n,0);
  const {id,revision}=await call('projects',{name:idea.title,format:idea.kind,settings:{creator_mode:'simple',series:{id:idea.series_id},production_brief:idea.message}});
  const draft=await finish(await call('jobs',{project_id:id,expected_revision:revision,kind:'creative',options:{mode:'ai',user_message:idea.message}}));
  assert.equal(draft.has_original_drama,true);
  await finish(await call('jobs',{project_id:id,expected_revision:draft.result.output_revision,kind:'script',
    request_id:'creative_'+draft.id+'_script',options:{mode:'ai',format:'短剧',duration:30,source_creative_job_id:draft.id,revision_note:draft.result.next_action.options.revision_note}}));
  const saved=await call('projects/'+id);
  assert.equal(requests.length,3);
  for(const request of requests.slice(1)){
    assert.equal(request.series_context.series.id,'fork');
    assert.ok(request.series_context.characters.some(c=>c.id==='lawyerLin'&&c.relationship));
    assert.ok(request.actors.some(a=>a.id==='lawyerLin'));
  }
  assert.equal(requests[2].original_drama_text,original);
  assert.equal(requests[2].drama_production.dual_ending,true);
  assert.deepEqual(saved.scenes.map(s=>[s.actor_id,s.text]),lines.map(([id,text])=>[id,text]));
  assert.deepEqual(saved.scenes.filter(s=>s.direction.story_beat.role==='payoff').map(s=>s.direction.line),[4,7]);
  assert.equal(saved.scenes[4].direction.scene_cut,true);
  assert.equal(saved.scenes[4].direction.story_beat.role,'bridge');
  assert.equal(saved.settings.actor_visual_snapshots.lawyerLin.visual_version_id,'lawyerLin_cinema_v6');
  assert.ok(!CloudStoryCraft.quality(saved).checks.some(c=>c.code.startsWith('CRAFT_FORK_')));
  assert.deepEqual((await CloudDB.list(env,'jobs')).map(j=>j.kind).sort(),['creative','script']);
});
