import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {harness} from './creative-ui-harness.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {CloudProviders} from '../worker/providers.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudPractical as lessons} from '../worker/practical.js';
import {reader,documentHTML,paintCard} from '../web/practical-cards.js';

test('home tabs and explicit natural requests select matching lanes without paying or inheriting drama polish',async()=>{
  const h=harness();
  h.run("state.view='home';state.homeReferences=[];state.homeDirectorMode='auto';state.homeIdeaKind='';state.capabilities.llm={configured:true};state.homePolish=true;state.homeDraft='我写的提纲'");
  for(const [id,name] of [['guide','办事指南'],['answer','常见解惑'],['tutorial','跟做教学']]){
    h.box.mode=id;
    await h.run("handleSimpleAction('practical-switch',{dataset:{id:mode}})");
    const p=h.plain("homeProjectData('深圳商家怎么对账？','home_qa')");
    assert.equal(p.settings.practical_mode,id);assert.equal(p.settings.content_type,'practical_guide');
    assert.equal(p.settings.content_region,'shenzhen');assert.equal(p.settings.planned_duration,45);
    assert.equal(p.format,'口播');assert.equal(h.run("state.homeDraft"),'我写的提纲');
    assert.match(h.run("studioOverview()"),new RegExp(name));assert.doesNotMatch(h.run("studioOverview()"),/逃税追责/);
    assert.equal(h.run("homePolishMarkup()"),'');assert.match(h.run('homeSubmitMarkup()'),/写口播和图文/);
  }
  assert.equal(h.plain("homeProjectData('不要写短剧，写对账教程','t','','','auto')").settings.practical_mode,'tutorial');
  assert.equal(h.plain("homeProjectData('写一集用假教程做噱头的短剧','t','','','auto')").settings.content_type,'business_story');
  assert.equal(h.plain("homeProjectData('帮我出一期解惑','t','','','auto')").settings.practical_mode,'answer');
  assert.equal(h.plain("homeProjectData('写一份办事指南','t','','','auto')").settings.practical_mode,'guide');
  await h.run("handleSimpleAction('practical-switch',{dataset:{id:''}})");
  assert.equal(h.plain("homeProjectData('一集新戏','t')").format,'短剧');
  assert.deepEqual(h.requests,[]);
});

