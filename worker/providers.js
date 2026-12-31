import { CloudSeed } from './seed.js';
import { CloudReasoning } from './reasoning.js';
import { BRAND_PRONUNCIATION } from './brand-profile.js';

/* Official adapter contracts checked 2026-12-11:
 * https://docs.volcengine.com/docs/ark/models-api?lang=en
 * https://docs.volcengine.com/docs/ark/deep-thinking?lang=zh
 * https://docs.volcengine.com/docs/doubao-voice/seed-tts-3-0-http-streaming?lang=zh
 * https://docs.volcengine.com/docs/doubao-voice/unidirectional-streaming-text-to-speech-http?lang=zh
 * https://docs.volcengine.com/docs/doubao-voice/http-chunked-sse-unidirectional-streaming-v3?lang=en
 * https://docs.volcengine.com/docs/ark/create-video-generation-task-api?lang=zh
 * https://docs.volcengine.com/docs/ark/get-video-generation-task-api?lang=zh
 * https://help.aliyun.com/zh/model-studio/happywan-video-generation-api-reference
 * https://help.aliyun.com/zh/model-studio/happywan-video-generation-prompt-guide
 * A catalogue response proves authenticated catalogue access, not paid generation
 * entitlement. Never probe an API key against unrelated providers.
 */
