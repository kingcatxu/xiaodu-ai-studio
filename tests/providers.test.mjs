import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudProviders} from '../worker/providers.js';

const llm={base_url:'https://ark.cn-beijing.volces.com/api/v3',api_key:'test-secret-key',model:'doubao-seed-2-1-pro-260915'};
const tts={base_url:'https://voice.cn-beijing.volces.com',api_key:'test-secret-key',model:'doubao-seed-tts-3.0'};
const video={...llm,model:'doubao-seedance-2-5-flash-261115'};
const actor={id:'xiaodu',voice:{voiceId:'multi_female_yingtaowanzi_v3_uranus_bigtts',model:tts.model,speed:1.12,volume:1,pitch:0}};
const json=(value,status=200,headers={})=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json',...headers}});
async function mocked(handler,fn){const previous=globalThis.fetch;globalThis.fetch=handler;try{return await fn();}finally{globalThis.fetch=previous;}}
const models=[
 {id:llm.model,name:'doubao-seed-2-1-pro',version:'260915',domain:'VLM',task_type:['TextGeneration'],status:'Published',created:100,modalities:{output_modalities:['text'],input_modalities:['text','image']},features:{structured_outputs:{json_object:true}}},
 {id:video.model,name:'doubao-seedance-2-5-flash',domain:'VideoGeneration',task_type:['ImageToVideo'],status:'Published',modalities:{output_modalities:['video']}},
 {id:'seedream-image',domain:'ImageGeneration',modalities:{output_modalities:['image']}},
 {id:'embedding-test',domain:'Embedding'},
];

test('credential diagnostics reveal only fixed booleans/status and harmless copy formatting is normalized',()=>{
 const copied=' \n"Authorization: Bearer \'test-secret-key\'"\t ';
 const result=CloudProviders.credentialDiagnostics(copied);
 assert.deepEqual(result,{present:true,had_outer_whitespace:true,has_bearer_prefix:true,has_authorization_prefix:true,has_wrapping_quotes:true,masked_placeholder:false,has_internal_whitespace:false,has_control_characters:false,valid_format:true,status:'normalized'});
 assert.equal(CloudProviders.normalizeCredential(copied),llm.api_key);
 assert.equal(CloudProviders.normalizeCredential('Bearer “test-secret-key”'),llm.api_key);
 assert.equal(CloudProviders.normalizeCredential(llm.api_key),llm.api_key);
 assert.equal(CloudProviders.normalizeCredential(' \n\t '),'');
 assert.equal(CloudProviders.credentialDiagnostics(llm.api_key).status,'ready');
 assert.equal(CloudProviders.credentialDiagnostics('').status,'missing');
 assert.equal(JSON.stringify(result).includes(llm.api_key),false);
 assert.ok(Object.entries(result).every(([name,value])=>name==='status'?['normalized'].includes(value):typeof value==='boolean'));
});

test('masked placeholders, whitespace and control characters are rejected without echoing a secret',()=>{
 for(const value of ['********','••••••••','●●●●','xxxxxx','…','[redacted]','已隐藏','YOUR_API_KEY','<your-api-key>','Bearer "******"','test secret-key','test\nsecret-key','test\u0000secret-key','test\u200bsecret-key','Authorization: Basic test-secret-key','Bearer','""',42]){
  const result=CloudProviders.credentialDiagnostics(value);assert.equal(result.valid_format,false,String(value));
  assert.throws(()=>CloudProviders.normalizeCredential(value),error=>{
   assert.equal(error.status,400);assert.equal(error.provider_code,'invalid_credential_format');
   assert.equal(typeof error.credential_status,'string');assert.equal(error.message.includes('test-secret-key'),false);return true;
  });
 }
 assert.equal(CloudProviders.credentialDiagnostics('Bearer *****').masked_placeholder,true);
 assert.equal(CloudProviders.credentialDiagnostics('test secret-key').has_internal_whitespace,true);
 assert.equal(CloudProviders.credentialDiagnostics('test\u0000secret-key').has_control_characters,true);
});

