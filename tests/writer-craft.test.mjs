import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudWriterKnowledge as K} from '../worker/writer-knowledge.js';

const byId=rows=>Object.fromEntries(rows.map(({id,guide})=>[id,guide]));
const draft=(user_message,extra={})=>byId(K.select('writer_draft',{user_message,...extra}));
const review=text=>byId(K.select('writer_edit',{lines:[{line:1,speaker:'owner',text}]}));

test('a series rewrite keeps original words, branch memory and evidentiary scope together',()=>{
  const rows=K.select('writer_draft',{user_message:'保住客户关系，替老板核结算',
    original_script:{body:'上回您说过的话还算数吗？'},series_context:{previous:[{episode:1}]}});
  assert.ok(rows.length<=6);
  const brief=byId(rows);
  assert.ok(brief.Z03&&brief.F01&&brief.E03);
  assert.doesNotMatch(JSON.stringify(rows),/上回您说过/);
});

test('the same evidentiary boundary follows the transaction through review in several trades',()=>{
  for(const [brief,check] of [
    ['修理厂一单团购核销记录空着',/空白可能漏记/],
    ['设计公司新增的安装还没验收',/认价/],
    ['两家物流公司都想开票',/不能|别凭/],
    ['合伙人的股权怎么分',/实际投入/],
    ['替书店核登记名称',/经营者/]
  ]){
    const first=draft(brief).E03;
    assert.match(first,check);
    assert.ok(review(brief).E05.includes(first));
  }
});

test('whole script polishing can rehearse one exchange without exposing dialogue or overriding a lock',()=>{
  const notes=(line,revision_note='请重新打磨整集剧本')=>draft('打磨短剧',{
    original_script:{body:'owner：听我说。\nxiaodu：好。\nowner：'+line+'\nxiaodu：咱再想想。'},revision_note
  }).Z03;
  const cue=notes('咱们的快递都发货了。');
  assert.match(cue,/第3、4句/);
  assert.match(cue,/老板抢着纠正/);
  assert.doesNotMatch(cue,/快递/);
  assert.match(notes('那钱是代收的，谁说不能转给他？'),/换个说话人/);
  assert.match(notes('我答应了，生意还得合作。'),/说不下去/);
  for(const n of ['整集只改第3句','打磨全剧，台词不动','只改标题','整集只调时长','整集保留原对白'])
    assert.doesNotMatch(notes('我们已经发货了。',n),/试一种演法/);
});

test('the new explicit commission takes precedence over the proposed topic and stays local',()=>{
  const question='改成核对出资，老板的秘密绝不外传';
  const scoped=draft(question,{topic:{title:'供应商要开票'}});
  assert.match(scoped.E03,/实际投入/);
  assert.doesNotMatch(JSON.stringify(scoped),/秘密绝不外传/);
  assert.equal(draft('另写开票').E03,K.select('writer_draft',{topic:{title:'核对发票'}}).find(c=>c.id==='E03').guide);
  assert.doesNotMatch(draft('查利润').E03,/实际投入/);
  for(const kind of ['writer_first','writer_second','writer_retake_first','writer_retake_second']){
    assert.deepEqual(K.select(kind,{user_message:question,lines:[{text:'要求退货'}]}),K.select(kind));
  }
});

test('the writer does not force a quarrel, a guest or a single closed ending',()=>{
  const gentle=draft('只让陈姐和老周谈，别演霸总，开放式结局');
  assert.doesNotMatch(JSON.stringify(gentle),/小都|子都|先压着/);
  assert.match(gentle.S02,/不额外加争执/);
  assert.match(gentle.E02,/留给观众/);
  assert.match(draft('写一场轻喜剧',{series_context:{series:{id:'choice'}}}).E02,/留给观众/);
  assert.match(draft('改编这一集',{series_context:{series:{dual:true}}}).E02,/两条路/);
  assert.doesNotMatch(draft('不要开放式结局，别用双结局').E02,/留给观众|两条路/);
  assert.match(draft('不要写发票，只查增项报价').E03,/认价/);
  assert.doesNotMatch(draft('不要夸张金额，老板仍强势').S02,/不额外加争执/);
  assert.doesNotMatch(draft('写第一集系列短剧').E02,/留给观众/);
  assert.equal(draft('写第一集系列短剧').F01,undefined);
});
