import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudWritersDirector as director} from '../worker/writers-director.js';
import {CloudWritersRoom as room} from '../worker/writers-room.js';

test('numeric rehearsal only reveals the current speaker’s cue and heard lines',()=>{
  const input={lines:[{speaker:'owner',text:'小都，商场的账你帮我核过吗？'},
    {speaker:'xiaodu',text:'有六个灯箱没结，我要问下现场。'},
    {speaker:'owner',text:'八千元我认了，换下家店的活。'}],
    cast:[{id:'owner'},{id:'xiaodu'}]};
  const roles=input.cast.map(({id})=>({actor_id:id,present:[{from:1,through:3}]}));
  const cue=(id,line)=>director.rehearsal(input,roles,id,{line,index:0}).request.payload;
  assert.equal(cue('owner',1).own_cue,undefined);
  const second=cue('xiaodu',2);
  assert.equal(second.own_cue,input.lines[1].text);
  assert.deepEqual(second.fixed_terms,['六']);
  assert.doesNotMatch(second.task,/开场/);
  assert.doesNotMatch(JSON.stringify(second),/八千元|下家店/);
  assert.equal(cue('owner',3).own_cue,input.lines[2].text);
});

const actors=[{id:'owner',name:'老丁',role:'机加工厂老板'},{id:'xiaodu',name:'小都',role:'外部经办人'}];
const raw={
  title:'谁在替谁催款',commission:'核对两家经销商的往来',service:'找到签收底联',turn:'老板亲自回电话',
  body:['owner：车间又等着开工，他昨天还催着我送货。',
    'xiaodu：您交给我的对账单，最后一笔谁签的？',
    'owner：他来我厂里亲自提的货，我当场给的。',
    'xiaodu：当时有谁留下签字的底联吗？',
    'owner：我姐拿着呢。我前天刚跟她吵了一架。',
    'xiaodu：我替您先把已签收的那批核了。',
    'owner：你先别走。电话我自己打。'].join('\n'),
  facts:['全局隐藏证据'],source_ids:[],gestures:[{line:3,action:'按住票夹'}],
  roles:[
    {actor_id:'owner',goal:'尽快回款',private_context:'垫了婚房款',voice:'紧张就加快语速',cue_line:3,present:[{from:1,through:7}]},
    {actor_id:'xiaodu',goal:'弄清交接对象',private_context:'以前认错过客户',voice:'犯难时压低声音',cue_line:4,present:[{from:2,through:7}]}
  ]
};
const parse=body=>body.split('\n').map(row=>{
  const [id,text]=row.split('：');
  return {actor:actors.find(a=>a.id===id),text};
});
const continuity=[{actor_id:'owner',detail:'上回答应改用电子回签。'},{actor_id:'xiaodu',detail:'上回给了老丁回签模板。'}];
const history={episode:2,branch:'B',previous:[
  {branch:'B',episode:1,continuity,recap:'不给试读者的上集全局摘要'},
  {branch:'A',episode:1,continuity:[{actor_id:'owner',detail:'另一结局已经收款。'}]}
]};
const scriptSnapshot=({reasoning,...visible})=>visible;
const trial=(alternative,extra={})=>({alternative,reaction:'挪开视线',obstacle:'none',source_line:0,quote:'',...extra});
const phases=['writer_draft','writer_first','writer_second','writer_retake_first','writer_retake_second','writer_edit','writer_stage'];
const responses={
  writer_draft:raw,
  writer_first:trial('货是我亲手给他的，这还用签？'),
  writer_second:trial('您亲眼见他签了？',{obstacle:'evidence',source_line:3,quote:'这还用签'}),
  writer_retake_first:trial('他把货提走了，签字嘛，我没盯着。'),
  writer_retake_second:trial('厂里那联呢？我瞧瞧谁经的手。'),
  writer_edit:{edits:[{line:4,original:parse(raw.body)[3].text,text:'厂里那联呢？我瞧瞧谁经的手。'}],note:''},
  writer_stage:{summary:'货提走了，老丁怎么还不敢打这通电话？',story_design:{},
    scene_directions:parse(raw.body).map((_,i)=>({line:i+1,visible_actor_ids:['owner','xiaodu']}))}
};
// Advance exactly once per unresolved kind, serializing between advances to
// exercise the same replay boundary as the job without making provider calls.
async function run({overrides={},allowRetake=true,budget,series=history}={}){
  const cache={},payloads={};
  const ctx={series_context:series};
  const base={actors,series_context:series,speech_budget:budget,output_schema:{properties:{
    casting:{items:{properties:{actor_id:{enum:actors.map(a=>a.id)}}},maxItems:2},
    scene_directions:{},summary:{},story_design:{},source_ids:{}
  }}};
  for(let step=0;step<8;step++){
    let submitted=false;
    const result=await room.run({base,ctx,parse,allowRetake,requirements:'保留本集行业和指定演员',
      ask:async(kind,{payload})=>{
        if(cache[kind]){
          assert.deepEqual(JSON.parse(JSON.stringify(payload)),payloads[kind],kind+' changed across replay');
          return structuredClone(cache[kind]);
        }
        if(submitted)return null;
        submitted=true;
        assert.ok(Object.hasOwn(responses,kind),kind);
        payloads[kind]=JSON.parse(JSON.stringify(payload));
        const answer=overrides[kind]||responses[kind];
        const snapshot=answer._skipped?answer:room.snapshot(kind,{...answer,reasoning:'不可以流出的思考'},scriptSnapshot);
        return cache[kind]=JSON.parse(JSON.stringify(snapshot));
      }
    });
    if(result)return {result,payloads,cache,kinds:Object.keys(payloads)};
  }
  assert.fail('unbounded or stalled table read');
}

