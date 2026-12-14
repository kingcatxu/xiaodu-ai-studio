import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CloudScriptPolish as polish} from '../worker/script-polish.js';

const words=['货都给他了，电话你替我打。','别急，您看签收单。','老客户了，还能赖掉三万？','等他签字再销账，现在没确认。','我能不急吗？','我把签收和对账分开写了。','电话给我，我去问。'];
const reply='我认他的字。这张单子上哪有他的字？';
const ending='把电话给我，我来问，丢脸我也认。';
function play(){
  const lines=words.map((text,i)=>({speaker:i%2?'xiaodu':'owner',text,action:'留在柜台前'}));
  return {input:{lines,requirements:'写一集老板委托小都核对账目的经营短剧',cast:[{id:'owner'},{id:'xiaodu'}],
    readings:[{speaker:'owner',line:1,reaction:'不能出现在选稿任务中',alternative:'演员试读未获准发表'}]},
    edited:{lines,notes:'',warnings:[],count:0},scope:{check:()=>[]},fits:()=>true,base:{adaptive_polish:true}};
}
const change=(line,text,issue='reply',original=words[line-1])=>({issue,edits:[{line,text,original}]});
function select(versions,line,text,quote,next='done'){
  const choice=versions.A[line-1].text===text?'A':'B';
  assert.equal(versions[choice][line-1].text,text);
  return {choice,line,quote,faithful:true,distinct:true,next};
}
async function exercise(ctx,replies){
  const keys=[];
  const output=await polish.run({...ctx,ask:async(kind,{payload,signature})=>{
    keys.push(kind);
    assert.match(signature,/^[a-f0-9]{64}$/);
    assert.doesNotMatch(JSON.stringify(payload),/演员试读未获准发表|不能出现在选稿任务中/);
    const answer=replies[kind];
    assert.ok(answer,'unexpected paid slot '+kind);
    return polish.snapshot(kind,typeof answer==='function'?answer(payload):answer);
  }});
  assert.deepEqual(keys,Object.keys(replies));
  return output;
}
test('only new standalone two-person commissions with explicit opt-in can start the loop',async()=>{
  for(const patch of [{adaptive_polish:false},{adaptive_polish:undefined},{revision_note:'润色'},{original_script:'原稿'},
    {original_drama_text:'老稿'},{series_context:{series:{id:'s'}}},{conversation_context:[{}]}]){
    const ctx=play();Object.assign(ctx.base,patch);
    assert.equal(await exercise(ctx,{}),ctx.edited);
  }
  for(const fn of [o=>o.cast.push({id:'other'}),o=>o.cast.pop(),o=>o.lines[1].locked=true,
      o=>o.requirements='保留原文',o=>o.requirements='只改最后一句',o=>o.requirements='请别精修']){
    const ctx=play();fn(ctx.input);
    assert.equal(await exercise(ctx,{}),ctx.edited);
  }
});
test('the second pass starts from the winning text and the final patch is relative to the submitted draft',async()=>{
  const ctx=play();
  const result=await exercise(ctx,{
    writer_polish1:change(2,reply),
    writer_vote1:v=>select(v,2,reply,'我认他的字','choice'),
    writer_polish2:p=>{
      assert.equal(p.feedback.issue,'choice');assert.equal(p.play[1].text,reply);
      return change(7,ending,'choice');
    },
    writer_vote2:v=>{
      assert.equal(v.A[1].text,reply);assert.equal(v.B[1].text,reply);
      return select(v,7,ending,'丢脸我也认','opening');
    }
  });
  assert.equal(result.polish.stop,'limit');
  assert.deepEqual(result.polish.changes.map(c=>c.line),[2,7]);
  assert.deepEqual(ctx.input.lines.map(x=>x.text),words);
  assert.deepEqual(result.lines.map(x=>x.speaker),ctx.input.lines.map(x=>x.speaker));
});
test('a vote cannot approve a rewrite with an old phrase, invented quote, wrong line or no material difference',async()=>{
  for(const patch of [{quote:'电话给我'},{quote:'这话没人说过'},{line:1},{faithful:false},{distinct:false},{choice:'tie'},{choice:'neither'}]){
    const output=await exercise(play(),{writer_polish1:change(7,ending),writer_vote1:v=>({...select(v,7,ending,'丢脸我也认'),...patch})});
    assert.deepEqual(output.polish.changes,[]);
    assert.deepEqual(output.lines.map(row=>row.text),words);
  }
});
test('retain the winning first pass on a tied or invalid second ballot, never expose rejected text',async()=>{
  for(const vote of [{choice:'tie',distinct:false,faithful:true,line:0,quote:'',next:'reply'},{choice:'invalid'}]){
    const result=await exercise(play(),{writer_polish1:change(2,reply),writer_vote1:v=>select(v,2,reply,'认他的字','choice'),
      writer_polish2:change(7,ending,'choice'),writer_vote2:vote});
    assert.deepEqual(result.polish.changes,[{line:2,before:words[1],after:reply}]);
    assert.ok(!JSON.stringify(result).includes('丢脸'));
  }
});
test('an attempt to undo the accepted line is a previously seen play, not another paid vote',async()=>{
  const result=await exercise(play(),{writer_polish1:change(2,reply),writer_vote1:v=>select(v,2,reply,'认他的字','service'),
    writer_polish2:change(2,words[1],'service',reply)});
  assert.equal(result.polish.stop,'repeat');
  assert.equal(result.lines[1].text,reply);
});
test('a new amount, a changed condition, an overclaim, a stale original and an overlong edit all fail before a paid vote',async()=>{
  for(const [candidate,cause] of [[change(3,'老客户能赖掉三十万？'),'terms'],[change(4,'这就销账，不用等他签了。'),'evidence'],
    [change(2,'对方已经确认，保证能办妥。'),'evidence'],[change(2,reply,'reply','内容已经失效。'),'mismatch'],[change(7,ending),'timing']]){
    const ctx=play();
    if(cause==='timing'){ctx.base.speech_budget={max:20};ctx.fits=()=>false;}
    const retained=await exercise(ctx,{writer_polish1:candidate,writer_polish2:p=>{
      assert.ok(p.feedback.reason);assert.deepEqual(p.play.map(l=>l.text),words);
      return {issue:'ready',edits:[]};
    }});
    assert.equal(retained.polish.history[0].result,cause);
    assert.equal(retained.polish.stop,'ready');
    assert.deepEqual(retained.polish.changes,[]);
  }
});