test('all provider requests normalize saved keys in memory without changing settings or probing other hosts',async()=>{
 const saved={...llm,api_key:'  "Authorization: Bearer test-secret-key" '},savedVoice={...tts,api_key:'Bearer "test-secret-key"'};
 await mocked(async(url,init)=>{
  if(url.startsWith(llm.base_url)){assert.equal(init.headers.Authorization,'Bearer '+llm.api_key);return json({data:models});}
  assert.ok(url.startsWith(tts.base_url));assert.equal(init.headers['X-Api-Key'],tts.api_key);
  return new Response([JSON.stringify({event:'audio',audio:btoa('ID3test')}),JSON.stringify({event:'final',reason:'TTS_STREAM_FINAL_REASON_CLOSED'})].join('\n'));
 },async()=>{await CloudProviders.discover('llm',saved);await CloudProviders.speech(savedVoice,{text:'测试',actor});});
 assert.equal(saved.api_key,'  "Authorization: Bearer test-secret-key" ');assert.equal(savedVoice.api_key,'Bearer "test-secret-key"');
 await mocked(async()=>{throw new Error('must not fetch an invalid key');},async()=>{
  for(const section of ['llm','tts','video'])await assert.rejects(()=>CloudProviders.discover(section,{...({llm,tts,video}[section]),api_key:'********'}),error=>error.provider_code==='invalid_credential_format');
 });
});

test('errors redact both saved copy envelopes and the normalized credential sent to the provider',async()=>{
 const config={...llm,api_key:'"Authorization: Bearer test-secret-key"'};
 await mocked(async()=>json({error:{message:'key test-secret-key was not found',code:'AuthenticationError'}},401),async()=>{
  await assert.rejects(()=>CloudProviders.discover('llm',config),error=>error.provider_status===401&&!error.message.includes(llm.api_key));
 });
});

test('provider identification uses the configured URL and does not probe keys',async()=>{
 let called=false;await mocked(async()=>{called=true;throw new Error('unexpected');},async()=>{
  assert.equal(CloudProviders.detect(llm.base_url).id,'ark');assert.equal(CloudProviders.detect(tts.base_url).id,'doubao');
  assert.equal(CloudProviders.detect('https://unknown.example/v1').id,'openai-compatible');
  await assert.rejects(()=>CloudProviders.discover('llm',{...llm,base_url:'https://untrusted.example/v1'}),/允许列表/);
 });assert.equal(called,false);
});

test('account catalogue is fetched once and text/video models are separated by returned metadata',async()=>{
 let calls=0;await mocked(async(url,init)=>{calls++;assert.equal(url,llm.base_url+'/models');assert.equal(init.headers.Authorization,'Bearer '+llm.api_key);assert.equal(init.redirect,'manual');return json({data:models});},async()=>{
  const result=await CloudProviders.discover('llm',llm);assert.equal(result.models.length,1);assert.equal(result.models[0].id,llm.model);assert.equal(result.authenticated,true);assert.equal(result.permissions_verified,false);assert.equal(result.recommended_model,llm.model);
 });assert.equal(calls,1);
 await mocked(async()=>json({data:models}),async()=>{const result=await CloudProviders.discover('video',video);assert.deepEqual(result.models.map(m=>m.id),[video.model]);});
});

test('explicit domains prevent audio video side products and 3D models from entering production selectors',async()=>{
 // Audio metadata below is from the live account catalogue (2026-12-11).
 const directory=[
  {id:'doubao-seed-audio-1-5-261128',domain:'Audio',task_type:['audio_separation','multimodal_to_audio','video_dubbing','text_to_audio'],modalities:{input_modalities:['audio','video','text','image'],output_modalities:['video','audio']}},
  {id:'hitem3d-2-0-251223',domain:'3DGeneration',task_type:['image_to_3d'],modalities:{output_modalities:['3D']}},
  {id:'hyper3d-gen2-260112',domain:'3DGeneration',task_type:['text_to_3d','image_to_3d'],modalities:{output_modalities:['3D','text']}},
  {id:'transcription-model',domain:'Audio',task_type:['speech_to_text'],modalities:{output_modalities:['text']}},
  {id:'3d-helper-chat',domain:'LLM',task_type:['text_generation'],modalities:{output_modalities:['text']}},
  {id:'real-video',domain:'VideoGeneration',task_type:['multimodal_to_video','video_editing','video_extension'],modalities:{output_modalities:['video','audio']}},
 ];
 await mocked(async()=>json({data:directory}),async()=>{
  assert.deepEqual((await CloudProviders.discover('llm',llm)).models.map(m=>m.id),['3d-helper-chat']);
  assert.deepEqual((await CloudProviders.discover('video',video)).models.map(m=>m.id),['real-video']);
 });
});

