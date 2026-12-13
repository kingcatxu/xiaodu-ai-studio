import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';

const idea='你整个短剧思路';
const plan='第一集在店里拍，老板掏出私人收款码，小都按住纸卡提醒他核对合同。两个人在柜台前对话。';
const go='你先做一集';
const note='第一集围绕老板和小都核对收款信息写一段轻剧情短剧。';
const solo='不要短剧了，改成小都单人口播。';
const cast=['owner','xiaodu'];
const dialogue=[
  ['owner','第一笔款来了，我把这个码发过去？'],
  ['xiaodu','等会儿，合同上写的是谁的名字？'],
  ['owner','是公司。哎，我拿成自己的码了！'],
  ['xiaodu','把约好的收款信息拿出来，咱们再对一遍。']
];
const monologue=[['xiaodu','收到第一笔钱，先看看合同。'],['xiaodu','把收款信息对清楚，再把纸卡递出去。']];

function script(lines=dialogue,actors=cast){
  return {
    title:'第一笔款',body:lines.map(([id,text],i)=>(!i&&id==='xiaodu'?'小都':id)+'：'+text).join('\n'),hook:'',cta:'',source_ids:[],
    casting:actors.map(actor_id=>({actor_id,reason:actor_id==='owner'?'递出纸卡':'核对收款人'})),
    scene_directions:lines.map(([actor_id],i)=>({line:i+1,actor_id,visible_actor_ids:actors,setting:'收银台前',
      action:actor_id==='owner'?'店主递出纸卡':'小都指着合同',camera:'中景',scene_cut:false})),
    story_design:{hook:'这张码能发过去吗',payoff:'核对收款信息'}
  };
}

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'drama-continuity-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);
  const call=async(path,data,method='POST')=>(await CloudAPI.handle(new Request('https://studio.example/api/'+path,{
    method,headers:{'content-type':'application/json'},body:JSON.stringify(data)
  }),env,{})).json();
  t.mock.method(globalThis,'fetch',async()=>assert.fail('Unexpected network request'));
  return {env,call};
}

async function conversation(t,{last=go,revision=note,answers=[script()],legacyFormat='口播',firstDraft='先写第一集《第一笔款》。'}={}){
  const {env,call}=await fixture(t);
  const requests=[];
  const replies=[
    {body:plan,intent:'discuss',operations:[],next_action:null},
    {body:firstDraft,intent:'script',operations:[],next_action:revision?{type:'script',options:{revision_note:revision}}:null},
    ...answers
  ];
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push({system,payload:structuredClone(payload)});
    const data=replies.shift();
    assert.ok(data,'Unexpected extra generation');
    return {data:structuredClone(data),model:config.model,request_id:'drama-'+requests.length,usage:{total_tokens:12}};
  });
  await call('settings',{llm:{api_key:'fixture-only',model:'mock-drama'}},'PATCH');
  const {id}=await call('projects',{name:'第一笔款',format:legacyFormat,settings:{creator_mode:'simple',
    production_brief:'给新店老板讲第一笔收款',content_type:'business_story',planned_duration:30,casting_mode:'auto'}});
  const read=()=>CloudDB.get(env,'projects',id);
  const drive=async job=>{
    for(let i=0;i<5&&['running','queued'].includes(job.status);i++)job=await call('jobs/'+job.id+'/advance');
    return job;
  };
  const history=[];
  async function turn(message){
    const current=await read();
    const job=await drive(await call('jobs',{kind:'creative',project_id:id,expected_revision:current.revision,
      options:{mode:'ai',user_message:message,conversation_context:history}}));
    assert.equal(job.status,'completed',job.error);
    history.push({role:'user',content:message},{role:'assistant',content:job.result.reply});
    return job;
  }
  assert.equal((await turn(idea)).result.next_action,null);
  const parent=await turn(last),before=await read();
  assert.equal(parent.result.next_action?.type,'script');
  // Simulate a tab that still posts the old default format. Only the
  // conversation and its approved parent carry the user's current intent.
  const payload={kind:'script',project_id:id,expected_revision:parent.result.output_revision,
    request_id:'creative_'+parent.id+'_script',options:{mode:'ai',format:legacyFormat,content_type:'business_story',
      casting_mode:'auto',duration:30,source_creative_job_id:parent.id,
      revision_note:parent.result.next_action.options.revision_note}};
  const done=await drive(await call('jobs',payload));
  return {requests,done,read,before,call,payload,drive,parent,replies};
}

