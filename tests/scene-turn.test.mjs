import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudSceneTurn as scene} from '../worker/scene-turn.js';
import {CloudWritersRoom} from '../worker/writers-room.js';

const request=()=>({payload:{task:'写对白',output_schema:{properties:{commission:{},facts:{},body:{},roles:{}},required:[]},crisis:{title:'破产危机'}}});
const cast=[{id:'owner'},{id:'xiaodu'}];
const play=[
  {speaker:'owner',text:'那年就是这卡，救了我的店。'},
  {speaker:'xiaodu',text:'那年的钱，当晚就到了。这次呢？'},
  {speaker:'owner',text:'周一。房租明天就得交。'},
  {speaker:'xiaodu',text:'我把这两天能用的，单列在这里了。'},
  {speaker:'owner',text:'海报撤了。房东那儿，我去。'}
];
const quotes={defense:'救了我的店',turn:'那年的钱，当晚就到了。',price:'海报撤了。'};

test('a new scene puts playable material before the inventory, without overriding original scripts and selected formats',()=>{
  const draft=request();
  assert.ok(scene.plan(draft,{},'经营短剧',true));
  assert.deepEqual(draft.payload.output_order,['commission','cause','facts','body','roles']);
  assert.deepEqual(draft.payload.output_order,draft.payload.output_schema.required);
  assert.deepEqual(draft.payload.output_schema.properties.cause.required,['defense','turn','price']);
  for(const base of [{original_script:{body:'旧稿'}},{original_drama_text:'旧稿'},{series_context:{series:{id:'choice'}}},{conversation_context:['a']},{revision_note:'重新打磨'}]){
    const r=request();
    assert.equal(scene.plan(r,base,'',true),false);
    assert.deepEqual(r,request());
  }
  assert.equal(scene.plan(request(),{},'只改结尾',true),false);
  assert.equal(scene.plan(request(),{},'',true,'comparison'),false);
  const other=request();delete other.payload.crisis;
  assert.equal(scene.plan(other,{},'',false),false);
});
test('treatment notes stay out of the storyboard and cannot create dialogue jumps',()=>{
  const draft=CloudWritersRoom.snapshot('writer_draft',{cause:{...quotes,private_context:'private'}},()=>({}));
  assert.deepEqual(draft.cause,quotes);
  const r=request();r.payload.output_schema.properties.decision={};
  scene.direct(r,{cause:draft.cause,cast});
  assert.ok(r.payload.output_schema.properties.payoff);
  assert.ok(!JSON.stringify(r).includes(quotes.price));
  const stage=CloudWritersRoom.snapshot('writer_stage',{payoff:quotes},()=>({}));
  assert.deepEqual(scene.index(stage.payoff,play),{version:1,defense:{line:1,quote:quotes.defense},turn:{line:2,quote:quotes.turn},price:{line:5,quote:quotes.price}});
  const old=request();scene.direct(old,{cast});
  assert.ok(!old.payload.output_schema.properties.payoff);
});
test('a partial, ambiguous, out of order, wrong speaker or fabricated quote never becomes a marker',()=>{
  for(const bad of [{turn:'房租明天就得交。'},{price:''},{price:'去。'},{defense:quotes.price},{turn:'原来资金早就断了。'},{price:'a'.repeat(37)}]){
    assert.equal(scene.index({...quotes,...bad},play),undefined);
  }
  assert.equal(scene.index(quotes,[...play,play[0]]),undefined);
  assert.equal(scene.index(quotes,[...play,{speaker:'lawyer',text:'慢点。'}]),undefined);
  assert.equal(scene.index(quotes,[...play].reverse()),undefined);
});
test('number-heavy fiction can be restructured, with explicit amounts and time still protected',()=>{
  const lines=[{text:'三张，八万三千，八万三千。'},{text:'今天有8.6万、312笔、6.24万元、九个月。'},{text:'明早房租三万元。'}];
  const brief='明早交三万元房租。';
  const reason=scene.audit(brief,lines);
  assert.match(reason,/6组/);
  assert.equal(scene.audit(lines.map(r=>r.text).join(''),lines),'');
  assert.equal(scene.audit('',play),'');
  assert.equal(scene.audit('有六百张卡',[{text:'一张、两笔、一份、一单、六百张。'}]),'');
  assert.equal(scene.preserved({lines,requirements:brief},{lines:[{text:'明早。'},{text:'三万元。'}]},reason,{}),true);
  for(const text of ['明早。','后天交三万元。']){
    const issue={};
    assert.equal(scene.preserved({lines,requirements:brief},{lines:[{text},{text:'我去。'}]},reason,issue),false);
    assert.match(issue.reason,/期限/);
  }
  assert.equal(scene.preserved({lines,requirements:brief},{lines},reason,{}),false);
});