function draft(){
  return {title:'平台少打钱了吗？',summary:'拿同批次的钱验算到账差额。',audience:'接手网店的老板',prepare:'平台结算单和银行流水各一份。',
    trouble:'金额相同就找同批次凭证，分不清先问平台。',finish:'用标好的批次再核一次。',source_ids:[],
    steps:[
      {label:'圈一笔钱',say:'先从银行流水里找一笔平台打款。',detail:'在银行流水里找到一笔平台结算入账，记下时间和金额。',check:'收款账户是这家店的。',visual:'指向第一张纸。'},
      {label:'找结算批次',say:'拿付款凭证去对平台结算单。',detail:'按结算批次找同一笔打款，核对实际收款方。',check:'凭证和批次彼此对应。',visual:'把两张纸并排。'},
      {label:'自己复算',say:'一百元减十元退款再扣两元，剩八十八。',detail:'这一批的示例算式为100-10-2=88元，逐项比对。',check:'银行实收也是八十八元。',visual:'把算好的纸翻向观众。'}
    ]};
}
function project(mode='tutorial',message='网店到账'){
  return {name:'网店核对',format:'口播',settings:{practical_mode:mode,production_brief:message,content_type:'practical_guide',video_engine:'happywan',happywan_mode:'audio_track',director_mode:'single',creator_mode:'simple',story_workflow_version:2,planned_duration:45}};
}
const setup=(p=project())=>lessons.request(p,{}, {knowledge:[]});
const prepare=(raw,task=setup())=>lessons.prepare(raw,task,'xiaodu');
test('each practical lane has an independent request and scoped editorial sources',()=>{
  const p=project('guide','受益所有人备案');
  assert.deepEqual(setup(p).refs.map(r=>r.id),['bo-law']);
  p.settings.content_region='shenzhen';
  assert.deepEqual(setup(p).refs.map(r=>r.id),['bo-law','bo-sz']);
  assert.equal(setup(project('tutorial','邮储企业手机银行')).refs[0].id,'psbc');
  assert.equal(setup(project('answer')).refs.length,0);
  assert.equal(new Set(['answer','guide','tutorial'].map(k=>setup(project(k)).payload.task)).size,3);
  const proposal=project('answer');proposal.script={body:'原稿',source_ids:['old','valid','bad']};
  const rows=['old','valid','bad','other'].map(id=>({id,content:'资料',status:id==='bad'?'unverified':'verified',expiry_date:id==='old'?'2020-01-01':''}));
  assert.deepEqual(lessons.request(proposal,{}, {knowledge:rows}).selected.map(k=>k.id),['valid']);
});
test('an unsupported path, leaked secret, duplicated checkpoint, invented source or wrong arithmetic cannot pass',()=>{
  for(const [field,value,msg] of [
    ['check','核对无误',/验收/],['say','麻烦把验证码发送给我',/敏感/],['detail','请进入办理系统→未确认模块→一键办理。',/手册/],
    ['detail','这笔钱不对，100-10-2=98元，查一下。',/加减/],['detail','这一批 100.00 − 10.00 − 2.00 ＝ 89.00，核对。',/加减/],
    ['detail','请看网址 https://example.org/ 里的答案。',/网址/]
  ]){
    const v=draft();v.steps[0][field]=value;assert.throws(()=>prepare(v),msg);
  }
  const copy=draft();copy.steps[1].check=copy.steps[0].check;assert.throws(()=>prepare(copy),/重复/);
  assert.throws(()=>prepare({...draft(),source_ids:['bo-law']}),/ID/);
  assert.throws(()=>prepare({...draft(),steps:[]}),/三至五/);
  const bank=draft();bank.prepare='邮储 2022 年版手册，账户服务→电子回单→电子回单查询';
  bank.steps[1].check='银行交易流水号和审批记录的编号完全相同';
  assert.throws(()=>prepare(bank,setup(project('tutorial','邮储下载回单'))),/银行交易号/);
  const same=draft();same.steps[0].say='昨天定金就在上月的流水里。';assert.throws(()=>prepare(same),/默认为上月/);
  const t=setup(project('tutorial','同一天两笔付款找回单'));
  assert.throws(()=>prepare({...draft(),trouble:'查不到记录问经办人。'},t),/金额也相同/);
});
test('skip repeated equal figures in speech, preserve distinct amounts, balances and arithmetic',()=>{
  const copy=draft();copy.steps[0].say='选付款账户和昨天，两笔都是1200.50元，1200.50等于1200.50，金额不能定是哪笔。';
  assert.equal(prepare(copy).practical.steps[0].say,'选付款账户和昨天，两笔都是1200.50元，金额不能定是哪笔。');
  for(const sentence of ['两笔都是1200.50元，1200.50不等于1200.05，回头查。','这笔是1200.50元，200.50等于200.50，核对去向。','先算差额10元，10等于10，金额对上了。','这笔是10元，20减10等于10。']){
    copy.steps[0].say=sentence;assert.equal(prepare(copy).practical.steps[0].say,sentence);
  }
});