function assertDrama(project){
  assert.equal(project.format,'短剧');
  assert.equal(project.settings.content_type,'business_story');
  assert.deepEqual(project.scenes.map(scene=>[scene.actor_id,scene.text]),dialogue);
  assert.ok(project.scenes.some(scene=>cast.every(id=>scene.visible_actor_ids.includes(id))));
}

const restaurantCast=['chefZhou','operatorLan','xiaodu'];
const restaurant=[
  ['operatorLan','周哥，今天团购套餐卖了86单，后台显示新客涨了不少！'],
  ['chefZhou','你先看这张小票，再看冰柜，今天送来的牛肉怎么少了一大半？'],
  ['operatorLan','页面写着牛肉加量30%，我总不能给客人少盛吧？'],
  ['chefZhou','供应商今早每斤涨了四块，我手里这张成本表还是上周的。'],
  ['operatorLan','等等，配菜也免费续，续出去那几盘我还没填进表里。'],
  ['xiaodu','先别急着开下一轮，把这笔团购核销单给我看一下。'],
  ['operatorLan','平台补贴今晚结束，明天每份到手就少两块六。'],
  ['chefZhou','我只盯着营业额，忙到最后真是给锅气打工了。'],
  ['xiaodu','把食材成本和平台费用一项项摊开，先看明天每份能剩多少。'],
  ['chefZhou','已经卖掉的照旧，明天的套餐先限量50份，牛肉加量做成加价购。'],
  ['operatorLan','我同步改页面，把免费续配菜的规则也写清楚。'],
  ['chefZhou','明天收档别只给我报单量，把复购和毛利一起拿来。']
];
const restaurantDraft='【卖得越多，怎么越不赚钱？】\n场景：小餐馆收档。\n'+restaurant.map(([id,text])=>({chefZhou:'老周',operatorLan:'阿岚',xiaodu:'小都'})[id]+'：'+text).join('\n');
const summary=()=>script([['chefZhou','卖了86单却没钱。'],['operatorLan','补贴结束了。'],['xiaodu','记得算成本。']],restaurantCast);
const episode={last:'帮我写一条经营情景短剧',firstDraft:restaurantDraft,revision:'让老周和阿岚围绕团购套餐发生冲突'};

test('a complete creative reply survives legacy 30s options and is timed into consecutive parts',async t=>{
  const {parent,done,requests,read,call}=await conversation(t,{...episode,answers:[script(restaurant,restaurantCast)]});
  assert.equal(parent.has_original_drama,true);
  assert.equal(done.status,'completed',done.error);
  const writing=requests[2].payload;
  assert.equal(writing.original_drama_text,restaurantDraft);
  assert.equal(writing.original_script.body,restaurantDraft);
  assert.equal(writing.speech_budget,undefined);
  assert.equal(writing.target_duration_seconds,undefined);
  assert.doesNotMatch(writing.requirements,/105 净字|目标 30 秒/);
  assert.equal(writing.output_schema.properties.scene_directions,undefined);
  assert.equal(writing.output_schema.properties.gestures.maxItems,60);
  assert.equal(writing.writing_stage,'writer_draft');
  assert.equal(requests.length,3);
  const project=await read(),plan=project.script.drama_plan;
  assert.deepEqual(project.scenes.map(row=>[row.actor_id,row.text]),restaurant);
  assert.equal(project.script.dialogue_unchanged,true);
  assert.ok(plan.duration_seconds>45&&plan.parts.length>=2);
  assert.deepEqual(project.scenes.map(s=>s.duration),plan.line_seconds);
  assert.equal(plan.parts.at(-1).last_line,restaurant.length);
  assert.equal(plan.duration_seconds,project.scenes.reduce((a,s)=>a+s.duration,0));
  await call('projects/'+project.id+'/simple-prepare',{expected_revision:project.revision,accept_script:true,delegate_visuals:true});
});

