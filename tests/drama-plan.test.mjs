import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudDrama} from '../worker/drama.js';
import {stageOriginal} from '../worker/script-rescue.js';

test('separate action paragraphs stay with the next performer and never enter the previous voice track',()=>{
  const parts=['《到账差额》','场景：两人坐在打包桌前。',
    '阿哲把电脑转到小都面前。','阿哲：少了十万！',
    '小都没有立刻接电脑，慢慢把单子推向阿哲。','小都：实际退了多少？',
    '他猛地抓起手机，笑容僵住。','阿哲：六万。我刚看完记录。'];
  for(const sep of ['\n\n','\r\n\r\n']){
    const source=parts.join(sep);
    const parsed=CloudDrama.parse(source);
    assert.deepEqual(parsed.map(line=>line.text),['少了十万！','实际退了多少？','六万。我刚看完记录。']);
    const restored=stageOriginal(source,parsed.map(l=>({...l,speaker:l.speaker==='小都'?'xiaodu':'founderZhe'})));
    assert.deepEqual(restored.scene_directions.map(d=>d.action),[parts[2],parts[4],parts[6]]);
    assert.equal(restored.body.includes('抓起'),false);
  }
  assert.equal(CloudDrama.parse('阿哲：我已经查过了。\n\n这笔钱没有退。\n\n小都：那你查的是什么？')[0].text,'我已经查过了。 这笔钱没有退。');
});

const original=[
  '【经营情景短剧：卖得越多，怎么越不赚钱？】',
  '场景：小餐馆收档后，柜台前摆着外卖小票、团购核销单和一盘没卖完的配菜。老周擦着桌子，阿岚拿着平板快步进来，两人同框。',
  '阿岚：周哥，今天团购套餐卖了86单，后台显示新客涨了不少！',
  '老周：好事啊，可我刚看收款，营业额是上去了，冰柜里的牛肉倒少了一大半。',
  '阿岚：套餐里不是写了“牛肉加量30%”吗？',
  '老周：可咱们定价的时候，按的是原价牛肉。今早供应商每斤涨了四块，配菜还免费续，单越多，窟窿越大。',
  '阿岚一愣，低头翻平板。',
  '阿岚：还真是，平台补贴今晚结束，实际到手价比昨天少了两块六。',
  '老周：流量来了是好事，但成本、售价、活动规则不一起算，忙到最后就是给锅气打工。',
  '小都走到两人旁边，指着小票。',
  '小都：做活动前，先把食材成本、平台费用、补贴期限和限量规则核一遍。爆单不怕，怕的是糊涂账。',
  '老周：那我今晚把套餐改成限量50份，牛肉加量做成加价购。',
  '阿岚：我同步改页面，明天再看复购和毛利。',
  '小都：对，吸引客户靠活动，留住利润靠明细。'
];
const script=original.join('\n');
test('spoken percentage ending in an ellipsis does not consume the next number',()=>{
  const input='老周：今天牛肉加量30%，一百三十克。';
  assert.equal(CloudDrama.check(input,[{speaker:'老周',text:'今天牛肉加量百分之三十……一百三十克。'}]).ok,true);
});
const lines=original.filter(s=>/^(阿岚|小都|老周)：/.test(s)).map(s=>{const [speaker,text]=s.split('：');return {speaker,text};});
const {parse,split,check,plan}=CloudDrama;

test('restaurant scene keeps all ten turns, never speaking headings or separate stage directions',()=>{
  for(const join of ['\n\n','\r\n','  ',' ',''])assert.deepEqual(parse(original.join(join)),lines);
  assert.deepEqual(parse(script.replaceAll('老周：','**老周（餐饮老板）：** ').replaceAll('阿岚：','阿岚(电商运营): ')),lines);
  assert.deepEqual(parse('### 开场\n- **小都**： （拿起手机）几点？\n> 【店主】： 08:30。\n镜头一：两人同框。'),[
    {speaker:'小都',text:'几点？'},{speaker:'店主',text:'08:30。'}
  ]);
  assert.deepEqual(parse('标题：餐饮。 场景：店内。 动作：举手。 台词：正在构思……'),[]);
  assert.deepEqual(parse('1. 主角：新店老板。\n2. 单集结构：老板接单，小都提醒。\n3. 剧情主线：创业过程中遇到的问题。'),[]);
  assert.deepEqual(parse('*老周*：原来一个人忙不过来。两人忙还亏？\nxiaodu：我们一起\n看下单子。'),[
    {speaker:'老周',text:'原来一个人忙不过来。两人忙还亏？'},{speaker:'小都',text:'我们一起 看下单子。'}
  ]);
});

