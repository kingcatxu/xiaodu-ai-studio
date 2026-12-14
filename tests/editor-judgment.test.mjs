import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudSceneReview as scene} from '../worker/scene-review.js';
import {CloudWritersEditor as editor} from '../worker/writers-editor.js';

const input=(...words)=>({
  requirements:'',cast:[{id:'owner'},{id:'xiaodu'}],
  lines:words.map((text,i)=>({speaker:i%2?'xiaodu':'owner',text,action:''}))
});

test('track the decision across the scene even if the adviser repeats the brief',()=>{
  const story=input('车队我想卖了。','您叫我算外包每月能省多少。','路费都省了。','我把上月油费列好了。','那就签了。');
  const [note]=scene.locate(story);
  assert.equal(note.line,4);
  assert.match(note.question,/第2句.*差额/);
  assert.deepEqual(scene.locate({...story,requirements:'锁定第4句'}),[]);
  assert.deepEqual(scene.locate({...story,requirements:'只改动作'}),[]);
});

test('pair premature action with its missing condition and do not flag a conditional reply or a phone acknowledgement',()=>{
  const story=input('这批活你帮我收个尾。','嗯，我明白了，谁收货的？','甲方。','票先开给甲方。','可对方不答应。','如果乙方才是采购方，先核实关系，没回传前不开票。','行。');
  const notes=scene.locate(story);
  assert.equal(notes.length,1);
  assert.equal(notes[0].line,4);
  assert.match(notes[0].question,/第6句/);
  story.lines[3].text='票先开给甲方吗？';
  assert.deepEqual(scene.locate(story),[]);
  story.lines[3].text='别先开给甲方。';
  assert.deepEqual(scene.locate(story),[]);
  story.lines[5].text='老板们，一定要记住。';
  assert.equal(scene.locate(story)[0].line,6);
});

test('a scene rewrite sees only the brief numbers in its reference list, not output limits or draft embellishments',()=>{
  const draft=input('今天开单，收了八十元，另送两瓶。','别算送的。');
  draft.requirements='写12到16句。今天收八十元，抵扣零元，收八十元。只凭这些证据。';
  const request=scene.revision(draft,{},editor.request(draft));
  assert.deepEqual(request.payload.brief_terms,['今天','八十元','零元']);
  assert.ok(request.payload.lines[0].fixed_terms.includes('两瓶'));
  assert.match(request.payload.task,/不添新算式结果/);
});

test('a changed freight unit cancels the whole exchange, but an in-context colloquial reply survives',()=>{
  const story=input('钱先等等。','三车货都签收了。','能结吧？','我对完再说。');
  const run=text=>editor.apply(story,{edits:[
    {line:2,original:story.lines[1].text,text},
    {line:3,original:story.lines[2].text,text:'货都接了，怎么还不结？'}
  ]});
  for(const word of ['三箱','三台','三吨','三瓶','三盒','三辆']){
    const bad=run(word+'货都签收了。');
    assert.deepEqual(bad.lines,story.lines);
    assert.equal(bad.count,0);
    assert.match(bad.warnings[0],/第2句.*单位/);
  }
  assert.equal(run('三车货，倒是都签收了。').count,2);
  assert.equal(editor.quantities('三万成本，打七成。'),'三万|七成');
});

test('rejection diagnostics distinguish structural failures and do not expose discarded dialogue',()=>{
  const story=input('请核今天这批货款一万元。','订单还没核实。');
  story.requirements='请核今天这批货款一万元。';
  const normal={title:'请核货款',commission:'核货款',turn:'缺订单',service:'核单',lines:story.lines};
  const reject=(mutate,pattern)=>{
    const candidate=structuredClone(normal),diagnostic={};
    mutate(candidate);
    assert.equal(scene.verify(candidate,story,{check:()=>[]},editor.quantities,diagnostic),false);
    assert.match(diagnostic.reason,pattern);
    assert.doesNotMatch(diagnostic.reason,/不要显示/);
  };
  reject(c=>c.lines[1].speaker='owner',/人物/);
  reject(c=>c.lines[0].text='今天请核货款。',/金额/);
  reject(c=>c.lines[1].text='不要显示，三万六。',/第2句.*数字/);
  reject(c=>c.lines[1].action='不要显示，付了一毛。',/动作/);
  reject(c=>c.lines[1].text='不要显示，保证通过。',/承诺/);
  reject(c=>c.lines[1].text='不要显示，客户已经付款。',/办理结果/);
});
