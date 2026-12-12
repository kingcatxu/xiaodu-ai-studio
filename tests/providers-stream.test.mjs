import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudProviders} from '../worker/providers.js';
import {extractScriptPreview} from '../worker/script-preview.js';

const config={base_url:'https://ark.cn-beijing.volces.com/api/v3',api_key:'test-stream-secret',model:'doubao-seed-2-1-pro-260915'};
const encoder=new TextEncoder();
const event=data=>'data: '+JSON.stringify(data)+'\r\n\r\n';
const delta=text=>({id:'completion-stream-receipt',model:'resolved-stream-model',choices:[{index:0,delta:{content:text}}]});
function stream(source,{step=11,headers={},cancel}={}){
  const bytes=encoder.encode(source);let offset=0;
  return new Response(new ReadableStream({pull(controller){if(offset>=bytes.length){controller.close();return;}controller.enqueue(bytes.slice(offset,offset+step));offset+=step;},cancel(){cancel?.();}}),{headers:{'content-type':'text/event-stream;charset=utf-8',...headers}});
}
function mock(t,handler){const previous=globalThis.fetch;globalThis.fetch=handler;t.after(()=>{globalThis.fetch=previous;});}

test('SSE content survives UTF-8 byte splits, multiline events, cumulative usage and DONE without exposing reasoning',async t=>{
  const expected={assistant_note:'先把服务范围说清楚。',title:'报价前先问什么',body:'小都：别急着报最低价。\n小都：先问具体需求。'},text=JSON.stringify(expected),parts=[text.slice(0,25),text.slice(25,53),text.slice(53)];let calls=0,request;
  const source=': keepalive\r\n\r\n'+event({id:'completion-stream-receipt',choices:[{index:0,delta:{reasoning_content:'DO_NOT_SHOW_PRIVATE_REASONING'}}]})+event({...delta(parts[0]),usage:{total_tokens:5}})+'event: message\r\ndata: '+JSON.stringify(delta(parts[1])).replace(',"choices":',',\r\ndata: "choices":')+'\r\n\r\n'+event(delta(parts[2]))+event({choices:[{index:0,delta:{},finish_reason:'stop'}]})+event({choices:[],usage:{prompt_tokens:20,completion_tokens:22,total_tokens:42}})+'data: [DONE]\r\n\r\n';
  mock(t,async(url,init)=>{calls++;request=JSON.parse(init.body);assert.equal(url,config.base_url+'/chat/completions');assert.equal(init.redirect,'manual');return stream(source,{step:1});});
  const seen=[];const result=await CloudProviders.chatJSON(config,'写文案',{}, {},{onContent:async(fragment,full)=>{seen.push({fragment,full});}});
  assert.equal(calls,1);assert.equal(request.stream,true);assert.deepEqual(request.stream_options,{include_usage:true});assert.equal(request.thinking.type,'disabled');assert.deepEqual(result.data,expected);assert.equal(result.model,'resolved-stream-model');assert.equal(result.request_id,'completion-stream-receipt');assert.equal(result.usage.total_tokens,42);assert.equal(seen.map(item=>item.fragment).join(''),text);assert.equal(seen.at(-1).full,text);assert.doesNotMatch(JSON.stringify(seen),/DO_NOT_SHOW_PRIVATE_REASONING/);
});

test('a compatible complete JSON response is consumed once, while ordinary calls stay non-streaming',async t=>{
  for(const streaming of [true,false]){
    let calls=0,received='',request;mock(t,async(url,init)=>{calls++;request=JSON.parse(init.body);return new Response(JSON.stringify({id:'json-completion-receipt',model:'full-model',usage:{total_tokens:8},choices:[{message:{content:'{"body":"完整文案"}',reasoning_content:'PRIVATE'},finish_reason:'stop'}]}),{headers:{'content-type':'application/json'}});});
    const result=await CloudProviders.chatJSON(config,'写文案',{}, {},streaming?{onContent:async text=>{received+=text;}}:{});
    assert.equal(calls,1);assert.equal(request.stream,streaming);assert.deepEqual(result.data,{body:'完整文案'});assert.equal(received,streaming?' {"body":"完整文案"}'.trim():'');assert.equal(result.model,'full-model');if(streaming)assert.equal(result.request_id,'json-completion-receipt');else assert.equal(request.stream_options,undefined);
  }
});