test('a polished draft may add detail and change the wording, but cannot replace the conflict with slogans',()=>{
  const polished=parse(script.replace('86单','八十六单').replace('30%','百分之三十').replace('四块','4元')
    .replace('两块六','2.6元').replace('50份','五十份').replace('可我刚看收款','可你看看收银机上的小票，咱们忙了一晚上'));
  assert.equal(check(script,polished).ok,true);
  assert.equal(check(script,lines.map(({speaker,text})=>({speaker:speaker+'（演员）',text}))).ok,true);
  const compressed='老周：这86单，牛肉怎么空了？ 阿岚：套餐写着加量呀。 小都：配菜免费续，也算成本。 阿岚：补贴昨晚也结束了。 老周：今晚改限量，加量加价购。 小都：爆单先算到手价。';
  assert.equal(check(script,parse(compressed)).ok,false);
  for(const [a,b] of [['86单','68单'],['30%','20%'],['四块','三块'],['两块六','两块'],['50份','不限量']]){
    const result=check(script,parse(script.replace(a,b)));
    assert.equal(result.ok,false,a);assert.match(result.reason,/数字/);
  }
  assert.equal(check(script,lines.filter(l=>l.speaker!=='小都')).ok,false);
  assert.equal(check(script,lines.map((line,i)=>({...line,text:'晴朗天气'.repeat(10)+(i===0?'86单30%四元两块六50份':'')}))).ok,false);
});

test('long utterances split at punctuation, maintain speaker and line mapping, and reconstruct every byte',()=>{
  const first='分明是我一开始就跟你讲过这件事，别忘了我们的约定。';
  const second='我今天再次提醒你了，记得去门口把袋子放好，再去仓库清点本周剩余的库存。';
  const input=[{speaker:'owner',text:first+second,source:1},{speaker:'xiaodu',text:'好！',source:2}];
  const pieces=split(input);
  assert.deepEqual(pieces,[{...input[0],text:first},{...input[0],text:second},input[1]]);
  for(let n=1;n<=350;n++){
    const text='“'+('茶🍵，  𠮷'.repeat(Math.floor(n/3)))+'鱼'.repeat(n%3)+'！”';
    const parts=split([{speaker:'阿岚',text}]);
    assert.equal(parts.map(p=>p.text).join(''),text);
    assert.ok(parts.every(p=>p.speaker==='阿岚'&&p.text.isWellFormed()));
    assert.ok(plan(parts).line_seconds.every(seconds=>seconds>=2&&seconds<=15));
  }
});

test('a scene is scheduled unabridged with consecutive, balanced shot groups',()=>{
  const scene=plan(split(lines));
  assert.equal(scene.duration_seconds,81);
  assert.deepEqual(scene.parts.map(p=>p.duration_seconds),[42,39]);
  for(const input of [lines,Array(50).fill({speaker:'owner',text:'第一笔订单到了，来看看。'}),Array(60).fill({speaker:'owner',text:'好！'})]){
    const {parts,duration_seconds,line_seconds}=plan(input);
    assert.equal(line_seconds.length,input.length);
    assert.equal(line_seconds.reduce((a,b)=>a+b),duration_seconds);
    let next=1;
    for(const {first_line,last_line,duration_seconds:duration} of parts){
      assert.equal(first_line,next);assert.ok(last_line>=first_line&&last_line-first_line<10);
      assert.equal(duration,line_seconds.slice(first_line-1,last_line).reduce((a,b)=>a+b));
      assert.ok(duration<=45);next=last_line+1;
    }
    assert.equal(next,input.length+1);
  }
  assert.equal(plan(Array(50).fill({speaker:'owner',text:'第一笔订单到了，来看看。'})).parts.length,5);
  const balanced=plan(Array(11).fill({speaker:'owner',text:'好！'}));
  assert.equal(balanced.parts.length,2);
  assert.ok([5,6].includes(balanced.parts[0].last_line));
});

test('production limits fail explicitly, without silently clipping the tail of a scene',()=>{
  const one={speaker:'owner',text:'好'};
  assert.throws(()=>split(Array(61).fill(one)),/60/);
  assert.throws(()=>plan(Array(61).fill(one)),/60/);
  assert.throws(()=>plan([{...one,text:'字'.repeat(51)}]),/50/);
  assert.throws(()=>plan([{...one,text:'…'}]),err=>err.status===502&&err.drama_requires_rewrite);
  const full={...one,text:'字'.repeat(50)};
  assert.equal(plan(Array(40).fill(full)).duration_seconds,600);
  assert.throws(()=>plan(Array(41).fill(full)),/600/);
});
