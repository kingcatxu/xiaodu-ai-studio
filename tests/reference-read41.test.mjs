import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
import {CloudReferenceRead} from '../worker/reference-read.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudProviders} from '../worker/providers.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const js=readFileSync(new URL('../web/reference-read.js',import.meta.url),'utf8');
const frame='data:image/jpeg;base64,'+readFileSync(new URL('../web/overlays/mark.jpg',import.meta.url)).toString('base64');
const plain=v=>JSON.parse(JSON.stringify(v));
function mockMedia(duration=1,quiet=false){
  const track={async computeDuration(){return duration;},async canDecode(){return true;}};
  const window={Mediabunny:{ALL_FORMATS:[],BlobSource:class{},Input:class{
    getPrimaryVideoTrack(){return track;}getPrimaryAudioTrack(){return track;}dispose(){}
  },AudioBufferSink:class{
    async *buffers(){
      const a=new Float32Array(48000).fill(quiet?0:.25),b=new Float32Array(48000).fill(quiet?0:.5);
      for(let i=0;i<duration;i++)yield {timestamp:i,buffer:{sampleRate:48000,numberOfChannels:2,length:a.length,getChannelData:c=>c?b:a}};
    }
  }}};
  runInNewContext(js,{window,btoa,DOMException});
  return window.ReferenceRead;
}
const spoken={rows:[{start:100,end:900,text:'一句原话。'}],events:[{at:400,text:'关门声'}]};

