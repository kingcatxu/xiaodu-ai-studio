import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,plain,job} from './creative-ui-harness.mjs';

const lines=[
  ['owner','今天替我把这十家店的款都催了。'],
  ['xiaodu','您昨晚才说再宽一周。'],
  ['owner','你就说你刚接手。'],
  ['xiaodu','第十家还没验收，您让我拿什么催？'],
  ['owner','那九家的回签给我，电话我自己打。']
];
const sample={
  title:'电话我自己打',mode:'ai',body:lines.map(([id,text])=>id+'：'+text).join('\n'),
  scene_directions:lines.map(([actor_id],i)=>({
    line:i+1,actor_id,action:i?'':'owner 将手机推过桌面。',interaction:i?'':'小都没接。',
    motivation:'HIDDEN_MOTIVE',private_context:'HIDDEN_READER'
  })),
  story_design:{beats:[{line:1,role:'hook'},{line:3,role:'pressure'},{line:4,role:'turn'},{line:5,role:'payoff'}]},
  drama_plan:{duration_seconds:30,parts:[{first_line:1,last_line:5,duration_seconds:30}]},
  writers_room:{
    version:1,readers:2,rounds:2,actor_ids:['owner','xiaodu'],edits:1,commission:'替老板催收。',
    changes:[{line:5,before:'先催九家。',after:lines[4][1],motive:'HIDDEN_CHANGE'},
      {line:3,before:'HIDDEN_STALE',after:'未采用的台词'}],
    continuity:[{actor_id:'owner',detail:'owner 把手机拿了回去。',secret:'HIDDEN_GHOST'},
      {actor_id:'xyz',detail:'HIDDEN_OTHER'}],
    techniques:[
      {id:'HIDDEN_ID',stage:'主笔',title:'客户上门先交代处境',source:'Zenstory'},
      {stage:'主笔',title:'客户上门先交代处境',source:'Zenstory'},
      {stage:'复演',title:'前一句 <接得上> 吗',source:'IBSEN'},
      {stage:'审稿',title:'HIDDEN_TAMPER',source:'https://bad.example'},
    ],
    reasoning_content:'HIDDEN_ANALYSIS',readings:[{reaction:'HIDDEN_REACTION'}]
  }
};

function open(script=plain(sample)){
  const h=harness({reducedMotion:true});
  h.box.script=script;
  h.run("state.actors=[{id:'owner',name:'方总'},{id:'xiaodu',name:'小都'}];state.project.format='短剧';state.project.settings.content_type='business_story';state.project.script=script;renderCreatePage()");
  h.canvas=h.node('#simpleResultContent');
  h.body=h.node('#dialogBody');
  h.footer=h.node('#dialogFooter');
  h.dialog=h.node('#workspaceDialog');
  h.press=async(node,action)=>{
    assert.ok(node,'Expected a control');
    h.box.button=node;
    if(action==='filter')h.run("readScreenplay('filter',button)");
    else await h.run("handleAction(button.dataset.action,button)");
    assert.doesNotMatch(h.body.innerHTML+h.footer.innerHTML,/HIDDEN_|bad\.example|\[object Object\]/);
  };
  h.start=()=>h.press(h.canvas.querySelector('[data-action="screenplay-room"]'));
  h.page=id=>h.press(h.body.querySelector('[data-action="screenplay-view"][data-id="'+id+'"]'));
  h.filter=(name,n)=>{const el=h.body.querySelector('[data-read-filter="'+name+'"]');el.value=String(n);return h.press(el,'filter');};
  return h;
}

test('the opt-in room groups authored story turns, not render chunks, and filters roles without editing or billing',async()=>{
  const h=open();
  assert.equal(h.dialog.open,false);
  assert.match(h.run('renderDirectorScript()'),/编剧室/);
  assert.equal(h.canvas.querySelectorAll('[data-action="screenplay-room"]').length,1);
  await h.start();
  assert.equal(h.dialog.open,true);
  assert.equal(h.body.querySelectorAll('.screenplay-act').length,4);
  assert.equal(h.body.querySelectorAll('.screenplay-line').length,5);
  assert.match(h.body.querySelector('.screenplay-line').textContent,/方总.*方总 将手机推过桌面.*小都没接.*十家店/);
  await h.filter('role',2);
  assert.equal(h.body.querySelectorAll('.screenplay-line').length,2);
  await h.filter('act',3);
  assert.equal(h.body.querySelectorAll('.screenplay-line').length,1);
  assert.match(h.body.querySelector('.screenplay-line').textContent,/第十家还没验收/);
  await h.filter('act',4);
  assert.match(h.body.textContent,/这一幕没有该角色/);
  assert.equal(h.run('state.dialogDirty'),false);
  assert.deepEqual(h.plain('state.project.script'),sample);
  assert.equal(h.requests.length,0);
});