export const CloudProviders = (() => {
  const definitions = [
    {id:'ark',name:'火山方舟',vendor:'火山引擎',hosts:['ark.cn-beijing.volces.com','ark.cn-shanghai.volces.com'],base_url:'https://ark.cn-beijing.volces.com/api/v3',sections:['llm','video'],discovery:'remote'},
    {id:'doubao',name:'豆包语音',vendor:'火山引擎',hosts:['voice.cn-beijing.volces.com','openspeech.bytedance.com'],base_url:'https://voice.cn-beijing.volces.com',sections:['tts'],discovery:'documented'},
    {id:'happywan',name:'HappyWan · 阿里云百炼',vendor:'阿里巴巴',hosts:[],base_url:'',sections:['happywan'],discovery:'documented'},
  ];
  const happywanRegions=['cn-beijing','ap-southeast-1','ap-northeast-1','eu-central-1','us-east-1','cn-hongkong'];
  const happywanModels=[{id:'happywan',name:'HappyWan 标准版'},{id:'happywan-prime',name:'HappyWan 优速版'},{id:'happywan-prime-us',name:'HappyWan 优速版 US'}];
  const ttsModels=[{id:'doubao-seed-tts-3.0',name:'豆包语音合成 3.0'},{id:'doubao-seed-tts-2.0',name:'豆包语音合成 2.0'}];
  const tts2Voice={id:'zh_female_vv_uranus_bigtts',name:'Vivi 2.0',model:'doubao-seed-tts-2.0',source:'official_protocol',generation_verified:false};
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
  function happywanHost(host){
    const match=/^([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)\.([a-z0-9-]+)\.maas\.aliyuncs\.com$/.exec(String(host).toLowerCase());
    return Boolean(match&&happywanRegions.includes(match[2]));
  }
  function normalizeHappyWanBase(value){
    let url;try{url=new URL(String(value||''));}catch{fail('请填写 HappyWan 所属业务空间的 HTTPS 服务地址。');}
    if(url.protocol!=='https:'||url.username||url.password||url.search||url.hash||url.port&&url.port!=='443'||!happywanHost(url.hostname))fail('HappyWan 需使用对应地域的业务空间专属地址：https://业务空间ID.cn-beijing.maas.aliyuncs.com，不支持通用 DashScope 地址。');
    const path=url.pathname.replace(/\/+$/,'');
    if(!['','/api/v1','/api/v1/services/aigc/video-generation/video-synthesis'].includes(path))fail('HappyWan 地址请填写业务空间根域名，或官方视频生成接口地址。');
    return url.origin;
  }
  function isHappyWanUrl(value){try{normalizeHappyWanBase(value);return true;}catch{return false;}}
  function isHappyWanMediaUrl(value){
    let url;try{url=new URL(String(value));}catch{return false;}
    // This single acceleration bucket was returned by a completed HappyWan
    // production task on 2026-12-11. Do not trust arbitrary OSS buckets.
    // https://help.aliyun.com/zh/oss/user-guide/transfer-acceleration
    const knownResult=/^dashscope-result(?:-[a-z0-9-]+)?\.oss-[a-z0-9-]+\.aliyuncs\.com$/i.test(url.hostname)||url.hostname.toLowerCase()==='dashscope-a717.oss-accelerate.aliyuncs.com';
    return url.protocol==='https:'&&!url.username&&!url.password&&!url.hash&&(!url.port||url.port==='443')&&knownResult;
  }
  function detect(raw){
    let url;try{url=new URL(String(raw));}catch{return {id:'unknown',name:'待识别服务',vendor:'',base_url:String(raw||''),sections:[],discovery:'unsupported'};}
    const match=definitions.find(provider=>provider.hosts.includes(url.hostname.toLowerCase())||provider.id==='happywan'&&happywanHost(url.hostname));
    return match?{id:match.id,name:match.name,vendor:match.vendor,base_url:url.origin+url.pathname.replace(/\/$/,''),sections:[...match.sections],discovery:match.discovery}:{id:'openai-compatible',name:'自定义兼容接口',vendor:url.hostname,base_url:url.origin+url.pathname.replace(/\/$/,''),sections:['llm'],discovery:'remote'};
  }
  function base(section,config,env={},requireCredential=true){
    if(section==='happywan'){
      const endpoint=normalizeHappyWanBase(config.base_url);
      if(!normalizeCredential(config.api_key))fail('尚未保存 HappyWan 的 API Key。');
      return endpoint;
    }
    let url;try{url=new URL(String(config.base_url||''));}catch{fail('模型服务地址无效，请在服务设置中检查。');}
    if(url.protocol!=='https:'||url.username||url.password||url.hash||url.search||(url.port&&url.port!=='443'))fail('模型服务地址必须是无凭据、无查询参数的 HTTPS 地址。');
    const host=url.hostname.toLowerCase();
    const extras=String(env.XIAODU_ALLOWED_LLM_HOSTS||'').split(',').map(x=>x.trim().toLowerCase()).filter(Boolean);
    const allowed=section==='tts'?definitions[1].hosts:section==='video'?definitions[0].hosts:[...definitions[0].hosts,...extras];
    if(!allowed.includes(host))fail('服务地址不在此适配器的允许列表内；请核对服务商和接入地址。');
    if(requireCredential&&!normalizeCredential(config.api_key))fail('尚未保存该服务的 API Key。');
    let path=url.pathname.replace(/\/+$/,'');
    if(section!=='tts')path=path.replace(/\/(?:chat\/completions|models|contents\/generations\/tasks)$/,'');
    if(section==='tts'&&path)fail('豆包语音服务地址应为 https://voice.cn-beijing.volces.com 或 https://openspeech.bytedance.com，不含接口路径。');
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
  // The worker renews its text-job lease for each call. Keep this ceiling below
  // that lease even if the upstream sends a never-ending sequence of deltas.
  const CHAT_TOTAL_MS=420000,CHAT_FIRST_TEXT_MS=150000,CHAT_IDLE_MS=75000,CHAT_TRAILER_MS=2000;
  async function requestJSON(config,url,method='GET',payload,timeout=90000,extraHeaders={}){
    const limit=url.endsWith('/chat/completions')?CHAT_TOTAL_MS:95000;
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),Math.min(timeout,limit));
    let response;
    try{
      response=await fetch(url,{method,redirect:'manual',signal:controller.signal,headers:{...extraHeaders,'Authorization':'Bearer '+normalizeCredential(config.api_key),'Content-Type':'application/json'},...(payload===undefined?{}:{body:JSON.stringify(payload)})});
      rejectRedirect(response);
      const bytes=await readBounded(response),raw=new TextDecoder().decode(bytes);let data;
      try{data=raw?JSON.parse(raw):{};}catch{if(!response.ok)providerError(response,{},config);fail(`模型服务返回非 JSON 响应（HTTP ${response.status}；${clip(response.headers.get('content-type')||'未标注内容类型',100)}），请检查接入地址。`,502,{provider_status:response.status,provider_code:'invalid_json_response',request_id:requestId(response),response_content_type:clip(response.headers.get('content-type'),120),error_name:'ProviderResponseError'});}
      if(!response.ok)providerError(response,data,config);
      if(data?.error)providerError(response,data,config);
      return {data,request_id:requestId(response,data),response_content_type:clip(response.headers.get('content-type'),120)};
    }catch(error){
      if(error.status)throw error;
      const reason=redact(`${error.name||'Error'}: ${error.message||''}${error.cause?.message?' / '+error.cause.message:''}`,config);
      const timedOut=controller.signal.aborted||error.name==='AbortError';
      fail(timedOut?'模型请求超时，未自动重复提交。请查看任务记录后再重试。':`模型服务连接失败（${reason}）。`,502,{
        provider_code:timedOut?'request_timeout':'network_error',error_name:clip(error.name,80),
        ...(timedOut&&url.endsWith('/chat/completions')?{timeout_phase:'total'}:{}),
        ...(response?{request_id:requestId(response),response_content_type:clip(response.headers.get('content-type'),120)}:{})
      });
    }
    finally{clearTimeout(timer);}
  }
  function visibleContent(value){
    if(typeof value==='string')return value;
    if(!Array.isArray(value))return '';
    return value.map(part=>typeof part==='string'?part:part&&[undefined,'text','output_text'].includes(part.type)&&typeof part.text==='string'?part.text:'').join('');
  }
  function messageContent(message,structured){
    const value=[message?.parsed,message?.structured_response,structured].find(object)??message?.content;
    return object(value)?JSON.stringify(value):visibleContent(value);
  }
  async function requestChatStream(config,url,payload,onContent){
    const deep=payload.thinking?.type==='enabled',high=payload.reasoning_effort==='high';
    let visible=false;
    const controller=new AbortController();
    let reader,deadline,timeoutPhase='',streamRequestId='',response_content_type='',content='',model='',usage={},finishReason=null;
    const abort=phase=>{
      if(controller.signal.aborted)return;
      timeoutPhase=phase;
      controller.abort();
      if(reader)reader.cancel().catch(()=>{});
    };
    const watch=(phase,ms)=>{clearTimeout(deadline);deadline=setTimeout(()=>abort(phase),ms);};
    const timer=setTimeout(()=>abort('total'),high?CloudReasoning.totalMs:CHAT_TOTAL_MS);
    watch('first_text',high?300000:deep?210000:CHAT_FIRST_TEXT_MS);
    const result=()=>({data:{model:model||config.model,usage,choices:[{message:{content},finish_reason:finishReason}]},request_id:streamRequestId,response_content_type});
    try{
      const response=await fetch(url,{method:'POST',redirect:'manual',signal:controller.signal,headers:{'Authorization':'Bearer '+normalizeCredential(config.api_key),'Content-Type':'application/json','Accept':'text/event-stream'},body:JSON.stringify(payload)});
      rejectRedirect(response);
      response_content_type=clip(response.headers.get('content-type'),120);
      streamRequestId=requestId(response);
      if(!response.ok||!response_content_type.toLowerCase().includes('text/event-stream')){
        // Some compatible services return a complete JSON response to the same
        // request. Accept that response; never issue a second paid request.
        const raw=new TextDecoder().decode(await readBounded(response));let data;
        try{data=raw?JSON.parse(raw):{};}catch{if(!response.ok)providerError(response,{},config);fail('模型没有返回可读取的文案流，请检查服务响应。',502,{provider_code:'invalid_stream_response',request_id:requestId(response),response_content_type});}
        if(!response.ok||data?.error)providerError(response,data,config);
        streamRequestId=requestId(response,data)||clip(data?.id,180);
        content=messageContent(data?.choices?.[0]?.message,data?.structured_response);
        if(content)await onContent(content,content);
        return {data,request_id:streamRequestId,response_content_type};
      }
      if(!response.body)fail('模型文案流为空，未保存文案。',502,{provider_code:'empty_stream',request_id:requestId(response),response_content_type});
      reader=response.body.getReader();const decoder=new TextDecoder();
      let buffer='',eventLines=[],eventType='',finished=false,total=0;
      const dispatch=async()=>{
        const dataText=eventLines.join('\n'),type=eventType;eventLines=[];eventType='';if(!dataText||finished)return;
        if(dataText.trim()==='[DONE]'){finished=true;return;}
        let data;try{data=JSON.parse(dataText);}catch{fail('模型文案流中有无法读取的片段，已保留草稿，未自动重发。',502,{provider_code:'invalid_stream_event',request_id:streamRequestId,response_content_type});}
        if(!object(data))fail('模型文案流的格式不完整，未保存为正式文案。',502,{provider_code:'invalid_stream_event',request_id:streamRequestId,response_content_type});
        streamRequestId=requestId(response,data)||streamRequestId||clip(data.id,180);
        if(type==='error'||data.error){const error=object(data.error)?data.error:data,detail=redact(error.message||error.msg||data.error||'',config);fail('模型输出中断'+(detail?'：'+detail:'，未自动重发本次请求。'),502,{provider_code:clip(error.code||error.type||'stream_error',140),provider_status:response.status,request_id:streamRequestId,response_content_type,error_name:'ProviderStreamError'});}
        if(typeof data.model==='string')model=clip(data.model,200);
        // The optional final usage event contains cumulative totals.
        if(object(data.usage))usage=data.usage;
        const choice=Array.isArray(data.choices)?data.choices.find(item=>item?.index===0)||data.choices.find(item=>item?.index===undefined):null;
        if(!choice||finishReason)return;
        // Only genuine reasoning tokens extend the pre-text wait. Heartbeats
        // never keep a silent provider alive. The total deadline is fixed.
        if(deep&&!visible&&typeof choice.delta?.reasoning_content==='string'&&choice.delta.reasoning_content.trim())
          watch('first_text',high?300000:210000);
        let delta=visibleContent(choice.delta?.content);
        // Some gateways repeat the whole response in the last message.
        if(!delta&&choice.message){
          const snapshot=messageContent(choice.message,data.structured_response);
          if(snapshot.startsWith(content))delta=snapshot.slice(content.length);
        }
        // reasoning_content, tool calls, and all other delta fields are private
        // provider output and never become a preview or final script content.
        if(delta){
          content+=delta;
          if(content.length>160000)fail('模型文案流超过允许长度，未保存文案。',502,{provider_code:'response_size_limit',request_id:streamRequestId,response_content_type});
          if(delta.trim()){visible=true;watch('idle',deep?105000:CHAT_IDLE_MS);}
          await onContent(delta,content);
        }
        if(choice.finish_reason){
          finishReason=clip(choice.finish_reason,80);
          // A terminal reason is authoritative. Wait briefly for optional
          // cumulative usage, not for a gateway to close its connection.
          watch('trailer',CHAT_TRAILER_MS);
        }
      };
      const line=async value=>{if(value===''){await dispatch();return;}if(value.startsWith(':'))return;const colon=value.indexOf(':'),field=colon<0?value:value.slice(0,colon),body=colon<0?'':value.slice(colon+1).replace(/^ /,'');if(field==='data')eventLines.push(body);else if(field==='event')eventType=body;};
      const consume=async(final=false)=>{
        while(buffer.length&&!finished){let index=-1;for(let i=0;i<buffer.length;i++)if(buffer[i]==='\n'||buffer[i]==='\r'){index=i;break;}if(index<0)break;if(buffer[index]==='\r'&&index===buffer.length-1&&!final)break;const size=buffer[index]==='\r'&&buffer[index+1]==='\n'?2:1,value=buffer.slice(0,index);buffer=buffer.slice(index+size);await line(value);}
        if(final&&!finished){if(buffer){const value=buffer;buffer='';await line(value);}await dispatch();}
      };
      while(!finished){
        let next;
        try{next=await reader.read();}
        catch(error){
          // A dropped connection after the final choice can only cost usage.
          // Explicit provider errors still fail in dispatch() above.
          if(finishReason&&!error.status)return result();
          throw error;
        }
        if(timeoutPhase)throw new DOMException('Timed out','AbortError');
        if(next.done){buffer+=decoder.decode();await consume(true);break;}
        total+=next.value.byteLength;
        if(total>(deep?12000000:2000000))fail('模型文案流超过允许大小，已停止读取。',502,{provider_code:'response_size_limit',request_id:streamRequestId,response_content_type});
        buffer+=decoder.decode(next.value,{stream:true});
        await consume();
      }
      if(!finished&&!finishReason)fail('模型文案流提前结束，已保留可见草稿，未自动重发。',502,{provider_code:'incomplete_stream',request_id:streamRequestId,response_content_type,error_name:'ProviderStreamError'});
      return result();
    }catch(error){
      const details={received_chars:content.length,finish_reason:finishReason};
      if(error.status){
        Object.assign(error,details);
        error.request_id||=streamRequestId;
        error.response_content_type||=response_content_type;
        throw error;
      }
      if(timeoutPhase&&finishReason)return result();
      const timeout=timeoutPhase||error.name==='AbortError';
      const reason=redact(`${error.name||'Error'}: ${error.message||''}`,config);
      const note=timeoutPhase==='first_text'?'模型等待首段正文超时':timeoutPhase==='idle'?'模型正文长时间没有更新':timeoutPhase==='total'?'模型达到本次生成时限':'模型请求超时';
      fail(timeout?note+'，已停止读取，未自动重复提交。':`模型文案流连接中断（${reason}），未自动重发。`,502,{
        ...details,request_id:streamRequestId,response_content_type,error_name:clip(error.name,80),
        provider_code:timeout?'request_timeout':'stream_network_error',...(timeoutPhase?{timeout_phase:timeoutPhase}:{})
      });
    }finally{
      clearTimeout(timer);clearTimeout(deadline);controller.abort();
      if(reader){try{await reader.cancel();}catch{}reader.releaseLock();}
    }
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
    if(!['llm','tts','video','happywan'].includes(section))fail('该服务没有模型目录。');
    const endpoint=base(section,config,env),provider=detect(endpoint);
    if(section==='happywan'){
      const models=happywanModels.map(model=>({...model,label:model.name,vendor:'阿里巴巴',domain:'VideoGeneration',task_type:['TextToVideo','ImageToVideo','MultimodalToVideo'],modalities:{input_modalities:['text','image','audio','video'],output_modalities:['video','audio']},source:'official_protocol',generation_verified:false}));
      const selected=models.find(model=>model.id===config.model);
      return {provider,models,recommended_model:selected?.id||'happywan-prime',selected_model:selected?.id||'',source:'official_protocol',authenticated:false,permissions_verified:false,network_tested:false,checked_at:now(),message:'已载入 HappyWan 官方支持型号；这不是账号模型枚举或鉴权验证。实际生成成功并保存后才标记生成权限已验证。'};
    }
    if(section==='tts'){
      const voices=(CloudSeed.actors||[]).filter(a=>a.voice?.voiceId).map(a=>({id:a.voice.voiceId,name:a.voice.label||a.name,model:a.voice.model||'doubao-seed-tts-3.0',actor_id:a.id,actor_name:a.name,locked:Boolean(a.voice.locked),source:'workspace_roster',generation_verified:false}));
      const models=ttsModels.map(model=>({...model,label:model.name,domain:'Audio',task_type:['TextToSpeech'],modalities:{input_modalities:['text'],output_modalities:['audio']},source:'official_protocol',generation_verified:false})),selected=models.find(model=>model.id===config.model),official_voices=[{...tts2Voice}];
      return {provider,models,voices:[...voices,...official_voices.filter(voice=>!voices.some(bound=>bound.id===voice.id))],official_voices,recommended_model:selected?.id||'doubao-seed-tts-3.0',selected_model:selected?.id||'',source:'official_protocol',authenticated:false,permissions_verified:false,network_tested:false,checked_at:now(),message:'已载入豆包语音 3.0 / 2.0 官方支持型号、Vivi 2.0 及工作区绑定音色；这是协议目录，不是账号音色枚举或鉴权验证。各角色按其固定模型调用，实际配音成功后才验证对应音色权限。'};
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
    if(Array.isArray(raw))raw=visibleContent(raw);
    if(typeof raw!=='string'||!raw.trim())fail('模型没有返回有效文本，未写入项目。',502,{provider_code:'empty_model_content'});
    const clean=raw.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'');
    try{
      const value=JSON.parse(clean);
      if(!object(value))fail('模型返回 JSON 数组或标量，当前任务要求 JSON 对象。',502,{provider_code:'invalid_json_shape'});
      return value;
    }catch(error){if(error.status)throw error;}

    // Recover only complete objects with harmless formatting errors. Never
    // synthesize a closing quote/brace or promote a child of a truncated array.
    const start=clean.indexOf('{'),end=clean.lastIndexOf('}');
    if(start>=0&&end>start&&!/[{}\[\]]/.test(clean.slice(0,start)+clean.slice(end+1))){
      let text='',quoted=false,escaped=false,previous='';
      for(let i=start;i<=end;i++){
        let ch=clean[i];
        if(quoted){
          if(escaped)escaped=false;
          else if(ch==='\\')escaped=true;
          else if(ch==='"')quoted=false;
          else if(ch==='\n')ch='\\n';
          else if(ch==='\r')ch='\\r';
          else if(ch==='\t')ch='\\t';
        }else if(ch==='"')quoted=true;
        else if(ch===','&&/["}\]0-9el]/.test(previous)){
          let next=i+1;
          while(next<end&&/\s/.test(clean[next]))next++;
          if(clean[next]==='}'||clean[next]===']')continue;
        }
        if(!quoted&&!/\s/.test(ch))previous=ch;
        text+=ch;
      }
      try{const value=JSON.parse(text);if(object(value))return value;}catch{}
    }
    fail('模型输出不是完整的 JSON 对象，未保存为正式稿。',502,{provider_code:'invalid_model_content'});
  }
  async function chat(config,system,payload,env={},maxTokens=5000,{onContent,profile,media}={}){
    const endpoint=base('llm',config,env);if(!config.model)fail('请先自动获取并选择文本模型。');
    const body={model:config.model,messages:[{role:'system',content:String(system)+'\n仅返回一个合法 JSON 对象。不要 Markdown，字符串内换行用 \\n，台词内引用用中文引号，最后一项后不加逗号。'},{role:'user',content:typeof payload==='string'?payload:JSON.stringify(payload)}],stream:false,response_format:{type:'json_object'},max_tokens:maxTokens};
    if(media){
      // Only vetted inline content from the reference reader. Ordinary chat
      // payloads, including a user's own "media" property, remain plain text.
      if(detect(endpoint).id!=='ark')fail('原片识别需要支持多模态的火山方舟模型。');
      const user=body.messages[1],parts=[{type:'text',text:user.content}];
      if(media.kind==='audio'&&typeof media.audio==='string'&&/^[A-Za-z0-9+/]+=*$/u.test(media.audio)){
        parts.push({type:'input_audio',input_audio:{format:'wav',data:media.audio}});
      }else if(media.kind==='frames'&&Array.isArray(media.frames)&&media.frames.length&&media.frames.length<=16){
        for(const url of media.frames){
          if(typeof url!=='string'||!/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/u.test(url))fail('只接受本机提取的 JPEG 画面。');
          parts.push({type:'image_url',image_url:{url}});
        }
      }else fail('请提供音轨或画面。');
      user.content=parts;
    }
    const metadata=detect(endpoint).id==='ark'?CloudReasoning.apply(body,config,profile):{};
    // Stream deep calls even without a preview: the service can send headers
    // and reasoning activity early. A normal JSON reply is also accepted.
    const streaming=typeof onContent==='function'||body.thinking?.type==='enabled';
    if(streaming){body.stream=true;body.stream_options={include_usage:true};}
    const started=Date.now();
    let receipt,finishReason=null,content='';
    try{
      const url=endpoint+'/chat/completions';
      receipt=streaming?await requestChatStream(config,url,body,onContent||(()=>{})):await requestJSON(config,url,'POST',body,maxTokens===200?90000:CHAT_TOTAL_MS);
      receipt.request_id||=clip(receipt.data?.id,180);
      const {data,request_id,response_content_type}=receipt;
      const choice=data?.choices?.[0];
      finishReason=clip(choice?.finish_reason,80)||null;
      content=messageContent(choice?.message,data?.structured_response);
      if(['length','max_tokens'].includes(finishReason))fail('模型达到输出上限，结果未完整生成，未保存为正式稿。',502,{provider_code:'output_length_limit'});
      if(finishReason==='content_filter'||choice?.message?.refusal)fail('模型未能完成这次内容生成，未保存为正式稿。',502,{provider_code:'content_filter'});
      const result=parseJSONContent(content);
      return {...metadata,data:result,model:clip(data.model||config.model,200),usage:object(data.usage)?data.usage:{},request_id,response_content_type};
    }catch(error){
      // Record counts and transport metadata only. The job's onContent callback
      // already has the visible draft; never attach user text to diagnostics.
      error.elapsed_ms=Math.max(0,Date.now()-started);
      error.received_chars??=content.length;
      error.finish_reason??=finishReason;
      error.request_id||=receipt?.request_id||'';
      error.response_content_type||=receipt?.response_content_type||'';
      if(receipt){error.error_name||='ProviderContentError';error.provider_code||='invalid_model_content';}
      throw error;
    }
  }
  async function chatJSON(config,system,payload,env={},options={}){return chat(config,system,payload,env,payload?.drama_production?.multipart===true?12000:5000,options);}
  function unbase64(value){try{const raw=atob(value);return Uint8Array.from(raw,char=>char.charCodeAt(0));}catch{fail('语音流含有无效音频数据，未保存文件。',502);}}
  function speechProfile(config,actor,env={},options={}){
    // Cache identity and the HTTP request share one public, validated profile.
    // Matching existing audio does not require a currently configured API key.
    // Validate the saved host before selecting a model-specific official host.
    // This must never turn an unrelated configured URL into a credential probe.
    base('tts',config,env,false);
    const voice=actor?.voice||{},voiceId=voice.voiceId||voice.voice_id;
    if(!voiceId)fail('当前人物没有绑定音色 ID。');
    const model=voice.model||config.model||'doubao-seed-tts-3.0';
    if(!ttsModels.some(item=>item.id===model))fail('当前语音适配器支持豆包语音 3.0 和 2.0；请为角色选择与音色匹配的模型。');
    if(typeof voiceId!=='string'||voiceId.length>200||/[\s\u0000-\u001f]/.test(voiceId))fail('当前人物的音色 ID 格式无效；未发送配音请求。');
    const v2=model==='doubao-seed-tts-2.0',endpoint=v2?'https://openspeech.bytedance.com':'https://voice.cn-beijing.volces.com';
    if(/^multi_female_(?:vv|vivi)_v3_uranus_bigtts$/i.test(voiceId))fail('官方未列出 Vivi 3.0 音色；Vivi 2.0 请使用 zh_female_vv_uranus_bigtts 并选择豆包语音 2.0。');
    if(v2&&/_v3_uranus_bigtts$/i.test(voiceId)||!v2&&/^zh_(?:female|male)_.+_uranus_bigtts$/i.test(voiceId))fail('当前音色 ID 与角色的语音模型版本不匹配；2.0 与 3.0 音色不能混用，未发送配音请求。');
    if(/_(?:moon|mars|jupiter)_bigtts$/i.test(voiceId))fail('当前音色属于旧版或实时语音接口，请选择与 TTS 2.0 / 3.0 对应的音色；未发送配音请求。');
    const setting=(name,label,fallback,min,max,integer=false)=>{
      const value=voice[name]===undefined?fallback:voice[name];
      if(typeof value!=='number'||!Number.isFinite(value)||value<min||value>max||integer&&!Number.isInteger(value))
        fail(`当前人物的${label}须为 ${min}–${max}${integer?' 的整数':' 的数值'}，请在演员设置中调整；未发送配音请求。`);
      return value;
    };
    const silence=options.silence_duration;
    if(silence!==undefined&&(typeof silence!=='number'||!Number.isFinite(silence)||silence<0||silence>30000))fail('句末停顿须为 0–30000 毫秒的数值；未发送配音请求。');
    if(v2&&silence!==undefined&&!Number.isInteger(silence))fail('豆包语音 2.0 的句末停顿须为 0–30000 毫秒的整数；未发送配音请求。');
    const profile={version:1,adapter:'doubao-tts-v3-streaming',service_url:endpoint,voice_id:voiceId,model,language_code:'zh',output_format:{format:'mp3',sample_rate:24000,bit_rate:160000},voice_settings:{speed:setting('speed','语速',1,.5,2),volume:setting('volume','音量',1,.5,2),pitch:setting('pitch','音调',0,-12,12,true)},enable_subtitle:true};
    // Provider-supported trailing silence keeps the accepted voice unchanged.
    // Omit the default so existing unpadded recordings retain their exact fingerprint.
    if(silence>0)profile.silence_duration=silence;
    if(v2){
      // Preserve the UI's requested multipliers and record the exact rounded
      // wire values as well. The 3.0 profile above remains byte-for-byte stable.
      profile.adapter='doubao-tts-v2-unidirectional';profile.resource_id='seed-tts-2.0';profile.language_code='zh-cn';
      profile.audio_params={...profile.output_format,speech_rate:Math.round((profile.voice_settings.speed-1)*100),loudness_rate:Math.round((profile.voice_settings.volume-1)*100),enable_subtitle:profile.enable_subtitle};
      profile.additions={explicit_language:'zh-cn',post_process:{pitch:profile.voice_settings.pitch},...(silence>0?{silence_duration:silence}:{})};
      // TTS 2.0 system voices accept a separate style instruction. Limit it
      // to the supported catalogue entries, never a cloned or custom speaker.
      if([tts2Voice.id,'zh_male_yuanboxiaoshu_uranus_bigtts','zh_male_gaolengchenwen_uranus_bigtts'].includes(voiceId)&&typeof options.tone==='string'&&options.tone.trim()){
        profile.additions.context_texts=[options.tone.trim().slice(0,100)];
      }
      // Official TTS 2.0 additions.pronunciation_dict: exact brand words only.
      // This profile participates in the audio cache hash; captions keep their
      // original spelling, and unrelated occurrences of 都 are never replaced.
      if(actor?.id==='xiaodu'){
        profile.pronunciation_version=BRAND_PRONUNCIATION.version;
        profile.additions.pronunciation_dict={tone:[...BRAND_PRONUNCIATION.tone]};
      }
    }
    return profile;
  }
  async function readTTS2(response,config,profile,request_id){
    const limit=20*1024*1024,wireLimit=30*1024*1024,lineLimit=8*1024*1024;
    if(Number(response.headers.get('content-length'))>wireLimit)fail('语音服务响应超过限制。',502,{request_id});
    const reader=response.body.getReader(),decoder=new TextDecoder('utf-8',{fatal:true}),parts=[],alignment=[];
    let buffer='',total=0,wireBytes=0,closed=false,ended=false,frames=0,wordCount=0,usage={},duration=null;
    const invalid=message=>fail(message,502,{provider_code:'invalid_tts_stream',request_id,error_name:'ProviderResponseError'});
    const event=line=>{
      if(line.length>lineLimit)invalid('语音事件超过大小限制。');
      line=line.trim();if(!line)return;
      if(++frames>20000)invalid('语音服务返回过多事件，未保存文件。');
      if(closed)invalid('语音成功终帧后出现额外数据，未保存文件。');
      let item;try{item=JSON.parse(line);}catch{invalid('语音服务返回了无法解析的 JSONL 事件。');}
      if(!object(item)||typeof item.code!=='number'||!Number.isInteger(item.code))invalid('豆包语音 2.0 事件缺少有效状态码。');
      if(item.code!==0&&item.code!==20000000)fail('语音合成失败：'+redact(item.message||item.error?.message||'服务返回错误',config),502,{provider_code:clip(item.code,100),request_id:clip(redact(item.request_id||request_id,config),180),error_name:'ProviderResponseError'});
      if(item.error)fail('语音合成失败：'+redact(item.error?.message||item.message||'服务返回错误',config),502,{provider_code:clip(redact(item.error?.code||'tts_stream_error',config),100),request_id,error_name:'ProviderResponseError'});
      if(object(item.usage))usage=item.usage;
      // Official HTTP Chunked docs and tts_http_demo.py use 0 for pieces and
      // 20000000 for completion. EOF or an audio piece alone is not success.
      if(item.code===20000000){
        if(item.data!=null&&item.data!=='')invalid('语音终帧包含未预期的音频数据。');
        closed=true;return;
      }
      if(item.data!=null){
        if(typeof item.data!=='string')invalid('语音事件缺少有效音频数据。');
        if(item.data){const bytes=unbase64(item.data);total+=bytes.length;if(total>limit)fail('单段语音超过 20 MB，任务停止。',502,{request_id});parts.push(bytes);}
      }
      if(item.sentence!=null){
        if(!object(item.sentence))invalid('语音字幕事件格式无效。');
        const words=(Array.isArray(item.sentence.words)?item.sentence.words:[]).map(word=>({word:clip(word?.word,100),startTime:Number(word?.startTime),endTime:Number(word?.endTime)})).filter(word=>Number.isFinite(word.startTime)&&Number.isFinite(word.endTime)&&word.startTime>=0&&word.endTime>=word.startTime);
        wordCount+=words.length;if(wordCount>20000)invalid('语音字幕事件超过大小限制。');
        alignment.push({text:clip(item.sentence.text,10000),words});for(const word of words)duration=Math.max(duration||0,word.endTime);
      }
    };
    try{
      while(true){const {done,value}=await reader.read();if(done){ended=true;break;}wireBytes+=value.byteLength;if(wireBytes>wireLimit)fail('语音服务响应超过限制。',502,{request_id});buffer+=decoder.decode(value,{stream:true});let index;while((index=buffer.indexOf('\n'))>=0){event(buffer.slice(0,index));buffer=buffer.slice(index+1);}if(buffer.length>lineLimit)invalid('语音事件超过大小限制。');}
      buffer+=decoder.decode();if(buffer.trim())event(buffer);
    }finally{if(!ended)await reader.cancel().catch(()=>{});reader.releaseLock();}
    if(!closed||!total)fail('语音流未完整结束，未把残缺音频登记为成功。',502,{provider_code:'incomplete_tts_stream',request_id});
    const bytes=new Uint8Array(total);let offset=0;for(const part of parts){bytes.set(part,offset);offset+=part.length;}
    return {bytes,mime:'audio/mpeg',duration,duration_source:duration?'provider_alignment':null,alignment,model:profile.model,voice_id:profile.voice_id,usage,request_id,final:true};
  }
  async function speech(config,{text,actor,silence_duration,tone},env={}){
    const profile=speechProfile(config,actor,env,{silence_duration,tone}),{voice_id:voiceId,model,language_code,output_format,voice_settings,enable_subtitle}=profile;
    base('tts',config,env);const endpoint=profile.service_url,v2=profile.adapter==='doubao-tts-v2-unidirectional';
    if(typeof text!=='string'||!text.trim()||text.length>10000)fail('单段配音文本须为 1–10000 字符。');
    const requested=crypto.randomUUID(),controller=new AbortController(),timer=setTimeout(()=>controller.abort(),90000);
    const body=v2?{req_params:{text,speaker:voiceId,audio_params:profile.audio_params,additions:JSON.stringify(profile.additions)}}:{text,model_id:model,language_code,output_format,voice_settings,enable_subtitle};
    if(!v2&&profile.silence_duration)body.silence_duration=profile.silence_duration;
    let request_id=requested;
    try{
      const path=v2?'/api/v3/tts/unidirectional':'/api/v3/text-to-speech/'+encodeURIComponent(voiceId)+'/streaming',headers={'X-Api-Key':normalizeCredential(config.api_key),'Content-Type':'application/json',...(v2?{'X-Api-Resource-Id':profile.resource_id,'X-Api-Request-Id':requested}:{'X-Request-Id':requested})};
      const response=await fetch(endpoint+path,{method:'POST',redirect:'manual',signal:controller.signal,headers,body:JSON.stringify(body)});
      rejectRedirect(response);
      request_id=requestId(response)||requested;
      if(!response.ok){const raw=new TextDecoder().decode(await readBounded(response,100000));let error;try{error=JSON.parse(raw);}catch{error={};}providerError(response,error,config);}
      if(!response.body)fail('语音服务未返回数据流。',502);
      if(v2)return await readTTS2(response,config,profile,request_id);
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
  function happywanModel(config){
    const model=config.model||'happywan-prime';
    if(!happywanModels.some(item=>item.id===model))fail('请选择 HappyWan 官方型号：happywan、happywan-prime 或 happywan-prime-us。');
    return model;
  }
  function happywanMedia(input){
    if(input===undefined)return [];
    if(!Array.isArray(input)||input.length>70)fail('HappyWan 参考素材最多 70 个。');
    const counts={reference_image:0,reference_audio:0,reference_video:0},limits={reference_image:50,reference_audio:10,reference_video:10},durations={reference_audio:0,reference_video:0};
    let inlineBytes=0;
    const result=input.map(item=>{
      if(!object(item)||!Object.hasOwn(counts,item.type)||typeof item.url!=='string'||!item.url)fail('HappyWan 参考素材须为人物图片、音频或视频，并提供有效地址。');
      if(++counts[item.type]>limits[item.type])fail('HappyWan 最多支持 50 张图片、10 段音频和 10 段视频。');
      if(item.duration!==undefined&&item.type!=='reference_image'){
        const duration=Number(item.duration);
        if(!Number.isFinite(duration)||duration<2||duration>45)fail('HappyWan 单段参考音频或视频须为 2–45 秒。');
        durations[item.type]+=duration;
      }
      const value=item.url;
      if(value.startsWith('data:')){
        const kind=item.type==='reference_image'?'image':item.type==='reference_audio'?'audio':'';
        const match=/^data:([a-z0-9.+-]+)\/([a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
        if(!kind||!match||match[1].toLowerCase()!==kind||match[3].length%4!==0)fail('HappyWan 只支持图片或 WAV/MP3 音频的 Base64 参考，不支持视频 Base64。');
        if(kind==='audio'&&!['mp3','mpeg','wav','wave','x-wav'].includes(match[2].toLowerCase()))fail('HappyWan 参考音频须为 WAV 或 MP3 格式。');
        const bytes=Math.floor(match[3].length/4)*3-(match[3].endsWith('==')?2:match[3].endsWith('=')?1:0);
        if(bytes>(kind==='image'?30:15)*1024*1024)fail('HappyWan 单张图片最多 30 MB、单段参考音频最多 15 MB。');
        inlineBytes+=value.length;
      }else{
        let url;try{url=new URL(value);}catch{fail('HappyWan 参考素材地址格式无效。');}
        const host=url.hostname.toLowerCase();
        const oss=url.protocol==='oss:'&&host==='dashscope-instant';
        const publicHost=/^[a-z0-9.-]+$/.test(host)&&host.includes('.')&&!/^[\d.]+$/.test(host)&&!/(^|\.)(localhost|local|internal|test|invalid)$/.test(host);
        if(value.length>8192||url.username||url.password||url.hash||url.port&&url.port!=='443'||!oss&&(url.protocol!=='https:'||!publicHost))fail('HappyWan 参考地址须为公开 HTTPS 或官方 OSS 临时地址。私人站点素材请通过服务端读取为 Base64。');
      }
      return {type:item.type,url:value};
    });
    if(durations.reference_audio>45.001||durations.reference_video>45.001)fail('HappyWan 所有参考音频总长和参考视频总长分别不能超过 45 秒。');
    if(inlineBytes>40*1024*1024)fail('当前站点单次 HappyWan 内联参考素材超过 40 MB，请缩小图片或拆分任务。');
    return result;
  }
  function happywanStatus(value){
    const status={PENDING:'queued',RUNNING:'running',SUCCEEDED:'succeeded',FAILED:'failed',CANCELED:'cancelled',UNKNOWN:'expired'}[value];
    if(!status)fail('HappyWan 返回未知任务状态，请查看服务商控制台；未自动重新提交。',502,{provider_code:'unknown_task_status'});
    return status;
  }
  function happywanResponseError(data,config,request_id){
    if(data?.code)fail('HappyWan 服务返回错误：'+redact(data.message||data.code,config),502,{provider_code:clip(redact(data.code,config),140),request_id,error_name:'ProviderResponseError'});
  }
  async function submitHappyWan(config,input,env={}){
    const endpoint=base('happywan',config,env),model=happywanModel(config);
    if(!object(input)||typeof input.prompt!=='string'||!input.prompt.trim()||input.prompt.length>25000)fail('HappyWan 剧本提示词须为 1–25000 字符。');
    const prompt=input.prompt.trim(),media=happywanMedia(input.media);
    const duration=input.duration===undefined?-1:Number(input.duration);
    if(!Number.isInteger(duration)||duration!==-1&&(duration<2||duration>45))fail('HappyWan 视频时长须为 2–45 秒的整数，或 -1 智能时长。');
    const ratio=input.ratio||'9:16',resolution=String(input.resolution||'1080P').toUpperCase();
    if(!['adaptive','21:9','16:9','4:3','1:1','3:4','9:16'].includes(ratio))fail('HappyWan 视频画幅无效。');
    if(!['480P','720P','1080P'].includes(resolution))fail('HappyWan 分辨率须为 480P、720P 或 1080P。');
    const payload={model,input:{prompt,...(media.length?{media}:{})},parameters:{reference_task_type:media.length?'reference':'auto',duration,ratio,resolution,audio:true,output_format:'mp4',watermark:false}};
    const {data,request_id}=await requestJSON(config,endpoint+'/api/v1/services/aigc/video-generation/video-synthesis','POST',payload,60000,{'X-DashScope-Async':'enable'});
    happywanResponseError(data,config,request_id);
    const id=data.output?.task_id;
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(id))fail('HappyWan 未返回有效任务 ID，请先查看服务商控制台确认提交状态；未自动重试。',502,{provider_code:'missing_task_id',request_id});
    const status=happywanStatus(data.output.task_status);
    return {id,task_id:id,model,status,duration,ratio,resolution,has_audio:true,uses_audio_reference:media.some(item=>item.type==='reference_audio'),request_id};
  }
  async function pollHappyWan(config,id,env={}){
    const endpoint=base('happywan',config,env),model=happywanModel(config);
    if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,180}$/.test(id))fail('HappyWan 任务 ID 无效。');
    const {data,request_id}=await requestJSON(config,endpoint+'/api/v1/tasks/'+encodeURIComponent(id),'GET',undefined,25000);
    happywanResponseError(data,config,request_id);
    const output=data.output||{},status=happywanStatus(output.task_status),usage=object(data.usage)?data.usage:{};
    if(output.task_id!==undefined&&output.task_id!==id)fail('HappyWan 返回的任务 ID 与查询不一致，未保存结果。',502,{provider_code:'task_id_mismatch',request_id});
    const url=output.video_url||null;
    if(status==='succeeded'){
      let parsed;try{parsed=new URL(url);}catch{fail('HappyWan 任务成功但未返回有效视频地址。',502,{provider_code:'missing_video_url',request_id});}
      if(parsed.protocol!=='https:'||parsed.username||parsed.password||parsed.hash||parsed.port&&parsed.port!=='443')fail('HappyWan 返回的下载地址不安全，未保存结果。',502,{provider_code:'invalid_video_url',request_id});
    }
    const finite=value=>Number.isFinite(Number(value))&&Number(value)>0?Number(value):null;
    const duration=finite(usage.output_video_duration)||finite(output.duration)||(Number(usage.input_video_duration||0)===0?finite(usage.duration):null);
    const error=['failed','cancelled','expired'].includes(status)?{code:clip(redact(output.code||status,config),140),message:status==='expired'?'HappyWan 任务已超过查询有效期或不存在。请先核对服务商控制台，未自动重新生成。':redact(output.message||'HappyWan 视频任务未完成。',config)}:null;
    return {id,task_id:id,status,url,content:{video_url:url},model:clip(output.model||model,200),duration,fps:finite(usage.fps),ratio:clip(usage.ratio||output.ratio,20),resolution:clip(usage.SR||output.resolution,20),width:finite(output.width),height:finite(output.height),has_audio:true,audio_source:'requested',error,usage,request_id};
  }
  async function verify(section,config,env={},options={}){
    if(section==='happywan'){
      base('happywan',config,env);const model=happywanModel(config);
      return {ok:true,configured:true,level:'configuration',network_tested:false,authenticated:false,permissions_verified:false,model,checked_at:now(),message:'HappyWan 地址、型号与密钥格式检查通过，尚未向服务商鉴权或生成。请运行生成任务；成片成功保存后才标记为已验证。'};
    }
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
  return {catalogue,detect,discover,verify,chatJSON,speechProfile,speech,submitVideo,pollVideo,submitHappyWan,pollHappyWan,isHappyWanUrl,normalizeHappyWanBase,isHappyWanMediaUrl,parseJSONContent,credentialDiagnostics,normalizeCredential};
})();