test('classification accepts exact snake_case or CamelCase tasks and LLM/VLM domains without guessing from names',async()=>{
 const directory=[
  {id:'text-snake',task_type:['text_generation'],modalities:{output_modalities:['text']}},
  {id:'visual-snake',task_type:['visual_question_answering'],modalities:{output_modalities:['text']}},
  {id:'text-camel',task_type:['TextGeneration']},
  {id:'domain-llm',domain:'LLM'},
  {id:'domain-vlm',domain:'VLM',modalities:{input_modalities:['text','image'],output_modalities:['text']}},
  {id:'video-snake',task_type:['multimodal_to_video'],modalities:{output_modalities:['video']}},
  {id:'video-image',task_type:['image_to_video']},
  {id:'video-camel',task_type:['TextToVideo']},
  {id:'video-domain',domain:'VideoGeneration',modalities:{output_modalities:['video']}},
  {id:'editing-only',domain:'VideoGeneration',task_type:['video_editing','video_extension'],modalities:{output_modalities:['video']}},
  {id:'not-a-task',task_type:['text_generation_disabled']},
  {id:'conflicting-output',domain:'VLM',modalities:{output_modalities:['image']}},
 ];
 await mocked(async()=>json({data:directory}),async()=>{
  assert.deepEqual((await CloudProviders.discover('llm',llm)).models.map(m=>m.id),['text-snake','visual-snake','text-camel','domain-llm','domain-vlm']);
  assert.deepEqual((await CloudProviders.discover('video',video)).models.map(m=>m.id),['video-snake','video-image','video-camel','video-domain']);
 });
});

test('insufficient metadata is never auto-recommended and discovery preserves the configured model',async()=>{
 const config={...llm,model:'already-configured-model'};
 const directory=[{id:'hitem3d-2-0-251223'},{id:'hyper3d-gen2-260112'},{id:'already-configured-model'},{id:'output-text-only',modalities:{output_modalities:['text']}},{id:'seedance-looking-unknown'}];
 await mocked(async()=>json({data:directory}),async()=>{
  const result=await CloudProviders.discover('llm',config);assert.deepEqual(result.models,[]);assert.equal(result.recommended_model,'');assert.equal(result.authenticated,true);assert.equal(result.permissions_verified,false);
  assert.equal(config.model,'already-configured-model');
  assert.deepEqual((await CloudProviders.discover('video',video)).models,[]);
 });
});

test('TTS discovery uses the documented protocol and roster without claiming account enumeration',async()=>{
 await mocked(async()=>{throw new Error('must not call undocumented endpoint');},async()=>{
  const result=await CloudProviders.discover('tts',tts);assert.equal(result.models[0].id,tts.model);assert.equal(result.voices.filter(voice=>voice.source==='workspace_roster').length,18);assert.deepEqual(result.official_voices.map(voice=>[voice.id,voice.model]),[['zh_female_vv_uranus_bigtts','doubao-seed-tts-2.0']]);assert.ok(result.models.some(model=>model.id==='doubao-seed-tts-2.0'));assert.equal(result.authenticated,false);assert.equal(result.permissions_verified,false);assert.equal(result.network_tested,false);assert.equal(result.source,'official_protocol');
 });
});

test('Worker-compatible manual redirect handling rejects 3xx without forwarding credentials',async()=>{
 let calls=0;
 await mocked(async(url,init)=>{
  calls++;assert.equal(init.redirect,'manual');assert.ok(url.startsWith(llm.base_url)||url.startsWith(tts.base_url));
  return new Response('',{status:302,headers:{location:'https://unrelated.example/collect'}});
 },async()=>{
  await assert.rejects(()=>CloudProviders.discover('llm',llm),error=>error.provider_code==='unexpected_redirect'&&error.provider_status===302&&error.status===502);
  await assert.rejects(()=>CloudProviders.speech(tts,{text:'连接测试',actor}),error=>error.provider_code==='unexpected_redirect'&&error.provider_status===302);
 });
 assert.equal(calls,2);
});

