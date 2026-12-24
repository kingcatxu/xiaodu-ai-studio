import test from 'node:test';
import assert from 'node:assert/strict';
import {harness} from './creative-ui-harness.mjs';
import {CloudStoryCraft} from '../worker/story-craft.js';

test('the five-shot home demo is local and creates no project, inspiration or job',async()=>{
  const h=harness({reducedMotion:true});
  let demo;
  h.box.window.XiaoduShotPreview={open:data=>{demo=data;}};
  h.run("state.view='home';renderEditor()");
  await h.run("handleAction('studio-sample',{dataset:{}})");
  assert.equal(demo.project.scenes.length,5);
  assert.equal(demo.project.scenes.reduce((sum,s)=>sum+s.duration,0),22);
  assert.equal(demo.startIndex,0);
  assert.equal(h.requests.length,0);
});

test('a company starts voiceover drafts with its own presenter, no owner logo or fixed cast',()=>{
  const h=harness({reducedMotion:true});
  h.run(`state.current_user={id:'e'.repeat(32),role:'user',company:'花店'};
    state.actors=[{id:'xiaodu',name:'小禾'},{id:'new',name:'小雨'}];
    state.space_profile={presenter_actor_id:'new'};`);
  const p=h.plain("homeProjectData('写一篇口播，刚买的鲜花怎么养？','req')");
  assert.match(h.run('companyControls()'),/小雨/);
  assert.equal(p.format,'口播');
  assert.equal(p.settings.presenter_actor_id,'new');
  assert.equal(p.settings.brand_mark,false);
  assert.equal(p.settings.series,undefined);
  assert.doesNotMatch(JSON.stringify(p),/小都|子都/);
  assert.equal(h.requests.length,0);
});

test('the company director and review checklist do not assign the tax advisory relationship',()=>{
  const project={format:'短剧',settings:{story_workflow_version:2,brand_profile_version:'company-v1',content_type:'business_story',director_mode:'leads'},
    script:{body:'小禾：这束花刚买的，怎么就蔫了？\n阿远：你摸摸，瓶子里还有水吗？'},
    scenes:['xiaodu','owner'].map((actor_id,i)=>({id:'s'+i,actor_id,text:i?'你摸摸，瓶子里还有水吗？':'这束花刚买的，怎么就蔫了？',direction:{line:i+1,visible_actor_ids:['xiaodu','owner']}}))};
  const plan=CloudStoryCraft.directorPlan(project);
  assert.doesNotMatch(JSON.stringify([plan.summary,plan.cue(0),plan.cue(1),CloudStoryCraft.quality(project)]),/子都|小都|外部顾问|老板看到|外部财税/);
});
