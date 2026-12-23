import test from 'node:test';
import assert from 'node:assert/strict';
import { CloudDrama } from '../worker/drama.js';
import { CloudDramaWriting } from '../worker/drama-writing.js';

const brief=[
  '“千里接单” 的建筑公司之谜 #税务普法短剧，讲的是税务代理帮企业拆分业务、用空壳公司虚开发票、卡小规模纳税人优惠临界点避税，最终被稽查查处的过程。',
  '三个异常信号',
  '业务与注册地脱节：三家建筑公司注册在深圳，业务却全在两千多公里外，路费成本不合常理。',
  '开票金额卡线：每家企业每年开票额都压在 500 万临界点附近，明显在蹭小规模纳税人优惠。',
  '开票 IP 相同：多家公司开票 IP 完全一致，暴露了背后是同一人在操作。',
  '顺着这些线索，稽查人员发现企业注册地址全是空壳，资金快进快出，扣掉手续费后都流进了税务代理的账户。面对检查，她先辩称 “都是客户需求、合理筹划”，最终承认 “就是想多挣点钱”。',
  '⚖️ 处理结果： 税务代理已依法移送公安机关，139 家下游企业由税务机关同步立案检查。'
].join('\n');

test('a list of case facts cannot lock the writers room to three imaginary speakers',()=>{
  for(const text of [
    brief,brief.replaceAll('\n','\r\n').replace('开票 IP 相同','开票IP相同'),
    '案件背景：开店。\n- **疑点一**：租金未付。\n2. 证据：租约。\n三、检查结果：已退租。',
    '创作要求：写短剧。背景：收档。线索一：小票丢了。线索二：钱箱没锁。结论：待查。'
  ]){
    assert.deepEqual(CloudDrama.parse(text),[]);
    assert.equal(CloudDramaWriting.isDraft(text),false);
    assert.equal(CloudDramaWriting.adopt(null,{user_message:text}),'');
  }
});

test('adopt genuine dialogue from the handoff or alongside case notes, including one-off roles',()=>{
  const lines=[
    {speaker:'稽查员',text:'这几张票谁开的？'},
    {speaker:'税务代理',text:'我开的。'},
    {speaker:'项目经理',text:'工地上没见过这三家公司。'}
  ];
  const script=lines.map(({speaker,text})=>speaker+'：'+text).join('\n');
  const mixed=brief+'\n'+script+'\n⚖️ 处理结果：已移送。\n开票 IP 相同：只作线索。';
  assert.deepEqual(CloudDrama.parse(mixed),lines);
  assert.equal(CloudDramaWriting.isDraft(mixed),true);
  assert.equal(CloudDramaWriting.adopt({options:{user_message:brief},result:{reply:script}},{}),script);
  assert.equal(CloudDramaWriting.adopt(null,{user_message:mixed}),mixed);
});
