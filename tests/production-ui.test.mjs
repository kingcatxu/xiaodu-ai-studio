import assert from 'node:assert/strict';
import test from 'node:test';
import {harness,project} from './creative-ui-harness.mjs';

const ask='帮我写一集供货商催账的经营短剧。';
test('a possible spoken unit price is flagged only for reading, not converted into a transaction',()=>{
  const h=harness();
  h.box.turns=[{text:'杯子四十一只，已经发走了。'},{text:'平日一天一千只，四十一只，进货包装二十五。'},
    {text:'一只卖四十元。'},{text:'库存四十一只，进货还没到。'}];
  const html=h.run("spokenPriceHints(turns)");
  assert.match(html,/第 2 句.*一只卖四十/);
  assert.equal((html.match(/<button /g)||[]).length,1);
  assert.equal(h.box.turns[1].text,'平日一天一千只，四十一只，进货包装二十五。');
});
function studio({lost=false}={}){
  const h=harness({reducedMotion:true});
  h.box.ask=ask;
  h.setTransport(async(path,o,normal)=>{
    if(path==='/inspiration')return {items:[]};
    if(path==='/projects'){
      const p=project('draft',{...o.data,script:{body:'',source_ids:[]},scenes:[]});
      h.serverProjects.set('draft',p);return p;
    }
    const reply=await normal(path,o);
    if(lost&&path==='/jobs'&&o.method==='POST'){lost=false;throw Error('回执丢失');}
    return reply;
  });
  h.run("state.view='home';state.homeDraft=ask;renderEditor()");
  return h;
}
test('one explicit direct click submits exactly one script, no chat, video or duplicate on double click',async()=>{
  const h=studio();
  assert.match(h.node('#chatSubmitControls').textContent,/先聊想法.*写稿并精修/);
  await Promise.all([1,2].map(()=>h.run("handleAction('start-drama',{dataset:{}})")));
  assert.equal(h.posts('/projects').length,1);
  assert.equal(h.posts('/jobs').length,1,h.run('state.homeError'));
  const {kind,options,request_id}=h.posts('/jobs')[0].data;
  assert.equal(kind,'script');
  assert.match(request_id,/^write_home_/);
  assert.deepEqual(options,{format:'短剧',mode:'ai',user_message:ask,adaptive_polish:true});
  assert.equal(h.run('state.view'),'create');
  assert.equal(h.run('state.homeDraft'),'');
  assert.equal(h.run("state.chatDrafts.draft"),'');
});
test('Enter keeps the conversation and a lost direct receipt can be recovered without a second job',async()=>{
  const h=studio();
  await h.run('sendHomeMessage()');
  assert.equal(h.posts('/jobs')[0].data.kind,'creative');
  const d=studio({lost:true});
  await d.run('sendHomeMessage(ask,{direct:true})');
  assert.equal(d.run('state.view'),'home');
  assert.equal(d.run('state.homeDraft'),ask);
  await d.run("sendHomeMessage(ask+'要更幽默些。',{direct:true})");
  assert.equal(d.posts('/projects').length,1);
  assert.equal(d.posts('/jobs').length,1);
  assert.equal(d.run("state.chatDrafts.draft"),ask+'要更幽默些。');
  assert.equal(d.run('state.view'),'create');
});
test('the direct path cannot consume a request for other content or a reference',async()=>{
  for(const setup of ["state.homeSeriesId='season'","state.homeDirectorMode='reference'","state.homeDirectorMode='trend'",
    "state.homeIdeaKind='口播'","state.homeReferences=['asset1']","state.homeDraft='给我写口播'","state.capabilities.llm.configured=false"]){
    const h=studio();
    h.run(setup+';refreshWritingHint()');
    assert.doesNotMatch(h.node('#chatSubmitControls').textContent,/直接写短剧|写稿并精修/,setup);
    assert.equal(h.run("homePolishMarkup()"),'',setup);
    await h.run("handleAction('start-drama',{dataset:{}})");
    assert.equal(h.posts('/projects').length,0);
    assert.equal(h.posts('/jobs').length,0);
  }
});
test('reader orders real turns, switches to acting, and prepares but never sends an intervention rewrite',async()=>{
  const h=harness({reducedMotion:true});
  h.run("state.actors=[{id:'owner',name:'吴总'},{id:'xiaodu',name:'小都'}];state.project.format='短剧'");
  h.box.story={mode:'ai',title:'先别销账',body:'owner：今天把账清了。\nxiaodu：收款核对过了吗？\nowner：还差那趟运费。\nxiaodu：我按签收时间分开了。\nowner：运费我来谈。',
    writers_room:{version:1,actor_ids:['owner','xiaodu'],readers:2,rounds:1,decision:{goal:1,obstacle:3,intervention:2,choice:5,open:''}},
    scene_directions:[{line:1,actor_id:'owner',action:'把公章拿起来。'}]};
  h.run('state.project.script=story;renderCreatePage()');
  const canvas=h.node('#simpleResultContent');
  const click=async(node)=>{assert.ok(node);h.box.clicked=node;await h.run('handleAction(clicked.dataset.action,clicked)');};
  assert.deepEqual(canvas.querySelectorAll('[data-action="jump-turn"]').map(n=>n.dataset.id),['1','2','3','5']);
  await click(canvas.querySelector('[data-action="read-mode"][data-id="acting"]'));
  assert.equal(canvas.querySelector('.chat-answer-copy').dataset.reading,'acting');
  await click(canvas.querySelector('[data-action="jump-turn"][data-id="3"]'));
  assert.equal(h.box.document.activeElement.dataset.turn,'3');
  await click(canvas.querySelector('[data-action="decision-open"]'));
  const modal=h.node('#dialogBody');
  assert.equal(modal.querySelector('.screenplay-room').dataset.page,'decision');
  const polish=modal.querySelector('[data-action="decision-polish"][data-id="2"]');
  h.run("state.chatDrafts[state.project.id]='别覆盖我'");
  await assert.rejects(click(polish),/已保留/);
  h.run("state.chatDrafts[state.project.id]=''");
  await click(polish);
  assert.match(h.node('#simpleChatInput').value,/当面替老板办成一步.*不生成视频/);
  assert.equal(h.posts('/jobs').length,0);
  assert.deepEqual(h.plain('state.project.script'),h.box.story);
});