test('a second summary cannot replace the restaurant scene, even if all three characters still speak',async t=>{
  const {parent,done,requests,read}=await conversation(t,{...episode,answers:[summary(),summary()]});
  assert.equal(done.status,'completed',done.error);
  assert.equal(requests[3].payload.repair.reason,'lost_story');
  assert.equal(requests[3].payload.original_drama_text,parent.result.reply);
  assert.equal(requests.length,4);
  const p=await read();
  assert.equal(p.script.original_dialogue_restored,true);
  assert.deepEqual(p.scenes.map(row=>[row.actor_id,row.text]),restaurant);
});

test('the previous original can be polished by reference with no video, no cross-project reads or extra calls',async t=>{
  const {parent,read,call,requests,drive,replies}=await conversation(t,{...episode,answers:[script(restaurant,restaurantCast)]});
  const p=await read(),second=await call('projects',{name:'another',format:'短剧',settings:{creator_mode:'simple'}});
  const options={mode:'ai',format:'短剧',original_drama_job_id:parent.id,duration:30};
  await assert.rejects(call('jobs',{project_id:second.id,kind:'script',options}),e=>e.status===409);
  await assert.rejects(call('jobs',{project_id:p.id,kind:'video',options}),e=>e.status===400);
  replies.push(script(restaurant,restaurantCast));
  const submitted={request_id:'polish_first_draft_001',kind:'script',project_id:p.id,expected_revision:p.revision,options};
  const result=await drive(await call('jobs',submitted));
  assert.equal(result.status,'completed',result.error);
  assert.equal(requests.at(-1).payload.original_drama_text,restaurantDraft);
  assert.equal((await call('jobs',submitted)).id,result.id);
  assert.equal(requests.length,4);
  assert.deepEqual(result.steps.map(s=>s.kind),['script','storyboard']);
});

test('a long line stays with the original actor and beats are remapped without losing words',async t=>{
  const text='牛肉每斤涨了四块，配菜还免费续，我越想越觉得不对劲。'.repeat(4);
  const answer=script([['owner',text],['xiaodu','咱俩把昨天那两张票找出来。']]);
  answer.story_design.beats=[{line:2,role:'turn',action:'抽出小票'}];
  const {done,read,requests}=await conversation(t,{answers:[answer]});
  assert.equal(done.status,'completed',done.error);
  const p=await read();
  assert.equal(requests.length,3);
  assert.ok(p.scenes.length>2);
  assert.equal(p.scenes.filter(row=>row.actor_id==='owner').map(row=>row.text).join(''),text);
  assert.equal(p.script.story_design.beats[0].line,p.scenes.length);
  assert.equal(p.scenes.at(-1).direction.story_beat.role,'turn');
});

test('home creation respects a chosen format without treating comparisons or negations as choices',async t=>{
  const {call}=await fixture(t);
  for(const [request_id,production_brief,expected] of [
    ['choose','帮我做一集小都和老板的短剧','短剧'],
    ['avoid','我想要口播，不要短剧','口播'],
    ['compare','短剧和口播哪种好？','口播']
  ]){
    const input={request_id,name:'第一笔款',format:'口播',settings:{creator_mode:'simple',production_brief}};
    const project=await call('projects',input);
    assert.equal(project.format,expected,production_brief);
    assert.equal((await call('projects',input)).id,project.id);
  }
});

