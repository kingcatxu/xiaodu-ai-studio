import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudProviders} from '../worker/providers.js';

const config={base_url:'https://ark.cn-beijing.volces.com/api/v3',api_key:'dummy-llm-key',model:'doubao-seed-2-1-pro-260915'};
const request=onContent=>CloudProviders.chatJSON(config,'写文案',{drama_production:{multipart:true}}, {},onContent?{onContent}:{});
const nextTurn=()=>new Promise(resolve=>setImmediate(resolve));

async function controlled(t){
  const timer=t.mock.timers;
  timer.enable({apis:['Date','setTimeout']});
  let source,signal,calls=0,preview='';
  const encoder=new TextEncoder();
  t.mock.method(globalThis,'fetch',async(_url,init)=>{
    signal=init.signal;calls++;
    return new Response(new ReadableStream({start(controller){source=controller;}}),{headers:{'content-type':'text/event-stream','x-request-id':'upstream-id'}});
  });
  const answer=request((_delta,full)=>{preview=full;});
  // Attach a rejection handler before fast-forwarding through a timeout.
  const outcome=answer.then(value=>({value}),error=>({error}));
  await nextTurn();
  return {
    outcome,get signal(){return signal;},get calls(){return calls;},get preview(){return preview;},
    drop(){source.error(new TypeError('connection lost'));},
    async tick(ms){timer.tick(ms);await nextTurn();},
    async push(data){
      const event=typeof data==='string'?data:'data: '+JSON.stringify({choices:[data]});
      source.enqueue(encoder.encode(event+'\r\n\r\n'));
      await nextTurn();
    }
  };
}

test('slow script keeps reading active text past 90s, waits briefly for usage, saves a terminal result exactly once',async t=>{
  const flow=await controlled(t);
  await flow.tick(100000);
  assert.equal(flow.signal.aborted,false);
  const body='当初签字那天，你说一起扛。'.repeat(110);
  await flow.push({delta:{content:'{"body":"'+body}});
  await flow.tick(74000);
  await flow.push({delta:{content:[{type:'reasoning',text:'PRIVATE'},{type:'output_text',text:'我信了。'}]}});
  await flow.tick(74000);
  assert.equal(flow.signal.aborted,false);
  const answer=JSON.stringify({body:body+'我信了。'});
  await flow.push({message:{content:answer},finish_reason:'stop'});
  assert.equal(flow.preview,answer);
  await flow.tick(1999);
  assert.equal(flow.signal.aborted,false);
  await flow.tick(1);
  const {value}=await flow.outcome;
  assert.equal(value.request_id,'upstream-id');
  assert.deepEqual(value.data,JSON.parse(answer));
  assert.equal(flow.calls,1);
});

test('a stalled stream retains the draft only in the preview and reports receipt, elapsed time and progress',async t=>{
  const flow=await controlled(t);
  await flow.tick(20000);
  const draft='{"title":"PRIVATE","body":"'+ '没写完'.repeat(300);
  await flow.push({delta:{content:draft}});
  await flow.tick(74000);
  await flow.push(': heartbeat');
  await flow.push({delta:{content:' ',reasoning_content:'PRIVATE'}});
  assert.equal(flow.signal.aborted,false);
  await flow.tick(1000);
  const {error}=await flow.outcome;
  assert.equal(error.provider_code,'request_timeout');
  assert.equal(error.timeout_phase,'idle');
  assert.equal(error.elapsed_ms,95000);
  assert.equal(error.request_id,'upstream-id');
  assert.equal(error.received_chars,draft.length+1);
  assert.equal(error.finish_reason,null);
  assert.doesNotMatch(JSON.stringify(error)+error.message,/PRIVATE|dummy-llm-key|没写完/);
  assert.equal(flow.preview,draft+' ');
  assert.equal(flow.calls,1);
});

test('heartbeats and private reasoning cannot mask a missing first text token',async t=>{
  const flow=await controlled(t);
  await flow.tick(149999);
  await flow.push({delta:{reasoning_content:'PRIVATE'}});
  assert.equal(flow.preview,'');
  assert.equal(flow.signal.aborted,false);
  await flow.tick(1);
  const {error}=await flow.outcome;
  assert.equal(error.timeout_phase,'first_text');
  assert.equal(error.elapsed_ms,150000);
  assert.equal(error.received_chars,0);
  assert.equal(flow.calls,1);
});

test('the absolute cap stops a provider that continues emitting tokens indefinitely',async t=>{
  const flow=await controlled(t);
  for(let i=0;i<7;i++){
    await flow.push({delta:{content:'字'}});
    await flow.tick(60000);
  }
  const {error}=await flow.outcome;
  assert.equal(error.provider_code,'request_timeout');
  assert.equal(error.timeout_phase,'total');
  assert.equal(error.elapsed_ms,420000);
  assert.equal(error.received_chars,7);
  assert.equal(flow.calls,1);
});