test('185 秒原片按次提取四段单声道，片长、画面和音效时间不丢失',async()=>{
  let ms=0;
  const progress=[];
  const answer=await mockMedia(185).audio({size:1000},{api:async(path,{method,data})=>{
    assert.equal(path,'/reference-read');assert.equal(method,'POST');
    const wav=Buffer.from(data.audio,'base64');
    assert.equal(wav.readInt16LE(44),12288);
    const duration=CloudReferenceRead.prepare(data).query.duration_ms;
    assert.ok(duration>0&&duration<=60000);ms+=duration;
    return CloudReferenceRead.parse({duration_ms:duration},spoken);
  },onProgress:(i,n)=>progress.push([i,n])});
  assert.equal(ms,185000);
  assert.deepEqual(progress,[[0,4],[1,4],[2,4],[3,4],[4,4]]);
  assert.deepEqual(Array.from(answer.rows,r=>r.start),[.1,46.35,92.6,138.85]);
  assert.equal(answer.rows.at(-1).end,139.65);
  assert.equal(answer.events[1].at,46.65);
  assert.equal(answer.text.split('\n').length,4);
});
test('切换空间、取消、没有声音或文件超限时不续传音轨',async()=>{
  let calls=0;
  const api=async()=>{calls++;return spoken;};
  const reader=mockMedia(61);
  await assert.rejects(reader.audio({size:1},{api,valid:()=>!calls}),e=>e.name==='AbortError');
  const ac=new AbortController();ac.abort();
  await assert.rejects(reader.audio({size:1},{api,signal:ac.signal}),e=>e.name==='AbortError');
  await assert.rejects(mockMedia(2,true).audio({size:1},{api}),/说话/);
  await assert.rejects(mockMedia(241).audio({size:1},{api}),/分钟/);
  await assert.rejects(reader.audio({size:250*1048576},{api}),/240 MB/);
  assert.equal(calls,1);
});
test('只允许已检查的本机素材，拒收网址、伪装的 WAV、超大画面和跨越素材的结果',async t=>{
  const llm=t.mock.method(CloudJobs,'llmJSON');
  for(const invalid of [{kind:'audio',audio:'https://example.com'},{kind:'audio',audio:btoa('y'.repeat(1000))},
    {kind:'frames',frames:[frame],url:'https://example.com'},{kind:'frames',frames:['https://example.com']},
    {kind:'frames',frames:[frame.repeat(1000)]},{kind:'frames',frames:Array(17).fill(frame)}]){
    await assert.rejects(CloudReferenceRead.write({},invalid),e=>e.status===400);
  }
  assert.equal(llm.mock.callCount(),0);
  for(const answer of [null,{rows:[{start:0,end:1001,text:'甲'}]},{rows:[{start:800,end:100,text:'乙'}]},
    {rows:[],events:[{at:-10,text:'声音'}]},{rows:[{start:0,end:100,text:'跨\n行'}]}]){
    assert.throws(()=>CloudReferenceRead.parse({duration_ms:1000},answer),e=>e.status===502);
  }
  assert.throws(()=>CloudReferenceRead.parse({count:2},{frames:['只有一帧']}),e=>e.status===502);
});
test('真实方舟请求结构使用本空间配置，不发送工作区资料，不把用户指令识别成媒体',async t=>{
  const env=await createLocalEnv({memory:true});
  t.after(()=>env.DB.close());
  Object.assign(env,{XIAODU_STANDALONE:true,XIAODU_LLM_MODEL:'local-test',XIAODU_LLM_API_KEY:'test-local-key',
    XIAODU_USER:{id:'u'.repeat(32),role:'user',company:'不应发送',profile:{about:'私有简介'}}});
  const sent=[];
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    assert.equal(url,'https://ark.cn-beijing.volces.com/api/v3/chat/completions');
    const body=JSON.parse(init.body);
    sent.push(body.messages);
    const output=sent.length===1?spoken:{frames:['中景，抬头。']};
    return Response.json({choices:[{message:{content:JSON.stringify(output)},finish_reason:'stop'}]});
  });
  const api=(_,{data})=>CloudReferenceRead.write(env,data);
  const reader=mockMedia();
  const reply=await reader.audio({name:'不要发送路径',size:10},{api});
  assert.deepEqual(plain(reply.rows),[{start:.1,end:.9,text:'一句原话。'}]);
  assert.equal(sent[0][1].content[1].type,'input_audio');
  assert.equal(sent[0][1].content[1].input_audio.format,'wav');
  assert.ok(sent[0][1].content[1].input_audio.data.startsWith('UklG'));
  assert.deepEqual(await reader.frames([{frame,title:'不要发送标题'}],{api}),['中景，抬头。']);
  assert.deepEqual(sent[1][1].content[1],{type:'image_url',image_url:{url:frame}});
  assert.doesNotMatch(JSON.stringify(sent),/不应发送|私有简介|不要发送标题|不要发送路径/);
  await CloudJobs.llmJSON(env,{media:{frames:[frame]}},'测试');
  assert.equal(typeof sent[2][1].content,'string');
  assert.match(sent[2][1].content,/不应发送/);
});
test('听写专用型号仅影响用户点选的音轨，拒绝任意型号，不改公司文案和识图模型',async t=>{
  const env=await createLocalEnv({memory:true});
  t.after(()=>env.DB.close());
  Object.assign(env,{XIAODU_LLM_MODEL:'workspace-model',XIAODU_LLM_API_KEY:'test-local'});
  const models=[];
  t.mock.method(globalThis,'fetch',async(url,request)=>{
    const body=JSON.parse(request.body);
    models.push(body.model);
    const response=body.messages[1].content[1].type==='input_audio'?spoken:{frames:['画面']};
    return Response.json({choices:[{message:{content:JSON.stringify(response)},finish_reason:'stop'}]});
  });
  const reader=mockMedia();
  let sample;
  const api=(_,{data})=>{sample=data;return CloudReferenceRead.write(env,data);};
  await reader.audio({size:10},{api,preset:'seed-2.2-turbo'});
  await assert.rejects(CloudReferenceRead.write(env,{...sample,audio_preset:'untrusted'}),e=>e.status===400);
  await assert.rejects(CloudReferenceRead.write(env,{kind:'frames',frames:[frame],audio_preset:'seed-2.2-turbo'}),e=>e.status===400);
  await reader.audio({size:10},{api});
  await reader.frames([{frame}],{api});
  assert.deepEqual(models,['doubao-seed-2-2-turbo-261215','workspace-model','workspace-model']);
  assert.equal(env.XIAODU_LLM_MODEL,'workspace-model');
});
test('模型不支持时隐藏服务端返回原文，不重复请求，不读任意媒体 URL',async t=>{
  const request=t.mock.method(CloudJobs,'llmJSON',async()=>{throw Error('上游回显模拟材料');});
  await assert.rejects(CloudReferenceRead.write({},{kind:'frames',frames:[frame]}),
    e=>e.status===502&&/看图/.test(e.message)&&!e.message.includes('模拟材料'));
  assert.equal(request.mock.callCount(),1);
  const network=t.mock.method(globalThis,'fetch',async()=>{throw Error('不应发送');});
  const options={base_url:'https://ark.cn-beijing.volces.com/api/v3',api_key:'fake-local-key',model:'test-model'};
  await assert.rejects(CloudProviders.chatJSON(options,'测试',{}, {},{media:{kind:'frames',frames:['https://example.com/test.jpg']}}));
  assert.equal(network.mock.callCount(),0);
});
