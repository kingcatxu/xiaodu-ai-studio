import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudCreative} from '../worker/creative.js';
import {CloudDramaWriting} from '../worker/drama-writing.js';
import {CloudStoryCraft} from '../worker/story-craft.js';
import {consultationGuide,consultationFor,suggestedComment} from '../web/douyin.js';
import {harness,project} from './creative-ui-harness.mjs';

const setup=()=>project('current',{format:'短剧',script:{title:'爸，钱先别转',summary:'补账的钱凑好了，为什么还不让签字？',body:'阿哲：两年的账打不开。\n小都：我保证包过。\n阿哲：真的？'},
  scenes:['两年的账打不开。','我保证包过。','真的？'].map((text,i)=>({id:'s'+i,text,actor_id:i===1?'xiaodu':'founderZhe',duration:5,visible_actor_ids:['founderZhe','xiaodu']}))});
const request=(user_message,extra={})=>CloudCreative.request(setup(),{user_message,...extra});

test('trust is performed in pitches, fresh drafts and approved-script revisions',()=>{
  for(const text of [CloudDramaWriting.discussionRule,CloudDramaWriting.storyRule(),CloudDramaWriting.storyRule({original:true})]){
    assert.match(text,/老板没说出口的顾虑/);
    assert.match(text,/替被误会的一方找出依据/);
    assert.match(text,/亲手复核/);
  }
  assert.match(CloudDramaWriting.storyRule({original:true}),/不补造报价/);
  for(const message of ['再打磨，让客户觉得子都靠谱','继续打磨 剧本的创作 引流 让客户觉得子都靠谱，厉害，放心！','再优化，让老板放心']){
    const payload=request(message);
    assert.equal(payload.output_schema.properties.operations.maxItems,0);
    assert.deepEqual(payload.capabilities.operations,[]);
    assert.match(payload.task,/亲手复核/);
    assert.equal(CloudCreative.permitsMedia(message,'video'),false);
  }
  for(const [text,opts] of [['怎么改剧本才能让客户放心？'],['打磨这个镜头，让老板放心'],['优化置顶评论文案，引流'],['优化引流文案的标题'],['只优化最后一句，客户更放心'],['继续打磨让老板放心',{target:{type:'scene',id:'s0'}}]]){
    assert.doesNotMatch(request(text,opts).task,/本轮只打磨整集剧本/,text);
  }
});

test('inbound advice follows the public topic, never relays private records or borrows the live script for an older film',()=>{
  const p=setup();
  for(const [title,key] of [['公司更名','更名'],['代账交接','交接'],['网店的账套','补账'],['外卖账单与平台结算','门店对账'],['工程款','工程对账'],['代收货款','运单'],['装修增项','工程对账'],['跨境电商的运费','货代']]){
    const draft={title,description:'机密姓名，私人电话，银行交易。'};
    const guide=consultationGuide(draft);
    assert.equal(guide.keyword,key);
    assert.equal(suggestedComment(draft),guide.comment);
    assert.match(guide.reply,/？/);
    assert.doesNotMatch(JSON.stringify(guide),/机密姓名|私人电话|银行交易/);
    assert.ok(!guide.comment.includes(guide.reply));
    assert.match(guide.next,/约个/);
  }
  assert.equal(consultationFor(p).guide.keyword,'补账');
  assert.match(consultationGuide({title:'三万只礼盒，四点开机',description:'网店想找子都办公司更名。'}).comment,/哪一批包装/);
  const old={project_id:p.id,project_revision:p.revision-1,result:{douyin_draft:{title:'公司更名',description:'做了一半，接下来呢？'}}};
  assert.equal(consultationFor(p,old).guide.keyword,'更名');
  old.result.douyin_draft.description='owner：旧账\nxiaodu：帮你补账。';
  assert.equal(consultationFor(p,old).guide,null);
  assert.equal(consultationGuide({title:'新故事',description:'这回谁知道？'}),null);
});

test('preview surfaces line-level risks and prepares a rewrite without sending, billing or erasing user input',async()=>{
  const h=harness(),p=setup();
  p.workflow.quality={findings:CloudStoryCraft.quality(p).checks};
  h.box.p=p;h.box.preview=consultationFor(p);
  h.run('state.project=p; renderEditor()');
  assert.match(h.run('chatResultMarkup()'),/引流与接待/);
  h.run('renderConsultation(p,preview)');
  const panel=h.node('#dialogBody');
  assert.match(panel.textContent,/第 2 句/);
  assert.match(panel.textContent,/补账/);
  assert.match(panel.textContent,/仅供接待/);
  h.box.navigator={clipboard:{writeText:async text=>{assert.equal(text,h.box.preview.guide.comment);}}};
  await h.run("copyConsultation('comment')");
  const context={project:p.id,revision:p.revision};
  h.box.ctx=context;
  h.run("state.chatDrafts[p.id]='未发完'");
  await assert.rejects(h.run('prepareConsultationRewrite(ctx)'),/保留/);
  assert.equal(h.run('state.chatDrafts[p.id]'),'未发完');
  h.run("state.chatDrafts[p.id]=''");
  await h.run('prepareConsultationRewrite(ctx)');
  const message=h.run('state.chatDrafts[p.id]');
  const payload=request(message,{target:h.plain('state.chatTargets[p.id]')});
  assert.match(payload.task,/本轮只打磨整集剧本/);
  assert.equal(CloudCreative.permitsMedia(message,'video'),false);
  assert.deepEqual(h.posts('/jobs'),[]);
  h.run("renderConsultation(p,{...preview,current:false},true)");
  assert.doesNotMatch(panel.textContent,/第 2 句|填入剧本/);
});