import {CloudCrisisDrama as drama} from '../worker/crisis-drama.js';
test('consumer prepayment checks follow the risk and service, not the length of a pass',()=>{
 const brief='健身房资金链断了，濒临破产。老板想办周年预售。';
 const speaker='xiaodu';
 assert.match(drama.plan(brief).consumer,/停止收取预付款/);
 for(const text of ['老会员续费可以照开。','只卖两家老店季卡和十次课。','今晚只卖老店卡。']){
   assert.match(drama.check(brief,[{speaker,text}]).join(''),/第二十二条/);
   assert.equal(drama.check(brief,[{speaker:'owner',text}]).length,0);
 }
 for(const text of ['风险会影响履约，先停止收款，不卖季卡。','咱们不卖卡了，也别让他继续卖季卡。','先查旧卡还能上多少课。']){
   assert.deepEqual(drama.check(brief,[{speaker,text}]),[]);
 }
 const trade='工厂接外贸预收款，资金链断裂';
 assert.equal(drama.plan(trade).consumer,undefined);
 assert.deepEqual(drama.check(trade,[{speaker,text:'预售可以照开。'}]),[]);
});
test('a suspiciously compressed tax timeline goes back to the editor for a question, not a verdict',()=>{
 const brief='老板拿着退货单来找子都，怕逃税坐牢。';
 const script=[{speaker:'owner',text:'昨晚翡翠场熟客转款，申报没报，追缴通知刚到。'}];
 assert.match(drama.plan(brief).refund,/退货自查/);
 assert.match(drama.check(brief,script).join(''),/先后/);
 assert.equal(drama.tableRead(brief,script,[1]).length,0);
 assert.deepEqual(drama.check(brief,[{speaker:'owner',text:'去年的账申报漏了，追缴通知刚到。昨晚又成交一笔。'}]),[]);
 assert.deepEqual(drama.check('不写逃税，普通客户要求退款',script),[]);
});
test('calculation questions recognise the owner doing the maths or an explicit limit to the evidence',()=>{
 const brief='让小都算给他看', missing=(...texts)=>scene.missingCalculation(brief,texts.map(text=>({text})));
 assert.equal(missing('课表满了。','我不卖卡了。'),true);
 assert.equal(missing('留十二万交租。','账上只有八万。'),false);
 assert.equal(missing('单价还没给，算不出差额。'),false);
 assert.equal(scene.missingCalculation('不用算账，就要两个人对戏',play),false);
 assert.equal(scene.missingCalculation('他们的打算是什么',play),false);
});
test('a request for a cash calculation budgets for the same debt before dramatic material; it is not added to every crisis',()=>{
  const calc=request();
  scene.plan(calc,{},'健身房资金链断了，让小都算给他看。',true);
  assert.deepEqual(calc.payload.output_order.slice(1,4),['cash_scene','cause','facts']);
  assert.deepEqual(calc.payload.output_schema.properties.cash_scene.required,['due','usable','work']);
  const other=request();
  other.payload.crisis.title='逃税刑责';
  scene.plan(other,{},'算给他看。',true);
  assert.ok(!other.payload.output_order.includes('cash_scene'));
  assert.ok(!CloudWritersRoom.snapshot('writer_draft',{cash_scene:{work:'private'}},()=>({})).cash_scene);
});
