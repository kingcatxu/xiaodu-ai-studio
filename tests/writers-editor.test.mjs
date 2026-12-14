import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudWritersEditor as editor} from '../worker/writers-editor.js';

function scene(){
  return {
    commission:'招牌厂请子都协助催收药房的货款。',
    service:'按分店逐家核对，先请款已回签的部分。',
    facts:['药房仅确认前九家五万四。','第十家须问过方总。'],
    turn:'方总想把人情话收回来，又不肯亲口说。',
    cast:[{id:'owner',name:'方总',role:'委托人'},{id:'xiaodu',name:'小都',role:'外部顾问'}],
    lines:[
      {speaker:'owner',text:'药房那六万，你替我催吧。',action:'把手机递给小都'},
      {speaker:'xiaodu',text:'他们只签了九家，五万四。',action:'展开回签明细'},
      {speaker:'owner',text:'开业那天，我跟他客气了几句。',action:'抠着桌边干胶'},
      {speaker:'xiaodu',text:'您能具体描述一下当时的情况吗？',action:'把手机放回桌面'},
      {speaker:'owner',text:'我说这块招牌算我送的。',action:'捏着胶看了看'},
      {speaker:'xiaodu',text:'我先去问，周四能不能到账？',action:'点开联系人'}
    ],
    readings:[
      {speaker:'owner',line:3,reaction:'不想承认自己夸了海口',alternative:'我就是跟他客气。'},
      {speaker:'xiaodu',line:4,reaction:'只能追问他说过什么',alternative:'那天，您原话怎么说的？'}
    ],
    requirements:'用口语写。'
  };
}
const edit=(input,n,text)=>({line:n,original:input.lines[n-1].text,text,reason:'口吻'});
function rejected(input,raw){
  const before=structuredClone(input);
  const result=editor.apply(input,raw);
  assert.equal(result.count,0);
  assert.deepEqual(result.lines,before.lines);
  assert.deepEqual(input,before);
  assert.ok(result.warnings.length);
  assert.ok(result.note);
}

test('table read asks for a bounded patch, without backstage profiles or stale feedback',()=>{
  const input=scene();
  input.cast[0].inner='不许带过去';
  input.lines[1].secret='不许带过去';
  input.readings[1].persona='不许带过去';
  input.readings.push({speaker:'owner',line:4,reaction:'不许带过去'});
  input.readings.push({line:0,reaction:'不许带过去'});
  input.lockedLines=[3];
  const before=structuredClone(input);
  const {prompt,payload}=editor.request(input);
  assert.deepEqual(input,before);
  assert.doesNotMatch(JSON.stringify(payload),/不许带过去/);
  assert.deepEqual(payload.lines.map(line=>line.line),[1,2,3,4,5,6]);
  assert.equal(payload.lines[2].locked,true);
  assert.equal(payload.readings.length,2);
  assert.equal(payload.readings[0].reaction,input.readings[0].reaction);
  assert.match(prompt,/知情范围/);
  assert.match(prompt,/删掉顾问/);
  assert.match(prompt,/代价/);
  assert.match(prompt,/readings/);
  const edits=payload.output_schema.properties.edits;
  assert.equal(edits.maxItems,2);
  assert.deepEqual(edits.items.properties.line.enum,[1,2,4,5,6]);
  assert.equal(edits.items.additionalProperties,false);
});

test('a targeted revision keeps all other speech and visible actions verbatim and hides feedback',()=>{
  const input=scene(),before=structuredClone(input);
  const text=input.readings[1].alternative;
  const r=editor.apply(input,{edits:[{...edit(input,4,text),reason:'不想承认自己夸了海口'}],note:'不想承认自己夸了海口'});
  assert.equal(r.count,1);
  assert.deepEqual(input,before);
  before.lines[3].text=text;
  assert.deepEqual(r.lines,before.lines);
  assert.doesNotMatch(JSON.stringify(r),/不想承认/);
  assert.deepEqual(r.warnings,[]);
  assert.match(r.note,/1 句/);
});

test('no changes are needed for a good script and unresolved issues can remain visible',()=>{
  const input=scene();
  const unchanged=editor.apply(input,{edits:[],note:''});
  assert.equal(unchanged.count,0);
  assert.deepEqual(unchanged.lines,input.lines);
  assert.deepEqual(unchanged.warnings,[]);
  const pending=editor.apply(input,{edits:[],note:'信息来历'});
  assert.match(pending.warnings[0],/哪里得知/);
  assert.deepEqual(pending.lines,input.lines);
});

