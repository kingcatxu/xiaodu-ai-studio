import assert from 'node:assert/strict';
import test from 'node:test';
import {harness,job} from './creative-ui-harness.mjs';
import {CloudPerformance} from '../worker/performance.js';
import {CloudSeed} from '../worker/seed.js';

function studio(options){
  const h=harness(options);
  h.box.cast=[['xiaodu','小都'],['owner','老周']].map(([id,name])=>({
    id,name,role:'经营情景短剧',preview_url:'/media/'+id+'.webp',acting_profile:{...CloudPerformance.profile(id),voice:'留半拍再接话'}
  }));
  h.box.emotions=CloudPerformance.emotions;
  h.run(`
    state.actors=cast;
    state.acting_emotions=emotions;
    state.project.format='短剧';
    state.project.scenes=[
      {id:'a',actor_id:'owner',visible_actor_ids:['owner','xiaodu'],text:'牛肉怎么少了？',duration:4,video_asset_id:'clip1',direction:{camera:'推近',action:'指着冰柜'}},
      {id:'b',actor_id:'owner',visible_actor_ids:['owner'],text:'补贴也没了。',duration:4,video_asset_id:'clip2'}
    ];
    state.project.workflow.performance_plan=[
      {scene_id:'b',emotion:'惊讶',intensity:3,action:'翻小票'},
      {scene_id:'a',emotion:'疑惑',intensity:2,motivation:'想弄清差额',action:'眉心轻拢',tone:'先轻声，问到最后才抬高',reaction:'小都抬眼 <script>不念出来</script>'}
    ];
    state.assets=[{id:'clip1',kind:'video'},{id:'clip2',kind:'video'},{id:'old',kind:'image',url:'/media/old.webp'}];
    state.project.settings.actor_visual_snapshots={owner:{portrait_asset_id:'old',visual_version_id:'previous'}};
    state.project.clips=[{id:'video1',scene_id:'a',track:'video',asset_id:'clip1'},{id:'video2',scene_id:'b',track:'video',asset_id:'clip2'}];
  `);
  h.setTransport((path,options,normal)=>{
    if(path==='/projects/current'&&options.method==='PATCH')return {...h.plain('state.project'),revision:options.data.expected_revision+1};
    return normal(path,options);
  });
  return h;
}
async function openCard(h,kind,id){
  if(kind==='actor')h.run("state.view='actors';renderActorsPage()");
  else h.node('#pageContent').innerHTML=h.run('creativeSceneMarkup()');
  h.box.button=h.node('#pageContent').querySelector(`[data-action="acting-${kind}"][data-id="${id}"]`);
  assert(h.box.button);
  await h.run('handleAction(button.dataset.action,button)');
  return h.node('#dialogBody');
}
async function submit(h,values){
  const form=h.node('#dialogBody').querySelector('#actingForm');
  assert(form);
  form.entries=form.querySelectorAll('select,textarea').map(el=>[el.getAttribute('name'),values[el.getAttribute('name')]??el.querySelector('option[selected]')?.value??el.value]);
  h.box.form=form;
  await h.run('handleSubmit(form)');
}

test('the host leads the full cast and profiles are available before there is a project',async()=>{
  const h=studio();
  h.box.fullCast=CloudSeed.actors.map(a=>({...a,acting_profile:CloudPerformance.profile(a.id)}));
  h.run('state.project=null;state.actors=fullCast');
  const dialog=await openCard(h,'actor','chefZhou');
  const cards=h.node('#pageContent').querySelectorAll('.actor-card');
  assert.equal(cards.length,18);
  assert.equal(cards[0].querySelector('h3').textContent,'小都');
  assert(cards.every(card=>card.querySelector('[data-action="acting-actor"]')));
  assert.equal(dialog.querySelector('h3').textContent,'老周');
  assert.equal(dialog.querySelector('p').textContent,'餐饮老板');
  assert(dialog.textContent.includes(CloudPerformance.profile('chefZhou').voice));
  assert.equal(dialog.querySelector('form'),null);
});

test('shot direction shows the speaking actor, the listener and the saved appearance, by scene id',async()=>{
  const h=studio();
  const dialog=await openCard(h,'scene','a');
  assert.match(h.box.button.textContent,/疑惑/);
  assert.match(dialog.textContent,/想弄清差额/);
  assert.match(dialog.textContent,/先轻声，问到最后才抬高/);
  assert.match(dialog.textContent,/小都抬眼/);
  assert.equal(dialog.querySelector('script'),null);
  assert.equal(dialog.querySelector('img').getAttribute('src'),'/media/old.webp');
  assert.equal(dialog.querySelectorAll('#actingEmotion option').length,CloudPerformance.emotions.length+1);
  assert.equal(dialog.querySelectorAll('#actingLevel option').length,6);
  assert.match(h.run('storyboardCard(state.project.scenes[0],0)'),/data-action="acting-scene"/);
  await submit(h,{});
  assert.equal(h.requests.length,0,'viewing automatic suggestions does not turn them into overrides');
  const solo=await openCard(h,'scene','b');
  assert.doesNotMatch(solo.textContent,/对手反应/);
});

