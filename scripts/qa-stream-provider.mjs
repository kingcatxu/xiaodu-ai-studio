// Local QA only. Imported by dev.mjs exclusively when XIAODU_QA_STREAM=1.
// The deployment build has an explicit worker/web allowlist and never includes
// scripts/. The real provider parser, jobs, D1 checkpoints and SSE stay intact.
const ENDPOINT='https://ark.cn-beijing.volces.com/api/v3/chat/completions';
const KEY='qa-only-not-a-live-credential';
export const QA_STREAM_ENV=Object.freeze({
  XIAODU_LLM_BASE_URL:'https://ark.cn-beijing.volces.com/api/v3',
  XIAODU_LLM_MODEL:'qa-stream-fixture',
  XIAODU_LLM_API_KEY:KEY
});

const topics=[
  {title:'客户说回头再聊，先问清下一步',angle:'面向刚接触新客户的小老板，演示怎样询问对方还缺哪项信息。用一次简短追问，把模糊的回头再说变成双方能够确认的下一步。',format:'口播',audience:'正在跟进客户的小老板',source_ids:[],category:'contract',conflict:'对方说再考虑，我该怎么问才不显得催促？',story_structure:'discovery',hook_type:'dialogue',cast_hint:['小都']},
  {title:'先写清服务范围，再把报价递出去',angle:'用一张只有金额的报价单和一张写清服务事项的报价单做对照。讲明项目交付物、沟通节点和额外需求的确认方法，让客户看见价格对应的内容。',format:'口播',audience:'准备发送服务报价的经营者',source_ids:[],category:'operations',conflict:'报价单除了金额，还应该说明哪些服务边界？',story_structure:'parallel',hook_type:'object_clue',cast_hint:['小都']},
  {title:'熟客让你先做，开工前确认这一步',angle:'小都拿起一张便笺，写下这次要做的事情、交付时间和谁来确认。用熟客临时加需求的日常例子，说明开工前怎样留下一份双方都能看懂的确认。',format:'口播',audience:'经常承接熟客项目的店主',source_ids:[],category:'contract',conflict:'不签复杂合同时，怎样确认这一次具体要做什么？',story_structure:'choice',hook_type:'action',cast_hint:['小都']}
];
function answerFor(request){
  if(request.quotes?.length){
    const quote=request.quotes.find(item=>item.editable);
    if(quote&&!request.read_only){
      const changed=quote.text.replace('深圳市子都信息咨询有限公司','子都信息咨询').replace('服务范围','具体服务事项');
      return {kind:'quote-edit',answer:{assistant_note:'只替换这段已核验的原文，保留前后文和其他镜头。',body:'准备按你的要求替换引用文字。',intent:'edit',operations:[{type:'quote',quote_id:quote.id,replacement:changed===quote.text?'这项服务':changed}],next_action:null}};
    }
    return {kind:'quote-discussion',answer:{assistant_note:'这段引用作为讨论材料，先说明它想表达的意思。',body:'这段话想让观众知道服务如何交付。可以举一个具体的小例子，让说明更容易理解；当前作品先保留。',intent:'discuss',operations:[],next_action:null}};
  }
  if(request.target?.type==='scene'){
    const scene=request.current_work?.scenes?.find(item=>item.id===request.target.id);
    if(scene&&request.target.scene_index===2&&!request.read_only)return {kind:'scene-edit',answer:{assistant_note:'只调整第2个镜头里的公司称呼，保留这一镜的其他话和其余镜头。',body:'准备把第2个镜头里的公司全称改为“子都信息咨询”。',intent:'edit',operations:[{type:'scene',id:scene.id,values:{text:scene.text.replace('深圳市子都信息咨询有限公司','子都信息咨询')}}],next_action:null}};
    return {kind:'scene-discussion',answer:{assistant_note:'先围绕选中的镜头讨论措辞。',body:'这个本地示例可以检查第2个镜头的公司称呼，或选中正文里的“服务范围”进行局部替换。',intent:'discuss',operations:[],next_action:null}};
  }
  if(request.output_schema?.properties?.intent)return {kind:'creative',answer:{
    assistant_note:'先从小老板每天都会遇到的客户沟通问题切入。把内容收在一个具体情境里，让观众看完就能试一句新的说法。',
    body:'我会围绕跟进客户、解释报价和确认需求，整理三个适合单人讲述的选题。',
    intent:'topics',operations:[],next_action:{type:'topics',options:{count:3}}
  }};
  if(Array.isArray(request.output_order)&&request.output_order.includes('topics'))return {kind:'topics',answer:{
    assistant_note:'这次选题先照顾刚开始做账号的经营者：开头要有熟悉的困惑，中间给一个小例子，结尾留下一句能直接用上的话。',
    body:'这三个方向都能从真实的小事讲起。挑一个，我们继续把开头和文案写顺。',topics
  }};
  return {kind:'discussion',answer:{
    assistant_note:'先看观众当下想解决的事，再把建议落到一个能尝试的小动作上。',
    body:'从老板每天遇到的真实问题开始，会更容易讲具体。比如客户说“回头再聊”，可以先问清对方还缺哪项信息，再约一个明确的下一步。'
  }};
}

