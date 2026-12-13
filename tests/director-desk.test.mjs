import test from 'node:test';
import assert from 'node:assert/strict';
import {harness} from './creative-ui-harness.mjs';

function room(){
  const h=harness();
  h.run(`
    state.view='create';state.chatResultView='desk';state.project.format='短剧';
    state.project.settings={story_workflow_version:2,director_mode:'leads',creator_mode:'simple'};
    state.project.script={title:'那一笔',body:'小都：这笔钱，收到了吗？'};
    state.project.scenes=[{id:'s1',actor_id:'xiaodu',text:'这笔钱，收到了吗？',duration:5}];
    state.project.workflow={quality:{plan:{mode_label:'精准获客',selected_id:null,ids:['7708194951012510377'],pattern:'看懂差额',reason:'核对<账单>'},
      findings:[{code:'CRAFT_AXIS_JUMP',level:'warning',scene_id:'s1',message:'前后换位',suggestion:'交代走位'}],
      direction:{shared:1,parts:[{number:1,first:1,last:1,entry:'<动作>',exit:'老板松手',watch:'核对站位'}],manual:['人工看口型']}}};
  `);
  return h;
}
test('the production desk connects references, shot warnings, handoffs and real viewing without sending a request',()=>{
  const h=room(),html=h.run('chatResultMarkup()');
  for(const word of ['精准获客','推荐原作','7708194951012510377','前后换位','data-action="desk-scene"','人工看口型','&lt;动作&gt;'])assert.ok(html.includes(word),word);
  assert.doesNotMatch(html,/<账单>|已选原作|已验收|desk-time/);
  assert.equal(h.requests.length,0);
  const dirty=h.run("state.dirty=true;chatResultMarkup()");
  assert.doesNotMatch(dirty,/前后换位|推荐原作/);
});
test('timestamps only open a current render and manual findings cannot point to stale footage',()=>{
  const h=room();
  h.run(`
    state.productionReview={project_id:state.project.id,project_revision:state.project.revision,issues:[],
      report:{summary:{},findings:[],direction:{parts:[{number:1,first:1,time_seconds:8.5}]}}};
    state.jobs=[{id:'render',kind:'render',status:'completed',project_id:state.project.id,result:{video_url:'/media/movie.mp4',output_revision:state.project.revision}}];
  `);
  assert.match(h.run('chatResultMarkup()'),/data-action="desk-time" data-time="8.5"/);
  assert.match(h.run("state.chatResultView='video';chatResultMarkup()"),/记录此处问题/);
  assert.doesNotMatch(h.run("state.jobs[0].result.stale=true;chatResultMarkup()"),/记录此处问题/);
  assert.doesNotMatch(h.run("state.chatResultView='desk';chatResultMarkup()"),/desk-time/);
});
test('lead rates use weighted views, never count a project missing a denominator or expose draft content',()=>{
  const h=room();
  const totals=h.plain("studioLedger([{views:50,inquiries:4,appointments:2,contracts:1},{views:950,inquiries:2,appointments:1,contracts:0},{views:0,inquiries:8,appointments:7,contracts:6},null])");
  assert.deepEqual(totals,{views:1000,inquiries:6,appointments:3,contracts:1,count:2});
  assert.equal(h.run("directorMode({settings:{director_mode:'auto',content_type:'brand_intro'}})"),'服务介绍');
  assert.equal(h.run("directorMode({format:'口播',settings:{director_mode:'auto'}})"),'口播');
});
test('adopting an AI topic preserves an explicit reference, ignores forged IDs and omits ambiguous attribution',()=>{
  const h=room();
  assert.equal(h.run("adoptedBrief({settings:{production_brief:'参考样本 7708194951012510377'}},'新选题 参考样本 7654801283353758991')"),'新选题\n参考样本 7708194951012510377');
  assert.equal(h.run("adoptedBrief({settings:{production_brief:'参考样本 7708194951012510377 参考样本 7654801283353758991'}},'换题')"),'换题');
});
test('an identical hook is not displayed twice unless the board includes the repeated delivery',()=>{
  const h=room();
  assert.equal(h.run("state.project.script.hook='这笔钱，收到了吗？';simpleScriptLines().length"),1);
  assert.equal(h.run("state.project.scenes.push({...state.project.scenes[0],id:'s2'});simpleScriptLines().length"),2);
});
test('the private library opens from home and shows correct results for the filtered collection',async()=>{
  const h=room();
  h.run("state.view='home';state.projects=[state.project,{id:'p2',name:'另一集',settings:{director_mode:'trend'},format:'短剧'}];initEvents()");
  h.setTransport((path,options,normal)=>path.endsWith('/outcomes')?
    {project_id:'p2',views:500,inquiries:8,appointments:2,contracts:0,others:[{project_id:h.run('state.project.id'),views:500,inquiries:4,appointments:1,contracts:0}]}:normal(path,options));
  await h.run('openStudioLibrary()');
  assert.match(h.node('#studioSummary').innerHTML,/12\.00/);
  assert.match(h.node('#studioProjects').innerHTML,/精准获客/);
  assert.equal(h.requests.filter(r=>r.method!=='GET').length,0);
});
