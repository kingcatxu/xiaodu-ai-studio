import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CloudBusinessDecision as Decision} from '../worker/business-decision.js';
import {CloudSceneReview as Review} from '../worker/scene-review.js';
import {CloudWritersRoom as Room} from '../worker/writers-room.js';
import {CloudWritersEditor as Editor} from '../worker/writers-editor.js';

function request(extra={}){
  return {payload:{task:'',user_message:'我想让小都帮我核算换厂成本。',...extra,
    output_schema:{properties:{assistant_note:{},commission:{},facts:{},turn:{},title:{},body:{}}}}};
}
test('only a first handoff can bring an original business request through a chat-shaped revision',()=>{
  const handoff={revision_note:'按刚才的委托动笔'};
  assert.equal(Decision.plan(request(handoff),true),undefined);
  const initial=request(handoff);
  assert.equal(Decision.plan(initial,true,true),'comparison');
  const {properties,required}=initial.payload.output_schema;
  assert.deepEqual(required,Object.keys(properties));
  assert.equal(required.indexOf('exchange_test')+1,required.indexOf('body'));
  assert.ok(Object.values(properties).every(Boolean));
  for(const extra of [{original_drama_text:'已有剧本'},{original_script:{body:'旧稿'}},{rehearsal:{}},{series_context:{previous:['上集']}}])
    assert.equal(Decision.plan(request({...handoff,...extra}),true,true),undefined);
});
test('a personal stake changes the service requested at review time, never the stored dialogue',()=>{
  const first=request({user_message:'老客户救过我的厂子，这张欠条我开不了口。'});
  const mode=Decision.plan(first,true);
  assert.equal(mode,'relationship');
  assert.ok(!first.payload.output_schema.properties.pivot);
  const edit={payload:{task:'核对',rebuild:true,output_schema:{properties:{service:{}}}}};
  Decision.review(edit,mode);
  assert.match(edit.payload.output_schema.properties.service.description,/措辞/);
  assert.match(edit.payload.task,/口气/);
  assert.equal(Decision.plan(request({user_message:'不要人情戏，核对单据。'}),true),undefined);
  const v=Room.snapshot('writer_draft',{body:['owner：这笔账我来问。'],exchange_test:'排练文字'},x=>({body:x.body}));
  assert.doesNotMatch(JSON.stringify(v),/排练文字/);
});
test('closed assignments flag invented time in the title or dialogue without treating decimal prices as times',()=>{
  const question='今晚报名，只用这些条件。';
  const checks=Review.deadlines(question,'今晚十点，报不报？',[{text:'今晚十点就截止。'},{text:'今晚三点五元。'},{text:'今天22:30前得回去。'}]);
  assert.equal(checks.length,2);
  assert.match(checks[0],/标题.*十点/);
  assert.match(checks[1],/第3句.*22:30/);
  assert.deepEqual(Review.deadlines(question+'今晚十点关单。','今晚十点关单',[]),[]);
  assert.deepEqual(Review.deadlines('随便编一场戏','明天十点截止',[]),[]);
});
test('an exact preprinted assertion can be read aloud without asserting actual payment or accepting an invented reply',()=>{
  const input={requirements:'只用这些事实。单上印着“本场全部费用已结清”，租金还没到账。',cast:[{id:'owner'},{id:'xiaodu'}],
    lines:[{speaker:'owner',text:'请帮我核对租金。'},{speaker:'xiaodu',text:'租金还没到账，不能急着盖章。'}]};
  const accept=text=>Review.verify({title:'租金',commission:'核对租金',service:'核对文字',turn:'还没到账',
    lines:input.lines.map((line,i)=>({...line,text:i?text:line.text,action:''}))},input,Room.scopeOf(input.requirements),Editor.quantities);
  const read='再往下看，印着“本场全部费用已结清”。';
  assert.ok(accept(read+'租金还没到账，不能急着盖章。'));
  assert.ok(accept('单上印的是“本场全部费用已结清”。注意“全部费用”四个字，租金还没到账，不能急着盖章。'));
  for(const count of ['“全部费用”五个字','“发票作废”四个字','“全部费用”四个字，另收四百元'])
    assert.equal(accept(count+'。租金还没到账，不能急着盖章。'),false);
  for(const text of [read+'租金已经到账。',read+'客户已同意。','这页印着“租金已经结清”。','本场全部费用已结清。'])
    assert.equal(accept(text),false,text);
});
