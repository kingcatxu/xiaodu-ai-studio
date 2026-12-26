import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,job} from './creative-ui-harness.mjs';

function setup(jobs=[]){
  const h=harness({jobs,reducedMotion:true});
  const trash=new Map();
  h.run("confirmAction=async()=>true;state.worksSearch='旧搜索';");
  h.setTransport(async(path,options,normal)=>{
    if(path.endsWith('/outcomes'))return {project_id:'current',others:[]};
    if(path==='/projects?scope=deleted'){
      if(h.offline)throw new Error('读取失败，请重新加载');
      return [...trash.values()];
    }
    if(options.method==='DELETE'){
      const result=await normal(path,options);
      trash.set(result.project.id,result.project);
      return result;
    }
    if(path.endsWith('/restore')){
      const p=trash.get(path.split('/')[2]);
      assert.equal(options.data.expected_revision,p.revision);
      const restored={...p};delete restored.deleted_at;
      trash.delete(p.id);h.serverProjects.set(p.id,restored);
      return restored;
    }
    return normal(path,options);
  });
  h.action=(action,id='')=>h.run('handleAction('+JSON.stringify(action)+',{dataset:{id:'+JSON.stringify(id)+'}})');
  h.open=async id=>{
    await h.action('studio-library');
    assert.match(h.node('#dialogFooter').innerHTML,new RegExp('data-action="works-section" data-id="'+id+'"'));
    await h.action('works-section',id);
  };
  return h;
}

test('deleting the last conversation leaves the recycle bin available and its restored work selectable',async()=>{
  const h=setup();h.serverProjects.delete('other');
  h.run("state.projects=[state.project]");
  await h.run("deleteConversation('current')");
  assert.deepEqual(h.plain('[state.project,state.view,state.projects.length]'),[null,'home',0]);
  await h.open('deleted');
  assert.deepEqual(h.plain('[state.view,state.worksFilter,state.worksSearch,state.dialogView]'),['works','deleted','',null]);
  assert.match(h.node('#pageContent').innerHTML,/data-action="restore-project" data-id="current"/);
  await Promise.all([h.action('restore-project','current'),h.action('restore-project','current')]);
  assert.equal(h.posts('/projects/current/restore').length,1);
  assert.deepEqual(h.plain('[state.worksFilter,state.project?.id,state.projects.length,state.deletedProjects.length]'),['all','current',1,0]);
  await h.action('open-project','current');
  assert.equal(h.run('state.view'),'create');
});

test('the shelf opens all tasks, then returns to the selected work without losing text',async()=>{
  const h=setup([job('done',{project_id:'other',status:'completed'})]);
  h.run("state.chatDrafts.current='等我接着改'");
  await h.open('tasks');
  assert.deepEqual(h.plain('[state.view,state.worksFilter,state.jobsScope]'),['works','tasks','all']);
  assert.match(h.node('#pageContent').innerHTML,/data-job-id="done"/);
  assert.match(h.node('#pageContent').textContent,/作品 · 作品 other/);
  assert.equal(h.node('#settingsBack').dataset.view,'create');
  await h.run("openView('create')");
  assert.equal(h.run('state.chatDrafts.current'),'等我接着改');
  assert.equal(h.run('state.project.id'),'current');
});

test('trash retry is available without stale search filters and leaves live work selected',async()=>{
  const h=setup();h.offline=true;
  await assert.rejects(h.open('deleted'),/读取失败/);
  assert.match(h.node('#pageContent').innerHTML,/data-action="refresh-deleted-projects"/);
  h.offline=false;
  await h.action('refresh-deleted-projects');
  assert.match(h.node('#pageContent').innerHTML,/没有已删除的作品/);
  assert.equal(h.run('state.project.id'),'current');
});

test('a detached shelf action cannot open a deleted list or issue requests',async()=>{
  const h=setup();
  await h.action('works-section','deleted');
  assert.equal(h.requests.length,0);
  assert.equal(h.run('state.view'),'create');
});