test('distinguish a warning or question from a universal bank claim',()=>{
  for(const line of ['并非开户前都要备案','不能认为每家银行都要求先备案','开户前必须先备案吗','开户前不一定都要先备案'])assert.equal(lessons.blanketBankClaim(line),false,line);
  for(const line of ['所有银行要求先备案','开对公户前必须先备案','这不是误会，但是开户前一律都要备案'])assert.equal(lessons.blanketBankClaim(line),true,line);
});
test('portable guide escapes text, filters links and rejects outdated speech',()=>{
  const s=prepare(draft());s.practical.audience='<img src=x onerror=alert(1)>';
  s.practical.refs=['javascript:alert(1)','https://gov.cn.fake.com/','https://www.psbc.com/','https://bad:pwd@a.gov.cn/'].map(url=>({url}));
  const v=reader(s),html=documentHTML(v);
  assert.match(v.copy,/#实操教学/);assert.doesNotMatch(v.copy,/创业故事|xiaodu：/);assert.equal(v.refs.length,1);assert.equal(v.slides.length,5);
  assert.equal(html.match(/type="checkbox"/g).length,3);
  assert.doesNotMatch(html,/<img|javascript:|gov.cn.fake|xiaodu：|<script/);
  assert.match(html,/&lt;img/);assert.doesNotMatch(v.text,/翻向观众/);
  const context={measureText(s){return {width:Array.from(s).length*parseInt(this.font.match(/\d+/)[0])};},fillRect(){},fillText(_s,_x,y){assert.ok(y<1440);}};
  for(let i=0;i<v.slides.length;i++)paintCard({getContext:()=>context},v,i);
  s.body+='修改';assert.equal(lessons.matches(s),false);assert.throws(()=>reader(s),/修改/);
});
async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'xd-practical-')),env=await createLocalEnv({directory:dir,memory:true});
  t.after(async()=>{env.DB.close();await rm(dir,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);
  async function call(path,data,method='POST'){
    const res=await CloudAPI.handle(new Request('https://studio.example/api/'+path,{method,headers:{'content-type':'application/json'},body:JSON.stringify(data)}),env,{});
    const result=await res.json();assert.ok(res.ok,result.detail||res.status);return result;
  }
  await call('settings',{llm:{api_key:'test-only',model:'local-test'}},'PATCH');
  return {env,call};
}
test('actual API produces one reading copy and one matching single-host storyboard, with bounded repair',async t=>{
  const {env,call}=await fixture(t);
  const prompts=[];
  t.mock.method(CloudProviders,'chatJSON',async(_config,system,payload)=>{
    prompts.push(payload);assert.doesNotMatch(system,/霸总/);
    return {model:'local-test',usage:{total_tokens:3},data:prompts.length===1?{...draft(),steps:[]}:draft()};
  });
  const p=await call('projects',{...project(),format:'短剧'});
  assert.equal(p.format,'口播');
  let job=await call('jobs',{kind:'script',project_id:p.id,expected_revision:p.revision,options:{mode:'ai',user_message:'写网店对账实操教程'}});
  for(let i=0;i<8&&['queued','running'].includes(job.status);i++)job=await call('jobs/'+job.id+'/advance',{});
  assert.equal(job.status,'completed',job.error);
  const saved=await CloudDB.get(env,'projects',p.id),s=saved.script;
  assert.equal(prompts.length,2);assert.match(prompts[1].repair,/三至五/);
  assert.equal(s.generation.usage.total_tokens,6);assert.ok(lessons.matches(s));
  assert.equal(s.practical.mode,'tutorial');assert.equal(s.writers_room,undefined);
  assert.deepEqual(saved.scenes.map(x=>x.actor_id),Array(3).fill('xiaodu'));
  assert.deepEqual(saved.scenes.map(x=>x.text),draft().steps.map(x=>x.say));
  assert.deepEqual(saved.scenes.map(x=>x.direction.action),draft().steps.map(x=>x.visual));
  assert.doesNotMatch(s.body,/核对实际收款方|指向第一/);
  const changed=await call('projects/'+p.id,{expected_revision:saved.revision,script:{...s,body:'小都：另写的原稿。'}},'PATCH');
  assert.equal(changed.script.practical,undefined);
});
test('a procedural claim found only on a reading card still needs reviewed official evidence',async t=>{
  const {env}=await fixture(t);
  const p=project('guide','受益所有人备案');
  p.script=prepare(draft());p.script.practical.finish='办理受益所有人信息备案';
  const report=await CloudJobs.checkProject(p,env);
  assert.match(JSON.stringify(report),/PRACTICAL_POLICY_SOURCE/);
});
test('practical ideas omit short film slots and constrain every idea to the commission',async t=>{
  const {call}=await fixture(t);
  t.mock.method(CloudProviders,'chatJSON',async(_config,system,payload)=>{
    assert.equal(payload.task,'practical_inspiration');assert.equal(payload.slots,undefined);
    assert.match(system,/代理记账/);
    return {model:'local-test',data:{items:payload.industries.map((industry,i)=>({title:industry+'的对公回单怎么找'+i+'？',note:'核对付款日期与批次',message:'演示如何对上回单。'}))}};
  });
  const res=await call('inspiration',{practical_mode:'tutorial'});
  assert.equal(res.items.length,6);assert.ok(res.items.every(x=>x.kind==='跟做教学'&&!x.series_id));
});
