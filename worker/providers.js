import { CloudSeed } from './seed.js';

/* Official adapter contracts checked 2026-12-11:
 * https://docs.volcengine.com/docs/ark/models-api?lang=en
 * https://docs.volcengine.com/docs/ark/deep-thinking?lang=zh
 * https://docs.volcengine.com/docs/doubao-voice/seed-tts-3-0-http-streaming?lang=zh
 * https://docs.volcengine.com/docs/ark/create-video-generation-task-api?lang=zh
 * https://docs.volcengine.com/docs/ark/get-video-generation-task-api?lang=zh
 * A catalogue response proves authenticated catalogue access, not paid generation
 * entitlement. Never probe an API key against unrelated providers.
 */
export const CloudProviders = (() => {
  const definitions = [
    {id:'ark',name:'火山方舟',vendor:'火山引擎',hosts:['ark.cn-beijing.volces.com','ark.cn-shanghai.volces.com'],base_url:'https://ark.cn-beijing.volces.com/api/v3',sections:['llm','video'],discovery:'remote'},
    {id:'doubao',name:'豆包语音',vendor:'火山引擎',hosts:['voice.cn-beijing.volces.com'],base_url:'https://voice.cn-beijing.volces.com',sections:['tts'],discovery:'documented'},
  ];
  const clip=(value,max=500)=>String(value??'').replace(/\0/g,'').slice(0,max);
  const object=value=>Boolean(value&&typeof value==='object'&&!Array.isArray(value));
  const now=()=>new Date().toISOString();
  const fail=(message,status=400,extra={})=>{throw Object.assign(new Error(message),{status,...extra});};
  function inspectCredential(input){
    const text=typeof input==='string'?input:'',raw=text.trim();
    const flags={present:Boolean(raw),had_outer_whitespace:text!==raw,has_bearer_prefix:false,has_authorization_prefix:false,has_wrapping_quotes:false,masked_placeholder:false,has_internal_whitespace:false,has_control_characters:false,valid_format:false,status:'missing'};
    if(input!=null&&typeof input!=='string')return {value:'',diagnostics:{...flags,status:'invalid_type'}};
    let value=raw;
    const quotes={'"':'"',"'":"'",'`':'`','“':'”','‘':'’'};
    // This only removes recognizable copy/paste envelopes. The opaque key
    // itself is never guessed, shortened, de-spaced, or sent to another host.
    for(let iteration=0;iteration<6&&value;iteration++){
      if(value.length>=2&&quotes[value[0]]===value.at(-1)){
        flags.has_wrapping_quotes=true;const inner=value.slice(1,-1);value=inner.trim();flags.had_outer_whitespace||=inner!==value;continue;
      }
      const authorization=/^Authorization[ \t]*:[ \t]*/i.exec(value);
      if(authorization){flags.has_authorization_prefix=true;const remainder=value.slice(authorization[0].length);if(!/^Bearer(?:[ \t]+|$)/i.test(remainder)){flags.status='unsupported_authorization';break;}value=remainder;}
      const bearer=/^Bearer(?:[ \t]+|$)/i.exec(value);
      if(bearer){flags.has_bearer_prefix=true;const inner=value.slice(bearer[0].length);value=inner.trim();flags.had_outer_whitespace||=inner!==value;continue;}
      break;
    }
    flags.masked_placeholder=Boolean(value)&&(/^[*＊•●·×…._—-]+$/u.test(value)||/^[xXｘＸ]{3,}$/u.test(value)||/^(?:\[?(?:redacted|hidden|已隐藏|已保存|密钥已保存)\]?|<?(?:your[-_ ]?)?(?:api[-_ ]?key|secret[-_ ]?key)>?)$/i.test(value));
    flags.has_internal_whitespace=/\s/u.test(value);
    flags.has_control_characters=/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f]/u.test(value);
    if(!raw)flags.status='missing';
    else if(!value)flags.status='missing_key';
    else if(flags.masked_placeholder)flags.status='masked_placeholder';
    else if(flags.has_control_characters)flags.status='control_characters';
    else if(flags.has_internal_whitespace)flags.status='internal_whitespace';
    else if(flags.status!=='unsupported_authorization'){
      flags.valid_format=true;flags.status=value===text?'ready':'normalized';
    }
    return {value,diagnostics:flags};
  }
  function credentialDiagnostics(value){return inspectCredential(value).diagnostics;}
  function normalizeCredential(value){
    const inspected=inspectCredential(value),diagnostics=inspected.diagnostics;
    if(diagnostics.status==='missing')return '';
    if(!diagnostics.valid_format){
      const messages={invalid_type:'API Key 必须是文本。',missing_key:'复制的鉴权头中没有 API Key，请填写完整密钥。',masked_placeholder:'不能把已隐藏的密钥占位符保存为 API Key；请填写完整密钥，或留空保留已有密钥。',control_characters:'API Key 含有控制字符，请重新复制完整密钥。',internal_whitespace:'API Key 内部含有空白字符，请重新复制完整密钥。',unsupported_authorization:'请只填写 API Key，或完整的 Authorization: Bearer 鉴权头。'};
      fail(messages[diagnostics.status]||'API Key 格式无效，请重新复制完整密钥。',400,{provider_code:'invalid_credential_format',credential_status:diagnostics.status,error_name:'CredentialFormatError'});
    }
    return inspected.value;
  }
  const redact=(value,config={})=>{
    let text=String(value??'');
    for(const name of ['api_key','token','access_token'])if(config[name]){text=text.split(String(config[name])).join('[已隐藏]');if(name==='api_key'){const normalized=inspectCredential(config[name]);if(normalized.diagnostics.valid_format)text=text.split(normalized.value).join('[已隐藏]');}}
    return text.replace(/(?:Bearer|X-Api-Key)\s*[:=]?\s*[^\s,;"']+/gi,'[凭据已隐藏]').slice(0,700);
  };
  function catalogue(){return definitions.map(({hosts,...definition})=>({...definition}));}
  function detect(raw){
    let url;try{url=new URL(String(raw));}catch{return {id:'unknown',name:'待识别服务',vendor:'',base_url:String(raw||''),sections:[],discovery:'unsupported'};}
    const match=definitions.find(provider=>provider.hosts.includes(url.hostname.toLowerCase()));
    return match?{id:match.id,name:match.name,vendor:match.vendor,base_url:url.origin+url.pathname.replace(/\/$/,''),sections:[...match.sections],discovery:match.discovery}:{id:'openai-compatible',name:'自定义兼容接口',vendor:url.hostname,base_url:url.origin+url.pathname.replace(/\/$/,''),sections:['llm'],discovery:'remote'};
  }
  function base(section,config,env={}){
    let url;try{url=new URL(String(config.base_url||''));}catch{fail('模型服务地址无效，请在服务设置中检查。');}
    if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search||(url.port&&url.port!=='443'))fail('模型服务地址必须是无凭据、无查询参数的 HTTPS 地址。');
    const host=url.hostname.toLowerCase();
    const extras=String(env.XIAODU_ALLOWED_LLM_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    const allowed=section==='tts'?definitions[1].hosts:section==='video'?definitions[0].hosts:[...definitions[0].hosts,...extras];
    if(!allowed.includes(host))fail('服务地址不在此适配器的允许列表内；请核对服务商和接入地址。');
    if(!normalizeCredential(config.api_key))fail('尚未保存该服务的 API Key。');
    let path=url.pathname.replace(/\/+$/,'');
    if(section!=='tts')path=path.replace(/\/(?:chat\/completions|models|contents\/generations\/tasks)$/,'');
    if(section==='tts'&&path)fail('豆包语音服务地址应为 https://voice.cn-beijing.volces.com，不含接口路径。');
    return url.origin+path;
  }
  async function readBounded(response,limit=2000000){
    if(Number(response.headers.get('content-length'))>limit)fail('服务响应超过允许大小，未写入结果。',502);
    if(!response.body)return new Uint8Array();
    const reader=response.body.getReader(),parts=[];let total=0;
    try{while(true){const {done,value}=await reader.read();if(done)break;total+=value.byteLength;if(total>limit){await reader.cancel();fail('服务响应超过允许大小，未写入结果。',502);}parts.push(value);}}
    finally{reader.releaseLock();}
    const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}return bytes;
  }
  function requestId(response,payload){return clip(payload?.request_id||payload?.error?.request_id||response.headers.get('x-request-id')||response.headers.get('x-tt-logid')||'',180);}
  function rejectRedirect(response){
    // Workers does not enable fetch_redirect_error by default. Manual redirect
    // handling is supported and must reject 3xx before forwarding any credential.
    if(response.status>=300&&response.status<400)fail('模型服务返回重定向，已停止请求；请核对直接接入地址。API Key 未转发到其他地址。',502,{provider_status:response.status,provider_code:'unexpected_redirect',error_name:'ProviderRedirectError',response_content_type:clip(response.headers.get('content-type'),120)});
  }
  function providerError(response,payload,config){
    const error=object(payload?.error)?payload.error:payload;
    const code=clip(error?.code||error?.type||'',140),detail=redact(error?.message||error?.msg||'',config);
    const prefix=response.status===401?'模型服务鉴权失败，请核对 API Key':response.status===403?'模型服务拒绝访问，请检查模型或音色开通权限':response.status===429?'模型服务限流或额度不足':`模型服务请求失败（HTTP ${response.status}）`;
    fail(`${prefix}${detail?'：'+detail:'。'}`,502,{provider_status:response.status,provider_code:code,request_id:requestId(response,payload),response_content_type:clip(response.headers.get('content-type'),120),error_name:'ProviderHTTPError'});
  }
  async function requestJSON(config,url,method='GET',payload,timeout=90000){
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.min(timeout,95000));
    try{
      const response=await fetch(url,{method,redirect:'manual',signal:controller.signal,headers:{'Authorization':'Bearer '+normalizeCredential(config.api_key),'Content-Type':'application/json'},...(payload===undefined?{}:{body:JSON.stringify(payload)})});
      rejectRedirect(response);
      const bytes=await readBounded(response),raw=new TextDecoder().decode(bytes);let data;
      try{data=raw?JSON.parse(raw):{};}catch{if(!response.ok)providerError(response,{},config);fail(`模型服务返回非 JSON 响应（HTTP ${response.status}；${clip(response.headers.get('content-type')||'未标注内容类型',100)}），请检查接入地址。`,502,{provider_status:response.status,provider_code:'invalid_json_response',request_id:requestId(response),response_content_type:clip(response.headers.get('content-type'),120),error_name:'ProviderResponseError'});}
      if(!response.ok)providerError(response,data,config);
      if(data?.error)providerError(response,data,config);
      return {data,request_id:requestId(response,data),response_content_type:clip(response.headers.get('content-type'),120)};
    }catch(error){if(error.status)throw error;const reason=redact(`${error.name||'Error'}: ${error.message||''}${error.cause?.message?' / '+error.cause.message:''}`,config);fail(error.name==='AbortError'?'模型请求超时；未自动重复提交。请查看任务记录后再重试。':`模型服务连接失败（${reason}）。`,502,{provider_code:error.name==='AbortError'?'request_timeout':'network_error',error_name:clip(error.name,80)});}
    finally{clearTimeout(timer);}
  }
  function normalModel(row){
    const input=Array.isArray(row.modalities?.input_modalities)?row.modalities.input_modalities.map(x=>clip(x,30)):[];
    const output=Array.isArray(row.modalities?.output_modalities)?row.modalities.output_modalities.map(x=>clip(x,30)):[];
    const suppliedVendor=row.vendor||row.owned_by||row.owner||row.manufacturer;
    const vendor=object(suppliedVendor)?suppliedVendor.name||suppliedVendor.id||'':suppliedVendor||'';
    return {id:clip(row.id,200),name:clip(row.name||row.id,200),label:clip((row.name||row.id)+(row.version?' · '+row.version:''),240),vendor:clip(vendor,120),domain:clip(row.domain,60),version:clip(row.version,80),created:Number(row.created)||0,status:clip(row.status,40),task_type:Array.isArray(row.task_type)?row.task_type.map(x=>clip(x,60)):[],modalities:{input_modalities:input,output_modalities:output},features:{structured_outputs:{json_object:Boolean(row.features?.structured_outputs?.json_object),json_schema:Boolean(row.features?.structured_outputs?.json_schema)}},source:'account_catalogue',generation_verified:false};
  }
  function compatible(section,model){
    // The catalogue uses both snake_case and CamelCase task names. Compare
    // complete canonical names, never substrings or a model-name blacklist.
    const canonical=value=>String(value||'').toLowerCase().replace(/[\s_-]+/g,'');
    const domain=canonical(model.domain),tasks=model.task_type.map(canonical),output=model.modalities.output_modalities.map(canonical);
    const domains=section==='video'?['videogeneration']:['llm','vlm'];
    const positiveTasks=section==='video'?['texttovideo','imagetovideo','multimodaltovideo','videogeneration']:['chat','textgeneration','visualquestionanswering'];
    // Audio can return a dubbed video, while 3D/transcription services can
    // return text side products. Their explicit domain takes precedence.
    if(domain&&!domains.includes(domain))return false;
    if(output.length&&!output.includes(section==='video'?'video':'text'))return false;
    const hasTask=tasks.some(task=>positiveTasks.includes(task));
    if(domain){
      // Editing/extension-only models do not create the new storyboard clips
      // submitted by this adapter. No task metadata means the explicit video
      // domain is the available evidence; generation is still unverified.
      if(section==='video'&&tasks.length&&!hasTask)return false;
      return true;
    }
    // Missing metadata is not evidence of LLM support. In particular, an
    // unfamiliar model id must never become the default script model.
    return hasTask;
  }
  async function discover(section,config,env={}){
    if(!['llm','tts','video'].includes(section))fail('该服务没有模型目录。');
    const endpoint=base(section,config,env),provider=detect(endpoint);
    if(section==='tts'){
      const voices=(CloudSeed.actors||[]).filter(a=>a.voice?.voiceId).map(a=>({id:a.voice.voiceId,name:a.voice.label||a.name,actor_id:a.id,actor_name:a.name,locked:Boolean(a.voice.locked),source:'workspace_roster',generation_verified:false}));
      return {provider,models:[{id:'doubao-seed-tts-3.0',name:'豆包语音合成 3.0',label:'豆包语音合成 3.0',domain:'Audio',task_type:['TextToSpeech'],modalities:{input_modalities:['text'],output_modalities:['audio']},source:'official_protocol',generation_verified:false}],voices,recommended_model:'doubao-seed-tts-3.0',selected_model:'doubao-seed-tts-3.0',source:'official_protocol',authenticated:false,permissions_verified:false,checked_at:now(),message:'已按豆包语音 3.0 官方接口识别模型，并载入当前 IP 的绑定音色。此服务未公开账号音色枚举接口；点击真实测试可验证配音权限。'};
    }
    const {data,request_id}=await requestJSON(config,endpoint+'/models','GET',undefined,25000);
    if(!Array.isArray(data.data))fail('模型目录响应缺少 data 列表，请检查服务地址。',502);
    const seen=new Set(),all=[];
    for(const item of data.data.slice(0,2000)){if(!object(item)||typeof item.id!=='string'||!item.id||seen.has(item.id))continue;seen.add(item.id);all.push(normalModel(item));}
    const models=all.filter(model=>compatible(section,model));
    const selected=models.find(model=>model.id===config.model);
    const preferred=models.filter(model=>!['Retired','Unavailable'].includes(model.status)).sort((a,b)=>{
      const score=model=>(model.status==='Published'?30:0)+(section==='llm'&&model.features.structured_outputs.json_object?25:0)+(/doubao-seed-.*pro/.test(model.id)?15:0)+(/seedance-2-5.*flash/.test(model.id)?15:0);
      return score(b)-score(a)||b.created-a.created||a.id.localeCompare(b.id);
    })[0];
    return {provider,models,recommended_model:(selected||preferred)?.id||'',selected_model:selected?.id||'',source:'account_catalogue',authenticated:true,permissions_verified:false,checked_at:now(),request_id,message:models.length?`已连接${provider.name}，获取 ${models.length} 个${section==='llm'?'文本':'视频'}模型；模型可见不等于已开通生成权限。`:'连接成功，但该账号目录没有返回匹配的模型。'};
  }
  function parseJSONContent(raw){
    if(Array.isArray(raw))raw=raw.map(part=>typeof part==='string'?part:part?.text||'').join('');
    if(typeof raw!=='string'||!raw.trim())fail('模型没有返回有效文本，未写入项目。',502);
    const clean=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
    try{const data=JSON.parse(clean);if(!object(data))fail('模型返回 JSON 数组或标量，当前任务要求 JSON 对象。',502,{provider_code:'invalid_json_shape'});return data;}catch(error){if(error.status)throw error;}
    // Tolerate surrounding prose; still require one complete object and never eval.
    const start=clean.indexOf('{');if(start>=0){let depth=0,quoted=false,escaped=false;for(let i=start;i<clean.length;i++){const ch=clean[i];if(quoted){if(escaped)escaped=false;else if(ch==='\\')escaped=true;else if(ch==='"')quoted=false;}else if(ch==='"')quoted=true;else if(ch==='{')depth++;else if(ch==='}'&&--depth===0){try{const data=JSON.parse(clean.slice(start,i+1));if(object(data))return data;}catch{}break;}}}
    fail('模型输出不是完整的 JSON 对象，请重试或选择支持结构化输出的模型。',502);
  }
  async function chat(config,system,payload,env={},maxTokens=5000){
    const endpoint=base('llm',config,env);if(!config.model)fail('请先自动获取并选择文本模型。');
    const body={model:config.model,messages:[{role:'system',content:String(system)+'\n仅返回一个合法 JSON 对象。'},{role:'user',content:typeof payload==='string'?payload:JSON.stringify(payload)}],stream:false,response_format:{type:'json_object'},max_tokens:maxTokens};
    // Seed 2.x defaults to lengthy reasoning. Short production scripts use its
    // documented direct-answer mode; do not send this parameter to unknown models.
    if(detect(endpoint).id==='ark'&&/^doubao-seed-(?:2-[01]-|character-)/.test(config.model))body.thinking={type:'disabled'};
    const {data,request_id,response_content_type}=await requestJSON(config,endpoint+'/chat/completions','POST',body,90000);
    const choice=data.choices?.[0];
    if(choice?.finish_reason==='length')fail('模型达到输出上限，结果未完整生成；请缩短目标时长或减少选题数量。',502);
    const structured=choice?.message?.parsed||choice?.message?.structured_response||data.structured_response;
    let result;
    try{result=object(structured)?structured:object(choice?.message?.content)?choice.message.content:parseJSONContent(choice?.message?.content);}
    catch(error){error.request_id=request_id;error.response_content_type=response_content_type;error.error_name='ProviderContentError';error.provider_code||='invalid_model_content';throw error;}
    return {data:result,model:clip(data.model||config.model,200),usage:object(data.usage)?data.usage:{},request_id,response_content_type};
  }
  async function chatJSON(config,system,payload,env={}){return chat(config,system,payload,env,5000);}
  function unbase64(value){try{const raw=atob(value);return Uint8Array.from(raw,char=>char.charCodeAt(0));}catch{fail('语音流含有无效音频数据，未保存文件。',502);}}
  async function speech(config,{text,actor},env={}){
    const endpoint=base('tts',config,env),voice=actor?.voice||{},voiceId=voice.voiceId||voice.voice_id;
    if(!voiceId)fail('当前人物没有绑定音色 ID。');
    const model=voice.model||config.model||'doubao-seed-tts-3.0';
    if(model!=='doubao-seed-tts-3.0')fail('当前语音适配器使用豆包语音 3.0；请保留该版本的固定音色。');
    if(typeof text!=='string'||!text.trim()||text.length>10000)fail('单段配音文本须为 1–10000 字符。');
    const requested=crypto.randomUUID(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
    const body={text,model_id:model,language_code:'zh',output_format:{format:'mp3',sample_rate:24000,bit_rate:160000},voice_settings:{speed:Math.min(2,Math.max(.5,Number(voice.speed)||1)),volume:Math.min(2,Math.max(.5,Number(voice.volume)||1)),pitch:Math.min(12,Math.max(-12,Math.round(Number(voice.pitch)||0)))},enable_subtitle:true};
    let request_id=requested;
    try{
      const response=await fetch(endpoint+'/api/v3/text-to-speech/'+encodeURIComponent(voiceId)+'/streaming',{method:'POST',redirect:'manual',signal:controller.signal,headers:{'X-Api-Key':normalizeCredential(config.api_key),'Content-Type':'application/json','X-Request-Id':requested},body:JSON.stringify(body)});
      rejectRedirect(response);
      request_id=requestId(response)||requested;
      if(!response.ok){const raw=new TextDecoder().decode(await readBounded(response,100000));let error;try{error=JSON.parse(raw);}catch{error={};}providerError(response,error,config);}
      if(!response.body)fail('语音服务未返回数据流。',502);
      const reader=response.body.getReader(),decoder=new TextDecoder(),parts=[],alignment=[];let buffer='',total=0,wireBytes=0,closed=false,usage={},duration=null;
      const event=line=>{
        line=line.trim();if(!line)return;if(line.startsWith('data:'))line=line.slice(5).trim();if(!line)return;
        let item;try{item=JSON.parse(line);}catch{fail('语音服务返回了无法解析的 JSONL 事件。',502);}
        if(item.event==='error'||item.error)fail('语音合成失败：'+redact(item.error?.message||item.message||item.error?.code||'服务返回错误',config),502,{provider_code:clip(item.error?.code||item.code,100),request_id:clip(item.error?.request_id||request_id,180)});
        if(item.event==='audio'){
          if(typeof item.audio!=='string')fail('语音事件缺少音频数据。',502);const bytes=unbase64(item.audio);total+=bytes.length;if(total>20*1024*1024)fail('单段语音超过 20 MB，任务停止。',502);parts.push(bytes);
        }
        if(item.event==='alignment'){
          const words=(Array.isArray(item.words)?item.words:[]).map(word=>({word:clip(word.word,100),startTime:Number(word.startTime),endTime:Number(word.endTime)})).filter(word=>Number.isFinite(word.startTime)&&Number.isFinite(word.endTime)&&word.startTime>=0&&word.endTime>=word.startTime);
          alignment.push({text:clip(item.text,10000),words});
          for(const word of words)duration=Math.max(duration||0,word.endTime);
        }
        if(object(item.usage))usage=item.usage;
        if(item.event==='final'){
          if(item.reason==='TTS_STREAM_FINAL_REASON_CLOSED')closed=true;
          if(Number.isFinite(Number(item.duration))&&Number(item.duration)>0)duration=Math.max(duration||0,Number(item.duration));
        }
      };
      try{while(true){const {done,value}=await reader.read();if(done)break;wireBytes+=value.length;if(wireBytes>30*1024*1024)fail('语音服务响应超过限制。',502);buffer+=decoder.decode(value,{stream:true});let index;while((index=buffer.indexOf('\n'))>=0){event(buffer.slice(0,index));buffer=buffer.slice(index+1);}if(buffer.length>8*1024*1024)fail('语音事件超过大小限制。',502);}buffer+=decoder.decode();if(buffer.trim())event(buffer);}
      finally{reader.releaseLock();}
      if(!closed||!total)fail('语音流未完整结束，未把残缺音频登记为成功。',502,{request_id});
      const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
      return {bytes,mime:'audio/mpeg',duration,duration_source:duration?'provider_alignment':null,alignment,model,voice_id:voiceId,usage,request_id,final:true};
    }catch(error){if(error.status)throw error;const reason=redact(`${error.name||'Error'}: ${error.message||''}${error.cause?.message?' / '+error.cause.message:''}`,config);fail(error.name==='AbortError'?'配音请求超时，未保存不完整音频。':`配音服务连接失败（${reason}）；未自动重复提交。`,502,{provider_code:error.name==='AbortError'?'request_timeout':'network_error',request_id,error_name:clip(error.name,80)});}
    finally{clearTimeout(timer);}
  }
  function reference(value,kind,max){
    if(typeof value!=='string'||value.length>max||!new RegExp('^data:'+kind+'/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=\\r\\n]+$').test(value))fail(`视频生成需要有效的 ${kind==='image'?'人物图片':'固定音色音频'}数据。`);
    return value;
  }
  async function submitVideo(config,input,env={}){
    const endpoint=base('video',config,env);if(!config.model)fail('请先自动获取并选择视频模型。');
    const prompt=clip(input.prompt,10000).trim();if(!prompt)fail('分镜提示词为空。');
    const hasAudio=Boolean(input.referenceAudioDataURI),role=input.role||(hasAudio?'reference_image':'first_frame');
    if(!['reference_image','first_frame'].includes(role))fail('视频参考图用途无效。');
    if(hasAudio&&role!=='reference_image')fail('固定音色参考音频必须搭配 reference_image，不能与首帧模式混用。');
    const content=[{type:'text',text:prompt},{type:'image_url',image_url:{url:reference(input.referenceDataURI,'image',40*1024*1024)},role}];
    if(hasAudio)content.push({type:'audio_url',audio_url:{url:reference(input.referenceAudioDataURI,'audio',20*1024*1024)},role:'reference_audio'});
    const is25=/seedance-2[.-]5/.test(config.model),maxSeconds=is25?30:15;
    const seconds=Math.max(4,Math.min(maxSeconds,Math.ceil(Number(input.seconds)||5)));
    const ratio=Number(input.width)===Number(input.height)?'1:1':Number(input.width)>Number(input.height)?'16:9':'9:16';
    const payload={model:config.model,content,ratio,resolution:input.resolution==='480p'?'480p':'720p',duration:seconds,generate_audio:hasAudio,watermark:false};
    if(is25&&role==='reference_image')payload.omni_reference_task_type='reference';
    const {data,request_id}=await requestJSON(config,endpoint+'/contents/generations/tasks','POST',payload,60000);
    if(typeof data.id!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(data.id))fail('视频服务未返回有效任务 ID，请在服务控制台确认提交状态。',502);
    return {id:data.id,task_id:data.id,model:config.model,status:'queued',duration:seconds,ratio,resolution:payload.resolution,uses_audio_reference:hasAudio,request_id};
  }
  async function pollVideo(config,id,env={}){
    const endpoint=base('video',config,env);if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(id))fail('视频任务 ID 无效。');
    const {data,request_id}=await requestJSON(config,endpoint+'/contents/generations/tasks/'+encodeURIComponent(id),'GET',undefined,25000);
    const allowed=['queued','running','succeeded','failed','cancelled','expired'];if(!allowed.includes(data.status))fail('视频服务返回未知任务状态。',502);
    let url=data.content?.video_url||null;
    if(data.status==='succeeded'){
      let parsed;try{parsed=new URL(url);}catch{fail('视频任务成功但未返回有效文件地址。',502);}
      if(parsed.protocol!=='https:'||parsed.username||parsed.password)fail('视频服务返回的下载地址不安全。',502);
    }
    return {id,status:data.status,url,content:{video_url:url},model:clip(data.model||config.model,200),duration:Number(data.duration)||null,fps:Number(data.framespersecond)||null,ratio:clip(data.ratio,20),resolution:clip(data.resolution,20),has_audio:Boolean(data.generate_audio),error:data.error?{code:clip(data.error.code,140),message:redact(data.error.message,config)}:null,usage:object(data.usage)?data.usage:{},request_id};
  }
  async function verify(section,config,env={},options={}){
    if(section==='llm'){
      const result=await chat(config,'验证文字生成接口。只返回 {"ok":true}。',{task:'连接测试'},env,200);
      return {ok:true,configured:true,level:'generation',network_tested:true,authenticated:true,permissions_verified:true,model:result.model,usage:result.usage,request_id:result.request_id,checked_at:now(),message:'文本模型已通过真实生成测试，选题与脚本接口可调用。'};
    }
    if(section==='tts'){
      const actor=options.actor||(CloudSeed.actors||[]).find(actor=>actor.id==='xiaodu');
      const result=await speech(config,{text:'小都说财税，语音连接测试。',actor},env);
      return {ok:true,configured:true,level:'generation',network_tested:true,authenticated:true,permissions_verified:true,model:result.model,voice_id:result.voice_id,audio_bytes:result.bytes.length,duration:result.duration,usage:result.usage,request_id:result.request_id,checked_at:now(),message:'固定音色已通过真实配音测试，收到完整音频。'};
    }
    if(section==='video'){
      const listing=await discover('video',config,env);const selected=listing.models.find(model=>model.id===config.model);
      return {ok:Boolean(selected),configured:Boolean(config.model),level:'catalogue',network_tested:true,authenticated:true,permissions_verified:false,model:config.model,request_id:listing.request_id,checked_at:now(),message:selected?'视频目录鉴权成功，已找到所选模型。生成权限将在实际分镜任务中验证。':'视频目录连接成功，但未找到当前模型，请重新获取并选择模型。'};
    }
    fail('该服务不支持模型连接测试。');
  }
  return {catalogue,detect,discover,verify,chatJSON,speech,submitVideo,pollVideo,parseJSONContent,credentialDiagnostics,normalizeCredential};
})();
