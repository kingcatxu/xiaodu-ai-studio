import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudProviders} from '../worker/providers.js';

const config={base_url:'https://voice.cn-beijing.volces.com',api_key:'test-tts2-private-key',model:'doubao-seed-tts-3.0'};
const actor={id:'xiaodu',voice:{voiceId:'zh_female_vv_uranus_bigtts',model:'doubao-seed-tts-2.0',speed:1.12,volume:.8,pitch:2}};
const legacy={id:'owner',voice:{voiceId:'multi_male_taocheng_v3_uranus_bigtts',model:'doubao-seed-tts-3.0',speed:1,volume:1,pitch:0}};
const encoder=new TextEncoder();
const events=items=>items.map(item=>JSON.stringify(item)).join('\r\n');
const piece=value=>({code:0,message:'OK',data:btoa(value)});
const final={code:20000000,message:'OK',data:null,usage:{text_words:7}};
async function mocked(handler,fn){const previous=globalThis.fetch;globalThis.fetch=handler;try{return await fn();}finally{globalThis.fetch=previous;}}
const success=()=>new Response(events([piece('ID3complete'),final]));

test('Vivi 2.0 profile selects its official endpoint per actor and retains exact cache parameters',()=>{
 const before=JSON.stringify(actor),profile=CloudProviders.speechProfile(config,actor,{}, {silence_duration:1000});
 assert.equal(profile.adapter,'doubao-tts-v2-unidirectional');assert.equal(profile.service_url,'https://openspeech.bytedance.com');assert.equal(profile.model,'doubao-seed-tts-2.0');assert.equal(profile.resource_id,'seed-tts-2.0');assert.equal(profile.voice_id,actor.voice.voiceId);
 assert.deepEqual(profile.voice_settings,{speed:1.12,volume:.8,pitch:2});
 assert.deepEqual(profile.audio_params,{format:'mp3',sample_rate:24000,bit_rate:160000,speech_rate:12,loudness_rate:-20,enable_subtitle:true});
 assert.deepEqual(profile.additions,{explicit_language:'zh-cn',post_process:{pitch:2},silence_duration:1000,pronunciation_dict:{tone:['小都/(xiao3)(du1)','子都/(zi3)(du1)']}});assert.equal(profile.silence_duration,1000);assert.equal(profile.pronunciation_version,'zidu-brand-v1');
 assert.equal(JSON.stringify(actor),before);assert.equal(JSON.stringify(profile).includes(config.api_key),false);
 assert.deepEqual(CloudProviders.speechProfile({...config,api_key:undefined},actor,{}, {silence_duration:1000}),profile);
 assert.deepEqual(CloudProviders.speechProfile(config,actor,{}, {silence_duration:0}),CloudProviders.speechProfile(config,actor));
 assert.notDeepEqual(profile,CloudProviders.speechProfile(config,actor));
 for(const [speed,rate] of [[.5,-50],[1,0],[1.125,13],[2,100]]){
  const result=CloudProviders.speechProfile(config,{...actor,voice:{...actor.voice,speed,volume:speed}});
  assert.equal(result.audio_params.speech_rate,rate);assert.equal(result.audio_params.loudness_rate,rate);
 }
 assert.equal(CloudProviders.detect('https://openspeech.bytedance.com').id,'doubao');
 const global2={...config,base_url:'https://openspeech.bytedance.com',model:'doubao-seed-tts-2.0'};
 assert.deepEqual(CloudProviders.speechProfile(global2,legacy),CloudProviders.speechProfile(config,legacy),'An existing 3.0 actor keeps its complete cached profile even when the workspace defaults to 2.0');
});

