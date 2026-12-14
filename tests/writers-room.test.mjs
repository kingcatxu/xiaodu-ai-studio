import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudDB} from '../worker/db.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudPerformance} from '../worker/performance.js';
import {CloudWritersRoom} from '../worker/writers-room.js';

const lines=['药房的六万你替我催一催。','回签只认了九家，五万四。','开业那天，我跟他客气了几句。','您能具体描述一下当时的情况吗？','我说这块招牌算我送的。','那我把签过的九家先递过去。','电话我打。'];
const speaker=i=>i%2?'xiaodu':'owner';
const body=lines.map((l,i)=>speaker(i)+'：'+l).join('\n');
const alternative='那天，您原话怎么说的？';
const draft={assistant_note:'从老板怕打的电话开始。',title:'师父接电话了',body,source_ids:[],notes:'',
  commission:'招牌厂委托子都催款。',service:'先核对回签一致的九家。',turn:'争议款分开处理，方总自己拨电话。',
  facts:['药房仅回签了五万四。'],gestures:[{line:3,action:'抠桌边的胶'}],
  roles:[{actor_id:'owner',goal:'催款',private_context:'师父借钱买机器',cue_line:3},
    {actor_id:'xiaodu',goal:'核对争议',private_context:'约了药房会计',cue_line:4}]};
