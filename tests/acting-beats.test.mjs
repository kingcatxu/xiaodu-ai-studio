import assert from 'node:assert/strict';
import test from 'node:test';
import { CloudActingBeats as beats } from '../worker/acting-beats.js';
import { CloudDramaWriting } from '../worker/drama-writing.js';
import { CloudPerformance } from '../worker/performance.js';

const talk=(...words)=>words.map((text,i)=>({speaker:i%2?'owner':'xiaodu',text,action:''}));

test('the listener reacts to a word already spoken, then carries the silence into their own line',()=>{
  const rows=talk('您再看一眼。','看什么？','把明天那批也算送到了？','明天连门都没出……');
  const original=structuredClone(rows);
  const [beat]=beats.plan(rows);
  assert.equal(beat.line,3);
  assert.equal(beat.reply_line,4);
  assert.equal(beat.listener,'owner');
  assert.equal(beat.cue,'把明天那批也算送到了');
  assert.match(beat.interaction,/听到「把明天那批也算送到了」后/);
  assert.match(beat.continuity,/接话/);
  assert.doesNotMatch(JSON.stringify(beat),/连门都没出/);
  assert.deepEqual(rows,original);
});

test('leave resting exchanges alone and avoid guessing who can see or hear a line',()=>{
  const pair=talk('哪笔钱有问题？','原来打错了。');
  for(const rows of [null,new Array(3),[{}],talk('坐会儿吧。','好。'),[pair[0],{...pair[1],speaker:'xiaodu'}],
    [...pair,{speaker:'guest',text:'进来吧。'}],talk('你看，你看。','原来如此。'),
    ...[{locked:true},{offscreen:true},{scene_cut:true},{action:'切至门外'},{action:'面无表情'}]
      .map(change=>[pair[0],{...pair[1],...change}])]){
    assert.deepEqual(beats.plan(rows),[]);
  }
});

test('play the turn, not every question, and keep the final decision separate from the first objection',()=>{
  const rows=talk('那您找谁签？','难道还要我去？','他说他签过了。','我拿什么去找人？',
    '那您再看底下呢？','这么说，还少一道？','您还要签吗？','先别签，我去确认。');
  const plan=beats.plan(rows);
  assert.deepEqual(plan.map(b=>b.line),[3,5,7]);
  assert.match(plan[0].continuity,/顾虑/);
  assert.match(plan[1].continuity,/疑惑/);
  assert.match(plan[2].continuity,/决定/);
  assert.ok(plan.every(b=>rows[b.line-1].text.includes(b.cue)&&b.reply_line===b.line+1));
  assert.deepEqual(beats.plan(rows),plan);
  const close=talk('还接着开吗？','这不对……','原来还没到。');
  assert.equal(beats.plan(close).length,1);
});

test('a long line reacts only on its cue shot and the performance renderer keeps the gesture silent',()=>{
  const lines=talk('这趟走的是您平时走的那条路，哪天收的哪天退的您比我清楚。咱们回头再把那辆车的去向对一遍。您说这箱货昨天已经到了，那现在还在这儿的，算谁的？','我明明看着它出去的。');
  const [beat]=beats.plan(lines);
  assert.equal(beat.cue,'算谁的');
  const visible_actor_ids=['xiaodu','owner'];
  const script=CloudDramaWriting.prepare({writers_room:{version:1},
    scene_directions:lines.map(({speaker},i)=>({line:i+1,actor_id:speaker,visible_actor_ids,
      interaction:i?'':beat.interaction}))},lines);
  assert.ok(script.scene_directions.length>2);
  const scenes=script.body.split('\n').map((s,i)=>({
    actor_id:script.scene_directions[i].actor_id,text:s.split('：')[1],direction:script.scene_directions[i],visible_actor_ids
  }));
  assert.equal(scenes.slice(0,-1).map(s=>s.text).join(''),lines[0].text);
  assert.deepEqual(scenes.filter(s=>s.direction.interaction===beat.interaction),scenes.filter(s=>s.text.includes(beat.cue)));
  const motion=CloudPerformance.plan(scenes,[{id:'owner',name:'老板'},{id:'xiaodu',name:'小都'}],{},{format:'短剧',script});
  assert.doesNotMatch(motion[0].reaction,/前探/);
  assert.match(motion.at(-2).reaction,/重心往前探.*闭口无声/);
  assert.doesNotMatch(motion.at(-2).prompt,/算谁的/);
});
