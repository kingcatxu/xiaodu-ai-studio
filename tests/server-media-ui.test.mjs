import assert from 'node:assert/strict';
import test from 'node:test';
import {harness,job} from './creative-ui-harness.mjs';

const ids=['s1','s2','s3','s4','s5'];
const task=(changes={})=>job('background',{
  kind:'video',server_managed:true,phase:'video',step_index:1,
  options:{generation_scope:'scenes',scene_ids:ids},
  steps:[{kind:'voice',status:'completed',completed:5,total:5},{kind:'video',status:'running',completed:3,total:5}],
  provider_tasks:ids.slice(0,4).map((scene_id,i)=>({scene_id,status:i===3?'RUNNING':'succeeded'})),...changes
});
function setup(jobs=[task()]){
  const h=harness({jobs});
  h.box.ids=ids;
  h.run(`state.server_media_queue=true;state.project.format='短剧';
    state.project.scenes=ids.map(id=>({id,text:'你好。',duration:3}));
    state.project.script.drama_plan={duration_seconds:15,parts:[{number:1,first_line:1,last_line:5}]};
    renderEditor()`);
  return h;
}
test('managed generation shows confirmed counts and the actual pending shot across all workbench views',()=>{
  const h=setup();
  h.run("state.advanceErrors.set('background','过期网络错误');state.chatResultView='video'");
  for(const html of [h.run('simpleVideoMarkup()'),h.run('chatResultMarkup()'),h.run('directorDesk(state.project)'),h.run('jobCard(state.jobs[0])'),h.node('#simpleChatMessages').textContent]){
    assert.match(html,/后台制作.*已保存 3\/5 镜.*第 4 镜生成中/);
    assert.doesNotMatch(html,/保持这个页面|过期网络错误/);
  }
  h.run("state.jobs[0].options.scene_ids=['s4'];state.jobs[0].steps[1]={kind:'video',status:'running',total:1,completed:0};refreshChatFragments()");
  assert.match(h.node('#simpleChatMessages').textContent,/已保存 0\/1 镜.*第 4 镜生成中/);
  h.run("state.jobs[0].step_index=0;state.jobs[0].steps[0].completed=1");
  assert.match(h.run('simpleTaskMarkup(state.jobs[0])'),/配音已保存 1\/5 段/);
  h.run("state.jobs[0].status='queued'");
  assert.match(h.run('simpleTaskMarkup(state.jobs[0])'),/后台排队中/);
  assert.equal(h.requests.length,0);
});
test('the pre-submission notice is gated by the server capability',()=>{
  const h=setup([]);
  assert.match(h.run('chatResultMarkup()'),/计费.*关闭页面后仍会继续生成，可在工作台停止/);
  h.run('state.server_media_queue=false');
  assert.doesNotMatch(h.run('chatResultMarkup()'),/关闭页面后仍会继续生成/);
});
function finish(h){
  h.run(`Object.assign(state.jobs[0],{status:'completed',result:{output_revision:4}});
    state.assets=ids.map(id=>({id,kind:'video',url:'/media/'+id+'.mp4'}));
    state.project.clips=ids.map((id,i)=>({id:'clip_'+i,scene_id:id,asset_id:id,start:i*3,duration:3,track:'video',enabled:true}));
    refreshState=async()=>{};globalThis.renders=0;
    startBrowserExport=async()=>{renders++}`);
}
test('the initiating browser resumes one local merge after reopening, without a new generation request',async()=>{
  const h=setup();
  h.run('queueSimpleExport(state.jobs[0]);state.simpleExportJobs.clear();browserMerges.clear()');
  finish(h);
  h.run('restoreDramaExport();document.hidden=true');
  await h.run('maybeSimpleAutoExport()');
  assert.equal(h.run('renders'),0);
  await h.run('document.hidden=false;Promise.all([maybeSimpleAutoExport(),maybeSimpleAutoExport()])');
  await h.run('restoreDramaExport();maybeSimpleAutoExport()');
  assert.equal(h.run('renders'),1);
  assert.equal(h.requests.length,0);
});
test('no automatic merge for an unrelated browser, a finished render, unavailable storage or a revised project',async()=>{
  for(const mode of ['other','rendered','denied','edited']){
    const h=setup();finish(h);
    if(mode!=='other')h.run('queueSimpleExport(state.jobs[0]);state.simpleExportJobs.clear();browserMerges.clear()');
    if(mode==='rendered')h.run("state.jobs.push({kind:'render',project_id:'current',status:'completed',result:{output_revision:4,video_url:'/media/final.mp4'}})");
    if(mode==='denied')h.run("localStorage.getItem=()=>{throw new Error('blocked')}");
    if(mode==='edited')h.run('state.project.revision++');
    await h.run('restoreDramaExport();maybeSimpleAutoExport()');
    assert.equal(h.run('renders'),0,mode);
    assert.equal(h.requests.length,0);
  }
});