const phases=['writer_draft','writer_first','writer_second','writer_edit','writer_stage'];
function response(stage){
  if(stage==='writer_draft')return draft;
  if(stage==='writer_first')return {reaction:'搓着衣角',alternative:'那天喝多了。'};
  if(stage==='writer_second')return {reaction:'等他把话说完',alternative};
  if(stage==='writer_edit')return {edits:[{line:4,original:lines[3],text:alternative,reason:'口吻'}],note:'秘密备注'};
  if(stage==='writer_stage')return {body:'不准替换的台词',summary:'十块招牌，老师傅只肯认九块？',
    story_design:{turn:'老板说出了当初的约定',beats:[{line:3,role:'pressure',action:'抠胶',change:'顾问注意到迟疑',because:'问到当日'}]},
    scene_directions:lines.map((_,i)=>({line:i+1,visible_actor_ids:['owner','xiaodu'],setting:'招牌厂办公室',
      action:i===2?'抠桌边的胶':'坐在桌前',camera:'双人中景',interaction:'听对方说完再抬头',emotion:'不甘',intensity:2,motivation:'留住交情'}))};
  assert.fail('unexpected request '+stage);
}
test('a lost optional request is retired once, then resume uses the stored draft',async t=>{
  const {job,calls,post,env,advance,finish}=await fixture(t);
  await advance();
  const state=await CloudDB.get(env,'jobs',job.id);
  state._external_inflight={kind:'script',attempt:'writer_first'};
  state._lease='lost';state._lease_until=1;
  await CloudDB.put(env,'jobs',state);
  const stopped=await advance();
  assert.equal(stopped.status,'failed');
  assert.equal(calls.length,1);
  assert.match(stopped.error,/跳过/);
  const retry=await post('jobs/'+job.id+'/retry',{});
  assert.equal(retry.status,'queued');
  await advance();
  const p=await finish();
  assert.equal(p.script.writers_room.readers,1);
  assert.deepEqual(calls.map(x=>x.payload.writing_stage),phases.filter(s=>s!=='writer_first'));
});
test('a verbatim assignment cannot swap the speakers or silently revise punctuation',async t=>{
  const original=body.replaceAll('owner：','店主：').replaceAll('xiaodu：','小都：');
  const {finish,calls}=await fixture(t,()=>({title:'招牌',body:body.replace('owner：','xiaodu：').replace('原话','旧话'),source_ids:[]}),
    {user_message:'逐字保留原话和说话人',original_drama_text:original});
  const {script}=await finish();
  assert.equal(script.body,body);
  assert.equal(calls.length,1);
  assert.equal(script.writers_room,undefined);
});
async function fixture(t,override=()=>{},options={}){
  const directory=await mkdtemp(join(tmpdir(),'writer-room-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock',XIAODU_LLM_API_KEY:'fixture-only',XIAODU_STANDALONE:true});
  const calls=[];
  t.mock.method(globalThis,'fetch',async()=>assert.fail('no external calls'));
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload,env,options)=>{
    calls.push({system,payload,profile:options.profile});
    const stage=payload.writing_stage;
    const value=override(stage,payload)??response(stage);
    return {model:'mock',data:{...value,reasoning_content:'隐藏回答'},usage:{total_tokens:40},request_id:stage||'repair'};
  });
  const post=async(path,value,method='POST')=>{
    const r=await CloudAPI.handle(new Request('http://studio.invalid/api/'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(value)}),env,{});
    const j=await r.json();assert.ok(r.ok,JSON.stringify(j));return j;
  };
  const p=await post('projects',{name:'试读样片',format:'短剧',settings:{creator_mode:'simple'}});
  let job=await post('jobs',{kind:'script',project_id:p.id,expected_revision:p.revision,options:{mode:'ai',format:'短剧',user_message:'写招牌厂委托子都催款的短剧',...options}});
  const advance=async()=>{
    const before=calls.length;
    job=await post('jobs/'+job.id+'/advance',{});
    assert.ok(calls.length-before<=1);
    assert.doesNotMatch(JSON.stringify(job),/师父借钱买机器|约了药房会计|隐藏回答|秘密备注|搓着衣角|_script_responses/);
    return job;
  };
  const finish=async()=>{
    for(let n=0;n<9&&['running','queued'].includes(job.status);n++)await advance();
    assert.equal(job.status,'completed',String(job.error));
    return CloudDB.get(env,'projects',p.id);
  };
  return {p,env,post,job,calls,advance,finish};
}
test('the existing director call indexes edited dialogue without publishing the stage notes',async t=>{
  const {finish,calls}=await fixture(t,(kind,payload)=>{
    if(kind==='writer_draft')return {...draft,pivot:'NOT_FOR_ACTORS'};
    assert.doesNotMatch(JSON.stringify(payload),/NOT_FOR_ACTORS/);
    if(kind==='writer_stage'){
      assert.ok(payload.output_schema.required.includes('decision'));
      return {...response(kind),decision:{goal:'药房的六万',obstacle:'原话怎么说的',intervention:'签过的九家',choice:'电话我打',open:'none',extra:'NOT_FOR_VIEWERS'}};
    }
  });
  const saved=await finish();
  assert.deepEqual(calls.map(c=>c.payload.writing_stage),phases);
  assert.deepEqual(saved.script.writers_room.decision,{goal:1,obstacle:4,intervention:6,choice:7,open:''});
  assert.doesNotMatch(JSON.stringify(saved),/NOT_FOR_VIEWERS|NOT_FOR_ACTORS/);
  assert.equal(saved.script.body,body.replace(lines[3],alternative));
  assert.equal(saved.script.summary,response('writer_stage').summary);
});
test('real job boundaries isolate both readers, bind the approved words and preserve performed shots',async t=>{
  const {p,env,calls,advance,finish}=await fixture(t);
  const other=CloudDB.createProject('旧集','短剧');
  other.script={title:'另一笔生意',body:'不发送旧稿全文',story_design:{stake:'退货损失',turn:'核对签收记录',payoff:'先支付无争议部分'}};
  await CloudDB.put(env,'projects',other);
  for(const phase of phases.slice(0,-1)){
    const state=await advance();assert.equal(state.status,'running');
    assert.equal(calls.at(-1).payload.writing_stage,phase);
    assert.equal((await CloudDB.get(env,'projects',p.id)).revision,p.revision);
    assert.equal(state.live_preview.body,body);
  }
  const saved=await finish(),s=saved.script;
  assert.deepEqual(calls.map(c=>c.profile),['script','performance','performance','review','storyboard']);
  const [start,first,second,editor,stage]=calls.map(c=>c.payload);
  assert.ok(calls.every(c=>c.payload.craft_notes?.length));
  assert.equal(new Set(s.writers_room.techniques.map(c=>c.source)).size,5);
  assert.doesNotMatch(JSON.stringify(s.writers_room.techniques),/师父|药房|借钱/);
  assert.equal(start.output_schema.properties.scene_directions,undefined);
  assert.ok(start.recent_stories.some(r=>r.title==='另一笔生意'));
  assert.doesNotMatch(JSON.stringify(start),/不发送旧稿全文/);
  assert.equal(first.personal_history,'师父借钱买机器');
  assert.equal(second.personal_history,'约了药房会计');
  assert.doesNotMatch(JSON.stringify(first),/约了药房会计|开业那天|招牌算我送|电话我打/);
  assert.doesNotMatch(JSON.stringify(second),/师父借钱买机器|招牌算我送|搓着衣角|具体描述/);
  assert.equal(second.heard.at(-1).action,'抠桌边的胶');
  assert.equal(editor.readings.length,2);
  assert.equal(stage.numbered_lines[3].text,alternative);
  assert.equal(stage.output_schema.properties.body,undefined);
  assert.deepEqual(stage.output_schema.properties.scene_directions.items.properties.emotion.enum,CloudPerformance.emotions);
  assert.match(stage.output_schema.properties.summary.description,/抖音观众/);
  assert.equal(stage.output_schema.properties.summary.maxLength,100);
  assert.equal(s.body,body.replace(lines[3],alternative));
  assert.equal(s.writers_room.edits,1);assert.equal(s.writers_room.readers,2);
  assert.equal(s.writers_room.warnings.length,0);
  assert.equal(s.generation.usage.total_tokens,200);
  assert.deepEqual(s.generation.attempts.map(a=>a.kind),phases);
  assert.equal(saved.scenes[2].direction.action,'抠桌边的胶');
  assert.equal(saved.scenes[3].text,alternative);
  assert.equal(s.summary,response('writer_stage').summary);
  assert.equal(saved.scenes.length,lines.length);
});
for(const [reason,seat] of [
  ['legacy response',null],
  ['different actor',{actor_id:'xiaodu',line:3}],
  ['different line',{actor_id:'owner',line:5}]
])test('a resumed rehearsal retires a cached take from a '+reason+' without another submission',async t=>{
  const {env,job,advance,finish,calls}=await fixture(t);
  await advance();
  await advance();
  const saved=await CloudDB.get(env,'jobs',job.id);
  const take=saved._script_responses.writer_first;
  assert.deepEqual(take._reading,{actor_id:'owner',line:3});
  if(seat)take._reading=seat;
  else delete take._reading;
  await CloudDB.put(env,'jobs',saved);
  const {script}=await finish();
  assert.deepEqual(calls.map(c=>c.payload.writing_stage),phases);
  assert.equal(calls[2].payload.heard.at(-1).text,lines[2]);
  assert.deepEqual(calls[3].payload.readings.map(r=>r.speaker),['xiaodu']);
  assert.equal(script.writers_room.readers,1);
  assert.equal(script.generation.usage.total_tokens,200);
  assert.deepEqual(script.generation.attempts.filter(a=>a.status==='skipped').map(a=>a.kind),['writer_first']);
  assert.doesNotMatch(JSON.stringify([script,calls]),/那天喝多了|"_reading"|"readingLine"/);
});
test('recovering unbound legacy retakes cannot replay their dialogue or lose their usage',async t=>{
  const {env,job,advance,finish,calls}=await fixture(t,(stage,payload)=>{
    if(stage==='writer_second')return {...response(stage),obstacle:'motive',source_line:3,quote:payload.heard.at(-1).text.slice(0,4)};
    if(stage==='writer_retake_first')return response('writer_first');
    if(stage==='writer_retake_second')return response('writer_second');
  });
  for(let i=0;i<5;i++)await advance();
  const saved=await CloudDB.get(env,'jobs',job.id);
  const cache=saved._script_responses;
  const stages=['writer_first','writer_second','writer_retake_first','writer_retake_second'];
  for(const [index,key] of stages.entries()){
    assert.deepEqual(cache[key]._reading,{actor_id:speaker(index%2),line:3+index%2});
    delete cache[key]._reading;
  }
  await CloudDB.put(env,'jobs',saved);
  const {script}=await finish();
  assert.deepEqual(calls.map(c=>c.payload.writing_stage),['writer_draft',...stages,'writer_edit','writer_stage']);
  assert.deepEqual(calls[5].payload.readings,[]);
  assert.equal(script.writers_room.readers,0);
  assert.equal(script.generation.usage.total_tokens,280);
  assert.deepEqual(script.generation.attempts.filter(a=>a.status==='skipped').map(a=>a.kind),stages);
  assert.doesNotMatch(JSON.stringify(script),/那天喝多了|"_reading"|"readingLine"/);
});
test('resuming a seven-call scene uses both retakes exactly once even after editorial review',async t=>{
  const {finish,calls}=await fixture(t,(stage,payload)=>{
    if(stage==='writer_second')return {...response(stage),obstacle:'motive',source_line:3,quote:payload.heard.at(-1).text.slice(0,4)};
    if(stage==='writer_retake_first')return response('writer_first');
    if(stage==='writer_retake_second')return response('writer_second');
  });
  const {script}=await finish();
  assert.deepEqual(calls.map(x=>x.payload.writing_stage),[...phases.slice(0,3),'writer_retake_first','writer_retake_second',...phases.slice(3)]);
  assert.equal(script.writers_room.rounds,2);
  assert.equal(script.generation.attempts.length,7);
  assert.equal(script.writers_room.techniques.filter(x=>x.stage==='复演').length,2);
});
test('unavailable optional calls never repeat or erase usable dialogue',async t=>{
  const {finish,calls}=await fixture(t,stage=>{
    if(['writer_second','writer_edit','writer_stage'].includes(stage))throw Object.assign(new Error('timeout'),{provider_code:'request_timeout',status:502});
  });
  const {script:s,scenes}=await finish();
  assert.equal(s.body,body);assert.equal(scenes.length,lines.length);
  assert.equal(s.writers_room.readers,1);assert.equal(s.writers_room.edits,0);
  assert.equal(s.writers_room.warnings.length,3);
  assert.deepEqual(calls.map(c=>c.payload.writing_stage),phases);
  assert.equal(s.generation.attempts.filter(a=>a.status==='skipped').length,3);
});
test('a busy review provider leaves the draft available to the director and never charges a replay',async t=>{
  const {finish,calls}=await fixture(t,stage=>{
    if(stage==='writer_edit')throw Object.assign(new Error('busy'),{provider_code:'ServerOverloaded',status:502});
  },{user_message:'帮我核昨晚的货款，只写这一笔，不加新证据。'});
  const {script,scenes}=await finish();
  assert.equal(script.body,body);
  assert.equal(script.summary,response('writer_stage').summary);
  assert.equal(scenes.length,lines.length);
  assert.match(script.writers_room.warnings.join(''),/模型服务繁忙，审稿没有完成/);
  assert.deepEqual(calls.map(c=>c.payload.writing_stage),phases);
  assert.deepEqual(script.generation.attempts.filter(a=>a.status==='skipped').map(a=>a.kind),['writer_edit']);
});
test('an overloaded primary author cannot be silently replaced with an empty story',async t=>{
  const {advance,calls}=await fixture(t,()=>{
    throw Object.assign(new Error('busy'),{provider_code:'ServerOverloaded',status:502});
  });
  const job=await advance();
  assert.equal(job.status,'failed');
  assert.equal(job.diagnostics.provider_code,'ServerOverloaded');
  assert.deepEqual(calls.map(c=>c.payload.writing_stage),['writer_draft']);
});
test('a concrete single-order brief reaches writer and editor without rewriting the submitted work',async t=>{
  const {finish,calls}=await fixture(t,()=>{},{user_message:'写一集经营短剧，只演这一单，12到16句。'});
  const {script}=await finish();
  assert.match(calls[0].payload.task,/12至16句/);
  assert.match(calls.find(c=>c.payload.writing_stage==='writer_edit').payload.scope.rules.join(''),/同一笔交易/);
  assert.match(script.writers_room.warnings.join(''),/实际 7 句/);
  assert.equal(calls.length,5);
});
test('a 17-turn multi-order scene is flagged on both scope and length, never silently trimmed',()=>{
  const lines=Array.from({length:17},(_,i)=>({text:i?'核这笔钱。':'上月20单团购，平台只给我结了12单。'}));
  const scope=CloudWritersRoom.scopeOf('只演这一单，12到16句，不要旁白。');
  assert.equal(scope.check(lines).length,2);
  assert.deepEqual(scope.check(Array.from({length:12},()=>({text:'这个订单的单价2999元。'}))),[]);
  assert.deepEqual(CloudWritersRoom.scopeOf('比较两个项目，调整第12到16句。').check(lines),[]);
  assert.equal(lines.length,17);
});
test('a fresh count-constrained play can be repaired in the review slot, before shot design',async t=>{
  const short=[0,1,2,3,4,5].map(i=>({speaker:speaker(i),text:lines[i],action:''}));
  short[3].text='那天，您原话怎么说的？';
  short[5].text='那我把签过的九家先递过去。';
  const {finish,calls}=await fixture(t,(stage,payload)=>{
    if(stage==='writer_draft'){
      const order=payload.output_order;
      for(const field of ['commission','facts','service','turn'])assert.ok(order.indexOf(field)<order.indexOf('body'));
      assert.deepEqual([payload.output_schema.properties.body.minItems,payload.output_schema.properties.body.maxItems],[5,6]);
      return {...draft,body:body.split('\n')};
    }
    if(stage==='writer_edit'){
      assert.equal(payload.rebuild,true);
      return {title:'九家店先结',commission:'委托核对招牌款',service:'先核药房签过的九家',turn:'老板承认自己答应送招牌',lines:short};
    }
    if(stage==='writer_stage'){
      assert.deepEqual(payload.numbered_lines.map(r=>r.text),short.map(r=>r.text));
      const value=response(stage);value.scene_directions.length=6;return value;
    }
  },{user_message:'写一集药房招牌账的经营短剧，5到6句。'});
  const {script,scenes}=await finish();
  assert.equal(calls.length,5);
  assert.equal(script.writers_room.rebuilt,true);
  assert.equal(script.writers_room.service,'先核药房签过的九家');
  assert.equal(script.writers_room.turn,'老板承认自己答应送招牌');
  assert.equal(scenes.length,6);
  assert.equal(script.body.split('\n').length,6);
});
test('failed restructure and explicit source restrictions never erase the draft',async t=>{
  const {finish,calls}=await fixture(t,(stage,payload)=>{
    if(stage==='writer_edit'){
      assert.ok(!payload.rebuild);
      return {edits:[],note:''};
    }
  },{user_message:'写一集招牌厂的故事，5到6句，保留结尾动作。'});
  const {script}=await finish();
  assert.equal(script.body,body);
  assert.match(script.writers_room.warnings.join(''),/实际 7 句/);
  assert.equal(calls.length,5);
});
test('a bad review or shot index cannot change money or delete a line',async t=>{
  const {finish}=await fixture(t,stage=>{
    if(stage==='writer_edit')return {edits:[{line:2,original:lines[1],text:'药房同意了七万，已经到账。'}]};
    if(stage==='writer_stage')return {story_design:{beats:[{line:80,role:'turn'}]},scene_directions:[{line:80,visible_actor_ids:['actor999']}]};
  });
  const {script:s,scenes}=await finish();assert.equal(s.body,body);assert.equal(s.writers_room.edits,0);
  assert.equal(scenes.length,lines.length);assert.match(s.writers_room.warnings.join(''),/金额|数字|单位/);
});
test('malformed cast is repaired once instead of reloading an invalid cached line',async t=>{
  const {finish,calls}=await fixture(t,(stage,data)=>{
    if(stage==='writer_draft')return {...draft,body:'陌生演员：没听懂。'};
    if(data.repair)return {title:'已修复',body,source_ids:[]};
  });
  assert.equal((await finish()).script.body,body);assert.equal(calls.length,2);
});
test('locked words and targeted revisions never enter open-ended rewriting',()=>{
  const scope={draft:true,drama:true,prior:{},revising:true};
  for(const requirements of ['逐字照读','保留原文','只改结尾','仅修改第2句','台词不动'])assert.equal(CloudWritersRoom.eligible({...scope,requirements}),false);
  assert.equal(CloudWritersRoom.eligible({...scope,original:true}),false);
  assert.equal(CloudWritersRoom.eligible({...scope,proposal:true,original:true}),true);
  assert.equal(CloudWritersRoom.eligible({...scope,requirements:'把这集整体改得接地气一点'}),true);
  for(const negation of ['不生成视频','不制作视频','不导出','不合成成片','不下载视频']){
    for(const type of ['video','export'])assert.equal(CloudCreative.permitsMedia('帮我打磨整集，'+negation,type),false);
  }
});

