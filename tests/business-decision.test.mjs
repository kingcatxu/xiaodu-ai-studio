import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CloudBusinessDecision as Decision} from '../worker/business-decision.js';
import {CloudWritersRoom as Room} from '../worker/writers-room.js';
import {CloudSceneReview as Review} from '../worker/scene-review.js';
import {CloudWritersEditor as Editor} from '../worker/writers-editor.js';

const lines=['今天就把仓库退了。','存货搬哪儿？','另一家店有地方。','运费我替你核过，得加钱。','先别退，我去量量地方。'].map((text,i)=>({speaker:i%2?'xiaodu':'owner',text}));
const cast=[{id:'owner'},{id:'xiaodu'}];
const proof={goal:'把仓库退了',obstacle:'存货搬哪儿',intervention:'运费我替你核过',choice:'我去量量地方',open:'change'};
const point=d=>Decision.index(Decision.snapshot({...proof,...d}),lines);
const input={cast,lines,requirements:''};
const base={actors:cast,output_schema:{properties:{scene_directions:{},story_design:{},summary:{}}}};

test('director indexes unique lines from the final play, not draft numbering',()=>{
  const p=Room.staging(base,input,lines).payload;
  assert.ok(p.output_schema.required.includes('decision'));
  const s=Room.snapshot('writer_stage',{decision:{...proof,reasoning:'不保存'},summary:'不剧透'},raw=>raw);
  assert.deepEqual(s.decision,proof);
  assert.deepEqual(point(),{goal:1,obstacle:2,intervention:4,choice:5,open:'换个办法，哪些钱真会多收或少花？还有哪笔开销跟着走？'});
  assert.equal(point({choice:'地方'}).choice,null);
  assert.equal(point({intervention:'另一家店有地方'}).intervention,null);
  assert.equal(point({choice:'今天就把仓库退了'}).choice,null);
  assert.equal(point({goal:'改编的台词'}).goal,null);
  assert.equal(point({open:'__proto__'}).open,'');
  assert.equal(point({open:'未知'}).open,'');
  assert.equal(Decision.index(proof,lines.slice(1)).intervention,3);
});
test('never assign ambiguous, invented, missing or wrong-cast references',()=>{
  const bad=Decision.snapshot({goal:'存货搬哪儿？',choice:null,intervention:'按原话补一个结局',open:'<html>'});
  assert.equal(Decision.index(bad,lines),undefined);
  assert.equal(Decision.index(proof,lines,{id:'fork'}),undefined);
  assert.equal(Decision.index(proof,[...lines,{speaker:'third',text:'好。'}]),undefined);
  assert.equal(Decision.snapshot({goal:3,obstacle:'',choice:[],open:'cost'}),undefined);
  const blank=Decision.snapshot({goal:'',obstacle:'',intervention:'',choice:'',open:'none'});
  assert.deepEqual(Decision.index(blank,lines),{goal:null,obstacle:null,intervention:null,choice:null,open:''});
  for(const series of [{id:'fork'},{dual:true},{id:'choice'}]){
    const s=Room.staging({...base,series_context:{series}},input,lines);
    assert.equal(s.payload.output_schema.properties.decision,undefined);
  }
});
test('a planned payment and premature paid entry are flagged for the reader, never auto-edited',()=>{
  const plan={speaker:'owner',text:'明早给厂里打款，我拿票去。'};
  const check=(text,first=plan)=>Decision.pendingEntry([first,{speaker:'xiaodu',text}]);
  assert.equal(check('那我这就记成货款已付。').line,2);
  assert.equal(check('我先标“退款已付、货待收”。',{speaker:'owner',text:'今晚交接前，我得亲手把钱递给他。'}).line,2);
  for(const s of ['没付之前别先写已付。','我先记待付款。','等我核实到账再说，先写已付就麻烦了。','付款后我再写已付。','现在登记为已付？'])assert.equal(check(s),undefined,s);
  assert.equal(check('我先标记为已退。',{speaker:'owner',text:'我已经退给他了。'}),undefined);
  assert.equal(Decision.pendingEntry([plan,{speaker:'owner',text:'钱已经到账了。'},{speaker:'xiaodu',text:'现在记成已付。'}]),undefined);
});
test('replying and taking responsibility are different, including when a later line clarifies them',()=>{
  const risky={speaker:'owner',text:'这行等对方回话再销。'};
  assert.equal(Decision.pendingReply([...lines,risky]).line,6);
  assert.equal(Decision.pendingReply([risky,{text:'那要是对方不认呢？'}]),undefined);
  for(const text of ['等他答复后再核一次。','对方回复就能当他同意？','我可不能等对方回话再销。','他明确同意后再销账。'])
    assert.equal(Decision.pendingReply([{text}]),undefined);
  assert.equal(point({open:'authority'}).open,'');
});
test('a decision is never a source for a rewrite, a sequel or ordered source text',()=>{
  const fresh=extra=>({payload:{user_message:'接了能多挣多少？',...extra,output_schema:{properties:{assistant_note:{},commission:{},facts:{},title:{},body:{}}},task:''}});
  for(const x of [{original_script:{}},{revision_note:'只改一处'},{original_drama_text:'原稿'},{series_context:{previous:[{}]}},{series_context:{series:{id:'choice'}}}]){
    const item=fresh(x);
    Decision.plan(item,true);
    assert.equal(item.payload.output_schema.properties.pivot,undefined);
  }
  const generic=fresh({});
  Decision.plan(generic,false);
  assert.equal(generic.payload.output_schema.properties.pivot,undefined);
  for(const message of ['接下来能多挣多少？','帮忙算算这笔外包究竟划不划算','算清代工成本','换供应商能省多少？','两种付款方式哪种更划算？']){
    const item=fresh({user_message:message});
    Decision.plan(item,true);
    assert.ok(item.payload.output_schema.properties.pivot,message);
    assert.ok(item.payload.output_order.indexOf('pivot')<item.payload.output_order.indexOf('body'));
  }
  for(const message of ['明天还定金，请小都把账清了。','帮我算算老客户的情分值几个钱。','别算利润，只谈承诺。','那笔尾款要催回来。']){
    const item=fresh({user_message:message,conversation_context:['能省多少？']});
    Decision.plan(item,true);
    assert.equal(item.payload.output_schema.properties.pivot,undefined);
  }
  const snap=Room.snapshot('writer_draft',{body:'owner：好。',pivot:'草拟的动作'},({body})=>({body}));
  assert.doesNotMatch(JSON.stringify(snap),/草拟/);
});
test('a receipt amount of zero can be spoken without yuan only with a matching monetary label',()=>{
  const original=['实收零元，会员卡扣款。','我看见了。'].map((text,i)=>({...lines[i],text,action:''}));
  const check=word=>Review.verify({lines:[{...original[0],text:word+'，会员卡扣款。'},original[1]],title:'收银单',turn:'看清收银单',commission:'核账',service:'核账'},
    {lines:original,requirements:'这笔是实收零元，会员卡扣款。',cast},{check:()=>[]},Editor.quantities,{});
  assert.ok(check('实收零'));
  for(const word of ['实收零件','实收零箱','实收零点五','实收零折','实收一毛','实收三万六','实收零元，余额零','实收零元，改成零'])assert.ok(!check(word),word);
});