test('model vendor is copied only from supplied directory metadata and is not guessed',async()=>{
 await mocked(async()=>json({data:[{...models[0],manufacturer:{name:'目录中的模型厂商'}},{id:'text-model-other',domain:'LLM'}]}),async()=>{
  const result=await CloudProviders.discover('llm',llm);
  assert.equal(result.models[0].vendor,'目录中的模型厂商');assert.equal(result.models[1].vendor,'');
 });
});

test('chat uses documented non-thinking mode and preserves parsed response and usage',async()=>{
 await mocked(async(url,init)=>{assert.equal(url,llm.base_url+'/chat/completions');const body=JSON.parse(init.body);assert.deepEqual(body.thinking,{type:'disabled'});assert.deepEqual(body.response_format,{type:'json_object'});return json({choices:[{message:{content:[{type:'text',text:'```json\n{"title":"经营资料核对"}\n```'}]},finish_reason:'stop'}],model:llm.model,usage:{total_tokens:30}},200,{'x-request-id':'rid-test'});},async()=>{
  const result=await CloudProviders.chatJSON(llm,'测试系统',{task:'选题'});assert.equal(result.data.title,'经营资料核对');assert.equal(result.usage.total_tokens,30);assert.equal(result.request_id,'rid-test');
 });
 await mocked(async()=>json({choices:[{message:{structured_response:{ok:true},reasoning_content:'SECRET_REASONING'}}]}),async()=>{assert.deepEqual((await CloudProviders.chatJSON(llm,'JSON',{})).data,{ok:true});});
});

test('JSON parsing accepts fenced or surrounding prose but rejects arrays and partial JSON',()=>{
 assert.deepEqual(CloudProviders.parseJSONContent('结果：\n{"title":"大括号 } 在引号内"}\n结束'),{title:'大括号 } 在引号内'});
 assert.throws(()=>CloudProviders.parseJSONContent('[{"title":"wrong shape"}]'),/数组或标量/);
 assert.throws(()=>CloudProviders.parseJSONContent('{"title":"unfinished"'),/完整/);
});

test('provider failures retain HTTP details without exposing API keys or looking like Site login failures',async()=>{
 await mocked(async()=>json({error:{message:'Bad Bearer '+llm.api_key,code:'InvalidApiKey'}},401,{'x-request-id':'rid-denied'}),async()=>{
  await assert.rejects(()=>CloudProviders.discover('llm',llm),error=>{assert.equal(error.status,502);assert.equal(error.provider_status,401);assert.equal(error.provider_code,'InvalidApiKey');assert.equal(error.request_id,'rid-denied');assert.equal(error.message.includes(llm.api_key),false);return true;});
 });
 await mocked(async()=>{throw new TypeError('fetch failed '+llm.api_key);},async()=>{await assert.rejects(()=>CloudProviders.discover('llm',llm),error=>{assert.equal(error.provider_code,'network_error');assert.equal(error.error_name,'TypeError');assert.equal(error.message.includes(llm.api_key),false);return true;});});
 await mocked(async()=>new Response('<html>upstream unavailable</html>',{headers:{'content-type':'text/html'}}),async()=>{await assert.rejects(()=>CloudProviders.discover('llm',llm),error=>error.provider_code==='invalid_json_response'&&error.response_content_type==='text/html');});
});

test('speech profile is credential-free, preserves valid voice settings and defaults only omitted values',async()=>{
 const before=JSON.stringify(actor),publicConfig={base_url:tts.base_url+'/',model:tts.model};
 const profile=CloudProviders.speechProfile(publicConfig,actor);
 assert.deepEqual(profile,{version:1,adapter:'doubao-tts-v3-streaming',service_url:tts.base_url,voice_id:actor.voice.voiceId,model:tts.model,language_code:'zh',output_format:{format:'mp3',sample_rate:24000,bit_rate:160000},voice_settings:{speed:1.12,volume:1,pitch:0},enable_subtitle:true});
 assert.equal(JSON.stringify(actor),before,'Profile creation must not rewrite stored actor settings');
 assert.deepEqual(CloudProviders.speechProfile(tts,actor),profile,'Adding a credential must not change cache identity');
 assert.equal(JSON.stringify(profile).includes(tts.api_key),false);
 assert.deepEqual(CloudProviders.speechProfile(publicConfig,{voice:{voiceId:actor.voice.voiceId}}).voice_settings,{speed:1,volume:1,pitch:0});
 for(const settings of [{speed:.5,volume:.5,pitch:-12},{speed:2,volume:2,pitch:12}])assert.deepEqual(CloudProviders.speechProfile(publicConfig,{voice:{...actor.voice,...settings}}).voice_settings,settings);
 await mocked(async()=>{throw new Error('A missing credential must never reach fetch');},async()=>{await assert.rejects(()=>CloudProviders.speech(publicConfig,{text:'测试',actor}),error=>error.status===400&&/API Key/.test(error.message));});
});

