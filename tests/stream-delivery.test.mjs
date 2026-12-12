import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudJobEvents} from '../worker/job-events.js';
import {asLegacyProject} from './legacy-fixtures.mjs';

const call=async(env,path,data={},method='POST')=>(await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(data)})}),env,{})).json();
const deferred=()=>{let resolve;const promise=new Promise(done=>{resolve=done;});return {promise,resolve};};
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function bounded(promise,label,ms=2000){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(label)),ms);})]);}finally{clearTimeout(timer);}}
const checkpoint=query=>query.includes("json_extract(payload,'$._lease')=? AND json_extract(payload,'$.status') IN");

async function setup(t){
  const directory=await mkdtemp(join(tmpdir(),'stream-delivery-')),env=await createLocalEnv({directory,memory:true}),original=CloudProviders.chatJSON;let calls=0,captured;
  t.after(async()=>{CloudProviders.chatJSON=original;env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);await call(env,'/api/settings',{llm:{api_key:'stream-test-private-key',model:'stream-test-model'}},'PATCH');
  const project=await call(env,'/api/projects',{name:'流式创作测试',format:'口播',settings:{creator_mode:'simple',production_brief:'讲清老板正在面对的经营问题',planned_duration:30}});
  return {env,project,calls:()=>calls,captured:()=>captured,
    provider(fn){CloudProviders.chatJSON=async(config,system,payload,bindings,options)=>{calls++;captured={system,payload};const data=await fn(options||{},payload);return {data,model:'stream-test-model',request_id:'stream-receipt-'+calls,usage:{prompt_tokens:20,completion_tokens:30,total_tokens:50}};};},
    async job(kind='discussion',options={}){return call(env,'/api/jobs',{kind,project_id:project.id,expected_revision:project.revision,options:{mode:'ai',user_message:'为什么从这个经营问题切入？',...options}});}
  };
}

function observeWrites(env,onRun){
  const original=env.DB.prepare;
  const wrap=statement=>({...statement,bind(...args){return wrap(statement.bind(...args));},run(){return onRun(statement._query,statement._args,()=>statement.run());}});
  env.DB.prepare=query=>wrap(original(query));return ()=>{env.DB.prepare=original;};
}
async function chunks(options,full,width=7){let accumulated='';for(let i=0;i<full.length;i+=width){const delta=full.slice(i,i+width);accumulated+=delta;await options.onContent(delta,accumulated);}}
const answer={assistant_note:'先从老板比较报价时的困惑切入，再给一个能马上使用的追问方法。',body:'报价不只看一个数字。先问清每月具体做什么、由谁对接，再比较服务范围。这样谈价格时，双方才知道各自答应了什么。'};
const topicAnswer={assistant_note:'先挑老板日常会遇到的沟通难题，每条只讲一个能实际用上的办法。',body:'这几个方向都能单人讲清，选一个继续写文案。',topics:[
  {title:'客户说回头再聊，先问清下一步',angle:'面向刚接触新客户的小老板，演示怎样询问对方还缺哪项信息。用一次简短追问，把模糊的回头再说变成双方能够确认的下一步。',format:'口播',audience:'正在跟进客户的小老板',source_ids:[],category:'contract',conflict:'对方说再考虑，我该怎么问才不显得催促？',story_structure:'discovery',hook_type:'dialogue',cast_hint:['小都']},
  {title:'先写清服务范围，再把报价递出去',angle:'用一张只有金额的报价单和一张写清服务事项的报价单做对照。讲明项目交付物、沟通节点和额外需求的确认方法，让客户看见价格对应的内容。',format:'口播',audience:'准备发送服务报价的经营者',source_ids:[],category:'operations',conflict:'报价单除了金额，还应该说明哪些服务边界？',story_structure:'parallel',hook_type:'object_clue',cast_hint:['小都']},
  {title:'熟客让你先做，开工前确认这一步',angle:'小都拿起一张便笺，写下这次要做的事情、交付时间和谁来确认。用熟客临时加需求的日常例子，说明开工前怎样留下一份双方都能看懂的确认。',format:'口播',audience:'经常承接熟客项目的店主',source_ids:[],category:'contract',conflict:'不签复杂合同时，怎样确认这一次具体要做什么？',story_structure:'choice',hook_type:'action',cast_hint:['小都']}
]};

test('slow preview storage never blocks upstream tokens and the final chunk is flushed in one ordered writer',async t=>{
  const f=await setup(t),gate=deferred(),started=deferred(),produced=deferred(),writes=[];let blocked=false,running=0,maxRunning=0;
  t.after(()=>gate.resolve());
  const restore=observeWrites(f.env,async(query,args,run)=>{
    let job;try{job=JSON.parse(args[0]);}catch{}
    if(!checkpoint(query)||job?.live_preview?.phase!=='streaming'||!job.live_preview.assistant_note&&!job.live_preview.body)return run();
    running++;maxRunning=Math.max(maxRunning,running);
    try{if(!blocked){blocked=true;started.resolve();await gate.promise;}const result=await run();writes.push(job.live_preview);return result;}finally{running--;}
  });t.after(restore);
  f.provider(async options=>{const raw=JSON.stringify({reasoning_content:'PRIVATE_RAW_THOUGHT',assistant_note:answer.assistant_note,body:answer.body,tool_calls:[{body:'PRIVATE_TOOL_BODY'}]});await chunks(options,raw,3);produced.resolve();return {...answer,reasoning_content:'PRIVATE_RAW_THOUGHT'};});
  const job=await f.job(),work=call(f.env,`/api/jobs/${job.id}/advance`);
  try{
    await bounded(started.promise,'No incremental checkpoint started');
    await bounded(produced.promise,'Provider tokens waited for a slow database checkpoint');
    assert.equal(running,1);assert.equal(writes.length,0);
  }finally{gate.resolve();}
  const done=await bounded(work,'Final preview flush did not finish');
  assert.equal(done.status,'completed',done.error);assert.equal(done.result.reply,answer.body);assert.equal(done.live_preview.body,answer.body);assert.equal(done.live_preview.activity,'已完成');
  assert.equal(maxRunning,1);assert.ok(writes.length>=2&&writes.length<=3,'Token bursts should be coalesced, with a final tail write');assert.equal(writes.at(-1).body,answer.body);
  for(let i=1;i<writes.length;i++)assert.ok((writes[i].body||'').startsWith(writes[i-1].body||''),'Published response prefixes must remain ordered');
  assert.equal(f.calls(),1);assert.doesNotMatch(JSON.stringify(done),/PRIVATE_RAW_THOUGHT|PRIVATE_TOOL_BODY|stream-test-private-key|reasoning_content|_discussion_response/);
});

test('a disconnected provider flushes the last safe prefix as failed without saving it as a finished answer',async t=>{
  const f=await setup(t),partial='第一句已经返回，第二句仍在生成';
  f.provider(async options=>{await chunks(options,JSON.stringify({assistant_note:answer.assistant_note,body:partial}).slice(0,-2),5);throw Object.assign(new Error('上游连接中断'),{status:502});});
  const before=await CloudDB.get(f.env,'projects',f.project.id),job=await f.job(),failed=await call(f.env,`/api/jobs/${job.id}/advance`);
  assert.equal(failed.status,'failed');assert.equal(failed.live_preview.phase,'failed');assert.equal(failed.live_preview.activity,'生成暂时中断');assert.equal(failed.live_preview.body,partial);assert.equal(failed.result,null);assert.equal(f.calls(),1);
  assert.deepEqual(await CloudDB.get(f.env,'projects',f.project.id),before);
  const persisted=JSON.stringify(await CloudDB.get(f.env,'jobs',job.id));await sleep(300);
  assert.equal(JSON.stringify(await CloudDB.get(f.env,'jobs',job.id)),persisted,'No scheduled preview may revive or overwrite a failed job');
});

test('cancellation during the last preview write retains completed paid responses without applying them',async t=>{
  for(const kind of ['discussion','creative','script','topics'])await t.test(kind,async t=>{
    const f=await setup(t),gate=deferred(),produced=deferred();let blocked=false;
    t.after(()=>gate.resolve());
    const restore=observeWrites(f.env,async(query,args,run)=>{
      let record;try{record=JSON.parse(args[0]);}catch{}
      if(!blocked&&checkpoint(query)&&record?.live_preview?.phase==='streaming'&&record.live_preview.assistant_note){blocked=true;await gate.promise;}return run();
    });t.after(restore);
    const raw=kind==='creative'?{...answer,intent:'discuss',operations:[],next_action:null}:kind==='topics'?topicAnswer:kind==='script'?{...answer,title:'先比较服务范围',hook:'',cta:'',source_ids:[]}:answer;
    f.provider(async options=>{await chunks(options,JSON.stringify(raw),11);produced.resolve();return raw;});
    const before=await CloudDB.get(f.env,'projects',f.project.id),job=await f.job(kind,kind==='topics'?{count:3}:{}),work=call(f.env,`/api/jobs/${job.id}/advance`);
    try{await bounded(produced.promise,'Streaming response did not finish before cancellation');await call(f.env,`/api/jobs/${job.id}/cancel`);}finally{gate.resolve();}
    const done=await bounded(work,'Cancelled writer did not drain'),stored=await CloudDB.get(f.env,'jobs',job.id);
    assert.equal(done.status,'cancelled');assert.equal(done.text_response_saved,true);assert.equal(f.calls(),1);assert.deepEqual(await CloudDB.get(f.env,'projects',f.project.id),before);
    const saved=kind==='script'?stored._script_responses?.initial:stored[`_${kind}_response`];assert.equal(saved.body,raw.body);assert.equal(saved._generation.request_id,'stream-receipt-1');assert.equal(stored._external_inflight,undefined);
  });
});

test('topic previews precede validated cards and a storage retry reuses the one paid response',async t=>{
  const f=await setup(t),previews=[],originalBatch=f.env.DB.batch,before=await CloudDB.list(f.env,'topics');let rejectOnce=true;
  f.env.DB.batch=async statements=>{let terminal;try{terminal=JSON.parse(statements[0]?._args?.[0]);}catch{}if(rejectOnce&&terminal?._finalization_id){rejectOnce=false;throw new Error('temporary-terminal-storage-failure');}return originalBatch(statements);};
  const restore=observeWrites(f.env,async(query,args,run)=>{let job;try{job=JSON.parse(args[0]);}catch{}if(checkpoint(query)&&job?.live_preview?.phase==='streaming'&&job.live_preview.assistant_note)previews.push(job.live_preview);return run();});t.after(restore);
  f.provider(async options=>{await chunks(options,JSON.stringify({...topicAnswer,reasoning_content:'PRIVATE_TOPIC_THOUGHT'}),13);return {...topicAnswer,reasoning_content:'PRIVATE_TOPIC_THOUGHT'};});
  const job=await f.job('topics',{count:3,user_message:'帮我想3个适合财税账号起号的选题'}),failed=await call(f.env,`/api/jobs/${job.id}/advance`);
  assert.equal(failed.status,'failed');assert.equal(failed.text_response_saved,true);assert.equal(f.calls(),1);assert.ok(previews.length);assert.equal(previews.at(-1).body,topicAnswer.body);assert.equal(previews.at(-1).activity,'正在筛选选题');assert.equal(failed.step_index,failed.steps.length);assert.deepEqual(await CloudDB.list(f.env,'topics'),before,'Failed finalization cannot publish orphan topic rows');
  assert.deepEqual(f.captured().payload.output_order,['assistant_note','body','topics']);assert.match(f.captured().payload.task,/不在正文重复列出选题/);
  await call(f.env,`/api/jobs/${job.id}/retry`);const done=await call(f.env,`/api/jobs/${job.id}/advance`);
  assert.equal(done.status,'completed',done.error);assert.equal(f.calls(),1);assert.equal(done.result.reply,topicAnswer.body);assert.equal(done.result.assistant_note,topicAnswer.assistant_note);assert.equal(done.result.topics.length,3);assert.ok(done.result.topics.every(topic=>topic.id&&topic.status==='idea'));
  assert.equal(done.model_usage.request_id,'stream-receipt-1');assert.equal(done.live_preview.phase,'saved');assert.doesNotMatch(JSON.stringify(done),/PRIVATE_TOPIC_THOUGHT|reasoning_content|_topics_response/);
  assert.equal((await CloudDB.list(f.env,'topics')).length,before.length+3);
});

test('cancelling the final topic commit leaves no orphan cards and retry can reuse the paid batch',async t=>{
  const f=await setup(t),before=await CloudDB.list(f.env,'topics'),originalBatch=f.env.DB.batch;let cancelOnce=true;
  f.provider(async options=>{await chunks(options,JSON.stringify(topicAnswer),13);return topicAnswer;});
  f.env.DB.batch=async statements=>{let terminal;try{terminal=JSON.parse(statements[0]?._args?.[0]);}catch{}if(cancelOnce&&terminal?._finalization_id){cancelOnce=false;await call(f.env,`/api/jobs/${terminal.id}/cancel`);}return originalBatch(statements);};
  const job=await f.job('topics',{count:3}),cancelled=await call(f.env,`/api/jobs/${job.id}/advance`);
  assert.equal(cancelled.status,'cancelled');assert.equal(cancelled.text_response_saved,true);assert.equal(f.calls(),1);assert.deepEqual(await CloudDB.list(f.env,'topics'),before);
  await call(f.env,`/api/jobs/${job.id}/retry`);const done=await call(f.env,`/api/jobs/${job.id}/advance`);
  assert.equal(done.status,'completed',done.error);assert.equal(f.calls(),1);assert.equal(done.result.topics.length,3);assert.equal((await CloudDB.list(f.env,'topics')).length,before.length+3);
});

test('a pipeline can write from its private selected topic without publishing an unfinished topic batch',async t=>{
  const f=await setup(t);await call(f.env,'/api/settings',{tts:{api_key:'stream-test-tts',model:'doubao-seed-tts-3.0'},happywan:{base_url:'https://stream-test.cn-beijing.maas.aliyuncs.com',api_key:'stream-test-video',model:'happywan-prime'}},'PATCH');
  await asLegacyProject(f.env,f.project);const before=await CloudDB.list(f.env,'topics');let selected,seen=false;
  f.provider(async(options,payload)=>{if(!selected){await chunks(options,JSON.stringify(topicAnswer),20);return topicAnswer;}assert.equal(payload.topic.id,selected.id);assert.equal(payload.topic.title,selected.title);seen=true;throw new Error('QA stops before any media generation');});
  const job=await f.job('pipeline',{generate_topic:true,count:3}),running=await call(f.env,`/api/jobs/${job.id}/advance`);
  assert.equal(running.status,'running',running.error);const stored=await CloudDB.get(f.env,'jobs',job.id);selected=stored._topics[0];assert.equal(stored._draft.topic_id,selected.id);assert.deepEqual(await CloudDB.list(f.env,'topics'),before);
  const stopped=await call(f.env,`/api/jobs/${job.id}/advance`);assert.equal(stopped.status,'failed');assert.equal(seen,true);assert.equal(f.calls(),2);assert.deepEqual(await CloudDB.list(f.env,'topics'),before);
});

test('the SSE observer sees genuine activity and partial text before the provider completes, then one saved result',async t=>{
  const f=await setup(t),gate=deferred(),delivered=deferred();t.after(()=>gate.resolve());
  f.provider(async options=>{await chunks(options,JSON.stringify(answer).slice(0,-2),8);delivered.resolve();await gate.promise;return answer;});
  const job=await f.job(),response=await CloudJobEvents.open(new Request(`https://studio.example/api/jobs/${job.id}/events`),f.env,job.id),reader=response.body.getReader();t.after(()=>reader.cancel().catch(()=>{}));
  await reader.read();const work=call(f.env,`/api/jobs/${job.id}/advance`);await bounded(delivered.promise,'No upstream content delivered');
  let visible='';
  try{while(!visible.includes(answer.body))visible+=new TextDecoder().decode((await bounded(reader.read(),'No incremental SSE snapshot')).value);assert.match(visible,/正在撰写回复/);assert.match(visible,/"phase":"streaming"/);assert.doesNotMatch(visible,/"status":"completed"/);}finally{gate.resolve();}
  const done=await bounded(work,'Final job not completed');assert.equal(done.status,'completed');
  let tail='';for(;;){const chunk=await bounded(reader.read(),'SSE terminal event did not close');if(chunk.done)break;tail+=new TextDecoder().decode(chunk.value);}
  assert.match(tail,/event: final/);assert.match(tail,/"activity":"已完成"/);assert.match(tail,/"phase":"saved"/);assert.doesNotMatch(visible+tail,/stream-test-private-key|_lease|_discussion_response/);
});
