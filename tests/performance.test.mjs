import test from 'node:test';
import assert from 'node:assert/strict';
import {CloudPerformance as performance} from '../worker/performance.js';
import {CloudSeed} from '../worker/seed.js';

const {actors}=CloudSeed;
const shot=(actor_id,text,direction={},visible_actor_ids=[actor_id])=>({actor_id,text,direction,visible_actor_ids});
const plan=(scenes,settings)=>performance.plan(scenes,actors,settings);

test('all 25 cast members have distinct acting, movement and vocal habits',()=>{
  assert.equal(actors.length,25);
  for(const field of ['trait','gesture','restraint','voice']){
    const values=actors.map(({id})=>performance.profile(id)[field]);
    assert.ok(values.every(value=>value?.length>4));
    assert.equal(new Set(values).size,actors.length,field);
  }
  const custom=performance.profile('guest');
  assert.deepEqual(performance.profile('__proto__'),custom);
  const copy=performance.profile('xiaodu');
  copy.gesture='替换';
  assert.notEqual(performance.profile('xiaodu').gesture,copy.gesture);
  for(const {id} of actors){
    const [solo]=plan([shot(id,'核对一下。')]);
    assert.ok(solo.tone.includes(performance.profile(id).voice));
    assert.equal(solo.reaction,'');
    assert.doesNotMatch(solo.prompt,/听者|闭口/);
    assert.deepEqual(solo.tts,{speed:1,pause_ms:0});
  }
});

test('every expression at all five intensities keeps a short nonverbal prompt and bounded delivery',()=>{
  assert.equal(performance.emotions.length,19);
  for(const {id} of actors){
    const others=actors.map(actor=>actor.id);
    for(const emotion of performance.emotions){
      const takes=plan([1,2,3,4,5].map(intensity=>shot(id,'这句话只供配音。',{
        emotion,intensity,scene_cut:true,motivation:'想核清账目'.repeat(20)
      },others)));
      for(const [i,take] of takes.entries()){
        assert.equal(take.emotion,emotion);
        assert.equal(take.intensity,i+1);
        assert.ok(take.action&&take.motivation&&take.tone);
        assert.ok(take.prompt.length<=180,take.prompt);
        assert.match(take.prompt,/沿用参考音频，语气/);
        assert.match(take.prompt,/其余人安静观察，全程闭口无声。$/);
        assert.doesNotMatch(take.prompt,/这句话只供配音|undefined/);
        const {speed,pause_ms}=take.tts;
        assert.ok(speed>=.92&&speed<=1.06);
        assert.ok(Number.isInteger(pause_ms)&&pause_ms>=0&&pause_ms<=350);
        if(emotion==='平静')assert.deepEqual(take.tts,{speed:1,pause_ms:0});
      }
      assert.equal(new Set(takes.map(t=>t.tone)).size,5);
      assert.ok(takes[4].tts.pause_ms>=takes[0].tts.pause_ms);
    }
  }
});

test('restaurant dialogue preserves individual objectives and silent reactions without altering the script',()=>{
  const both=['chefZhou','operatorLan'];
  const punchline='老周在纸上画了个负号，望一眼已经熄火的灶台。小都忍笑，替他扶住要滑下去的空盆。';
  const scenes=[
    shot('operatorLan','今天卖了八十六单！',{action:'阿岚举起平板报喜。老周把空牛肉盆扣在柜台上。'},both),
    shot('chefZhou','怎么只剩这么点牛肉了？',{action:'老周皱眉，阿岚一愣。'},both),
    shot('operatorLan','补贴昨晚结束了。',{action:'阿岚眼神躲闪，老周低头看小票。'},both),
    shot('chefZhou','一块零四。四毛还不够填这一个坑。明天再这么卖，我就真给锅气打工了。',
      {action:punchline,interaction:punchline},['chefZhou','xiaodu','xiaodu']),
    shot('xiaodu','老券还算数吗？',{interaction:'老周点头，跟着说话。'},['chefZhou','xiaodu'])
  ];
  const before=structuredClone(scenes);
  const beats=plan(scenes);
  assert.deepEqual(scenes,before);
  assert.deepEqual(plan(scenes),beats);
  assert.deepEqual(beats.map(t=>t.emotion),['喜悦','担忧','心虚','担忧','疑惑']);
  assert.match(beats[0].reaction,/老周把空牛肉盆扣在柜台上/);
  assert.match(beats[1].reaction,/阿岚一愣/);
  assert.match(beats[2].action,/眼神躲闪/);
  assert.match(beats[2].motivation,/剩下多少/);
  assert.match(beats[3].motivation,/自嘲/);
  assert.equal(beats[3].reaction,'小都忍笑，全程闭口无声');
  assert.doesNotMatch(beats[3].action,/忍笑|小都/);
  assert.match(beats[4].motivation,/承诺/);
  assert.equal(beats[4].reaction,'老周点头，全程闭口无声');
  assert.ok(beats[0].tts.speed>1);
  assert.ok(beats[1].tts.speed<1);
});