test('a discussion followed by “你先做一集” carries the drama into writing, casting and shot preparation',async t=>{
  const {done,read,requests,payload,call}=await conversation(t);
  const writing=requests[2].payload;
  assert.equal(writing.format,'短剧');
  assert.equal(writing.content_type,'business_story');
  assert.ok(cast.every(id=>writing.actors.some(actor=>actor.id===id)));
  assert.ok(writing.conversation_context.some(m=>m.role==='user'&&m.content===idea));
  assert.ok(writing.conversation_context.some(m=>m.role==='assistant'&&m.content===plan));
  assert.doesNotMatch(writing.casting_requirements,/只有小都一人主讲/);
  assert.equal(done.status,'completed',done.error);
  assertDrama(await read());
  assert.equal((await call('jobs',payload)).id,done.id);
  assert.equal(requests.length,3,'replaying the child cannot generate a second script');
});

test('two visible actors with only one speaker need a real dialogue repair',async t=>{
  const {done,requests,read}=await conversation(t,{answers:[script(monologue),script()]});
  assert.equal(requests.length,4);
  assert.equal(requests[3].payload.repair.reason,'missing_dialogue');
  assert.equal(done.status,'completed',done.error);
  assertDrama(await read());
});

test('an explicit request to shorten a long script cannot silently turn a drama into a monologue',async t=>{
  const long=script(dialogue.map(([id,text])=>[id,text.repeat(2)]));
  const {done,requests,before,read}=await conversation(t,{last:'这集短剧请控制在30秒',answers:[long,script(monologue)]});
  assert.equal(requests.length,4);
  assert.ok(requests[3].payload.repair.measured.body_characters>105);
  assert.equal(done.status,'failed');
  assert.equal(done.drama_requires_rewrite,true);
  assert.deepEqual(await read(),before);
});

test('two monologues do not overwrite the project or enter a paid retry loop',async t=>{
  const {done,before,read,requests,call}=await conversation(t,{answers:[script(monologue,['xiaodu']),script(monologue,['xiaodu'])]});
  assert.equal(requests.length,4);
  assert.equal(done.status,'failed');
  assert.equal(done.drama_requires_rewrite,true);
  const reloaded=await call('jobs/'+done.id,undefined,'GET');
  assert.equal(reloaded.drama_requires_rewrite,true);
  assert.equal(reloaded.script_recovery,undefined);
  assert.deepEqual(await read(),before);
  await call('jobs/'+done.id+'/advance');
  await assert.rejects(call('jobs/'+done.id+'/retry'),error=>error.status===409);
  assert.equal(requests.length,4);
});

test('the latest explicit request for a solo voiceover supersedes the earlier drama discussion',async t=>{
  const {done,requests,read}=await conversation(t,{legacyFormat:'短剧',last:solo,revision:solo,answers:[script(monologue,['xiaodu'])]});
  assert.equal(done.status,'completed',done.error);
  assert.equal(requests.length,3);
  assert.equal(requests[2].payload.format,'口播');
  assert.deepEqual(requests[2].payload.actors.map(a=>a.id),['xiaodu']);
  assert.equal((await read()).format,'口播');
});

test('a drama identified only from earlier turns keeps its speakers through voice synthesis',async t=>{
  const {done,read,call,drive}=await conversation(t,{revision:null});
  assert.equal(done.status,'completed',done.error);
  const project=await read(),spoken=[];
  assertDrama(project);
  await call('settings',{tts:{model:'doubao-seed-tts-3.0',api_key:'fixture-speech-only'}},'PATCH');
  t.mock.method(CloudProviders,'speech',async(config,{actor,text})=>{
    spoken.push([actor.id,text]);
    return {bytes:new Uint8Array([1,2,3]),mime:'audio/mpeg',duration:4,voice_id:actor.voice.voiceId,model:config.model};
  });
  await call('projects/'+project.id+'/simple-prepare',{expected_revision:project.revision,accept_script:true,delegate_visuals:true});
  const voice=await drive(await call('jobs',{project_id:project.id,kind:'voice',expected_revision:project.revision}));
  assert.equal(voice.status,'completed',voice.error);
  assert.deepEqual(spoken,dialogue);
});