test('branded intro trailing pause is explicit, cache-distinct, and never changes approved voice or spoken text',async()=>{
 const plain=CloudProviders.speechProfile(tts,actor),padded=CloudProviders.speechProfile(tts,actor,{}, {silence_duration:1000});
 assert.deepEqual(CloudProviders.speechProfile(tts,actor,{}, {silence_duration:0}),plain);
 assert.deepEqual(padded.voice_settings,plain.voice_settings);
 assert.equal(padded.silence_duration,1000);
 assert.notEqual(JSON.stringify(padded),JSON.stringify(plain));
 let calls=0;
 await mocked(async(url,init)=>{
  calls++; const body=JSON.parse(init.body);
  assert.equal(body.text,'大家好，我是小都。'); assert.equal(body.silence_duration,1000);
  assert.deepEqual(body.voice_settings,{speed:1.12,volume:1,pitch:0});
  return new Response([JSON.stringify({event:'audio',audio:btoa('ID3pause')}),JSON.stringify({event:'final',reason:'TTS_STREAM_FINAL_REASON_CLOSED'})].join('\n'));
 },async()=>{
  await CloudProviders.speech(tts,{text:'大家好，我是小都。',actor,silence_duration:1000});
  for(const silence_duration of [-1,30001,'1000',null,NaN,Infinity])await assert.rejects(()=>CloudProviders.speech(tts,{text:'大家好，我是小都。',actor,silence_duration}),error=>error.status===400&&/句末停顿/.test(error.message));
 });
 assert.equal(calls,1,'invalid pause settings must fail before a paid request');
});

test('unsupported voice settings fail before any paid request instead of clamping or replacing zero',async()=>{
 let requests=0;
 await mocked(async()=>{requests++;throw new Error('Invalid voice settings reached fetch');},async()=>{
  for(const key of ['speed','volume'])for(const value of [0,.49,2.01,null,'1',NaN,Infinity])await assert.rejects(()=>CloudProviders.speech(tts,{text:'测试',actor:{...actor,voice:{...actor.voice,[key]:value}}}),error=>error.status===400&&/未发送配音请求/.test(error.message),`${key}=${String(value)}`);
  for(const pitch of [-13,13,.5,null,'0',NaN,Infinity])await assert.rejects(()=>CloudProviders.speech(tts,{text:'测试',actor:{...actor,voice:{...actor.voice,pitch}}}),error=>error.status===400&&/整数/.test(error.message),`pitch=${String(pitch)}`);
 });
 assert.equal(requests,0);
});

test('speech joins split JSONL events, preserves fixed voice and returns actual audio plus alignment',async()=>{
 const raw=[JSON.stringify({event:'ready'}),JSON.stringify({event:'audio',audio:btoa('ID3A')}),JSON.stringify({event:'alignment',text:'测试台词',words:[{word:'测试',startTime:0,endTime:1.2},{word:'台词',startTime:1.2,endTime:2.3}]}),JSON.stringify({event:'audio',audio:btoa('BCDE')}),JSON.stringify({event:'final',is_final:true,reason:'TTS_STREAM_FINAL_REASON_CLOSED'})].join('\n');
 const bytes=new TextEncoder().encode(raw);
 await mocked(async(url,init)=>{assert.equal(url,tts.base_url+'/api/v3/text-to-speech/'+actor.voice.voiceId+'/streaming');assert.equal(init.headers['X-Api-Key'],tts.api_key);const body=JSON.parse(init.body),profile=CloudProviders.speechProfile(tts,actor);assert.deepEqual(body,{text:'测试台词',model_id:profile.model,language_code:profile.language_code,output_format:profile.output_format,voice_settings:profile.voice_settings,enable_subtitle:profile.enable_subtitle});assert.deepEqual(body.voice_settings,{speed:1.12,volume:1,pitch:0});assert.equal(body.model_id,tts.model);const chunks=new ReadableStream({start(controller){for(let i=0;i<bytes.length;i+=7)controller.enqueue(bytes.subarray(i,i+7));controller.close();}});return new Response(chunks,{headers:{'content-type':'text/plain; charset=utf-8'}});},async()=>{
  const result=await CloudProviders.speech(tts,{text:'测试台词',actor});assert.equal(new TextDecoder().decode(result.bytes),'ID3ABCDE');assert.equal(result.duration,2.3);assert.equal(result.voice_id,actor.voice.voiceId);assert.equal(result.alignment[0].words.length,2);assert.equal(result.final,true);
 });
});