test('stale, duplicate, unbounded or malformed suggestions leave the entire exchange alone',()=>{
  const input=scene(),first=edit(input,3,'我客气了几句。'),next=edit(input,4,'您怎么说的？');
  for(const raw of [null,'{}',{},[],{edits:'all'},{edits:[],body:'全换'},{edits:[null]},
    {edits:[first,first]},{edits:[first,next,edit(input,2,'不行。')]},
    ...[{...next,original:'旧句'},{...next,line:0},{...next,line:'4'},{...next,line:7},
      {...next,speaker:'owner'},{...next,action:'另起一幕'},{...next,op:'remove'}].map(item=>({edits:[first,item]}))]){
    rejected(input,raw);
  }
});

test('locked source or bounded changes apply to both the request and validation',()=>{
  for(const requirements of ['逐字保留这份原稿','一个字不改，原文不动','只改分镜','第4句别动','锁定第三至第五句','只重写第 6 句','不要改动台词','一个字也别动']){
    const input={...scene(),requirements};
    assert.equal(editor.request(input).payload.lines[3].locked,true,requirements);
    rejected(input,{edits:[edit(input,4,'您当时怎么说的？')]});
  }
  for(const input of [{...scene(),locked:true},{...scene(),lockedLines:[4]},{...scene()}]){
    if(!input.locked&&!input.lockedLines)input.lines[3].locked=true;
    rejected(input,{edits:[edit(input,4,'您当时怎么说的？')]});
  }
  const input={...scene(),requirements:'只改第四句，其他地方不动。'};
  assert.equal(editor.apply(input,{edits:[edit(input,4,'您当时怎么说的？')]}).count,1);
  input.requirements='不要逐字照搬，话要像熟人。';
  assert.equal(editor.apply(input,{edits:[edit(input,4,'您当时怎么说的？')]}).count,1);
});

test('quantities, dates, currency, percentages and their assignment to a line cannot drift',()=>{
  const input=scene();
  for(const [n,text] of [[2,'他们只签了九家，六万。'],[2,'他们签了五万四，九家。'],[2,'九家，五万四美元。'],
    [6,'我来问，周五能不能到账？'],[4,'您答应了一个工作日？'],[4,'让他们减20%。'],[4,'五百。'],[4,'￥３５。']]){
    rejected(input,{edits:[edit(input,n,text)]});
  }
  input.lines[1].text='折扣是5.4%，欠12,000元。';
  rejected(input,{edits:[edit(input,2,'折扣是5.4%，欠12,000万。')]});
  assert.equal(editor.apply(input,{edits:[edit(input,2,'折扣5.4%，还欠12,000元。')]}).count,1);
});

test('a proposed line may not impersonate another role or turn a pending step into a result',()=>{
  const input=scene();
  for(const text of ['',null,'……','小都：您怎么说的？','老板: 是的','（压低声音）您怎么说的？','好。\n哎。',
    '我让xiaodu来解释。',input.lines[4].text,'我保证不会有问题。','税务局说不用交税。','款已经到账了。','已经获批，办妥了。','客户已经签字。']){
    rejected(input,{edits:[edit(input,4,text)]});
  }
  rejected(input,{edits:[edit(input,6,'周四到账。')]});
  assert.equal(editor.apply(input,{edits:[edit(input,6,'周四能到账吗？我来催。')]}).count,1);
  assert.equal(editor.apply(input,{edits:[edit(input,4,'这我不敢保证。')]}).count,1);
});

test('actor reactions and another reader’s alternatives cannot be pasted into speech',()=>{
  const input=scene();
  for(const text of [input.readings[0].reaction,input.readings[1].reaction,input.readings[0].alternative]){
    rejected(input,{edits:[edit(input,4,'等等，'+text)]});
  }
});

test('replacing a long speech with a slogan cannot silently truncate most of the story',()=>{
  const input=scene();
  input.lines[3].text='您的意思我听明白了。可当时您说的是不要工钱还是招牌全送？工钱可以免，买料的钱还得跟板厂结。';
  rejected(input,{edits:[edit(input,4,'懂了。')]});
});

test('distinguish conditional 万一 from prices and rates while checking the rest of that clause',()=>{
  assert.equal(editor.quantities('催款先别发，万一这笔钱就是东店打来的呢？'),'');
  assert.equal(editor.quantities('万一客户只付一万一，剩下三千呢？'),'一万一|三千');
  assert.equal(editor.quantities('费率万一，首笔收一万一元。'),'万一|一万一元');
  assert.equal(editor.quantities('按万一的费率收。'),'万一');
  assert.equal(editor.quantities('万一这笔是他的，今天就收到两万元？'),'今天|两万元');
});
