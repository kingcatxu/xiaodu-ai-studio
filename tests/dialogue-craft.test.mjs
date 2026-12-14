import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudDialogueCraft as D} from '../worker/dialogue-craft.js';
import {CloudWritersRoom as Room} from '../worker/writers-room.js';
import {CloudWritersEditor as E} from '../worker/writers-editor.js';
import {CloudSceneReview as S} from '../worker/scene-review.js';

test('polishing recognizes accepted quantities and prop gestures without accepting new sales or amounts',()=>{
  const request='精修整集对手戏，不要编新证据';
  const original='老板：出库清单写一百盒。\n小都：签的是八十盒，差二十盒。';
  const cues=(text,action='')=>S.extraDetails(request,[{text,action}],original);
  assert.deepEqual(cues('一百盒，收了80盒，差二十盒。','老板拎起一盒又放下。'),[]);
  assert.match(cues('一盒没送。')[0],/一盒/);
  assert.match(cues('给我。','老板指着一箱货。')[0],/一箱/);
  assert.match(cues('给我。','工坊又补送一盒。')[0],/一盒/);
  assert.match(cues('客户多给了一百元。')[0],/一百元/);
  assert.match(S.extraDetails(request,[{text:'货值一百元。'}])[0],/一百元/);
  assert.equal(S.extraDetails('给我写个故事',[{text:'四盒'}],'不加新证据').length,0);
});

test('the specific decision drives the writing brief without suggesting a business outcome',()=>{
  assert.match(D.commission('要不要把门店迁到新楼？'),/改变决定/);
  assert.match(D.commission('合伙人催着付款。'),/亲自替他/);
  assert.doesNotMatch(D.commission('谁来管这家店'),/续租|付款|已答应/);
});
test('the editor sees protected terms per line and a failed proposal identifies the affected line',()=>{
  const input={requirements:'明天交两万块，不得增加新证据',cast:[{id:'owner'},{id:'xiaodu'}],lines:[
    {speaker:'owner',text:'咱明天交两万块，够吗？',action:''},
    {speaker:'xiaodu',text:'我得核过才知道。',action:''},
    {speaker:'owner',text:'那你核吧。',action:''}
  ]};
  const edit=E.request(input);
  assert.deepEqual(edit.payload.lines.map(row=>row.fixed_terms),[['明天','两万块'],[],[]]);
  assert.deepEqual(S.revision(input,Room.scopeOf(input.requirements),edit).payload.lines,edit.payload.lines);
  const bad=E.apply(input,{edits:[{line:1,original:input.lines[0].text,text:'那咱交两千块？'}]});
  assert.match(bad.warnings[0],/第1句.*数字/);
  const diagnostic={};
  const candidate={title:'交付',turn:'要等答复',service:'核过再交',commission:'核对',lines:structuredClone(input.lines)};
  candidate.lines[1].text='老板：不该说的那一句。';
  assert.equal(S.verify(candidate,input,Room.scopeOf(input.requirements),E.quantities,diagnostic),false);
  assert.match(diagnostic.reason,/第2句.*格式/);
  assert.doesNotMatch(diagnostic.reason,/不该说/);
});