test('TTS2 sends official headers and integer controls, joins split JSON frames and waits for 20000000',async()=>{
 const raw=events([piece('ID3A'),{code:0,message:'OK',data:null,sentence:{text:'小都说财税',words:[{word:'小都',startTime:0,endTime:1.2},{word:'说财税',startTime:1.2,endTime:2.7}]}},piece('BCDE'),final]);
 const bytes=encoder.encode(raw);let calls=0;
 await mocked(async(url,init)=>{
  calls++;assert.equal(url,'https://openspeech.bytedance.com/api/v3/tts/unidirectional');assert.equal(init.method,'POST');assert.equal(init.redirect,'manual');assert.ok(init.signal instanceof AbortSignal);
  assert.equal(init.headers['X-Api-Key'],config.api_key);assert.equal(init.headers['X-Api-Resource-Id'],'seed-tts-2.0');assert.match(init.headers['X-Api-Request-Id'],/^[\da-f-]{36}$/);assert.equal(init.headers.Authorization,undefined);assert.equal(init.headers['X-Request-Id'],undefined);
  const body=JSON.parse(init.body),profile=CloudProviders.speechProfile(config,actor,{}, {silence_duration:1000});
  assert.deepEqual(body,{req_params:{text:'小都说财税',speaker:actor.voice.voiceId,audio_params:profile.audio_params,additions:JSON.stringify(profile.additions)}});
  return new Response(new ReadableStream({start(controller){for(let i=0;i<bytes.length;i+=5)controller.enqueue(bytes.subarray(i,i+5));controller.close();}}),{headers:{'content-type':'application/json; charset=utf-8','x-tt-logid':'tts2-log-17'}});
 },async()=>{
  const result=await CloudProviders.speech({...config,api_key:'Bearer "'+config.api_key+'"'},{text:'小都说财税',actor,silence_duration:1000});
  assert.equal(new TextDecoder().decode(result.bytes),'ID3ABCDE');assert.equal(result.mime,'audio/mpeg');assert.equal(result.duration,2.7);assert.equal(result.alignment[0].text,'小都说财税');assert.equal(result.alignment[0].words.length,2);
  assert.equal(result.voice_id,actor.voice.voiceId);assert.equal(result.model,'doubao-seed-tts-2.0');assert.equal(result.request_id,'tts2-log-17');assert.deepEqual(result.usage,{text_words:7});assert.equal(result.final,true);
 });assert.equal(calls,1);
});

test('one workspace can call Vivi 2.0 and a preserved 3.0 actor without swapping their voice contracts',async()=>{
 const called=[];
 // The existing 3.0 contract is intentionally kept separate from the 2.0 request.
 await mocked(async(url,init)=>{
  called.push(url);const body=JSON.parse(init.body);
  if(url.startsWith('https://openspeech.bytedance.com/')){assert.equal(body.req_params.speaker,actor.voice.voiceId);return success();}
  assert.equal(url,config.base_url+'/api/v3/text-to-speech/'+legacy.voice.voiceId+'/streaming');assert.equal(body.model_id,'doubao-seed-tts-3.0');assert.deepEqual(body.voice_settings,{speed:1,volume:1,pitch:0});assert.equal(body.req_params,undefined);
  return new Response(events([{event:'audio',audio:btoa('ID3v3')},{event:'final',reason:'TTS_STREAM_FINAL_REASON_CLOSED'}]));
 },async()=>{
  assert.equal((await CloudProviders.speech(config,{text:'新小都',actor})).model,actor.voice.model);
  assert.equal((await CloudProviders.speech(config,{text:'原店主',actor:legacy})).model,legacy.voice.model);
 });assert.equal(called.length,2);
});

test('obvious model and voice mismatches and unrelated saved hosts fail before transmitting credentials',async()=>{
 let calls=0;
 await mocked(async()=>{calls++;throw new Error('must not send credentials');},async()=>{
  for(const voice of [
   {...actor.voice,model:'doubao-seed-tts-3.0'},
   {...legacy.voice,model:'doubao-seed-tts-2.0'},
   {...legacy.voice,voiceId:'multi_female_vv_v3_uranus_bigtts'},
   {...actor.voice,voiceId:'zh_female_vv_jupiter_bigtts'},
   {...actor.voice,model:'unsupported-model'}
  ])await assert.rejects(()=>CloudProviders.speech(config,{text:'测试',actor:{...actor,voice}}),error=>error.status===400&&/模型|音色/.test(error.message));
  for(const base_url of ['https://unrelated.example','https://openspeech.bytedance.com.attacker.example','http://openspeech.bytedance.com','https://openspeech.bytedance.com/path','https://user:pass@openspeech.bytedance.com','https://openspeech.bytedance.com?next=evil'])
   await assert.rejects(()=>CloudProviders.speech({...config,base_url},{text:'测试',actor}),error=>error.status===400);
  await assert.rejects(()=>CloudProviders.speech({...config,api_key:''},{text:'测试',actor}),error=>error.status===400&&/API Key/.test(error.message));
  await assert.rejects(()=>CloudProviders.speech(config,{text:'测试',actor,silence_duration:.5}),error=>error.status===400&&/整数/.test(error.message));
 });assert.equal(calls,0);
});

