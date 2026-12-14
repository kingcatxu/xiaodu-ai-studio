import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {harness,job,plain,reached} from './creative-ui-harness.mjs';
import {CloudWritersRoom} from '../worker/writers-room.js';
import {CloudCreative} from '../worker/creative.js';

const activity=Object.values(CloudWritersRoom.activity);
const sample={
  title:'电话你替我打',mode:'ai',body:'owner：你就说你是新会计。\nxiaodu：对方只签了前九家。',
  writers_room:{
    version:1,commission:'老板请子都核对十家店的账。',service:'拆出已回签的九家，先发请款单。',
    turn:'他放弃让会计背锅。',note:'留下“新会计”的停顿。',edits:1,readers:2,warnings:[],
    private_context:'SECRET_IDENTITY',readings:[{reaction:'PRIVATE_ROLE_FEEDBACK'}],reasoning_content:'RAW_ANALYSIS'
  },
  scene_directions:[
    {line:1,actor_id:'owner',action:'方总把手机递过来。',interaction:'小都看了眼联系人。',motivation:'PRIVATE_MOTIVE'},
    {line:2,actor_id:'xiaodu',action:'小都翻开回签。',interaction:'方总把手机收回去。'}
  ],
  drama_plan:{duration_seconds:11,parts:[{first_line:1,last_line:2,duration_seconds:11}]}
};
function open(jobs=[],custom=sample){
  const h=harness({jobs,reducedMotion:true});
  h.box.script=plain(custom);
  h.run("state.actors=[{id:'owner',name:'方总'},{id:'xiaodu',name:'小都'}];state.project.format='短剧';state.project.settings.content_type='business_story';state.project.script=script;state.project.scenes=(script.scene_directions||[]).map((d,i)=>({id:'shot'+i,actor_id:d.actor_id,direction:d,text:script.body.split('\\n')[i].split('：')[1]}));renderCreatePage()");
  h.canvas=h.node('#simpleResultContent');
  h.chat=h.node('#simpleChatMessages');
  return h;
}

test('finished script exposes a collapsed public review, actions, and silent reactions outside spoken lines',()=>{
  const h=open(),review=h.canvas.querySelector('details.writers-review');
  assert.ok(review&&!review.open);
  assert.match(review.textContent,/编剧审读.*2 位角色试读.*修改 1 处.*十家店.*九家.*背锅.*新会计/);
  assert.equal(h.canvas.querySelectorAll('.writers-review').length,1);
  assert.match(h.canvas.textContent,/递过来.*看了眼联系人.*你就说你是新会计.*翻开回签.*手机收回去/);
  assert.equal(h.canvas.querySelector('.creative-copy-paragraph p').textContent,'方总：你就说你是新会计。');
  assert.doesNotMatch(h.canvas.innerHTML,/SECRET_|PRIVATE_|RAW_ANALYSIS/);
  assert.match(h.run('clientStoryMarkup(state.project)'),/编剧审读/);
  assert.match(h.run('renderDirectorScript()'),/编剧审读/);
  assert.deepEqual(h.plain('state.project.script'),sample);
  assert.equal(h.requests.length,0);
});

test('warnings are visible on the folded review and HTML is escaped; old and changed drafts have no review',()=>{
  const dirty=plain(sample);delete dirty.drama_plan;
  dirty.writers_room.warnings=['核实 <金额>。',{raw:'INTERNAL'}];
  const h=open([],dirty);
  const review=h.canvas.querySelector('details.writers-review');
  assert.match(review.querySelector('summary').textContent,/待核对/);
  assert.match(review.innerHTML,/&lt;金额&gt;/);
  assert.doesNotMatch(review.innerHTML,/INTERNAL|\[object Object\]/);
  for(const script of ['state.project.settings.script_needs_rewrite=true','script.mode="manual"','script.writers_room.version=7','delete script.writers_room']){
    const q=open();q.run(script);
    assert.doesNotMatch(q.run('chatResultMarkup()'),/编剧审读|小都看了眼联系人/);
  }
  h.run('recordEdit(p=>{p.settings.auto_caption=true;})');
  assert.ok(h.run('state.project.script.writers_room'));
  h.run('editDialogue("shot0","text","我再问问。")');
  assert.equal(h.run('state.project.script.writers_room'),undefined);
});

