import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudProviders} from '../worker/providers.js';

const config={base_url:'https://llm-testworkspace.cn-beijing.maas.aliyuncs.com',model:'happywan-prime',api_key:'happywan-test-secret'};
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'content-type':'application/json',...headers}});
const image='data:image/png;base64,'+btoa('image');
const audio='data:audio/mpeg;base64,'+btoa('ID3reference');
const input={prompt:'小都形象参考图1，音色参考音频1。小都说：「先核对退款记录。」',media:[{type:'reference_image',url:image},{type:'reference_audio',url:audio,duration:3.5}],duration:30,ratio:'9:16',resolution:'1080P'};
async function mocked(handler,fn){const previous=globalThis.fetch;globalThis.fetch=handler;try{return await fn();}finally{globalThis.fetch=previous;}}

test('HappyWan identifies only supported workspace hosts and normalizes the official endpoint',()=>{
 for(const region of ['cn-beijing','ap-southeast-1','ap-northeast-1','eu-central-1','us-east-1','cn-hongkong']){
  const origin=`https://llm-workspace.${region}.maas.aliyuncs.com`;
  assert.equal(CloudProviders.isHappyWanUrl(origin),true);
  assert.equal(CloudProviders.detect(origin).id,'happywan');
  for(const suffix of ['','/','/api/v1','/api/v1/','/api/v1/services/aigc/video-generation/video-synthesis'])assert.equal(CloudProviders.normalizeHappyWanBase(origin+suffix),origin);
 }
 for(const value of ['https://dashscope.aliyuncs.com','https://llm-testworkspace.cn-beijing.maas.aliyuncs.com.attacker.example','https://llm-testworkspace.cn-mars.maas.aliyuncs.com','http://llm-testworkspace.cn-beijing.maas.aliyuncs.com','https://secret@llm-testworkspace.cn-beijing.maas.aliyuncs.com',config.base_url+':8443',config.base_url+'?key=secret',config.base_url+'#fragment',config.base_url+'/models',config.base_url+'/api/v1/tasks/test','https://nested.workspace.cn-beijing.maas.aliyuncs.com'])assert.equal(CloudProviders.isHappyWanUrl(value),false,value);
 assert.equal(CloudProviders.catalogue().find(p=>p.id==='happywan').discovery,'documented');
});

test('HappyWan official model discovery and format verification never create network or paid tasks',async()=>{
 let calls=0;
 await mocked(async()=>{calls++;throw new Error('must not probe or charge');},async()=>{
  const listing=await CloudProviders.discover('happywan',config);
  assert.deepEqual(listing.models.map(model=>model.id),['happywan','happywan-prime','happywan-prime-us']);
  assert.equal(listing.selected_model,'happywan-prime');assert.equal(listing.recommended_model,'happywan-prime');
  assert.equal(listing.source,'official_protocol');assert.equal(listing.authenticated,false);assert.equal(listing.network_tested,false);assert.equal(listing.permissions_verified,false);
  assert.ok(listing.models.every(model=>model.generation_verified===false&&model.source==='official_protocol'));
  const result=await CloudProviders.verify('happywan',config);
  assert.equal(result.level,'configuration');assert.equal(result.network_tested,false);assert.equal(result.authenticated,false);assert.equal(result.permissions_verified,false);
  await assert.rejects(()=>CloudProviders.verify('happywan',{...config,api_key:''}),/API Key/);
  await assert.rejects(()=>CloudProviders.discover('happywan',{...config,base_url:'https://dashscope.aliyuncs.com'}),/专属地址/);
 });
 assert.equal(calls,0);
});

test('HappyWan submits one native-audio reference task with the dedicated workspace and async header',async()=>{
 let calls=0;
 await mocked(async(url,init)=>{
  calls++;assert.equal(url,config.base_url+'/api/v1/services/aigc/video-generation/video-synthesis');
  assert.equal(init.method,'POST');assert.equal(init.redirect,'manual');assert.equal(init.headers.Authorization,'Bearer '+config.api_key);assert.equal(init.headers['X-DashScope-Async'],'enable');
  const body=JSON.parse(init.body);
  assert.deepEqual(body,{model:'happywan-prime',input:{prompt:input.prompt,media:[{type:'reference_image',url:image},{type:'reference_audio',url:audio}]},parameters:{reference_task_type:'reference',duration:30,ratio:'9:16',resolution:'1080P',audio:true,output_format:'mp4',watermark:false}});
  return json({output:{task_id:'happywan-task-1',task_status:'PENDING'},request_id:'happywan-request-1'});
 },async()=>{
  const result=await CloudProviders.submitHappyWan({...config,base_url:config.base_url+'/api/v1',api_key:' Bearer "'+config.api_key+'" '},input);
  assert.equal(result.id,'happywan-task-1');assert.equal(result.status,'queued');assert.equal(result.uses_audio_reference,true);assert.equal(result.has_audio,true);assert.equal(result.request_id,'happywan-request-1');
 });
 assert.equal(calls,1);
});

