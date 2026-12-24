import test from 'node:test';
import assert from 'node:assert/strict';
import {harness,project} from './creative-ui-harness.mjs';

function setup(){
  const h=harness({reducedMotion:true});
  h.run(`state.view='home';state.current_user={id:'b'.repeat(32),role:'user',company:'阳台花店',enabled:true};
    state.actors=[{id:'xiaodu',name:'小禾'},{id:'gardener',name:'花花'},{id:'buyer',name:'小宏'}];renderEditor();`);
  h.box.plan={name:'门店短剧',cast:['gardener','buyer'],shape:'landscape',tone:'warm',kind:'短剧',brief:'拍一条短剧，两个人讨论阳台该种哪种花。'};
  return h;
}
test('local previews and choosing a preset never create jobs; the submitted project keeps only this company’s roster',async()=>{
  const h=setup();
  for(let i=0;i<3;i++){
    const sample=h.plain('state.sampleIndex='+i+';sampleStoryboard()');
    assert.ok(sample.scenes.length>=4);
    assert.equal(h.run('samplePoster()').includes(sample.name),true);
  }
  await h.run('useShootPlan(plan,true)');
  assert.equal(h.requests.length,0);
  assert.equal(h.run('state.homeDraft'),h.box.plan.brief);
  h.setTransport(async(path,o,normal)=>{
    if(path!=='/projects')return normal(path,o);
    const p=project('draft',{...o.data,script:{body:'',source_ids:[]},scenes:[]});
    h.serverProjects.set('draft',p);
    return p;
  });
  await h.run("sendHomeMessage(undefined,{direct:true})");
  const p=h.posts('/projects')[0].data;
  assert.deepEqual([p.width,p.height],[1920,1080]);
  assert.equal(p.settings.casting_mode,'manual');
  assert.deepEqual(p.settings.cast_actor_ids,['gardener','buyer']);
  assert.equal(p.settings.narrative_style,'warm');
  assert.equal(p.settings.brand_mark,false);
  assert.equal(h.posts('/jobs').length,1,h.run('state.homeError'));
  assert.equal(h.run('state.shootPlan'),null);
});
test('a stale cast or a conflicting brief stops before creating a project and preserves text',async()=>{
  const h=setup();
  await h.run('useShootPlan(plan,true)');
  await h.run("state.homeDraft='帮我写个口播';sendHomeMessage()");
  assert.match(h.run('state.homeError'),/不一样/);
  await h.run("state.homeDraft=plan.brief;state.actors.pop();sendHomeMessage()");
  assert.match(h.run('state.homeError'),/演员/);
  assert.equal(h.requests.length,0);
  assert.equal(h.run('state.homeDraft'),h.box.plan.brief);
});
test('reuse carries only shot choices, available actors and shape, never old copy or materials',()=>{
  const h=setup();
  h.box.old={name:'旧项目',format:'口播',width:1080,height:1080,script:{body:'不要带入'},settings:{narrative_style:'warm',presenter_actor_id:'gardener',production_brief:'不要带入'},scenes:[{actor_id:'buyer',asset_id:'private'}]};
  const pick=h.plain('fromExistingShoot(old)');
  assert.deepEqual(pick,{kind:'口播',cast:['gardener'],tone:'warm',shape:'square'});
  const p=h.plain("applyShootPlan(homeProjectData('给我写一篇口播','key'),fromExistingShoot(old))");
  assert.equal(p.settings.presenter_actor_id,'gardener');
  assert.equal(p.width,p.height);
  assert.doesNotMatch(JSON.stringify(p),/private|不要带入/);
});
test('draft tools refuse stale projects and unsynced manuscripts',()=>{
  const h=harness();
  assert.throws(()=>h.run("openDraftTool('delivery-kit',{dataset:{projectId:state.project.id,revision:state.project.revision+1}})"),/刚有变化/);
  h.run("state.project.settings.script_needs_rewrite=true");
  assert.equal(h.run("readyToRead(state.project)"),false);
});