test('an interrupted or erroneous stream never retries or returns partial content as a final result',async t=>{
  const cases=[
    {name:'missing terminal event',source:event(delta('{"body":"看见了草稿"}')),code:'incomplete_stream'},
    {name:'invalid event',source:event(delta('{"body":"草稿'))+'data: broken json\n\n',code:'invalid_stream_event'},
    {name:'provider error',source:event(delta('{"body":"草稿'))+'event: error\ndata: '+JSON.stringify({error:{code:'quota_exceeded',message:'test-stream-secret额度不足'}})+'\n\n',code:'quota_exceeded'},
    {name:'length limit',source:event(delta('{"body":"草稿"}'))+event({choices:[{index:0,delta:{},finish_reason:'length'}]})+'data: [DONE]\n\n',message:/输出上限/}
  ];
  for(const scenario of cases)await t.test(scenario.name,async t=>{let calls=0,partial='';mock(t,async()=>{calls++;return stream(scenario.source,{step:4});});await assert.rejects(CloudProviders.chatJSON(config,'写文案',{}, {},{onContent:async(delta,full)=>{partial=full;}}),error=>{assert.equal(error.status,502);assert.doesNotMatch(error.message,/test-stream-secret/);if(scenario.code)assert.equal(error.provider_code,scenario.code);if(scenario.message)assert.match(error.message,scenario.message);return true;});assert.equal(calls,1);assert.match(partial,/草稿/);});
});

test('a caller cancellation aborts consumption and cannot issue another paid request',async t=>{
  let calls=0,cancelled=false;mock(t,async()=>{calls++;return stream(event(delta('{"body":"草稿'))+event(delta('还未完成"}'))+'data: [DONE]\n\n',{step:32,cancel:()=>{cancelled=true;}});});
  await assert.rejects(CloudProviders.chatJSON(config,'写文案',{}, {},{onContent:async()=>{throw Object.assign(new Error('任务已取消'),{status:409});}}),error=>error.status===409&&error.message==='任务已取消');assert.equal(calls,1);assert.equal(cancelled,true);
});

test('terminal stop at EOF is accepted, request headers remain authoritative, and timeouts are not retried',async t=>{
  let calls=0;mock(t,async()=>{calls++;return stream(event(delta('{"body":"完整文案"}'))+event({choices:[{index:0,delta:{},finish_reason:'stop'}]}),{headers:{'x-request-id':'header-receipt'}});});
  const result=await CloudProviders.chatJSON(config,'写文案',{}, {},{onContent:async()=>{}});assert.equal(result.request_id,'header-receipt');assert.equal(result.data.body,'完整文案');assert.equal(calls,1);
  mock(t,async()=>{calls++;throw Object.assign(new Error('timed out'),{name:'AbortError'});});await assert.rejects(CloudProviders.chatJSON(config,'写文案',{}, {},{onContent:async()=>{}}),error=>error.provider_code==='request_timeout');assert.equal(calls,2);
});

test('partial JSON previews expose only complete top-level string prefixes with safe escape handling',()=>{
  const input='{"reasoning_content":"PRIVATE","plan":{"body":"DO_NOT_SHOW","title":"HIDDEN"},"assistant_note":"先讲具体问题。","title":"报价\\u524d","body":"小都：他说\\\"先问清楚\\\"。\\n第二段：\\u4f60\\u597d\\uD83D\\uDE00';
  const fields=extractScriptPreview(input);assert.deepEqual(fields,{assistant_note:'先讲具体问题。',title:'报价前',body:'小都：他说"先问清楚"。\n第二段：你好😀'});assert.doesNotMatch(JSON.stringify(fields),/PRIVATE|DO_NOT_SHOW|HIDDEN/);
  assert.deepEqual(extractScriptPreview('{"plan":{"body":"hidden"'),{});assert.deepEqual(extractScriptPreview('{"body":"先说\\u4f'),{body:'先说'});assert.deepEqual(extractScriptPreview('{"body":"先说\\uD83D'),{body:'先说'});assert.deepEqual(extractScriptPreview('{"title":false,"body":"可以显示'),{body:'可以显示'});
  assert.equal(extractScriptPreview('{"body":"'+'字'.repeat(12000)).body.length,10000);
});
