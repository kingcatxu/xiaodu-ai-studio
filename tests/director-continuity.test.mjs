import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudStoryCraft as craft} from '../worker/story-craft.js';

function cue(line,actor_id,extra={}){
  return {line,actor_id,source:'llm',visible_actor_ids:[actor_id],...extra};
}

test('same counter and screen positions survive alternating dialogue, close-ups and resets',()=>{
  const ids=['owner','cashierTao'];
  const rows=[
    cue(1,ids[0],{setting:'闭店后的柜台',visible_actor_ids:ids}),
    cue(2,ids[1],{visible_actor_ids:ids.slice().reverse()}),
    cue(3,ids[0],{camera:'单人特写，手慢慢缩回'}),
    cue(4,ids[1]),
    cue(5,'taxGu',{scene_cut:true,setting:'另一天的办公室'}),
    cue(6,ids[0])
  ];
  const staged=craft.stageDialogue(rows,new Map(rows.map(d=>[d.line,{...d}])));
  for(const i of [0,1,3]){
    assert.deepEqual(staged[i].visible_actor_ids,ids);
    assert.equal(staged[i].setting,'闭店后的柜台');
    assert.match(staged[i].blocking,/owner在画面左侧，cashierTao在右侧/);
  }
  assert.deepEqual(staged[2].visible_actor_ids,['owner']);
  assert.deepEqual(staged[4].visible_actor_ids,['taxGu','owner']);
  assert.equal(staged[5].setting,'另一天的办公室');
  assert.deepEqual(rows[1].visible_actor_ids,['cashierTao','owner']);
  assert.deepEqual(craft.stageDialogue(rows,new Map(rows.map(d=>[d.line,d]))),rows);
});

test('shot handoff uses previous physical action, never prior speech or events before a time jump',()=>{
  const pair=['owner','cashierTao'];
  const scenes=pair.map(actor_id=>({actor_id,visible_actor_ids:pair,text:'不能重复这句对白',direction:{action:'把蓝笔推回去',interaction:'店主的手停住'}}));
  const handoff=craft.shotHandoff(scenes,1);
  assert.match(handoff,/蓝笔.*手停住/);
  assert.doesNotMatch(handoff,/不能重复/);
  scenes[1].direction.scene_cut=true;
  assert.equal(craft.shotHandoff(scenes,1),'');
  scenes[1].direction={story_beat:{role:'bridge'}};
  assert.equal(craft.shotHandoff(scenes,1),'');
  scenes[1].direction={};
  scenes[1].visible_actor_ids=['cashierTao','taxGu'];
  assert.equal(craft.shotHandoff(scenes,1),'');
});

test('a revolving supporting cast is flagged for review unless it is a deliberate entrance or cut',()=>{
  const project={format:'短剧',settings:{story_workflow_version:2},scenes:['accountantChen','xiaodu','accountantChen'].map((id,i)=>({
    id:'s'+i,actor_id:'owner',visible_actor_ids:['owner',id],direction:{line:i+1}
  }))};
  const flagged=()=>craft.quality(project).checks.some(c=>c.code==='CRAFT_PARTNER_CHANGE');
  assert.equal(flagged(),true);
  project.scenes[1].direction.scene_cut=true;
  assert.equal(flagged(),false);
  project.scenes[1].direction={action:'小都推门进来'};
  assert.equal(flagged(),false);
});