test('a shot edit is one revision, preserving dialogue, camera, cast, snapshots and unrelated footage',async()=>{
  const h=studio();
  h.run("state.project.script.scene_directions=[{line:1,actor_id:'owner',setup:'最后一块牛肉'},{line:2,actor_id:'owner',payoff:'核对补贴'}]");
  await openCard(h,'scene','a');
  await submit(h,{emotion:'坚定',intensity:'4',motivation:'要把成本算清楚',interaction:'小都回看价目表'});
  assert.equal(h.requests.length,1);
  const {method,path,data}=h.requests[0];
  assert.equal(method,'PATCH');
  assert.equal(path,'/projects/current');
  assert.equal(data.expected_revision,4);
  assert.equal(data.workflow,undefined);
  assert.deepEqual(data.scenes[0].direction,{camera:'推近',action:'指着冰柜',emotion:'坚定',intensity:4,motivation:'要把成本算清楚',interaction:'小都回看价目表'});
  assert.equal(data.script.scene_directions[0].emotion,'坚定');
  assert.equal(data.script.scene_directions[0].setup,'最后一块牛肉');
  assert.equal(data.script.scene_directions[1].payoff,'核对补贴');
  assert.equal(data.scenes[0].text,'牛肉怎么少了？');
  assert.equal(data.settings.actor_visual_snapshots.owner.visual_version_id,'previous');
  assert.deepEqual(data.scenes[0].visible_actor_ids,['owner','xiaodu']);
  assert.equal(data.scenes[0].media_stale,true);
  assert.equal(data.clips[0].stale,true);
  assert.equal(data.scenes[1].media_stale,undefined);
  assert.equal(data.clips[1].stale,undefined);
  assert.equal(data.settings.script_needs_rewrite,undefined);
  assert.equal(h.run('state.dialogView'),null);
  h.run("Object.assign(state.project.scenes[0],{emotion:'坚定',intensity:4,motivation:'要把成本算清楚'})");
  await openCard(h,'scene','a');
  await submit(h,{emotion:'',intensity:'',motivation:''});
  const reset=h.requests[1].data;
  for(const key of ['emotion','intensity','motivation']){
    assert(!(key in reset.scenes[0].direction));
    assert(!(key in reset.scenes[0]));
    assert(!(key in reset.script.scene_directions[0]));
  }
});

test('actor profiles customize only this project, including shots where the actor listens',async()=>{
  const h=studio();
  h.run("state.project.settings.actor_performance_overrides={owner:'报数前停顿'}");
  const dialog=await openCard(h,'actor','xiaodu');
  assert.match(dialog.textContent,/留半拍再接话/);
  assert(dialog.textContent.includes(CloudPerformance.profile('xiaodu').gesture));
  assert.match(dialog.textContent,/仅用于《作品 current》/);
  await submit(h,{performance:'想笑又忍住，看着对方才开口'});
  const patch=h.requests[0].data;
  assert.deepEqual(patch.settings.actor_performance_overrides,{owner:'报数前停顿',xiaodu:'想笑又忍住，看着对方才开口'});
  assert.equal(patch.scenes[0].media_stale,true);
  assert(!patch.scenes[1].media_stale);
  assert.equal(h.run('state.actors[0].performance'),undefined);
  await openCard(h,'actor','xiaodu');
  await submit(h,{performance:''});
  assert.deepEqual(h.requests[1].data.settings.actor_performance_overrides,{owner:'报数前停顿'});
  assert(h.requests.every(r=>r.path==='/projects/current'&&r.method==='PATCH'));
});

test('a stale, invalid or in-production dialog cannot patch or start generation',async()=>{
  const h=studio();
  await openCard(h,'scene','a');
  await assert.rejects(submit(h,{emotion:'无效'}),/请检查/);
  await assert.rejects(submit(h,{intensity:'6'}),/请检查/);
  h.run('state.project.revision++');
  await assert.rejects(submit(h,{emotion:'愤怒'}),/作品状态已变化/);
  assert.equal(h.requests.length,0);
  const busy=studio({jobs:[job()]});
  const dialog=await openCard(busy,'scene','a');
  assert.match(dialog.textContent,/想弄清差额/);
  assert.equal(dialog.querySelector('form'),null);
  assert.equal(busy.requests.length,0);
});
