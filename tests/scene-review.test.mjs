import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudSceneReview as S} from '../worker/scene-review.js';
import {CloudWritersEditor as E} from '../worker/writers-editor.js';
import {CloudWritersRoom as W} from '../worker/writers-room.js';
import {extractScriptPreview} from '../worker/script-preview.js';
import {CloudDramaWriting} from '../worker/drama-writing.js';

test('closed briefs distinguish missing evidence from equivalent units',()=>{
  const brief='只有押金两万元，送货记录二十盒。只凭这些证据。';
  const check=text=>S.extraDetails(brief,[{text}]);
  assert.deepEqual(check('两万块，20盒。'),[]);
  assert.deepEqual(check('20000元，二十盒，两个问题。'),[]);
  assert.match(check('另有二十根立柱。')[0],/二十根/);
  assert.match(check('先等我十分钟。')[0],/十分钟/);
  assert.deepEqual(S.extraDetails('自行创作一次交锋。',[{text:'二十件商品'}]),[]);
});
test('long dialogue retains original authored line numbers when split for production',()=>{
  const lines=[{speaker:'owner',text:'我请你核这批货的签收数，今天的车已经在门口等着了。'.repeat(4)},
    {speaker:'xiaodu',text:'先让司机走。'}];
  const script={writers_room:{version:1},scene_directions:lines.map((r,i)=>({line:i+1,actor_id:r.speaker})),story_design:{beats:[{role:'turn',line:2}]}};
  const result=CloudDramaWriting.prepare(script,lines);
  const map=result.writers_room.shot_lines;
  assert.ok(map.length>2);
  assert.ok(map.slice(0,-1).every(n=>n===1));
  assert.equal(map.at(-1),2);
  assert.equal(map.length,result.scene_directions.length);
  assert.equal(result.story_design.beats[0].line,map.length);
  assert.equal(result.body.split('\n').slice(0,-1).map(s=>s.slice(s.indexOf('：')+1)).join(''),lines[0].text);
});

test('streaming a line array does not reveal notes, nested objects or partial escapes',()=>{
  const p='{"facts":["内部事项"],"turn":"未发出的结论","body":["owner：这份单谁签的？","xiaodu：';
  assert.deepEqual(extractScriptPreview(p+'我来\\u98'),{body:'owner：这份单谁签的？\nxiaodu：我来'});
  assert.deepEqual(extractScriptPreview(p+'我核。"],"title":"第一场"}'),{body:'owner：这份单谁签的？\nxiaodu：我核。',title:'第一场'});
  assert.deepEqual(extractScriptPreview('{"body":[{"title":"不显示","private":"私密"}]}'),{});
});
test('the critic flags contradictions and empty replies without inventing facts',()=>{
  const topics=S.locate({lines:['单上写全部结清。','那你说怎么办？','我签，这个先签。','大家记住，要注意。','肯定能批。','我试试。'].map(text=>({text,speaker:'owner'}))});
  assert.ok(topics.some(x=>x.line===2));
  assert.ok(topics.some(x=>x.line===5));
  assert.match(S.brief('只凭给定证据，不加新材料。').evidence,/封闭/);
  assert.doesNotMatch(S.brief('帮我编一集短剧').evidence,/封闭/);
});
test('a structural rewrite must preserve the business and the status of evidence',()=>{
  const input={requirements:'本场仅核本次委托，2到2句。',cast:[{id:'owner'},{id:'xiaodu'}],
    lines:[{speaker:'owner',text:'请核这笔货款8000元，另有押金500元。'},
      {speaker:'xiaodu',text:'回执没签，不能说对方已经同意。'},{speaker:'owner',text:'那我去问。'}]};
  const normal={title:'核这笔货款',commission:'核对货款和押金',turn:'发现回执没有签',service:'先确认回执',
    lines:input.lines.slice(0,2).map(r=>({...r,action:''}))};
  function check(mutate){
    const copy=structuredClone(normal);
    mutate(copy);
    return S.verify(copy,input,W.scopeOf(input.requirements),E.quantities);
  }
  assert.ok(check(()=>{}));
  for(const f of [
    c=>c.lines[0].text='请核这笔押金8000元，另有货款500元。',
    c=>c.lines[1].text='回执已签，对方已经同意。',
    c=>c.lines[1].action='展示到账99万元通知',
    c=>c.title='再退100万元',
    c=>c.lines[1].speaker='extra',
    c=>c.lines[0].text='我退货8000元。',
    c=>c.lines[0].text='退货。',c=>c.lines[0].text='老板：请核这笔货款8000元。'
  ])assert.equal(check(f),false);
});
test('missing structural fields cannot produce a memorized public report',()=>{
  assert.equal(S.snapshot({lines:[{text:'不完整'}]}),null);
  const snap=S.snapshot({lines:[{speaker:'owner',text:'订单我来。',action:'拿起订单',secret:'隐藏'}],reasoning:'隐藏'});
  assert.doesNotMatch(JSON.stringify(snap),/隐藏/);
});