test('two live takes are replayable, self-scoped and grounded in what each actor heard',async()=>{
  const {result,payloads:p,cache,kinds}=await run();
  assert.deepEqual(kinds,phases);
  assert.equal(p.writer_first.actor.id,'owner');
  assert.equal(p.writer_first.memory[0].detail,continuity[0].detail);
  assert.equal(p.writer_second.memory[0].detail,continuity[1].detail);
  assert.equal(p.writer_second.heard.at(-1).text,responses.writer_first.alternative);
  assert.equal(p.writer_second.heard.at(-1).action,'按住票夹');
  assert.equal(p.writer_retake_first.own_previous_take,responses.writer_first.alternative);
  assert.equal(p.writer_retake_second.heard.at(-1).text,responses.writer_retake_first.alternative);
  assert.notEqual(p.writer_retake_second.task,p.writer_second.task);
  for(const read of [p.writer_first,p.writer_retake_first])
    assert.doesNotMatch(JSON.stringify(read),/认错过客户|压低声音|给了老丁|全局|另一结局|吵了一架|我当场给的|亲眼见他签/);
  for(const read of [p.writer_second,p.writer_retake_second])
    assert.doesNotMatch(JSON.stringify(read),/垫了婚房款|加快语速|答应改用|全局|另一结局|吵了一架|等着开工|挪开视线|我当场给的/);
  assert.deepEqual(p.writer_edit.director,{start:3,kind:'evidence',rounds:2});
  assert.equal(p.writer_edit.readings[0].alternative,responses.writer_retake_first.alternative);
  assert.equal(p.writer_stage.numbered_lines[2].text,parse(raw.body)[2].text);
  assert.equal(p.writer_stage.numbered_lines[3].text,responses.writer_edit.edits[0].text);
  assert.doesNotMatch(JSON.stringify([result,p.writer_edit,p.writer_stage]),/垫了婚房款|认错过客户|不可以流出的思考|加快语速/);
  assert.doesNotMatch(JSON.stringify(cache),/不可以流出的思考/);
  const report=result.writers_room;
  assert.equal(report.rounds,2);assert.deepEqual(report.actor_ids,['owner','xiaodu']);
  assert.deepEqual(report.changes,[{line:4,before:parse(raw.body)[3].text,after:responses.writer_edit.edits[0].text}]);
  assert.equal(report.continuity[0].detail,parse(raw.body).at(-1).text);
});

