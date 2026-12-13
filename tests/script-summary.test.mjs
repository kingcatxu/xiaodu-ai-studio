import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudWorkflow} from '../worker/workflow.js';
import {douyinDraft} from '../web/douyin-data.js';

const title='门口那只旧箱子';
const summary='关门前，店主发现退了款的客人还在门外等。那只已经封好的箱子，到底该交给谁？';
const body='owner：都退了钱了，怎么还等在门口？\nxiaodu：你看看箱子上的名字，跟退单的是一个人吗？\nowner：不是她。那她替谁来的？';
const spoken='xiaodu：收档时发现有一张退款单，先别把箱子扔掉。\nxiaodu：看看包裹上的名字，再对一下要退的那笔订单。';

async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'script-summary-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock-drama',XIAODU_LLM_API_KEY:'fixture-only',XIAODU_STANDALONE:true});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('no live model calls'));
  const call=async(path,value,method='POST')=>(await CloudAPI.handle(new Request('https://example.invalid/api/'+path,{
    method,headers:{'content-type':'application/json'},body:JSON.stringify(value)
  }),env,{})).json();
  const requests=[];
  let next;
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push(payload);
    return {model:config.model,data:next};
  });
  async function write(format,copy){
    const p=await call('projects',{name:title,format,settings:{creator_mode:'simple'}});
    next={title,source_ids:[],body:format==='口播'?spoken:body,...copy};
    let job=await call('jobs',{kind:'script',project_id:p.id,expected_revision:p.revision,options:{mode:'ai',format}});
    for(let i=0;i<5&&['queued','running'].includes(job.status);i++)job=await call('jobs/'+job.id+'/advance',{});
    assert.equal(job.status,'completed',job.error);
    return {saved:await CloudDB.get(env,'projects',p.id),job:await CloudDB.get(env,'jobs',job.id)};
  }
  return {call,requests,write};
}

test('a compatible single response preserves optional Douyin copy to both compact drama and presenter jobs without speaking it',async t=>{
  const {write,requests}=await fixture(t);
  for(const format of ['短剧','口播']){
    const {saved,job}=await write(format,{summary});
    const request=requests.at(-1);
    assert.equal(Boolean(request.drama_production?.multipart),format==='短剧');
    if(format==='短剧'){
      assert.equal(request.writing_stage,'writer_draft');
      assert.equal(request.output_schema.properties.summary,undefined);
    }else{
      assert.equal(request.output_order.at(-1),'summary');
      assert.equal(request.output_schema.properties.summary.maxLength,100);
      assert.match(request.output_schema.properties.summary.description,/抖音观众/);
      assert.equal(request.output_schema.required.includes('summary'),false);
    }
    assert.equal(job._script_responses.initial.summary,summary);
    assert.equal(saved.script.summary,summary);
    assert.equal(douyinDraft(saved).description,summary);
    assert.equal(CloudJobs.scriptText(saved.script).includes(summary),false);
    assert.ok(saved.scenes.length>1);
    assert.equal(saved.scenes.some(s=>s.text.includes(summary)||s.caption.includes(summary)),false);
    const old=structuredClone(saved);delete old.script.summary;
    for(const stage of ['script','storyboard','final'])assert.equal(await CloudWorkflow.fingerprint(saved,stage),await CloudWorkflow.fingerprint(old,stage));
  }
  assert.equal(requests.length,2);
});

test('bad or absent promotional copy cannot drop dialogue, trigger a model retry or save actor IDs',async t=>{
  const {write,requests}=await fixture(t);
  const variants=[{}, {summary:null}, {summary:{body}}, {summary:body}, {summary:'都退了钱了，怎么还等在门口？'}, {summary:'箱子上的名字让 accountantChen 犯了难，货究竟交给谁？'}, {summary:'她为什么一直守在门口？'.repeat(12)}];
  for(const extra of variants){
    const {saved,job}=await write('短剧',extra);
    assert.equal(job._script_responses.initial.summary,undefined);
    assert.equal(saved.script.summary,undefined);
    assert.equal(saved.script.body,body);
    assert.equal(saved.scenes.length,3);
  }
  assert.equal(requests.length,variants.length);
});

test('manual script saves retain a usable short blurb and discard a pasted dialogue as publication copy',async t=>{
  const {call,requests}=await fixture(t);
  const p=await call('projects',{name:title,format:'短剧',script:{title,summary,body,mode:'manual'}});
  assert.equal(p.script.summary,summary);
  const edited=await call('projects/'+p.id,{expected_revision:p.revision,script:{...p.script,summary:body}},'PATCH');
  assert.equal(edited.script.summary,undefined);
  assert.equal(edited.script.body,body);
  assert.equal(requests.length,0);
});
