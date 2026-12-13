import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudPerformance as performance} from '../worker/performance.js';

const actors=[{id:'owner',name:'店主'},{id:'xiaodu',name:'小都'}];
const project={format:'短剧',script:{mode:'ai',client_duel:true}};
const shot=(actor_id,role,direction={})=>({
  actor_id,visible_actor_ids:['owner','xiaodu'],text:'这是一段测试对白。',
  direction:{source:'llm',story_beat:{role},...direction}
});
const shotList=[
  shot('owner','hook'),shot('owner','setup'),shot('owner','pressure',{action:'老板按住合同'}),
  shot('xiaodu','turn',{interaction:'老板眼神一滞'}),shot('owner','payoff')
];
const play=(scenes=shotList,settings={},work=project)=>performance.plan(scenes,actors,settings,work);

test('the marked pair use contrasting tempo and silent reaction while preserving assigned movements and audio timing',()=>{
  const scenes=structuredClone(shotList);
  const takes=play(scenes),plain=play(scenes,{},null);
  assert.match(takes[0].prompt,/老板先占住节奏.*胸有成竹/);
  assert.match(takes[1].prompt,/小都的视线先停在疑点上/);
  assert.match(takes[2].prompt,/轻喜剧.*利落拍板/);
  assert.match(takes[3].prompt,/拿回主动.*慢半拍.*重音落在证据上.*店主眼神一滞，全程闭口无声/);
  assert.match(takes[4].prompt,/替代办法.*老板亲自决定/);
  for(const [i,take] of takes.entries()){
    assert.doesNotMatch(take.prompt,/测试对白|undefined/);
    assert.ok(take.prompt.length<=180,take.prompt);
    for(const key of ['action','reaction','emotion','motivation','intensity','tts'])assert.deepEqual(take[key],plain[i][key]);
  }
  assert.deepEqual(scenes,shotList);
});

test('legacy, manual and nonbusiness footage and unrelated speakers never receive pair direction',()=>{
  const untouched=(scenes,settings={},work=project)=>assert.deepEqual(play(scenes,settings,work),performance.plan(scenes,actors,settings));
  for(const script of [{},{client_duel:1},{client_duel:true,mode:'manual'},{client_duel:true,original_dialogue_restored:true}])
    untouched(shotList,{},{...project,script});
  untouched(shotList,{},{...project,format:'口播'});
  untouched(shotList,{content_type:'knowledge_explainer'});
  untouched(shotList,{actor_performance_overrides:{owner:'轻声回答'}});
  untouched(shotList,{actor_performance_overrides:{xiaodu:'手扶着门，不要移动'}});
  untouched([
    shot('owner','pressure',{source:'manual'}),
    shot('owner','hook',{action:'老板语速放慢'}),
    shot('xiaodu','bridge'),
    {...shot('xiaodu','turn'),visible_actor_ids:['xiaodu']},
    {...shot('xiaodu','turn'),visible_actor_ids:['owner','xiaodu','taxGu']},
    {...shot('owner','hook'),visible_actor_ids:['owner','accountantChen']},
    {...shot('xiaodu','turn'),visible_actor_ids:['taxGu','xiaodu']}
  ]);
  const [turn]=play([shot('xiaodu','turn')],{actor_voice_overrides:{xiaodu:{speed:.9}}});
  assert.doesNotMatch(turn.tone,/重音落在证据上/);
});
