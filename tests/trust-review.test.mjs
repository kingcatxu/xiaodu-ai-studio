import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudStoryCraft as craft} from '../worker/story-craft.js';
import {CloudWorkflow} from '../worker/workflow.js';

const project={format:'短剧',settings:{story_workflow_version:2,content_type:'business_story'}};
const findings=(body,options={})=>craft.quality({...project,script:{body},...options}).checks
  .filter(item=>/^CRAFT_(?:TRUST_|CLICHE_PROMISE|PROMO_ENDING)/.test(item.code));

test('the writing guide asks for a decision visible to a business owner without mandating a CTA',()=>{
  for(const format of ['口播','短剧']){
    const guide=craft.writingGuide({...project,format});
    assert.match(guide.trust,/老板.*动作/);
    assert.match(guide.trust,/若邀请咨询.*公开/);
  }
  assert.equal(craft.writingGuide(project,{content_type:'knowledge_explainer'}).trust,undefined);
});

test('advise only, once per risk, with the edited scene and its actual script line',()=>{
  const scenes=['我找子都核对了那笔回单。','我们在税务局有熟人。','保证百分百节税。','保过！',
    '评论区打出你的账号 1234567890。','认准子都，专业、靠谱、让您放心。'].map((text,i)=>({
      id:'s'+i,text,direction:{line:i+4},visible_actor_ids:['xiaodu','owner'],actor_id:i?'xiaodu':'owner'
  }));
  const draft={...project,script:{body:'小都：旧稿，旧口号。'},scenes};
  const before=structuredClone(draft);
  const result=CloudWorkflow.quality(draft).findings.filter(f=>/^CRAFT_(?:TRUST_|CLICHE_PROMISE|PROMO_ENDING)/.test(f.code));
  assert.deepEqual(result.map(f=>[f.code,f.scene_id,f.line]),[
    ['CRAFT_TRUST_ENDORSEMENT','s1',5],['CRAFT_TRUST_PROMISE','s2',6],
    ['CRAFT_TRUST_PRIVACY','s4',8],['CRAFT_TRUST_SLOGAN','s5',9]
  ]);
  assert.ok(result.every(f=>f.level==='warning'&&f.stage==='script'&&f.field==='body'&&f.evidence&&f.suggestion));
  assert.doesNotMatch(JSON.stringify(result),/1234567890/);
  assert.deepEqual(draft,before);
  assert.deepEqual(findings('小都：保证保过。',{settings:{}}),[]);
  assert.deepEqual(findings('小都：保证保过。',{scenes:[{text:'回单我已经核过了。'}]}),[]);
});

test('service promises, endorsements and public requests are specific warnings, also in a spoken CTA',()=>{
  const host={format:'口播',settings:{...project.settings,ending_strategy:'soft_cta'}};
  const cases={
    PROMISE:['百分之百保过！','交给我，包办上岸！','保证帮你省税三成。','这个月底包过。','先别急。我们承诺全额退税。','我们不承诺节税，但保你上岸。'],
    ENDORSEMENT:['子都是官方指定的代理机构。','我们局里有关系。','我在税务局有人。','一万家客户一致好评。','客户满意度百分之百！'],
    PRIVACY:['把发票原件拍照发到评论区。','大家把银行账号贴在公屏上。','评论区留下手机号。','在评论区晒出你的账单。','把发票号和回单发在留言区。','评论区留账号。'],
    SLOGAN:['子都财税，专业靠谱。','找子都，放心又省心！','我们就是最专业的！']
  };
  for(const [code,examples] of Object.entries(cases))for(const message of examples){
    const result=findings('老板：委托子都帮我核对这笔。\n小都：'+message,host);
    assert.deepEqual(result.map(f=>[f.code,f.line]),[['CRAFT_TRUST_'+code,2]],message);
  }
});

test('questions, refusals, quoted sales pitches, concrete handoffs and normal business facts stay quiet',()=>{
  const examples=[
    '老板：你们敢保证百分百节税吗？\n小都：谁都不能保证。','老板：能不能保过\n小都：先等回执。',
    '老板：那家公司说包过。\n小都：这话我可不敢说。','老板：保证节税。\n小都：我们不能这么承诺。',
    '小都：举个反例，税务局有熟人。','小都：那句“我们是官方指定的代理机构”，我不会说。',
    '小都：有人说百分之百包过。别信。','小都：不保证节税，更不承诺保过。','小都：我们不是官方指定机构，也没有内部渠道。',
    '小都：你把这份材料交给官方指定的网站。','小都：保证金到账我就告诉你，退税还得另外核。',
    '小都：别把发票和账号贴在评论区。','小都：不要在评论区打出身份证号。','老板：我需要把发票原件发评论区吗？',
    '小都：评论区只说卡在哪一步，发票自己留好。','小都：评论区聊聊发票问题。','小都：发票已核对。我把差异发给你。',
    '小都：请在评论区说说你遇到的发票问题。','老板：回单号对上了，这下我放心了。','老板：小都，你核出的差额让我放心了。','老板：小都，真靠谱。',
    '老板：我请子都办迁址。\n小都：申请已递交，待回执到了我再给你看。','小都：好，等你电话。'
  ];
  for(const body of examples)assert.deepEqual(findings(body),[],body);
});
