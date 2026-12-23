import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudAPI} from '../worker/api.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudCaseIntent} from '../web/case-intent.js';

const brief='“千里接单”的建筑公司之谜 #税务普法短剧，税务代理帮企业拆分业务、用空壳公司虚开发票，最终被稽查查处。\n业务与注册地脱节：三家公司注册在深圳，业务在两千多公里外。\n开票金额卡线：每家年开票额接近 500 万元。\n开票 IP 相同：多家同IP。\n资金快进快出，扣手续费。\n⚖️ 处理结果：移送公安机关，139 家下游企业立案检查。';
const rows=[
  ['accountantChen','深圳的建筑公司，接外省的活儿也犯法？','把票据推过桌子'],
  ['taxGu','三家公司，工地都在两千多公里外。谁去的？','红笔停在工地地址'],
  ['taxGu','每家年开票都挨着五百万，开票IP也相同。','并排放好记录'],
  ['accountantChen','都托我开的，钱可是真付了！','抬起下巴'],
  ['taxGu','我们找过去，都是空壳。钱扣了手续费，又转回去了。','圈出收款人'],
  ['accountantChen','拆分业务，让空壳公司虚开发票。我就是想多挣点。','把手缩回去'],
  ['taxGu','案件移送公安机关，税务机关对一百三十九户下游企业立案检查。','合上卷宗']
];
function script(){
  return {title:'谁去了工地？',body:rows.map(([id,text])=>id+'：'+text).join('\n'),
    casting:[{actor_id:'accountantChen',reason:'税务代理'},{actor_id:'taxGu',reason:'稽查员'}],
    scene_directions:rows.map(([actor_id,,action],i)=>({line:i+1,actor_id,setting:'询问室',action,camera:'过肩近景',
      visible_actor_ids:['taxGu','accountantChen'],interaction:'跟着红笔看向桌上的回单',scene_cut:false}))};
}
async function setup(t,responder,material=brief){
  const env=await createLocalEnv({memory:true});t.after(()=>env.DB.close());
  await CloudDB.ensureSeed(env);
  const call=async(path,data,method='POST')=>{
    const res=await CloudAPI.handle(new Request('https://studio.example/api/'+path,{
      method,headers:{'content-type':'application/json'},body:JSON.stringify(data)
    }),env,{});
    const value=await res.json();
    assert(res.ok,JSON.stringify(value).slice(0,300));
    return value;
  };
  await call('settings',{llm:{api_key:'test-only',model:'local-test'}},'PATCH');
  const p=await call('projects',{name:'千里接单',format:'短剧',settings:{story_workflow_version:2,creator_mode:'simple',
    content_type:'business_story',casting_mode:'auto',director_mode:'trend',production_brief:material}});
  const tasks=[];
  t.mock.method(CloudProviders,'chatJSON',async(_config,system,payload)=>{
    tasks.push(payload.task);
    assert.equal(payload.case_material,material);
    assert.match(system,/普法短剧/);assert.doesNotMatch(system,/每个新故事都写客户老板/);
    assert.equal(payload.original_drama_text,undefined);
    return {model:'local-test',usage:{total_tokens:10},data:responder(payload)};
  });
  const write=async options=>{
    let job=await call('jobs',{kind:'script',project_id:p.id,expected_revision:p.revision,options:{mode:'ai',user_message:material,...options}});
    for(let i=0;i<8&&['queued','running'].includes(job.status);i++){
      const count=tasks.length;
      job=await call('jobs/'+job.id+'/advance');
      assert(tasks.length-count<=1,'one model request per advance');
    }
    return {job,project:await CloudDB.get(env,'projects',p.id)};
  };
  return {env,p,write,tasks};
}
test('an investigative case is scripted, polished and saved with aligned shots without starting media',async t=>{
  const {write,tasks}=await setup(t,({task})=>({...script(),title:task==='case_polish'?'这钱，怎么回来了？':'谁去了工地？'}));
  const {job,project}=await write({});
  assert.equal(job.status,'completed',job.error);
  assert.deepEqual(tasks,['case_drama','case_polish']);
  assert.deepEqual(job.steps.map(s=>s.kind),['script','storyboard']);
  assert.equal(project.script.case_drama.polish,'accepted');
  assert.equal(project.script.case_drama.roles.taxGu,'稽查员');
  assert.equal(project.script.title,'这钱，怎么回来了？');
  assert.equal(project.script.generation.usage.total_tokens,20);
  assert.deepEqual(project.scenes.map(s=>[s.actor_id,s.text,s.direction.action]),rows);
  assert.equal(project.scenes.length,project.script.drama_plan.line_seconds.length);
  assert.equal(project.scenes.some(s=>s.actor_id==='xiaodu'||s.visible_actor_ids.includes('xiaodu')),false);
});
test('resolved actor IDs and directed long turns survive splitting and polish',async t=>{
  const answer=JSON.parse(JSON.stringify(script()).replaceAll('taxGu','xiaodu'));
  const long='三家公司，工地都在两千多公里外。异地接工程很常见，光凭这个不能说发票有问题。我只问你一句，这三家公司到底派了谁去现场？';
  answer.body=answer.body.replace(rows[1][1],long);
  const {write,tasks}=await setup(t,()=>structuredClone(answer));
  const {job,project}=await write({});
  assert.equal(job.status,'completed',job.error);
  assert.deepEqual(tasks,['case_drama','case_polish']);
  assert.equal(project.script.case_drama.polish,'accepted');
  assert.equal(project.script.case_drama.roles.xiaodu,'稽查员');
  assert.ok(project.scenes.length>rows.length);
  assert.equal(project.scenes.slice(1,3).map(s=>s.text).join(''),long);
  assert.ok(project.scenes.slice(1,3).every(s=>s.actor_id==='xiaodu'));
});
test('a silent investigator in the cast list cannot substitute for an on-screen exchange',async t=>{
  const {write,tasks}=await setup(t,({task})=>{
    const data=script();
    if(task==='case_drama'){
      data.casting[1].reason='店主';
      data.casting.push({actor_id:'xiaodu',reason:'稽查员'});
    }
    return data;
  });
  const {job}=await write({adaptive_polish:false});
  assert.equal(job.status,'completed',job.error);
  assert.deepEqual(tasks,['case_drama','case_repair']);
});
test('spoken decimals retain the full amount and ordinal company references do not inflate totals',async t=>{
  const material=brief.replace('500 万元','488.50 万元')+'\n第二家与第三家共用地址。';
  const {write,tasks}=await setup(t,({task})=>{
    const data=script();
    data.body=data.body.replace('五百万',task==='case_drama'?'五万':'四百八十八点五万');
    return data;
  },material);
  const {job,project}=await write({});
  assert.equal(job.status,'completed',job.error);
  assert.deepEqual(tasks,['case_drama','case_repair','case_polish']);
  assert.match(project.script.generation.attempts[0].validation.reason,/488\.5万/);
  assert.doesNotMatch(project.script.generation.attempts[0].validation.reason,/2家/);
  assert.match(project.script.body,/四百八十八点五万/);
});
for(const result of ['omitted','network','no_staging','off']){
  test('a usable first draft retains its blocking after '+result,async t=>{
    const {write,tasks}=await setup(t,({task})=>{
      const data=script();
      if(task==='case_polish'){
        if(result==='network')throw new Error('timeout');
        if(result==='omitted')data.body=data.body.replace('一百三十九','九十');
        if(result==='no_staging')delete data.scene_directions;
      }
      return data;
    });
    const {job,project}=await write({adaptive_polish:result!=='off'});
    assert.equal(job.status,'completed',job.error);
    assert.equal(tasks.length,result==='off'?1:2);
    assert.equal(project.script.case_drama.polish,result==='off'?'off':result==='network'?'skipped':'kept');
    assert.deepEqual(project.scenes.map(s=>s.direction.action),rows.map(r=>r[2]));
    assert.match(project.script.body,/一百三十九/);
  });
}
test('a miscast proposal is ignored and an incomplete draft gets one repair before the read-through',async t=>{
  const {env,p,write,tasks}=await setup(t,({task})=>{
    const data=script();
    if(task==='case_drama')data.scene_directions.pop();
    return data;
  });
  const parent={id:'preliminary',kind:'creative',status:'completed',project_id:p.id,options:{user_message:brief},
    result:{reply:'店主：我的工程款呢？\n小都：您找我办什么？\n店主：登记。',next_action:{type:'script'},output_revision:p.revision}};
  await CloudDB.put(env,'jobs',parent);
  const {job,project}=await write({user_message:'按这版写',source_creative_job_id:parent.id});
  assert.equal(job.status,'completed',job.error);
  assert.deepEqual(tasks,['case_drama','case_repair','case_polish']);
  assert.equal(project.script.generation.usage.total_tokens,30);
  assert.doesNotMatch(project.script.body,/店主/);
});
test('case discussion and client consultations are distinct',async t=>{
  const {p}=await setup(t,script);
  const payload=CloudCreative.request(p,{user_message:brief},{actors:[],assets:[],versions:[]});
  assert.match(payload.task,/检查人员与当事人/);
  assert.doesNotMatch(payload.task,/每个新故事都写客户老板|本次首次进入热门选题/);
  assert.equal(CloudCaseIntent.matches('写短剧，老板委托子都查一张疑似虚开的发票'),false);
  assert.equal(CloudCaseIntent.matches('不要普法短剧，写个客户咨询虚开发票的情景剧'),false);
});