test('cost cap, default healthy reads, bad quotes and old snapshots never cause speculative extra calls',async()=>{
  for(const config of [
    {allowRetake:false},
    {overrides:{writer_second:trial('那留底联呢？')}},
    {overrides:{writer_second:{...responses.writer_second,quote:'杜撰的原话'}}},
    {overrides:{writer_second:{...responses.writer_second,source_line:4}}},
    {overrides:{writer_second:{alternative:'那留底联呢？',reaction:'停住'}}},
    {overrides:{writer_second:{_skipped:true}}}
  ]){
    const {kinds,result}=await run(config);
    assert.deepEqual(kinds,phases.filter(stage=>!stage.includes('retake')));
    assert.equal(result.writers_room.rounds,1);
  }
});

test('an obstacle in the opening take reroutes to the earlier exchange without feeding it future lines',async()=>{
  const {payloads:p}=await run({overrides:{
    writer_first:trial('货是我亲手给他的，这还用签？',{obstacle:'motive',source_line:2,quote:'最后一笔谁签的'}),
    writer_second:trial('您亲眼见他签了？'),
    writer_retake_first:trial('您那张对账单，最后一笔谁签的？'),
    writer_retake_second:trial('是我亲自交到他手里的，没顾上签。')
  }});
  assert.equal(p.writer_retake_first.actor.id,'xiaodu');
  assert.equal(p.writer_retake_first.own_previous_take,undefined);
  assert.deepEqual(p.writer_retake_first.heard,[]);
  assert.equal(p.writer_retake_second.actor.id,'owner');
  assert.equal(p.writer_edit.director.start,2);
  assert.deepEqual(p.writer_edit.readings.map(r=>r.line),[2,3]);
});

test('a leaked, overclaimed or missing first turn can never be relayed as live testimony',async()=>{
  for(const unsafe of ['我垫了婚房款，没钱了。','看全局隐藏证据。','紧张就加快语速。','我都已经到账了。','他还欠我一百八十万。','我姐拿着呢。我前天刚跟她吵了一架。']){
    const {payloads:p,result}=await run({overrides:{writer_first:trial(unsafe)}});
    assert.equal(p.writer_second.heard.at(-1).text,parse(raw.body)[2].text);
    assert.equal(p.writer_edit.readings.length,1);
    assert.equal(result.writers_room.readers,1);
  }
});

test('a failed optional retake preserves the pair, skips redundant work and publishes no mixed branch memories',async()=>{
  const {kinds,payloads:p,result}=await run({overrides:{writer_retake_first:{_skipped:true}},series:{series:{dual:true}}});
  assert.deepEqual(kinds,phases.filter(kind=>kind!=='writer_retake_second'));
  assert.equal(p.writer_edit.readings[0].alternative,responses.writer_first.alternative);
  assert.equal(result.writers_room.rounds,1);
  assert.deepEqual(result.writers_room.continuity,[]);
  assert.match(result.writers_room.warnings.join(''),/复演/);
});

test('a repeated problem after the second read is surfaced to the editor without a third request',async()=>{
  const {kinds,payloads:p,result}=await run({overrides:{
    writer_retake_second:trial('您拿得出签收单吗？',{obstacle:'evidence',source_line:3,quote:'我没盯着'})
  }});
  assert.deepEqual(kinds,phases);
  assert.equal(p.writer_edit.readings[0].alternative,responses.writer_first.alternative);
  assert.match(result.writers_room.warnings.join(''),/前因/);
});