test('TTS2 rejects truncation, error codes, malformed audio and terminal-frame inconsistencies',async()=>{
 const cases=[
  ['audio without final',events([piece('ID3partial')]),/未完整结束/],
  ['final without audio',events([final]),/未完整结束/],
  ['subtitle without final',events([{code:0,sentence:{text:'字',words:[]}}]),/未完整结束/],
  ['unknown nonzero code',events([piece('ID3partial'),{code:55000000,message:'temporary '+config.api_key}]),/语音合成失败/],
  ['invalid base64',events([{code:0,data:'not base64!'},final]),/无效音频/],
  ['broken JSON',events([piece('ID3partial')])+'\n{"code":20000000',/无法解析/],
  ['string status is not documented',events([{code:'0',data:btoa('ID3test')},final]),/状态码/],
  ['data after completion',events([piece('ID3partial'),final,piece('extra')]),/终帧后/],
  ['unexpected terminal data',events([piece('ID3partial'),{...final,data:btoa('extra')}]),/终帧包含/]
 ];
 for(const [label,body,expected] of cases){let calls=0;await mocked(async()=>{calls++;return new Response(body);},async()=>{
  await assert.rejects(()=>CloudProviders.speech(config,{text:'测试',actor}),error=>{assert.equal(error.status,502,label);assert.match(error.message,expected,label);assert.equal(JSON.stringify({message:error.message,...error}).includes(config.api_key),false,label);return true;});
 });assert.equal(calls,1,label);}
});

test('TTS2 propagates provider authorization failures without following redirects or retrying network errors',async()=>{
 let calls=0;
 await mocked(async(url,init)=>{calls++;assert.equal(url,'https://openspeech.bytedance.com/api/v3/tts/unidirectional');assert.equal(init.redirect,'manual');return new Response('',{status:302,headers:{location:'https://other.example/collect'}});},async()=>{
  await assert.rejects(()=>CloudProviders.speech(config,{text:'测试',actor}),error=>error.provider_code==='unexpected_redirect'&&error.provider_status===302);
 });assert.equal(calls,1);
 await mocked(async()=>new Response(JSON.stringify({code:'AccessDenied',message:'bad X-Api-Key '+config.api_key}),{status:403}),async()=>{
  await assert.rejects(()=>CloudProviders.speech(config,{text:'测试',actor}),error=>error.provider_status===403&&error.provider_code==='AccessDenied'&&!error.message.includes(config.api_key));
 });
 for(const name of ['TypeError','AbortError'])await mocked(async()=>new Response(new ReadableStream({start(controller){controller.enqueue(encoder.encode(events([piece('ID3partial')])+'\n'));},pull(controller){controller.error(Object.assign(new Error('connection '+config.api_key),{name}));}})),async()=>{
  await assert.rejects(()=>CloudProviders.speech(config,{text:'测试',actor}),error=>error.provider_code===(name==='AbortError'?'request_timeout':'network_error')&&!error.message.includes(config.api_key));
 });
});

test('TTS2 enforces response, frame and decoded audio bounds and cancels rejected streams',async()=>{
 const cases=[
  ['declared wire size',()=>new Response('',{headers:{'content-length':String(30*1024*1024+1)}}),/响应超过/],
  ['oversized frame',()=>new Response(' '.repeat(8*1024*1024+1)),/事件超过/]
 ];
 for(const [name,response,expected] of cases)await mocked(async()=>response(),async()=>{await assert.rejects(()=>CloudProviders.speech(config,{text:'测试',actor}),error=>error.status===502&&expected.test(error.message),name);});
 for(const mode of ['wire','audio']){
  const frame=encoder.encode(mode==='wire'?' '.repeat(1024*1024)+'\n':events([piece('A'.repeat(3*1024*1024))])+'\n');let sent=0,cancelled=false;
  await mocked(async()=>new Response(new ReadableStream({pull(controller){if(sent++<(mode==='wire'?40:10))controller.enqueue(frame);else controller.close();},cancel(){cancelled=true;}})),async()=>{
   await assert.rejects(()=>CloudProviders.speech(config,{text:'测试',actor}),error=>error.status===502&&/超过/.test(error.message),mode);
  });assert.equal(cancelled,true,mode+' stream cancelled');
 }
});
