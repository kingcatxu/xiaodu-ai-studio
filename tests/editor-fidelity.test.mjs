import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudWritersEditor as editor} from '../worker/writers-editor.js';

function scene(original){
  return {lines:[
    {speaker:'owner',text:'后厨的账您帮我看看，供货商还等着我回电话呢。'},
    {speaker:'xiaodu',text:original,action:'翻到附件末页'},
    {speaker:'owner',text:'送货单是我亲手签的，车来了我就下去了。'},
    {speaker:'xiaodu',text:'送货单背面，我亲眼看到了催款记录。'},
    {speaker:'owner',text:'我去找那天的值班表，咱们把经手人再核清楚。'},
    {speaker:'xiaodu',text:'您给他打电话，我跟着记，看看两边说法能不能对上。'}
  ]};
}
function check(before,after,allowed){
  const input=scene(before),source=structuredClone(input);
  const result=editor.apply(input,{edits:[{line:2,original:before,text:after}]});
  assert.equal(result.count,Number(allowed),before+' → '+after+' '+result.warnings);
  assert.equal(result.lines[1].text,allowed?after:before);
  assert.deepEqual(source,input);
  assert.equal(result.lines[1].action,source.lines[1].action);
  if(!allowed)assert.ok(result.warnings.length);
}

test('editing cannot turn a question, pending choice or possible outcome into a settled result',()=>{
  for(const [before,after] of [
    ['款已经到账了？','款已经到账了。'],
    ['还得问对方认不认这个价。','对方认价了。'],
    ['我去问客户同不同意。','客户同意了。'],
    ['这还得等平台查。','平台退款了。'],
    ['等对方确认再发货。','咱们直接发货吧。'],
    ['等对方确认再发货。','货先发，再等对方确认。'],
    ['先让客户盖章，我才敢递材料。','材料给我，我这就递。'],
    ['如果对方批准，我再签字。','款项说好了，我再签字。'],
    ['等客户确认再交货。','等客户签收再交货。']
  ])check(before,after,false);
});

test('the edited testimony must still belong to the same person and time',()=>{
  for(const [before,after] of [
    ['这张是您亲自签的。','这张是我亲自签的。'],
    ['我亲手收了那箱货。','他当场收了那箱货。'],
    ['我听说那天有人补签。','我亲眼看到那天有人补签。'],
    ['谁经手的？','您瞧，送货单是我亲手签的。'],
    ['谁经手的？','我亲眼看到了催款记录，等我翻出来。']
  ])check(before,after,false);
});

test('colloquial edits preserve established results, questions, conditions and roles',()=>{
  for(const [before,after] of [
    ['保证金你先留着。','这保证金，您先攥手里。'],
    ['货款已经到账。','货款已到账了。'],
    ['客户已经签字。','嗯，客户已签字了。'],
    ['我去找客户核实。','这事我找客户确认。'],
    ['我听说有人补签。','您亲眼看到他补签了？'],
    ['您亲自签的。','你自己签的呀。'],
    ['等客户确认再发货。','客户点头，咱再把货发走。'],
    ['等您签字再递。','您签完字我再递。'],
    ['对方同意了没有？','对方同意了没？'],
    ['能不能办成，我不敢保证。','谁敢保证办得成？'],
    ['这我不能保证。','我可不敢打包票。']
  ])check(before,after,true);
});

test('one change to a condition cancels both halves of an exchange',()=>{
  const input=scene('待客户核实后再交付。');
  const edits=['您帮我看看后厨那本账，他们等我回话呢。','货交出去吧。']
    .map((text,i)=>({line:i+1,original:input.lines[i].text,text}));
  const result=editor.apply(input,{edits});
  assert.equal(result.count,0);
  assert.deepEqual(result.lines,input.lines);
  assert.match(result.warnings[0],/前提/);
});