test('automatic polish replays only stored slots, recovers a rejected pass and directs the actual winner',async t=>{
  const improved='电话给我。这话当初是我说的。';
  const {finish,calls}=await fixture(t,(kind,payload)=>{
    if(kind==='writer_polish1')return {issue:'choice',edits:[{line:7,original:lines[6],text:'我去要回六十万。'}]};
    if(kind==='writer_polish2'){
      assert.match(payload.feedback.reason,/金额/);
      return {issue:'choice',edits:[{line:7,original:lines[6],text:improved}]};
    }
    if(kind==='writer_vote2'){
      assert.equal(payload.A.length,payload.B.length);
      assert.ok(!JSON.stringify(payload).includes('我们上次'));
      assert.equal(payload.A[6].text===improved, payload.B[6].text!==improved);
      return {choice:payload.A[6].text===improved?'A':'B',distinct:true,faithful:true,line:7,quote:'当初是我说的',next:'done'};
    }
  },{adaptive_polish:true});
  const p=await finish();
  assert.deepEqual(calls.map(c=>c.payload.writing_stage),[...phases.slice(0,-1),'writer_polish1','writer_polish2','writer_vote2','writer_stage']);
  assert.equal(calls.at(-1).payload.numbered_lines[6].text,improved);
  assert.deepEqual(p.script.writers_room.polish.history.map(s=>s.result),['terms','accepted']);
  assert.deepEqual(p.script.writers_room.polish.changes,[{line:7,before:lines[6],after:improved}]);
  assert.doesNotMatch(JSON.stringify(p.script),/六十万|隐藏回答|_polish_key/);
});
test('a lost optional polish slot is retired, never charged again or implicitly approved on retry',async t=>{
  const {finish,post,job,advance,calls,env}=await fixture(t,()=>{}, {adaptive_polish:true});
  for(let i=0;i<4;i++)await advance();
  const state=await CloudDB.get(env,'jobs',job.id);
  state._external_inflight={kind:'script',attempt:'writer_polish1'};
  state._lease='lost';state._lease_until=1;
  await CloudDB.put(env,'jobs',state);
  const stopped=await advance();
  assert.equal(stopped.status,'failed');
  await post('jobs/'+job.id+'/retry',{});
  await advance();
  const p=await finish();
  assert.deepEqual(calls.map(c=>c.payload.writing_stage),phases);
  assert.equal(p.script.writers_room.polish.stop,'skipped');
});

