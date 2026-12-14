// Run only inside the isolated QA container. stdin carries the encrypted settings for this process.
import {readFileSync} from 'node:fs';
import {createLocalEnv} from './scripts/local-bindings.mjs';
import {CloudAPI} from './worker/api.js';
import {CloudProviders} from './worker/providers.js';
import {CloudDB} from './worker/db.js';
const cases=[
'写一集双人短剧。婚纱摄影老板找子都核上个月团购账，认定平台少结了钱，要立刻把最能获客的套餐下架。小都在店里当面查，发现把顾客付款和到店核销算成了同一件事。只演这一单，别讲课，12到16句，让老板有一次有理由的反驳和一个有代价的决定。不要旁白。',
'写一集双人短剧。做展柜的老板催子都按客户发来的终版结算单对账，签完就能拿到货款。小都发现商场临时加做的那排柜子不在单子上。老板想保住下一家店的活。12到16句，不加第三个人，别讲条文，结尾用行动。'
];
const n=Number(process.argv[2]),limit=Number(process.argv[3]);
if(!cases[n]||![5,7].includes(limit))throw Error('Invalid protocol');
const {record,key}=JSON.parse(readFileSync(0,'utf8'));
const env=await createLocalEnv({directory:'/tmp/writer-qa',memory:true});
Object.assign(env,{XIAODU_STANDALONE:true,XIAODU_CONFIG_KEY:key});
await CloudDB.put(env,'settings',{id:'workspace',data:{llm:record.data.llm},secrets:record.secrets});
let count=0,stage='';
const log=o=>console.log(JSON.stringify(o)),send=globalThis.fetch,ask=CloudProviders.chatJSON;
globalThis.fetch=async(url,init)=>{
  if(String(url)!=='https://ark.cn-beijing.volces.com/api/v3/chat/completions'||init.method!=='POST'||++count>limit)throw Error('guard');
  const req=JSON.parse(init.body);
  if(!/^doubao-/.test(req.model))throw Error('invalid model');
  log({stage,model:req.model,effort:req.reasoning_effort,thinking:req.thinking?.type,at:new Date().toISOString()});
  return send(url,{...init,redirect:'error'});
};
CloudProviders.chatJSON=async(config,prompt,payload,...rest)=>{
  stage=payload.writing_stage||'other';
  if(!/^writer_/.test(stage))throw Error('guard');
  const start=Date.now();
  try{
    const x=await ask(config,prompt,payload,...rest);
    log({done:stage,ms:Date.now()-start,receipt:x.request_id,usage:x.usage?.total_tokens,reasoning:x.usage?.completion_tokens_details?.reasoning_tokens});
    return x;
  }catch(e){log({failed:stage,code:e.provider_code||'guard',http:e.status});throw e;}
};
async function post(path,data){
  const r=await CloudAPI.handle(new Request('http://studio.invalid/api/'+path,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{});
  if(!r.ok)throw Error('HTTP '+r.status);
  return r.json();
}
try{
  log({case:n,question:cases[n]});
  const p=await post('projects',{name:'经营双人短剧',format:'短剧',settings:{creator_mode:'simple'}});
  let j=await post('jobs',{kind:'script',project_id:p.id,expected_revision:p.revision,options:{mode:'ai',format:'短剧',user_message:cases[n]}});
  for(let i=0;i<12&&['queued','running'].includes(j.status);i++)j=await post('jobs/'+j.id+'/advance',{});
  const s=(await CloudDB.get(env,'projects',p.id)).script||{};
  log({status:j.status,code:j.diagnostics?.provider_code,title:s.title,body:s.body,rounds:s.writers_room?.rounds,edits:s.writers_room?.edits,methods:s.writers_room?.techniques?.map(t=>t.id),count});
  if(j.status!=='completed')process.exitCode=1;
}catch(e){log({error:/^HTTP \d+$/.test(e.message)?e.message:'trial-failed'});process.exitCode=1;}
finally{env.DB.close();}
