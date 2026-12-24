import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudPlainSpeech as speech} from '../worker/plain-speech.js';

test('a direct question can be shorter without rewriting denials, conditions or role names',()=>{
  assert.equal(speech.smooth('小都：回单如何进行核对？'),'小都：回单怎么核对？');
  assert.equal(speech.smooth('片名如何查询：先进行检查。'),'片名如何查询：先检查。');
  for(const line of [
    '我不知道如何进行查询。','无论如何处理，都得先问她。','只有你知道如何填写。',
    '没核对过，就不能进行登记。','如果钱还没到，先进行检查。',
    '先进行检查登记，再给他回话。','这笔款项究竟流向了何处尚待查清。',
    '先问问她如何处理这笔钱，不要自己猜。'
  ])assert.equal(speech.smooth(line),line);
});

test('menu items, quoted text, company names and article numbers stay exact',()=>{
  for(const line of [
    '先点如何办理。','打开菜单，选择如何进行核对。','帮助中心 → 如何查询？',
    '请按【相关材料】。',"他说的是'在此提醒大家，先进行核对。'。",'页面显示待审核。',
    '您找的是未来赋能科技有限公司。','第三十二条，先进行核查。'
  ]){
    assert.equal(speech.smooth(line),line);
    assert.deepEqual(speech.notes(line),[]);
  }
});

test('a quote across shots stays out of both copyediting and review, without shifting later shots',()=>{
  const lines=['小都：她当时是这么说的，“我刚交了申请。','在此提醒大家，先进行核对。','我还没收到答复。”','小都：请将这张表交给我。','她说的相关材料是哪几样？'];
  const raw={body:lines.join('\r\n'),turns:lines.map((say,i)=>({actor:'a'+i,say}))};
  const result=speech.edit(raw);
  const expected=lines.with(3,'小都：请把这张表交给我。');
  assert.equal(result.body,expected.join('\r\n'));
  assert.deepEqual(result.turns,expected.map((say,i)=>({actor:'a'+i,say})));
  assert.deepEqual(speech.review(lines).map(row=>row.line),[5]);
  assert.equal(raw.body,lines.join('\r\n'));
});

test('locked rows and literal step labels survive targeted edits',()=>{
  const raw={
    body:[{actor_id:'a',text:'先进行核对。',locked:true},{actor_id:'b',text:'先进行核对。'}],
    steps:[{say:'如何进行查询？',label:'如何进行查询'},{say:'请将这张照片存好。',label:'留存'}]
  };
  for(const user_message of ['第一句别改','保持原句','只调整镜头'])assert.equal(speech.edit(raw,{},{user_message}),raw);
  const revised=speech.edit(raw);
  assert.equal(revised.body[0].text,'先进行核对。');
  assert.equal(revised.body[1].text,'先核对。');
  assert.equal(revised.steps[0].say,raw.steps[0].say);
  assert.equal(revised.steps[1].say,'请把这张照片存好。');
  assert.equal(revised.steps[1].label,'留存');
  assert.deepEqual(speech.edit(revised),revised);
});

test('the editor suggests specific wording and keeps the uncertainty in an investigation',()=>{
  const lines=['目前没有发现资金回流。','涉案货款尚未到账。','对方说申请尚待审核。'];
  const suggestions=speech.review(lines);
  assert.match(suggestions[0].tip,/资金回流.*谁付的.*没有发现/);
  assert.match(suggestions[1].tip,/钱还没到/);
  assert.match(suggestions[2].tip,/还得等他们审/);
  assert.deepEqual(suggestions.map(s=>s.line),[1,2,3]);
  assert.ok(suggestions.every(s=>s.tip.length<50));
  assert.equal(speech.edit({body:lines.join('\n')}).body,lines.join('\n'));
});

test('ordinary tutorials get relevant examples, never a sales or tax prompt',()=>{
  for(const [text,hint] of [
    ['温度达到临界值时会怎样？',/单位/],
    ['先将袖口进行清洗。',/洗一洗/],
    ['家里的玩具要进行收纳。',/放在哪/],
    ['现将有关事项通知如下。',/什么时候/]
  ]){
    const [tip]=speech.notes(text);
    assert.match(tip,hint);
    assert.doesNotMatch(tip,/票|税|转账|收钱|老板/);
  }
  for(const line of ['这个机械抓手是爸爸做的。','她通过考试拿到了有效期三年的证书。','资金回流，就是说钱转了一圈，又回到原来那个人手里。'])
    assert.deepEqual(speech.notes(line),[]);
});