test('the shot direction takes precedence over legacy fields, dialogue and actor defaults',()=>{
  const scene={...shot('owner','太好了！！',{emotion:'犹豫',intensity:1,motivation:'担心伤了和气'}),emotion:'喜悦',intensity:5,motivation:'向人炫耀'};
  const library=[{id:'owner',name:'店主',performance_override:'轻声讲，不看镜头。'}];
  const [directed]=performance.plan([scene],library,{actor_performance_overrides:{owner:'收住笑意，语气放轻。'}});
  assert.equal(directed.emotion,'犹豫');
  assert.equal(directed.intensity,1);
  assert.equal(directed.motivation,'担心伤了和气');
  assert.match(directed.action,/收住笑意/);
  assert.equal(directed.tone,'语气放轻');
  assert.deepEqual(directed.tts,{speed:1,pause_ms:0});
  const [legacy]=performance.plan([{...scene,direction:{}}],library);
  assert.equal(legacy.emotion,'喜悦');
  assert.equal(legacy.intensity,5);
  assert.equal(legacy.motivation,'向人炫耀');
  assert.match(legacy.action,/轻声讲/);
  assert.deepEqual(legacy.tts,{speed:1,pause_ms:0});
  const [quiet]=plan([shot('owner','你再看看。',{action:'老板压低声音，轻声说完。',emotion:'愤怒'})]);
  assert.match(quiet.tone,/压低声音/);
  assert.deepEqual(quiet.tts,{speed:1,pause_ms:0});
  const [reveal]=plan([shot('operatorLan','得二十六斤。',{action:'阿岚越念越轻，划掉二十。'})]);
  assert.match(reveal.tone,/越念越轻/);
  assert.doesNotMatch(reveal.action,/越念越轻/);
  assert.match(reveal.action,/目光|眼|笑/);
});

test('a visible listener cannot inherit the speaking role, unwanted dialogue or a third person’s gesture',()=>{
  const duo=['xiaodu','owner'];
  const note='来帮忙对账的小都从柜台左侧接过核销单，和阿岚一起俯身看平板上的活动截止时间。';
  const [beat,second,third]=plan([
    shot('xiaodu','再看看。',{action:'小都凝神核实，老板忍笑。'},duo),
    shot('xiaodu','再看看。',{interaction:'老板开口回答，小都低头看小票。'},duo),
    shot('xiaodu','再看看。',{action:note,interaction:note},['xiaodu','operatorLan'])
  ]);
  assert.equal(beat.emotion,'平静');
  assert.equal(beat.reaction,'店主忍笑，全程闭口无声');
  assert.doesNotMatch(second.reaction,/开口|回答|小都/);
  assert.doesNotMatch(third.reaction,/接过核销单|小都从/);
});