test('rehearse a two-hander, jump on verified quotes and prepare a revision without sending it',async()=>{
  const script=plain(sample);
  script.writers_room.payoff={version:1,defense:{line:1,quote:'十家店的款'},turn:{line:4,quote:'第十家还没验收'},price:{line:5,quote:'电话我自己打'}};
  const h=open(script);
  await h.press(h.canvas.querySelector('[data-action="rehearse-open"]'));
  assert.equal(h.body.querySelector('.rehearse').dataset.position,'1');
  assert.equal(h.body.querySelectorAll('.rehearse nav button').length,3);
  assert.equal(h.body.querySelector('.rehearse-dialogue mark').textContent,'十家店的款');
  await h.press(h.body.querySelector('[data-step-next]'));
  assert.equal(h.body.querySelector('.rehearse').dataset.position,'2');
  await h.press(h.body.querySelector('[data-step-back]'));
  assert.equal(h.body.querySelector('.rehearse').dataset.position,'1');
  await h.press(h.body.querySelector('[data-cursor="4"]'));
  assert.equal(h.body.querySelector('.rehearse-face.speaking strong').textContent,'小都');
  const btn=h.footer.querySelector('[data-action="rehearse-polish"]');
  h.run("state.chatDrafts[state.project.id]='原来的话'");
  await assert.rejects(h.press(btn),/已保留/);
  assert.equal(h.run('state.chatDrafts[state.project.id]'),'原来的话');
  h.run('delete state.chatDrafts[state.project.id]');
  await h.press(btn);
  assert.match(h.run('state.chatDrafts[state.project.id]'),/第十家还没验收.*改变|第十家还没验收.*办妥/);
  assert.equal(h.requests.length,0);
  assert.deepEqual(h.plain('state.project.script'),script);
});

test('rehearsal uses the authored line across a physical split and drops stale or wrongly assigned anchors',async()=>{
  const script=plain(sample);
  script.body=script.body.replace('第十家还没验收','第十家还没\nxiaodu：验收');
  script.scene_directions=[];
  script.writers_room.shot_lines=[1,2,3,4,4,5];
  script.writers_room.payoff={version:1,defense:{line:1,quote:'十家店的款'},turn:{line:4,quote:'第十家还没验收'},price:{line:5,quote:'电话我自己打'}};
  const h=open(script);
  await h.start();await h.page('rehearse');
  await h.press(h.body.querySelector('[data-cursor="4"]'));
  assert.match(h.body.textContent,/第十家还没验收.*第 4 \/ 5 句/);
  for(const turn of [{line:4,quote:'初稿里才有'},{line:3,quote:'你刚接手'}]){
    const bad=plain(script);bad.writers_room.payoff.turn=turn;
    const k=open(bad);await k.start();await k.page('rehearse');
    assert.equal(k.body.querySelectorAll('.rehearse nav button').length,0);
    assert.doesNotMatch(k.body.innerHTML,/初稿里才有/);
  }
});


test('blind reading contains only speech and act markers, never role metadata, the title or actions',async()=>{
  const h=open();
  await h.start();
  await h.filter('role',1);
  await h.page('blind');
  assert.equal(h.body.querySelectorAll('.screenplay-line').length,lines.length);
  assert.doesNotMatch(h.body.innerHTML,/方总|小都|owner|xiaodu|推过桌面|没接|<h2>|data-read-filter="role"/);
  assert.doesNotMatch(h.footer.innerHTML,/Fountain/);
  await h.page('read');
  assert.match(h.body.textContent,/小都没接/);
  assert.equal(h.requests.length,0);
});