test('completed text is recovered locally for raw newlines, tabs and trailing commas only',()=>{
  const expected={title:'她说“逗号,]”，又改口了',body:'她说："明天"。\r\n\t他：不等了。',lines:[1,{beat:'A,}'},true,null]};
  const raw='结果\n{"title":"她说“逗号,]”，又改口了","body":"她说：\\"明天\\"。\r\n\t他：不等了。","lines":[1,{"beat":"A,}",},true,null, ],}\n完成';
  assert.deepEqual(CloudProviders.parseJSONContent(raw),expected);
  assert.deepEqual(CloudProviders.parseJSONContent(JSON.stringify(expected)),expected);
  for(const invalid of [
    '{"title":"没下文"',
    '{"title":"TEST","body":"未闭合", "later":{"inner":true}',
    '{"body":"他说"你"走吧。"}',
    '{"body":"第一稿"}{"body":"另一稿"}',
    '{"body":"第一稿"}{',
    '{"values":[,]}',
    '{"values":[1,,]}',
    '[{"body":"外层是数组"},]',
    '[{"body":"外层未闭合"}'
  ])assert.throws(()=>CloudProviders.parseJSONContent(invalid),/完整/);
});

test('a terminal stop with invalid JSON is rejected with metadata, without discarding preview or repeating billing',async t=>{
  const flow=await controlled(t);
  const invalid='{"title":"PRIVATE","body":"已经写完","shots":[{"line":1}';
  await flow.push({delta:{content:invalid},finish_reason:'stop'});
  await flow.push('data: [DONE]');
  const {error}=await flow.outcome;
  assert.equal(error.provider_code,'invalid_model_content');
  assert.equal(error.finish_reason,'stop');
  assert.equal(error.request_id,'upstream-id');
  assert.equal(error.received_chars,invalid.length);
  assert.equal(flow.preview,invalid);
  assert.doesNotMatch(error.message+JSON.stringify(error),/PRIVATE|已经写完/);
  assert.equal(flow.calls,1);
});

test('length truncation and filtered completions never become a final script even when text looks valid',async t=>{
  for(const [finish_reason,code] of [['length','output_length_limit'],['content_filter','content_filter']]){
    const text='{"body":"可见"}';
    t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:text},finish_reason}]},{headers:{'x-request-id':'nonstream-id'}}));
    await assert.rejects(request(),error=>{
      assert.equal(error.provider_code,code);
      assert.equal(error.finish_reason,finish_reason);
      assert.equal(error.request_id,'nonstream-id');
      assert.equal(error.received_chars,text.length);
      assert.ok(error.elapsed_ms>=0);
      return true;
    });
  }
});

test('an Ark-compatible JSON response can carry message parts or parsed objects and still show one visible preview',async t=>{
  const data={body:'先看签字日期。'};
  const messages=[
    {content:[{type:'reasoning',text:'PRIVATE'},{type:'output_text',text:JSON.stringify(data)}]},
    {parsed:data,reasoning_content:'PRIVATE'},
    {structured_response:data,reasoning_content:'PRIVATE'}
  ];
  for(const message of messages){
    t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message,finish_reason:'stop'}]}));
    const seen=[];
    const result=await request(fragment=>seen.push(fragment));
    assert.deepEqual(result.data,data);
    assert.deepEqual(seen,[JSON.stringify(data)]);
  }
});

test('losing the optional usage packet after stop is harmless but an explicit error still wins',async t=>{
  const terminal={delta:{content:'{"body":"说实话。"}'},finish_reason:'stop'};
  await t.test('disconnect',async t=>{
    const flow=await controlled(t);
    await flow.push(terminal);
    flow.drop();
    assert.equal((await flow.outcome).value.data.body,'说实话。');
    assert.equal(flow.calls,1);
  });
  await t.test('explicit provider error',async t=>{
    const flow=await controlled(t);
    await flow.push(terminal);
    await flow.push('data: {"error":{"code":"stream_rejected"}}');
    assert.equal((await flow.outcome).error.provider_code,'stream_rejected');
    assert.equal(flow.calls,1);
  });
});

test('non-streaming script requests also survive the old 90s cutoff and honor the hard deadline',async t=>{
  t.mock.timers.enable({apis:['Date','setTimeout']});
  let calls=0,signal;
  t.mock.method(globalThis,'fetch',async(_url,init)=>{
    calls++;signal=init.signal;
    return new Promise((_,reject)=>signal.addEventListener('abort',()=>reject(signal.reason),{once:true}));
  });
  const outcome=request().catch(error=>error);
  t.mock.timers.tick(419999);
  assert.equal(signal.aborted,false);
  t.mock.timers.tick(1);
  const error=await outcome;
  assert.equal(error.elapsed_ms,420000);
  assert.equal(error.provider_code,'request_timeout');
  assert.equal(error.timeout_phase,'total');
  assert.equal(calls,1);
});