test('an editor cannot push a timed original over budget',async()=>{
  const budget={body_character_budget:parse(raw.body).reduce((sum,r)=>sum+r.text.replace(/[\p{P}\s]/gu,'').length,0),body_segment_limit:10};
  const {result,payloads:p}=await run({budget,overrides:{writer_edit:{
    edits:[{line:4,original:parse(raw.body)[3].text,text:'那您还记不记得，当时究竟是哪个人把这张底联留下来的呢？'}]
  }}});
  assert.equal(result.body,raw.body);
  assert.deepEqual(result.writers_room.changes,[]);
  assert.equal(p.writer_stage.numbered_lines[3].text,parse(raw.body)[3].text);
  assert.match(result.writers_room.warnings.join(''),/超过指定时长/);
});

test('malformed role rows never shift a private context or a presence interval to a different actor',()=>{
  const roles=director.roleSnapshot([null,raw.roles[1],false,raw.roles[0]]);
  assert.equal(roles[0].actor_id,'xiaodu');
  assert.equal(roles[0].present[0].from,2);
  assert.equal(roles[0].private_context,raw.roles[1].private_context);
  assert.equal(roles[1].voice,raw.roles[0].voice);
});

test('a new role with missing presence does not inherit a legacy right to hear the entire play',async()=>{
  const draft=structuredClone(raw);
  delete draft.roles[1].present;
  const {payloads:p,kinds}=await run({overrides:{writer_draft:draft}});
  assert.deepEqual(p.writer_second.heard.map(h=>h.speaker),['xiaodu']);
  assert.doesNotMatch(JSON.stringify(p.writer_second),/等着开工|货是我亲手给|我当场给的/);
  assert.equal(kinds.length,5);
});

const playFixture=()=>{
  const lines=['客户催着结款，小都你先帮我核过账。','您先坐。','你看过了？','看过了。',
    '白纸黑字写着签收，我拿什么跟他解释？','我们需要全面核实具体情况。','行。']
    .map((text,i)=>({speaker:i%2?'xiaodu':'owner',text,action:i===4?'按住签收联':''}));
  const roles=actors.map(({id},i)=>({actor_id:id,cue_line:3+i,present:[{from:1,through:lines.length}]}));
  return {input:{lines,cast:actors},roles};
};

test('a defensible objection gets the read over a marked pleasantry, unless the exchange is locked',()=>{
  const {input,roles}=playFixture();
  const pick=()=>actors.map(({id})=>director.rehearsal(input,roles,id).line);
  assert.deepEqual(pick(),[5,6]);
  input.requirements='锁定第5至6句';
  for(const line of pick())assert.ok(line!==5&&line!==6);
  input.requirements='';
  roles[1].present=[{from:1,through:4}];
  assert.notDeepEqual(pick(),[5,6]);
});

test('actors play the last audible gesture and the partner’s actual new words, not unseen material',()=>{
  const {input,roles}=playFixture();
  const reply=()=>director.rehearsal(input,roles,'xiaodu',{line:6,partner:{line:5,speaker:'owner',alternative:'我怕得罪老客户。'}}).request.payload;
  const withProp=reply();
  assert.match(withProp.task,/作证的东西/);
  assert.equal(withProp.heard.at(-1).text,'我怕得罪老客户。');
  assert.doesNotMatch(JSON.stringify(withProp),/白纸黑字|全面核实具体情况/);
  input.lines[4].action='';
  assert.match(reply().task,/留面子/);
  roles[1].present=[{from:6,through:7}];
  const offstage=reply();
  assert.deepEqual(offstage.heard.map(r=>r.line),[2,4]);
  assert.doesNotMatch(offstage.task,/作证的东西|留面子/);
  input.lines[4].text='他不知道有份退回的合同。';
  input.lines[4].action='按住合同';
  assert.deepEqual(reply(),offstage);
});

test('the second actor cannot pass an echo of the partner’s live improvisation to review',async()=>{
  const {payloads,result,kinds}=await run({overrides:{
    writer_second:trial('货是我亲手给他的，这还用签？是吧？')
  }});
  assert.equal(result.writers_room.readers,1);
  assert.equal(payloads.writer_edit.readings.length,1);
  assert.equal(payloads.writer_edit.readings[0].speaker,'owner');
  assert.equal(kinds.length,5);
});