test('HappyWan text-only generation uses auto mode and deliberate defaults',async()=>{
 await mocked(async(url,init)=>{
  const body=JSON.parse(init.body);
  assert.equal(body.model,'happywan-prime');assert.equal(body.parameters.reference_task_type,'auto');assert.equal(body.parameters.duration,-1);assert.equal(body.parameters.resolution,'1080P');assert.equal(body.input.media,undefined);
  return json({output:{task_id:'new-task',task_status:'RUNNING'}});
 },async()=>{const result=await CloudProviders.submitHappyWan({...config,model:''},{prompt:'一个经营故事'});assert.equal(result.status,'running');assert.equal(result.uses_audio_reference,false);});
});

test('HappyWan invalid configuration, parameters and oversized reference counts fail before any request',async()=>{
 let calls=0;
 await mocked(async()=>{calls++;throw new Error('must reject before fetch');},async()=>{
  for(const changed of [{model:'unrelated-model'},{base_url:'https://ark.cn-beijing.volces.com/api/v3'},{api_key:'********'}])await assert.rejects(()=>CloudProviders.submitHappyWan({...config,...changed},input));
  for(const changed of [{duration:46},{duration:0},{duration:2.5},{duration:'invalid'},{ratio:'9:17'},{resolution:'4K'},{prompt:''},{prompt:'字'.repeat(25001)},{media:'invalid'},{media:[{type:'first_frame',url:image}]},{media:Array.from({length:51},()=>({type:'reference_image',url:image}))},{media:Array.from({length:11},()=>({type:'reference_audio',url:audio}))},{media:[{type:'reference_audio',url:audio,duration:1}]},{media:[{type:'reference_audio',url:audio,duration:24},{type:'reference_audio',url:audio,duration:24}]},{media:[{type:'reference_audio',url:'data:audio/ogg;base64,'+btoa('ogg')}]},{media:[{type:'reference_audio',url:'data:audio/mp3;base64,AAAA='}]},{media:[{type:'reference_video',url:'data:video/mp4;base64,'+btoa('mp4')}]},{media:[{type:'reference_image',url:'http://127.0.0.1/picture.png'}]},{media:[{type:'reference_image',url:'https://user:secret@public.example/picture.png'}]}])await assert.rejects(()=>CloudProviders.submitHappyWan(config,{...input,...changed}),undefined,JSON.stringify(changed).slice(0,120));
 });
 assert.equal(calls,0);
});

test('HappyWan failure and redirect errors are redacted and are never retried or redirected',async()=>{
 let calls=0;
 await mocked(async()=>{calls++;return json({code:'InvalidApiKey',message:'invalid '+config.api_key,request_id:'auth-denied'},401);},async()=>{
  await assert.rejects(()=>CloudProviders.submitHappyWan(config,input),error=>error.provider_status===401&&error.provider_code==='InvalidApiKey'&&error.request_id==='auth-denied'&&!error.message.includes(config.api_key));
 });assert.equal(calls,1);
 await mocked(async()=>{calls++;return new Response('',{status:307,headers:{location:'https://attacker.example'}});},async()=>{
  await assert.rejects(()=>CloudProviders.submitHappyWan(config,input),error=>error.provider_code==='unexpected_redirect');
 });assert.equal(calls,2);
 await mocked(async()=>{calls++;throw new TypeError('connection failed '+config.api_key);},async()=>{
  await assert.rejects(()=>CloudProviders.submitHappyWan(config,input),error=>error.provider_code==='network_error'&&!error.message.includes(config.api_key));
 });assert.equal(calls,3);
});

test('HappyWan ambiguous acceptance or provider JSON error never becomes a fake task success',async()=>{
 for(const response of [{code:'QuotaDenied',message:'no quota '+config.api_key},{output:{task_status:'PENDING'}},{output:{task_status:'MAGIC',task_id:'maybe-task'}}]){
  let calls=0;
  await mocked(async()=>{calls++;return json(response);},async()=>{await assert.rejects(()=>CloudProviders.submitHappyWan(config,input),error=>error.status===502&&!error.message.includes(config.api_key));});
  assert.equal(calls,1);
 }
});