test('a retired ballot cannot authorize a different script or erase already incurred usage',async t=>{
  const improved='我亲自去跟他把话说清楚。';
  const {env,job,advance,finish,calls}=await fixture(t,(kind,payload)=>{
    if(kind==='writer_polish1')return {issue:'choice',edits:[{line:7,original:lines[6],text:improved}]};
    if(kind==='writer_vote1')return {choice:payload.A[6].text===improved?'A':'B',distinct:true,faithful:true,line:7,quote:'亲自去',next:'done'};
  },{adaptive_polish:true});
  for(let i=0;i<6;i++)await advance();
  const saved=await CloudDB.get(env,'jobs',job.id);
  saved._script_responses.writer_polish1._polish_key='different play';
  await CloudDB.put(env,'jobs',saved);
  const {script}=await finish();
  assert.deepEqual(calls.map(c=>c.payload.writing_stage),[...phases.slice(0,-1),'writer_polish1','writer_vote1','writer_stage']);
  assert.equal(script.generation.usage.total_tokens,280);
  assert.deepEqual(script.generation.attempts.filter(row=>row.status==='skipped').map(row=>row.kind),['writer_polish1','writer_vote1']);
  assert.equal(script.writers_room.polish.stop,'skipped');
  assert.ok(!script.body.includes(improved));
});

test('diagnose the committed lines again instead of fixing an invented amount in a discarded rewrite',async t=>{
  const {finish,calls}=await fixture(t,(stage,payload)=>{
    if(stage==='writer_edit'){
      assert.ok(payload.rebuild);
      const play=lines.slice(0,6).map((text,i)=>({speaker:speaker(i),text:i===2?'对方已经打了七十万元。':text,action:''}));
      return {title:'九家店先结',commission:'委托核对招牌款',service:'先核药房签过的九家',turn:'老板承认自己答应送招牌',lines:play};
    }
    if(stage==='writer_polish1'){
      assert.deepEqual(payload.play.map(line=>line.text),lines);
      assert.doesNotMatch(JSON.stringify(payload),/七十万元|重排稿/);
      assert.equal(payload.feedback,null);
      return {issue:'ready',edits:[]};
    }
  },{adaptive_polish:true,user_message:'写一集药房招牌账的经营短剧，5到6句。'});
  const {script}=await finish();
  assert.equal(calls.length,6);
  assert.match(script.writers_room.warnings.join(''),/重排/);
  assert.equal(script.body,body);
  assert.equal(script.writers_room.polish.stop,'ready');
});