export function installQaStreamProvider(){
  const original=globalThis.fetch,encoder=new TextEncoder();
  let serial=0;
  const counters={provider_requests:0,active_requests:0,completed_requests:0,aborted_requests:0,blocked_requests:0,events:0,content_characters:0,last_kind:null};
  const status=()=>({local_qa:true,paid_requests:0,...counters});
  const reset=()=>{
    if(counters.active_requests)throw new Error('当前演示仍在接收数据，请等待结束后再开始。');
    for(const key of Object.keys(counters))counters[key]=key==='last_kind'?null:0;
  };
  globalThis.fetch=async(input,init={})=>{
    const url=typeof input==='string'||input instanceof URL?String(input):input.url;
    const headers=new Headers(init.headers||input?.headers);
    // Never fall through to the network in this isolated QA process.
    if(url!==ENDPOINT||headers.get('authorization')!==`Bearer ${KEY}`){
      counters.blocked_requests++;
      return new Response(JSON.stringify({error:{message:'本地流式 QA 已阻止未配置的外部请求。',code:'local_qa_network_blocked'}}),{status:503,headers:{'content-type':'application/json'}});
    }
    const payload=JSON.parse(typeof init.body==='string'?init.body:await input.text());
    let request={};try{request=JSON.parse(payload.messages?.find(message=>message.role==='user')?.content||'{}');}catch{}
    const {kind,answer}=answerFor(request),id=`qa-stream-${++serial}`,full=JSON.stringify(answer),signal=init.signal||input?.signal;
    counters.provider_requests++;counters.active_requests++;counters.last_kind=kind;
    let stopped=false,timer=null,wake=null,position=0,stage=0,controllerRef;
    const finish=aborted=>{if(stopped)return;stopped=true;clearTimeout(timer);if(wake){wake();wake=null;}counters.active_requests--;counters[aborted?'aborted_requests':'completed_requests']++;signal?.removeEventListener('abort',abort);};
    const abort=()=>{finish(true);try{controllerRef?.error(new DOMException('Local QA stream cancelled','AbortError'));}catch{}};
    const wait=ms=>new Promise(resolve=>{wake=resolve;timer=setTimeout(()=>{wake=null;resolve();},ms);});
    const event=value=>{counters.events++;return encoder.encode(`data: ${typeof value==='string'?value:JSON.stringify(value)}\n\n`);};
    if(!payload.stream){finish(false);return new Response(JSON.stringify({id,model:QA_STREAM_ENV.XIAODU_LLM_MODEL,choices:[{message:{content:full},finish_reason:'stop'}],usage:{prompt_tokens:0,completion_tokens:0,total_tokens:0}}),{headers:{'content-type':'application/json','x-request-id':id}});}
    const visibleEnd=Math.min(...[full.indexOf(',"topics"'),full.indexOf(',"intent"')].filter(index=>index>=0),full.length);
    const stream=new ReadableStream({
      start(controller){controllerRef=controller;signal?.addEventListener('abort',abort,{once:true});if(signal?.aborted)abort();},
      async pull(controller){
        if(stopped)return;
        if(stage===0){stage++;await wait(450);if(stopped)return;controller.enqueue(event({id,model:QA_STREAM_ENV.XIAODU_LLM_MODEL,choices:[{index:0,delta:{reasoning_content:'QA_PRIVATE_REASONING_MUST_NEVER_BE_VISIBLE'},finish_reason:null}]}));return;}
        if(position<full.length){
          const visible=position<visibleEnd,width=visible?3:90;
          await wait(visible?95:45);if(stopped)return;
          const chunk=full.slice(position,position+width);position+=chunk.length;counters.content_characters+=chunk.length;
          controller.enqueue(event({id,choices:[{index:0,delta:{content:chunk},finish_reason:null}]}));return;
        }
        if(stage===1){stage++;controller.enqueue(event({id,choices:[{index:0,delta:{},finish_reason:'stop'}],usage:{prompt_tokens:0,completion_tokens:0,total_tokens:0}}));return;}
        controller.enqueue(event('[DONE]'));controller.close();finish(false);
      },
      cancel(){finish(true);}
    });
    return new Response(stream,{headers:{'content-type':'text/event-stream; charset=utf-8','cache-control':'no-store','x-request-id':id}});
  };
  return {status,reset,restore(){globalThis.fetch=original;}};
}