test('the exchange rehearsal hides the reply and keeps dialogue advice out of the exported script',async()=>{
  const script=plain(sample);
  script.writers_room.table_read=[{line:4,label:'接话',kind:'echo',suggestion:'换一个词 <试试>。'},
    {line:3,kind:'untrusted',label:'HIDDEN_MARK',suggestion:'不要展示'}];
  const h=open(script);
  await h.start();
  await h.page('exchange');
  assert.match(h.body.innerHTML,/怎么接/);
  assert.match(h.body.innerHTML,/你就说你刚接手。<\/p><details><summary>看小都怎么接<\/summary>/);
  assert.match(h.body.innerHTML,/换一个词 &lt;试试&gt;。/);
  assert.doesNotMatch(h.run("screenplayFile(screenplayReading(state.project),'txt').text"),/换一个词|怎么接/);
  await h.page('blind');
  assert.doesNotMatch(h.body.textContent,/换一个词|怎么接/);
  assert.equal(h.requests.length,0);
});
test('rehearsal skips the edge between scenes, solo reading and the opening or ending narration',()=>{
  const h=open();
  const pairs=h.plain("screenplayExchanges([{speaker:'旁白'},{speaker:'老板'},{speaker:'小都',sceneStart:true},{speaker:'旁白'}],1,2,[])");
  assert.deepEqual(pairs,[]);
  assert.deepEqual(h.plain("screenplayExchanges([{speaker:'老板'},{speaker:'老板'}],0,2,[])"),[]);
});
test('the decision review cites saved authored lines, reconnects split reactions and jumps past active filters',async()=>{
  const script={...plain(sample),hook:'开门前。',cta:'这周五再说。'};
  script.body=script.body.replace('第十家还没验收，','第十家还没验收，\nxiaodu：');
  script.scene_directions.splice(4,0,{actor_id:'xiaodu',interaction:'owner 挂了电话。'});
  script.scene_directions.forEach((d,i)=>{d.line=i+1;});
  script.writers_room.shot_lines=[1,2,3,4,4,5];
  script.writers_room.decision={goal:1,obstacle:2,intervention:4,choice:5,open:'<回签>在谁手里？',secret:'HIDDEN_DRAFT'};
  const h=open(script);
  await h.start();
  await h.filter('act',1);
  await h.page('decision');
  assert.equal(h.body.querySelectorAll('.screenplay-decision').length,4);
  assert.match(h.body.textContent,/小都追问了什么/);
  assert.match(h.body.textContent,/读第 2 句.*今天替我.*方总 将手机推过桌面/);
  assert.match(h.body.textContent,/读第 5 句.*小都第十家还没验收，您让我拿什么催？.*方总 挂了电话/);
  assert.match(h.body.textContent,/读第 6 句.*电话我自己打/);
  assert.match(h.body.innerHTML,/待核实.*&lt;回签&gt;在谁手里/);
  assert.doesNotMatch(h.body.textContent,/开门前|周五再说|你就说你刚接手/);
  assert.doesNotMatch(h.footer.innerHTML,/screenplay-polish/);
  await h.press(h.body.querySelector('[data-read-line="5"]'));
  assert.equal(h.body.querySelector('.screenplay-room').dataset.page,'read');
  assert.equal(h.body.querySelectorAll('.screenplay-line').length,7);
  assert.equal(h.box.document.activeElement.dataset.line,'5');
  assert.match(h.box.document.activeElement.textContent,/第十家还没验收，您让我拿什么催/);
  await h.page('blind');
  assert.doesNotMatch(h.body.textContent,/在谁手里|方总|挂了电话|待核实/);
  for(const fmt of ['fountain','txt'])assert.doesNotMatch(h.run("screenplayFile(screenplayReading(state.project),'"+fmt+"').text"),/在谁手里|待核实|HIDDEN_/);
  assert.equal(h.requests.length,0);
  assert.deepEqual(h.plain('state.project.script'),script);
});
test('future work stays distinct from work already done',async()=>{
  const script=plain(sample);
  script.body=script.body.replace(lines[3][1],'明天我去找客户核实，今天先把疑问记下来。');
  script.writers_room.decision={goal:1,obstacle:2,intervention:4,choice:5,open:''};
  const h=open(script);
  await h.start();
  await h.page('decision');
  assert.match(h.body.textContent,/小都打算下一步做什么/);
});
test('missing, malformed and non-speaking references never quote a guessed turn or the closing narration',async()=>{
  const script={...plain(sample),cta:'owner：另外两家呢？'};
  script.body=script.body.replace('owner：今天替我把这十家店的款都催了。','门口停了一辆车。');
  script.writers_room.decision={goal:1,obstacle:null,intervention:'4',choice:6,open:''};
  const h=open(script);
  await h.start();
  await h.page('decision');
  assert.equal(h.body.querySelectorAll('.decision-gap').length,4);
  assert.equal(h.body.querySelectorAll('[data-read-line]').length,0);
  assert.doesNotMatch(h.body.textContent,/停了一辆车|验收|另外两家|待核实/);
  assert.equal(h.requests.length,0);
});
test('old or manually edited scripts and stale shot maps have no decision tab',async()=>{
  for(const variant of ['old','manual','stale']){
    const script=plain(sample);
    if(variant!=='old')script.writers_room.decision={goal:1,obstacle:2,intervention:4,choice:5,open:'HIDDEN_OPEN'};
    if(variant==='manual')script.mode='manual';
    if(variant==='stale')script.writers_room.shot_lines=[1,1,2,4,5];
    const h=open(script);
    await h.start();
    assert.doesNotMatch(h.body.textContent,/委托复盘/);
  }
});
test('the optional rewrite button prepares an editable whole-play request, never submits or replaces another draft',async()=>{
  const h=open();
  await h.start();
  await h.page('exchange');
  const button=h.footer.querySelector('[data-action="screenplay-polish"]');
  assert.ok(button);
  h.run("state.chatDrafts[state.project.id]='已有想法'");
  await assert.rejects(h.press(button),/已保留/);
  assert.equal(h.run('state.chatDrafts[state.project.id]'),'已有想法');
  h.run('delete state.chatDrafts[state.project.id]');
  await h.press(button);
  assert.equal(h.dialog.open,false);
  assert.equal(h.run('state.chatTargets[state.project.id].type'),'script');
  assert.match(h.run('state.chatDrafts[state.project.id]'),/打磨整集剧本.*对手戏.*不生成视频/);
  assert.equal(h.requests.length,0);
  assert.deepEqual(h.plain('state.project.script'),sample);
});
test('changes compare only applied edits, notes show public continuity and deduplicated methods from this draft',async()=>{
  const h=open();
  await h.start();
  await h.page('changes');
  assert.equal(h.body.querySelectorAll('.screenplay-change').length,1);
  assert.match(h.body.textContent,/第 5 句.*方总.*初稿先催九家。定稿那九家的回签/);
  await h.page('notes');
  assert.match(h.body.textContent,/方总、小都 试戏 2 轮.*复演.*方总 把手机拿了回去/);
  assert.match(h.body.innerHTML,/主笔.*客户上门先交代处境.*Zenstory.*复演.*&lt;接得上&gt;.*IBSEN/);
  assert.equal(h.body.innerHTML.match(/Zenstory/g).length,1);
  assert.doesNotMatch(h.body.innerHTML,/艾玛编剧|Scriptforge/);
  assert.equal(h.requests.length,0);
});