test('review directs a table read of real trouble spots without changing the original lines',()=>{
  const lines=[
    {speaker:'owner',text:'新客都在楼下排着呢。'},
    {speaker:'xiaodu',text:'您是说新客都在楼下排着呢？'},
    {speaker:'owner',text:'要不你说说我该怎么做？'},
    {speaker:'xiaodu',text:'这次的抓手就在咱们的门口。'},
    {speaker:'owner',text:'好，就按你说的办。'}
  ];
  const saved=structuredClone(lines);
  assert.deepEqual(D.examine(lines).map(n=>[n.line,n.kind]),[[2,'echo'],[4,'office'],[5,'yield']]);
  assert.deepEqual(D.notes(lines,[4]).map(n=>n.line),[2,5]);
  assert.deepEqual(lines,saved);
  assert.doesNotMatch(JSON.stringify(D.notes(lines)),/新客|楼下/);
});
test('quotation, everyday speech and a pointed question do not automatically become errors',()=>{
  assert.deepEqual(D.examine([{text:'你每次都跟我说“形成闭环”，可我欠的租呢？'},
    {text:'这件事我是真没把握。'},{text:'所以，我要替他瞒着你？'},{text:'行，电话我来打。'}]),[]);
  assert.deepEqual(D.examine(null),[]);
  assert.equal(D.examine([{speaker:'xiaodu',text:'第一点，您需要了解这项服务的具体办理流程和公司实际情况，另外还需要重新核对之前留下的那些资料。'}])[0].kind,'lecture');
  assert.equal(D.examine([{speaker:'xiaodu',text:'你签了这张纸，银行绝对不会找你。'}])[0].kind,'certainty');
  assert.equal(D.examine([{speaker:'xiaodu',text:'我就核这同一批。'}])[0].kind,'assignment');
  assert.equal(D.examine([{speaker:'owner',text:'大家一定要认真。'}])[0].kind,'close');
  assert.equal(D.examine([{speaker:'xiaodu',text:'按管理口径看，得留到下月。'}])[0].kind,'office');
  assert.equal(D.examine([{speaker:'xiaodu',text:'还是您自己决定吧。'}])[0].kind,'handback');
  assert.equal(D.examine([{speaker:'owner',text:'这事你定，我先走了。'}]).length,0);
});
test('a draft exchange stays outside the public response, actor notes and voice copy',()=>{
  const raw={body:['owner：我得走。','xiaodu：再等一下。'],exchange:{offer:'未采用的对白',response:'备选反应'}};
  const snapshot=Room.snapshot('writer_draft',raw,s=>({body:s.body}));
  assert.equal(snapshot.body,'owner：我得走。\nxiaodu：再等一下。');
  assert.doesNotMatch(JSON.stringify(snapshot),/未采用|备选反应/);
});
test('only explicit paired rewrites get a rehearsal plan, never a copied source or an extra cast',()=>{
  const source='owner：我答应客户了。\nxiaodu：准备怎么回他？\nowner：我也没想好。\nxiaodu：电话给我。';
  const plan=(revision_note,body=source)=>D.rehearsal({revision_note,original_script:{body}});
  const brief='请打磨整集剧本的对手戏';
  assert.match(plan(brief).approach,/换位/);
  assert.doesNotMatch(JSON.stringify(plan(brief)),/电话给我/);
  for(const text of ['只改这一句','逐字照读','打磨整集对手戏，原文不动','改一下抬头','不写对手戏，整集照原样'])assert.equal(plan(text),null);
  assert.equal(plan(brief,source+'\nother：我来。'),null);
  assert.equal(plan(brief,source.replaceAll('owner','xiaodu')),null);
});
test('new episodes keep the standard writer, an explicit whole-episode rewrite adds an exchange',()=>{
  const ids=['owner','xiaodu'];
  const base={actors:ids.map(id=>({id})),user_message:'老板要关店，问小都能省多少。',
    output_schema:{properties:{casting:{maxItems:2,items:{properties:{actor_id:{enum:ids}}}},source_ids:{type:'array'}}}};
  const draft=extra=>Room.draft({...base,...extra},{projects:[],topics:[]},true).payload;
  const original_script={body:'owner：我想关店。\nxiaodu：客人怎么办？\nowner：老店接。\nxiaodu：接得过来吗？'};
  for(const args of [{},{original_script,revision_note:'只改最后一句'}]){
    const output=draft(args);
    assert.equal(output.rehearsal,undefined);
    assert.equal(output.output_schema.properties.exchange,undefined);
    assert.doesNotMatch(output.task,/rehearsal|exchange/);
  }
  const revised=draft({original_script,revision_note:'请打磨整集剧本的对手戏'});
  assert.match(revised.rehearsal.decision,/省下/);
  assert.ok(revised.output_schema.required.includes('exchange'));
});
test('offstage, locked and stale attendance never reach the director as shared reaction cues',()=>{
  const cast=[{id:'xiaodu'},{id:'owner'}];
  const base={actors:cast,output_schema:{properties:{scene_directions:{}}}};
  const lines=[{speaker:'xiaodu',text:'请您再看一遍那张凭证。'},{speaker:'owner',text:'原来是我的名字。'}];
  const all=cast.map(r=>({actor_id:r.id,present:[{from:1,through:2}],private_context:'私下消息'}));
  const invoke=(requirements,roles=all,oldCount=0)=>Room.staging(base,{cast,lines,requirements},lines,roles,oldCount).payload;
  assert.equal(invoke('').acting_beats.length,1);
  assert.doesNotMatch(JSON.stringify(invoke('')),/私下消息/);
  assert.equal(invoke('锁定第2句').acting_beats,undefined);
  assert.equal(invoke('',[all[0],{actor_id:'owner',present:[{from:2,through:2}]}]).acting_beats,undefined);
  assert.equal(invoke('',all,3).acting_beats,undefined);
  assert.equal(invoke('',all,2).acting_beats.length,1);
});