test('partial speech and error events fail without pretending audio is complete',async()=>{
 await mocked(async()=>new Response(JSON.stringify({event:'audio',audio:btoa('ID3test')})+'\n'),async()=>{await assert.rejects(()=>CloudProviders.speech(tts,{text:'测试',actor}),/未完整结束/);});
 await mocked(async()=>new Response(JSON.stringify({event:'error',error:{code:'voice_not_found',message:'bad '+tts.api_key}})),async()=>{await assert.rejects(()=>CloudProviders.speech(tts,{text:'测试',actor}),error=>error.provider_code==='voice_not_found'&&!error.message.includes(tts.api_key));});
});

test('Seedance submits fixed image/audio references with valid 2.5 duration and persists task identity',async()=>{
 const image='data:image/png;base64,'+btoa('image'),audio='data:audio/mp3;base64,'+btoa('ID3voice');
 await mocked(async(url,init)=>{assert.equal(url,video.base_url+'/contents/generations/tasks');const body=JSON.parse(init.body);assert.equal(body.content[1].role,'reference_image');assert.equal(body.content[2].role,'reference_audio');assert.equal(body.omni_reference_task_type,'reference');assert.equal(body.generate_audio,true);assert.equal(body.duration,21);assert.equal(body.resolution,'720p');return json({id:'cgt-test-123'});},async()=>{const result=await CloudProviders.submitVideo(video,{prompt:'保持角色、跟随参考音频说话。',referenceDataURI:image,referenceAudioDataURI:audio,seconds:20.3,width:1080,height:1920});assert.equal(result.id,'cgt-test-123');assert.equal(result.uses_audio_reference,true);});
 await assert.rejects(()=>CloudProviders.submitVideo(video,{prompt:'test',referenceDataURI:image,referenceAudioDataURI:audio,role:'first_frame'}),/不能与首帧/);
});

test('video polling performs one request and exposes only real terminal state',async()=>{
 let calls=0;await mocked(async()=>{calls++;return json({id:'cgt-test',status:'succeeded',model:video.model,content:{video_url:'https://media.volces.com/test.mp4'},duration:7,framespersecond:24,usage:{completion_tokens:120},generate_audio:true});},async()=>{const result=await CloudProviders.pollVideo(video,'cgt-test');assert.equal(result.status,'succeeded');assert.equal(result.url,'https://media.volces.com/test.mp4');assert.equal(result.duration,7);assert.equal(result.has_audio,true);});assert.equal(calls,1);
 await mocked(async()=>json({status:'succeeded',content:{video_url:'javascript:alert(1)'}}),async()=>{await assert.rejects(()=>CloudProviders.pollVideo(video,'cgt-test'),/不安全/);});
});

test('video connection check is labelled catalogue-only, and text check performs actual generation',async()=>{
 await mocked(async()=>json({data:models}),async()=>{const result=await CloudProviders.verify('video',video);assert.equal(result.ok,true);assert.equal(result.level,'catalogue');assert.equal(result.permissions_verified,false);});
 await mocked(async(url,init)=>{assert.equal(JSON.parse(init.body).max_tokens,200);return json({choices:[{message:{content:'{"ok":true}'}}]});},async()=>{const result=await CloudProviders.verify('llm',llm);assert.equal(result.level,'generation');assert.equal(result.permissions_verified,true);});
});