test('Fountain and text exports use UTF-8, include the entire draft across filters and omit private and rejected content',async()=>{
  const h=open({...plain(sample),hook:'上周五，店铺验收。',cta:'次日，九家回了电话。'});
  const downloads=[];
  h.box.URL=class extends URL {
    static createObjectURL(file){downloads.push({file});return 'blob:sample';}
    static revokeObjectURL(url){downloads.at(-1).revoked=url;}
  };
  const create=h.box.document.createElement;
  h.box.document.createElement=tag=>{const el=create(tag);if(tag==='a')el.click=()=>{downloads.at(-1).filename=el.download;};return el;};
  const save=async format=>{
    await h.press(h.footer.querySelector('[data-id="'+format+'"]'));
    await h.tick(2100);
    const {file,filename,revoked}=downloads.at(-1);
    assert.equal(revoked,'blob:sample');
    const text=await file.text();
    assert.doesNotMatch(text,/先催九家|Zenstory|HIDDEN_|owner|xiaodu/);
    for(const [,dialogue] of lines)assert.ok(text.includes(dialogue));
    assert.match(text,/上周五，店铺验收。/);
    assert.match(text,/次日，九家回了电话。/);
    return {text,filename};
  };
  await h.start();
  await h.page('changes');
  assert.match(h.body.textContent,/第 6 句/);
  await h.page('read');
  await h.filter('act',2);
  const fountain=await save('fountain');
  assert.match(fountain.filename,/\.fountain$/);
  assert.match(fountain.text,/^Title: 电话我自己打\n\n# 第 1 幕/);
  assert.match(fountain.text,/!方总 将手机推过桌面。 · 小都没接。\n\n@方总\n今天/);
  assert.match((await save('txt')).text,/小都：第十家/);
  await h.page('blind');
  const blind=await save('txt');
  assert.equal(blind.filename,'遮名试读.txt');
  assert.doesNotMatch(blind.text,/方总|小都|没接/);
  assert.equal(h.requests.length,0);
});

test('legacy scripts can still be read but stale review, unsynced draft and unrelated project never masquerade as current',async()=>{
  const legacy=plain(sample);delete legacy.writers_room;
  const h=open(legacy);
  await h.start();
  assert.doesNotMatch(h.body.textContent,/手记|改稿对照|小都没接/);
  h.run('state.project.revision++');
  await h.page('blind');
  assert.equal(h.dialog.open,false);
  assert.equal(h.run('creativeScriptMarkup(script.body,script.title,null,false).includes("编剧室")'),false);
  h.run('state.project.settings.script_needs_rewrite=true');
  assert.doesNotMatch(h.run('chatResultMarkup()'),/编剧室/);
  assert.equal(h.requests.length,0);
});

test('the notes fold reports only documented usage and request settings, without pricing guesses or request metadata',async()=>{
  const h=open({...plain(sample),generation:{attempts:[
    {kind:'writer_draft',status:'completed',usage:{total_tokens:1040,reasoning_tokens:400},reasoning_effort:'high',request_id:'HIDDEN_ID'},
    {kind:'writer_retake_first',status:'completed',usage:{total_tokens:60},reasoning_effort:'HIDDEN_LEVEL'},
    {kind:'writer_edit',status:'skipped',usage:null},
    {kind:'writer_stage',status:'completed',usage:null},
    {kind:'HIDDEN_UNKNOWN',usage:{total_tokens:12000}}
  ]}});
  await h.start();
  assert.doesNotMatch(h.body.textContent,/tokens|文字模型用量/);
  await h.page('notes');
  const usage=h.body.querySelector('details.screenplay-usage');
  assert.ok(usage&&!usage.open);
  assert.match(usage.textContent,/已记录 1,100 tokens.*初稿1,040 tokens.*请求思考档位 高.*角色复演60 tokens.*审稿已跳过.*分镜用量未返回.*账单/);
  assert.doesNotMatch(h.run("screenplayFile(screenplayReading(state.project),'fountain').text"),/tokens|HIDDEN|账单/);
});

test('rehearsal progress and usage disclosure reflect the extra pair of calls',()=>{
  const h=open();
  assert.match(h.run('writersFee'),/分轮.*5 次.*复演.*2 次.*文字模型实际用量/);
  for(const activity of ['正在调整动机并复演关键一句','正在复演对方听后的回应']){
    h.box.work=job('job_retake',{kind:'script',live_preview:{activity}});
    assert.equal(h.run('writerActivity(work)'),activity);
  }
});
test('only a pending calculation can prepare a cash review, never inventing a missing amount',async()=>{
  const script=plain(sample);
  script.writers_room.decision={goal:1,intervention:4,choice:5,open:'能听清缺口吗？',calculation_pending:true};
  const h=open(script);
  await h.start();await h.page('decision');
  await h.press(h.body.querySelector('[data-action="decision-polish"][data-id="4"]'));
  assert.match(h.run('state.chatDrafts[state.project.id]'),/算清现金缺口.*不能编造到账/);
  assert.equal(h.requests.length,0);
  delete script.writers_room.decision.calculation_pending;
  const k=open(script);
  await k.start();await k.page('decision');
  assert.ok(!k.body.querySelector('[data-action="decision-polish"][data-id="4"]'));
});