test('the checkbox explains the extra text charges and really disables all extra slots',async()=>{
  const h=studio();
  h.run('initEvents()');
  assert.match(h.run('homePolishMarkup()'),/4 次付费文字调用/);
  await h.events.get('change')({target:{id:'homePolish',checked:false}});
  assert.equal(h.run("localStorage.getItem('xiaodu-auto-polish')"),'off');
  assert.match(h.node('#chatSubmitControls').textContent,/直接写短剧/);
  await h.run("handleAction('start-drama',{dataset:{}})");
  assert.deepEqual(h.posts('/jobs')[0].data.options,{format:'短剧',mode:'ai',user_message:ask});
});
test('direct changes are quoted safely at the authored line and stale dialogue suppresses the comparison',()=>{
  const h=harness({reducedMotion:true});
  h.box.story={mode:'ai',title:'谁来回电话',body:'owner：先替我催。\nxiaodu：认错账怎么办？\nowner：电话我来打。',
    writers_room:{version:1,actor_ids:['owner','xiaodu'],shot_lines:[1,2,3],
      polish:{version:1,stop:'reviewed',history:[{round:1,issue:'choice',result:'accepted'}],
        changes:[{line:3,before:'<i>你打吧</i>',after:'电话我来打。'}]}}};
  h.run("state.actors=[{id:'owner',name:'吴总'},{id:'xiaodu',name:'小都'}];state.project.format='短剧';state.project.script=story");
  const shown=h.run("writersReviewMarkup()");
  assert.match(shown,/采纳 1 句/);
  assert.match(shown,/&lt;i&gt;你打吧/);
  assert.match(shown,/读第 3 句/);
  assert.match(shown,/电话我来打/);
  h.run("state.project.script.body=story.body.replace('电话我来打','我不打')");
  assert.doesNotMatch(h.run("writersReviewMarkup()"),/自动精修/);
  assert.equal(h.posts('/jobs').length,0);
});
