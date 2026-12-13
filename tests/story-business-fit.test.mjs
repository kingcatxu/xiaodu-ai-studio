import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {BRAND_PROFILE} from '../worker/brand-profile.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';
import {douyinDraft} from '../web/douyin-data.js';

const question='写一集科技公司搬迁后，客户不肯签约的短剧。';
const project={format:'短剧',settings:{creator_mode:'simple',story_workflow_version:2}};
const summary='科技公司刚搬完办公室，客户却把合同退了回来。两个地址不同，今天这单还能签吗？';
const body='owner：合同都退回来了，客户嫌咱们搬远了？\nxiaodu：他圈的是哪一行？\nowner：注册地址。坏了，我把新办公室填上去了。\nxiaodu：先查登记信息，别把收件地址跟它混了。\nowner：我分开写，再跟客户确认。';

function checkBusinessRule(prompt){
  assert.ok(prompt.includes(BRAND_PROFILE.company.name));
  for(const service of BRAND_PROFILE.company.services)assert.ok(prompt.includes(service));
  assert.match(prompt,/老板眼下怎么选.*错选会损失什么/);
  assert.match(prompt,/电商.*工厂.*装修.*迁址.*别默认餐饮/);
  assert.match(prompt,/哪份业务材料.*证明什么.*待核实.*照做一步/);
  assert.match(prompt,/税务部门.*市场监管部门.*疑点不等于违法.*不编造执法.*不能替机关拍板/);
  assert.match(prompt,/小都若出场.*参与解决问题.*当场纠正/);
}

test('first proposal and full writing request ground the same business decision without promotional dialogue',async t=>{
  const first=CloudCreative.request(project,{user_message:question});
  checkBusinessRule(first.task);
  assert.match(first.task,/只讨论方案时.*哪类老板.*得失/);

  const directory=await mkdtemp(join(tmpdir(),'business-fit-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock',XIAODU_LLM_API_KEY:'fixture-only',XIAODU_STANDALONE:true});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('no external requests'));
  const requests=[];
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push({system,payload});
    return {model:config.model,data:{title:'搬个办公室，合同怎么退回来了？',body,summary,source_ids:[]}};
  });
  const call=async(path,value)=>(await CloudAPI.handle(new Request('https://example.invalid/api/'+path,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)
  }),env,{})).json();
  for(const fixed of [false,true]){
    const p=await call('projects',{...project,name:'迁址'});
    const options={mode:'ai',format:'短剧',user_message:question+(fixed?'控制在30秒。':'')};
    let job=await call('jobs',{kind:'script',project_id:p.id,expected_revision:p.revision,options});
    for(let i=0;i<5&&['queued','running'].includes(job.status);i++)job=await call('jobs/'+job.id+'/advance',{});
    assert.equal(job.status,'completed',job.error);
    const {system,payload}=requests.at(-1);
    checkBusinessRule(system);
    assert.equal(Boolean(payload.drama_production?.multipart),!fixed);
    assert.match(payload.conversion_requirements,/对白和简介不插广告/);
    const fields=payload.output_schema.properties,design=fields.story_design.properties;
    assert.match(design.audience_situation.description,/哪一行.*老板/);
    assert.match(design.stake.description,/两种做法/);
    assert.match(design.setup.description,/差异/);
    assert.match(design.turn.description,/还不能断定/);
    assert.match(design.payoff.description,/照做的一步.*开放结局/);
    assert.match(fields.summary.description,/同行老板.*不写广告/);
    assert.ok(!payload.output_schema.required.includes('summary'));
    const saved=await CloudDB.get(env,'projects',p.id);
    assert.equal(saved.script.body,body);
    assert.equal(douyinDraft(saved).description,summary);
  }
  assert.equal(requests.length,2);
});

test('existing dialogue, single-performer and presentation instructions take priority over new story defaults',()=>{
  const first=(settings,message)=>CloudCreative.request({...project,settings:{...project.settings,...settings}},{user_message:message}).task;
  const original=first({},body);
  assert.match(original,/沿用原有角色/);
  assert.doesNotMatch(original,/删掉财税|节奏示例|哪类老板/);
  const solo=first({casting_mode:'manual',cast_actor_ids:['xiaodu']},question);
  assert.match(solo,/照做一步.*只让指定的单人演出/);
  assert.doesNotMatch(solo,/固定两位当事人|节奏示例/);
  const presenter=CloudCreative.request({...project,format:'口播'},{user_message:'讲一下迁址。'}).task;
  assert.doesNotMatch(presenter,/删掉财税|节奏示例|哪类老板/);
});