test('HappyWan polling maps actual statuses and never creates a second task',async()=>{
 for(const [status,normalized] of [['PENDING','queued'],['RUNNING','running'],['FAILED','failed'],['CANCELED','cancelled'],['UNKNOWN','expired']]){
  let calls=0;
  await mocked(async(url,init)=>{
   calls++;assert.equal(url,config.base_url+'/api/v1/tasks/saved-task');assert.equal(init.method,'GET');assert.equal(init.body,undefined);assert.equal(init.headers['X-DashScope-Async'],undefined);
   return json({output:{task_id:'saved-task',task_status:status,code:'TaskFailure',message:'details '+config.api_key},request_id:'poll-request'});
  },async()=>{
   const result=await CloudProviders.pollHappyWan(config,'saved-task');assert.equal(result.status,normalized);assert.equal(result.url,null);assert.equal(result.request_id,'poll-request');
   if(result.error)assert.equal(result.error.message.includes(config.api_key),false);
  });assert.equal(calls,1);
 }
});

test('HappyWan success exposes real output duration rather than billed input-plus-output duration',async()=>{
 const url='https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/result.mp4?signature=example';
 await mocked(async()=>json({output:{task_id:'saved-task',task_status:'SUCCEEDED',video_url:url},usage:{duration:51,input_video_duration:21,output_video_duration:30,fps:24,SR:1080,ratio:'9:16'},request_id:'success-request'}),async()=>{
  const result=await CloudProviders.pollHappyWan(config,'saved-task');assert.equal(result.status,'succeeded');assert.equal(result.duration,30);assert.equal(result.fps,24);assert.equal(result.url,url);assert.equal(result.resolution,'1080');assert.equal(result.has_audio,true);assert.equal(result.audio_source,'requested');
 });
 await mocked(async()=>json({output:{task_status:'SUCCEEDED',video_url:url},usage:{duration:51,input_video_duration:21}}),async()=>{assert.equal((await CloudProviders.pollHappyWan(config,'saved-task')).duration,null);});
});

test('HappyWan refuses mismatched task IDs and unsafe or missing successful URLs',async()=>{
 for(const output of [{task_id:'other-task',task_status:'RUNNING'},{task_status:'SUCCEEDED'},{task_status:'SUCCEEDED',video_url:'javascript:alert(1)'},{task_status:'SUCCEEDED',video_url:'https://username:password@media.example/video.mp4'},{task_status:'SUCCEEDED',video_url:'https://media.example:8443/video.mp4'}]){
  await mocked(async()=>json({output}),async()=>{await assert.rejects(()=>CloudProviders.pollHappyWan(config,'saved-task'),error=>error.status===502);});
 }
 await mocked(async()=>{throw new Error('invalid ID must not be requested');},async()=>{await assert.rejects(()=>CloudProviders.pollHappyWan(config,'../../tasks'),/ID/);});
});

test('HappyWan downloaded result hosts are limited to official result buckets and HTTPS',()=>{
 for(const value of ['https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/a.mp4?Expires=123','https://dashscope-result-us.oss-us-east-1.aliyuncs.com/a.mp4','https://dashscope-result.oss-ap-southeast-1.aliyuncs.com/a.mp4'])assert.equal(CloudProviders.isHappyWanMediaUrl(value),true,value);
 for(const value of ['https://my-bucket.oss-cn-beijing.aliyuncs.com/a.mp4','https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com.attacker.example/a.mp4','http://dashscope-result-bj.oss-cn-beijing.aliyuncs.com/a.mp4','https://password@dashscope-result-bj.oss-cn-beijing.aliyuncs.com/a.mp4','https://dashscope-result-bj.oss-cn-beijing.aliyuncs.com:8443/a.mp4','https://127.0.0.1/a.mp4'])assert.equal(CloudProviders.isHappyWanMediaUrl(value),false,value);
});

test('only the observed HappyWan OSS acceleration bucket is additionally trusted',()=>{
 const origin='https://dashscope-a717.oss-accelerate.aliyuncs.com';
 assert.equal(CloudProviders.isHappyWanMediaUrl(origin+'/video.mp4?Expires=123&Signature=example'),true);
 assert.equal(CloudProviders.isHappyWanMediaUrl('https://DASHSCOPE-A717.OSS-ACCELERATE.ALIYUNCS.COM/video.mp4'),true);
 for(const value of [
  'https://another-bucket.oss-accelerate.aliyuncs.com/video.mp4',
  'https://dashscope-a718.oss-accelerate.aliyuncs.com/video.mp4',
  'https://dashscope-a717-extra.oss-accelerate.aliyuncs.com/video.mp4',
  'https://extra-dashscope-a717.oss-accelerate.aliyuncs.com/video.mp4',
  'https://extra.dashscope-a717.oss-accelerate.aliyuncs.com/video.mp4',
  origin+'.attacker.example/video.mp4',
  'http://dashscope-a717.oss-accelerate.aliyuncs.com/video.mp4',
  'https://user:secret@dashscope-a717.oss-accelerate.aliyuncs.com/video.mp4',
  origin+':8443/video.mp4',
  origin+'/video.mp4#fragment',
 ])assert.equal(CloudProviders.isHappyWanMediaUrl(value),false,value);
});