test('business owners and the external advisor keep their own roles and hands in a shared shot',()=>{
  for(const client of ['operatorLan','founderZhe','engineerLin']){
    for(const advisor of ['xiaodu','accountantChen']){
      const pair=[client,advisor];
      const [one,two]=plan([
        shot(advisor,'这两张单据一起对。',{action:'老板一愣，顾问把两张回单摊开。'},pair),
        shot(client,'我先找出收据。',{action:'老板收回左手，顾问合上合同夹。'},pair)
      ]);
      assert.equal(one.emotion,'平静');
      assert.match(one.action,/目光随指定动作/);
      assert.match(one.reaction,/一愣/);
      assert.match(two.reaction,/合上合同夹/);
      assert.doesNotMatch(two.reaction,/收回左手/);
    }
  }
  assert.equal(performance.frameCue({visible_actor_ids:['xiaodu']},'看回单'), '');
});

test('a change of heart can happen while listening and resets at a branch or a cut',()=>{
  const pair=['founderZhe','xiaodu'];
  const setup=shot(pair[0],'太过分了！',{emotion:'愤怒',intensity:4},pair);
  const reveal=shot(pair[1],'两次催款的合同号一样。',{interaction:'老板松了一口气，把手机放下'},pair);
  const pickup=shot(pair[0],'我再核一次。',{},pair);
  const beats=plan([setup,reveal,pickup]);
  assert.equal(beats[1].emotion,'平静');
  assert.equal(beats[2].emotion,'释然');
  assert.match(beats[2].prompt,/接住听话时的释然/);
  const directed=plan([setup,reveal,{...pickup,direction:{emotion:'坚定',intensity:4}}])[2];
  assert.equal(directed.emotion,'坚定');
  assert.equal(directed.intensity,4);
  for(const direction of [{scene_cut:true},{story_beat:{role:'bridge'}}])
    assert.deepEqual(plan([setup,reveal,{...pickup,direction}])[2],plan([pickup])[0]);
});

test('a reaction lingers briefly, repeated gestures change and a cut resets continuity',()=>{
  const setup=shot('chefZhou','凭什么！',{intensity:4},['chefZhou','xiaodu']);
  const next=shot('chefZhou','我再核一次。',{},setup.visible_actor_ids);
  const results=plan([setup,next,next,next,{...next,direction:{scene_cut:true}}]);
  assert.deepEqual(results.map(b=>b.intensity),[4,3,2,1,1]);
  assert.deepEqual(results.map(b=>b.emotion),['愤怒','愤怒','愤怒','平静','平静']);
  assert.equal(new Set(results.slice(0,3).map(b=>b.action)).size,3);
  assert.equal(new Set(results.slice(0,3).map(b=>b.reaction)).size,3);
  assert.match(results[1].prompt,/余韵渐弱/);
  assert.match(results[3].prompt,/从愤怒转入本句/);
  assert.deepEqual(results.at(-1),plan([next])[0]);
  const cut=plan([setup,{...next,direction:{scene_cut:true}}]);
  assert.deepEqual(cut[1],plan([next])[0]);
});

test('legacy scenes infer emotions from positive evidence without mistaking a negated cue for an instruction',()=>{
  const lines={
    平静:'不要惊讶，今天卖完了。',喜悦:'好消息！',愤怒:'太过分了！',悲伤:'我真难过。',愉快:'哈哈。',惊讶:'怎么可能？',
    害怕:'我有点害怕。',厌恶:'真膈应。',期待:'好想看看结果。',不甘:'我不服。',担忧:'万一算错了呢？',犹豫:'我拿不准。',
    心虚:'别让他知道。',释然:'总算对上了。',疑惑:'为什么？',坚定:'就这么办。',尴尬:'真丢人。',委屈:'我冤枉！',得意:'厉害吧？'
  };
  assert.deepEqual(Object.keys(lines),performance.emotions);
  for(const [emotion,text] of Object.entries(lines)){
    const [beat]=plan([shot('guest',text,{emotion:'toString',intensity:7})]);
    assert.equal(beat.emotion,emotion,text);
    assert.ok(beat.intensity>=1&&beat.intensity<=5);
  }
  assert.deepEqual(performance.plan(null),[]);
});