test('the same real script job advances through every stage, preserving a private work copy until completion',async()=>{
  const task=(index,live=true)=>job('job_writer',{kind:'script',step_index:0,steps:[{kind:'script',message:activity[index]}],
    updated_at:new Date(Date.UTC(2026,11,12,3,0,index)).toISOString(),live_preview:live?{activity:activity[index],phase:'validating',
      body:index?'owner：请你替我打电话。':'',private_context:'PRIVATE',reasoning_content:'HIDDEN'}:undefined});
  const h=open([task(0,false)]);
  assert.match(h.canvas.textContent,new RegExp(activity[0]));
  assert.doesNotMatch(h.canvas.innerHTML,/编剧审读|SECRET_/);
  for(let i=0;i<activity.length;i++){
    h.event('job',task(i),'writer-'+i);
    await h.tick(800);
    assert.ok(h.chat.textContent.includes(activity[i]),activity[i]);
    assert.ok(h.canvas.textContent.includes(activity[i]));
    assert.doesNotMatch(h.chat.innerHTML+h.canvas.innerHTML,/编剧审读|SECRET_|PRIVATE|HIDDEN|正在检查并安排画面/);
  }
  assert.equal(h.posts('/jobs').length,0);
  assert.deepEqual(h.plain('state.project.script'),sample);
});

test('a network pause offers resume on the same job and never creates a second draft job',async()=>{
  const task=job('job_writer',{kind:'script',live_preview:{activity:activity[1]}});
  const h=open([task]);
  // The harness stubs the browser queue by default. Restore the actual function for this test.
  const source=readFileSync(new URL('../web/app.js',import.meta.url),'utf8');
  h.run(source.slice(source.indexOf('async function advanceQueue('),source.indexOf('async function maybeAutoExport(')));
  let i=0;
  h.setTransport((path,options,normal)=>{
    if(path!=='/jobs/job_writer/advance')return normal(path,options);
    if(++i===1)throw new Error('transport error');
    return {...task,live_preview:{activity:activity[i%activity.length]}};
  });
  await h.run('advanceQueue()');
  h.run('refreshChatFragments()');
  const btn=h.chat.querySelector('[data-action="resume-job"]');
  assert.ok(btn);
  h.box.btn=btn;
  await h.run('handleAction("resume-job",btn)');
  await reached(()=>!h.run('state.advanceBusy'));
  for(let index=1;index<activity.length;index++){
    await h.tick(3000);await h.run('advanceQueue()');
  }
  assert.equal(h.posts('/jobs/job_writer/advance').length,activity.length+1);
  assert.equal(h.posts('/jobs').length,0);
  assert.equal(h.run('state.jobs.length'),1);
});

test('home brief, reference, and rewrite stay open to different acting choices and disclose multi-call text costs',async()=>{
  const h=open();
  const suggested=h.node('#simpleChatForm').querySelector('[data-action="chat-fill"]').dataset.message;
  assert.match(suggested,/打磨整集剧本/);
  assert.ok(CloudCreative.wholeStory(h.plain('state.project'),{user_message:suggested}));
  h.box.message=suggested;
  await h.run('handleSimpleAction("chat-fill",{dataset:{message}})');
  assert.match(h.node('#writingHint').textContent,/文字模型.*用量/);
  h.run("state.chatTargets.current={type:'scene',id:'shot0'};refreshWritingHint()");
  assert.equal(h.node('#writingHint').textContent,'');
  h.run("state.view='home';state.homeDraft='';renderHomePage()");
  assert.doesNotMatch(h.node('#homeChatNotice').textContent,/用量/);
  const card=h.node('#pageContent').querySelector('.creative-skill[data-kind="短剧"]');
  h.box.card=card;
  await h.run('handleSimpleAction("chat-fill",card)');
  assert.match(h.node('#homeChatNotice').textContent,/分轮.*文字模型.*用量/);
  const message=h.run("marketIdeaText('','1234','只参考道具回扣。')");
  assert.match(message,/老板委托子都.*经办/);
  assert.doesNotMatch(card.dataset.message+message+suggested,/抢着下令|先把他拦下来|蠢事|先打断|叫停|亲自改口/);
  h.run("state.homeDraft='帮我写一条口播';state.homeIdeaKind='口播';refreshWritingHint()");
  assert.equal(h.node('#homeChatNotice').textContent,'');
  assert.equal(h.posts('/jobs').length,0);
});
