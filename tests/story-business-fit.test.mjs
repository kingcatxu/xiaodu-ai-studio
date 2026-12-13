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
const summary='公司刚搬家，合同就被退回。老板请子都查清两个地址的差别，今天这单还能签吗？';
const body='owner：子都帮我查的合同退件，有结果了？\nxiaodu：登记资料我查了。他圈的这行，是注册地址。\nowner：坏了，我填了收件地址。\nxiaodu：我标出两处差别了，变更进度再核实。\nowner：我先分开填，跟客户确认。';

function checkBusinessRule(prompt){
  assert.ok(prompt.includes(BRAND_PROFILE.company.name));
  for(const service of BRAND_PROFILE.company.services)assert.ok(prompt.includes(service));
  assert.match(prompt,/客户老板委托外部代理公司子都.*委托子都办什么/);
  assert.match(prompt,/跨境电商.*工厂.*装修.*股权转让.*别默认餐饮/);
  assert.match(prompt,/子都受托后.*哪份材料.*证明什么.*待核实.*挽回损失.*照做一步/);
  assert.match(prompt,/违法要求.*明确拒绝.*合规替代方案/);
  assert.match(prompt,/税务部门.*市场监管部门.*不当主角.*疑点不等于违法.*不编造执法.*不能替机关拍板/);
  assert.match(prompt,/客户老板与小都同框.*外部顾问.*陈姐.*不能写成客户自己的员工/);
  assert.doesNotMatch(prompt,/未指定时不必安排她出场|未指定时无需加入|可写交易双方/);
}

test('first proposal and full writing request ground the same business decision without promotional dialogue',async t=>{
  const actors=[{id:'owner',name:'店主',role:'门店经营者'},{id:'xiaodu',name:'小都',role:'栏目主持'},{id:'accountantChen',name:'陈姐',role:'会计'}];
  const first=CloudCreative.request(project,{user_message:question},{actors});
  checkBusinessRule(first.task);
  assert.match(first.task,/霸总 × 小都.*拿回主动/);
  assert.match(first.task,/只讨论方案时.*哪类老板.*得失/);
  assert.match(first.actors[1].role,/子都外部顾问/);
  assert.equal(actors[1].role,'栏目主持');

  const directory=await mkdtemp(join(tmpdir(),'business-fit-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock',XIAODU_LLM_API_KEY:'fixture-only',XIAODU_STANDALONE:true});
  t.mock.method(globalThis,'fetch',async()=>assert.fail('no external requests'));
  const requests=[];
  t.mock.method(CloudProviders,'chatJSON',async(config,system,payload)=>{
    requests.push({system,payload});
    return {model:config.model,data:payload.current_work?{assistant_note:'先看退件。',body:'科技公司老板委托子都核对地址。'}:{title:'搬个办公室，合同怎么退回来了？',body,summary,source_ids:[]}};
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
    assert.match(system,/直接换题.*拿回主动/);
    assert.doesNotMatch(system,/能开门|门牌|科技公司迁址/);
    assert.match(payload.writing_guide.client_duel,/pressure.*turn.*小都.*payoff/);
    assert.equal(Boolean(payload.drama_production?.multipart),!fixed);
    assert.match(payload.conversion_requirements,/对白和简介不插广告/);
    const fields=payload.output_schema.properties,design=fields.story_design.properties;
    assert.equal(fields.casting.minItems,2);
    assert.equal(fields.casting.maxItems,2);
    const defaults=fields.casting.items.properties.actor_id.enum;
    assert.ok(['xiaodu','owner','operatorLan'].every(id=>defaults.includes(id)));
    assert.ok(['taxGu','marketLuo','cashierTao'].every(id=>!defaults.includes(id)));
    assert.match(payload.actors.find(a=>a.id==='xiaodu').role,/子都外部顾问/);
    assert.match(payload.actors.find(a=>a.id==='accountantChen').role,/子都会计/);
    assert.match(payload.actors.find(a=>a.id==='operatorLan').role,/委托方.*跨境电商老板/);
    assert.match(design.audience_situation.description,/哪一行.*老板委托子都/);
    assert.match(design.stake.description,/两种做法/);
    assert.match(design.setup.description,/差异/);
    assert.match(design.turn.description,/子都核查或办理.*还不能断定/);
    assert.match(design.payoff.description,/子都交付.*照做的一步.*开放结局/);
    assert.match(fields.summary.description,/同行老板.*不写广告/);
    assert.ok(!payload.output_schema.required.includes('summary'));
    const saved=await CloudDB.get(env,'projects',p.id);
    assert.equal(saved.script.body,body);
    assert.equal(saved.script.client_duel,true);
    assert.equal(douyinDraft(saved).description,summary);
  }
  assert.equal(requests.length,2);
  const p=await call('projects',{...project,name:'先讨论'});
  let job=await call('jobs',{kind:'discussion',project_id:p.id,expected_revision:p.revision,options:{user_message:'短剧怎么安排？'}});
  for(let i=0;i<5&&['queued','running'].includes(job.status);i++)job=await call('jobs/'+job.id+'/advance',{});
  assert.equal(job.status,'completed',job.error);
  assert.equal(requests.length,3);
  checkBusinessRule(requests.at(-1).payload.task);
  assert.equal((await CloudDB.get(env,'projects',p.id)).revision,p.revision);
});

test('existing dialogue, single-performer and presentation instructions take priority over new story defaults',()=>{
  const first=(settings,message)=>CloudCreative.request({...project,settings:{...project.settings,...settings}},{user_message:message}).task;
  const original=first({},body);
  assert.match(original,/沿用原有角色/);
  assert.doesNotMatch(original,/委托外部代理|节奏示例|哪类老板/);
  const solo=first({casting_mode:'manual',cast_actor_ids:['xiaodu']},question);
  assert.match(solo,/照做一步.*只让指定的单人演出/);
  assert.doesNotMatch(solo,/固定两位当事人|节奏示例/);
  const presenter=CloudCreative.request({...project,format:'口播'},{user_message:'讲一下迁址。'}).task;
  assert.doesNotMatch(presenter,/委托外部代理|节奏示例|哪类老板/);
  const continued=CloudCreative.request({...project,script:{body}},{user_message:'下一集写跨境电商短剧。'});
  checkBusinessRule(continued.task);
});
