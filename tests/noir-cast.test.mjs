import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {CloudNoirCast as cast} from '../worker/noir-cast.js';
import {CloudCrisisDrama as crisis} from '../worker/crisis-drama.js';
import {CloudPerformance} from '../worker/performance.js';
import {CloudCreative} from '../worker/creative.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

test('the 25 portraits, voice bindings and playable recordings match the shipped metadata',()=>{
  assert.equal(cast.entries.length,25);
  for(const get of [m=>m.visual.sha256,m=>m.voice.voiceId,m=>m.line,m=>m.sample.sha256,m=>m.label,m=>m.pressure]){
    assert.equal(new Set(cast.entries.map(get)).size,25);
  }
  for(const m of cast.entries){
    assert.equal(m.sample.voice_id,m.voice.voiceId);
    assert.equal(m.sample.model,m.voice.model);
    assert.equal(cast.matches(m.original.voice,m.voice),false);
    for(const asset of [m.visual,m.sample]){
      const bytes=readFileSync(new URL('../assets/'+asset.url.slice('/media/'.length),import.meta.url));
      assert.equal(createHash('sha256').update(bytes).digest('hex'),asset.sha256);
      assert.equal(bytes.length,asset.size);
      if(asset.kind==='audio'){
        const seconds=CloudJobs.audioDuration(bytes,'audio/mpeg');
        assert.equal(Number(seconds.toFixed(3)),asset.duration);
        assert.ok(seconds>=2&&seconds<=45);
      }else{
        assert.equal(bytes.readUInt16BE(0),0xffd8);
        assert.equal(bytes.readUInt16BE(bytes.length-2),0xffd9);
        assert.equal(asset.width,1024);assert.equal(asset.height,1536);
      }
    }
  }
});

async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'noir-'));
  const env=await createLocalEnv({directory:dir,memory:true});
  t.after(async()=>{env.DB.close();await rm(dir,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  t.mock.method(globalThis,'fetch',()=>assert.fail('Unexpected network call'));
  await CloudDB.ensureSeed(env);
  return env;
}
test('upgrade is idempotent, retains original voices for saved works and respects manual changes',async t=>{
  const e=await fixture(t);
  const first=await CloudDB.list(e,'actors');
  assert.equal(first.length,25);
  const project=CloudDB.createProject('新的委托','短剧');
  assert.equal(project.cast_edition,8);
  for(const a of first){
    assert.ok(cast.active(a));
    const m=cast.find(a.id);
    assert.equal(a.visual_versions.filter(v=>v.id===m.visual.id).length,1);
    assert.equal(a.sample_url,m.sample.url);
    assert.equal(a.voice.voiceId,m.sample.voice_id);
    assert.deepEqual(CloudCreative.actorFor({settings:{}},a).voice,m.original.voice);
    assert.deepEqual(CloudCreative.actorFor(project,a).voice,m.voice);
    const custom={...m.original,voice:{...m.original.voice,pitch:5}};
    assert.deepEqual(cast.register(custom,m),{});
    assert.deepEqual(cast.register({...m.original,sample_asset_id:'upload'},m),{});
  }
  await CloudDB.ensureSeed(e);
  assert.deepEqual(await CloudDB.list(e,'actors'),first);
  const patch={unlock_voice:true,voice:{pitch:3}};
  const response=await CloudAPI.handle(new Request('https://local.invalid/api/actors/owner',{method:'PATCH',body:JSON.stringify(patch),headers:{'Content-Type':'application/json'}}),e,{});
  assert.equal(response.ok,true);
  const actor=await response.json();
  assert.equal(actor.voice.pitch,3);
  assert.equal(actor.sample_url,'');
  assert.equal(actor.sample_asset_id,null);
  assert.equal(CloudCreative.actorFor({settings:{}},actor).voice.pitch,cast.find('owner').original.voice.pitch);
  const withMix=CloudCreative.actorFor({settings:{actor_voice_overrides:{owner:{speed:1.08}}}},actor);
  assert.equal(withMix.voice.speed,1.08);
  assert.equal(withMix.voice.voiceId,cast.find('owner').original.voice.voiceId);
});
test('new take shifts pace and silence but keeps the voice, project override, original and manual takes intact',async t=>{
  const e=await fixture(t),actors=await CloudDB.list(e,'actors');
  const play=(id,emotion,role,settings={},extra={},edition=8)=>CloudPerformance.plan([
    {actor_id:id,text:'我要先看这个。',direction:{story_beat:{role},emotion,intensity:4,...extra}}
  ],actors,settings,{cast_edition:edition,format:'短剧'})[0];
  const command=play('owner','坚定','hook'),fear=play('owner','害怕','turn');
  assert.ok(command.tts.speed>fear.tts.speed);
  assert.ok(fear.tts.pause_ms>=300);
  assert.ok(fear.tone.includes(cast.find('owner').pressure));
  const turn=play('xiaodu','坚定','turn');
  assert.ok(turn.tts.speed<1&&turn.tts.pause_ms>=250);
  assert.ok(turn.tone.includes(cast.find('xiaodu').label));
  const legacy=play('xiaodu','坚定','turn',{},{},7);
  for(const [settings,extra] of [[{actor_voice_overrides:{xiaodu:{speed:.9}}},{}],[{}, {source:'manual'}],[{actor_visual_snapshots:{xiaodu:{visual_version_id:'xiaodu_human_v4'}}},{}]]){
    assert.deepEqual(play('xiaodu','坚定','turn',settings,extra),legacy);
  }
});

test('separate fear, a completed sentence and a cash emergency, and keep custom briefs',()=>{
  assert.equal(crisis.classify('不要写逃税，只谈资金链断裂'),'cash');
  assert.equal(crisis.classify('不拍破产，写工商变更'),'');
  assert.equal(crisis.classify('老板担心偷税被抓'),'tax');
  assert.equal(crisis.plan('出狱之后，老板重新接手公司').title,'出狱之后');
  assert.equal(crisis.plan('老板怕因逃税坐牢').title,'逃税刑责');
  assert.equal(crisis.plan('公司濒临破产').title,'破产危机');
  assert.equal(crisis.plan('请写母亲节的商场活动'),null);
  const slots=crisis.priorities([{id:'work'},{id:'family'},{id:'choice'}]);
  assert.deepEqual(slots.map(s=>s.position),[2,1]);
  const subject='写一集公司破产危机';
  assert.deepEqual(crisis.pacing({},subject),{lo:16,hi:24});
  for(const b of [{original_drama_text:'全文'},{original_script:{body:'旧稿'}},{series_context:{series:{id:'work'}}},{speech_budget:{}}]){
    assert.equal(crisis.pacing(b,subject),null);
  }
  for(const spec of ['给我32至38句','两分钟','不要压缩','保留原稿','续写一集'])assert.equal(crisis.pacing({},subject+spec),null);
});
test('review challenges unsupported shortcuts without flagging an answered question',()=>{
  const check=(text,speaker='xiaodu',response)=>crisis.check('逃税案',[{speaker,text},...(response?[{speaker:'xiaodu',text:response}]:[])]);
  assert.equal(check('挂名法定代表人就得坐牢。').length,1);
  assert.equal(check('把税补齐就没事了。').length,1);
  assert.equal(check('我是法人就得坐牢吗？','owner').length,0);
  assert.equal(check('我是法人就得坐牢。','owner','不是，先听我说。').length,0);
  assert.equal(crisis.check('破产危机',[{speaker:'xiaodu',text:'资金链断了就等于破产。'}]).length,1);
  assert.equal(crisis.check('破产危机',[{speaker:'xiaodu',text:'预收款一律不能动。'}]).length,1);
  assert.equal(crisis.check('破产危机',[{speaker:'xiaodu',text:'亏损不等于破产。'}]).length,0);
});

test('read-through questions point at the precise decision and leave the locked lines alone',()=>{
  const lines=[{speaker:'owner',text:'账本拿来。'},{speaker:'xiaodu',text:'新单预付的料款不能重复算。'},
    {speaker:'xiaodu',text:'能不能分批交货？'},{speaker:'owner',text:'听你的。'}];
  assert.deepEqual(crisis.tableRead('破产危机',lines,[3]).map(n=>n.line),[1,2,4]);
  assert.deepEqual(crisis.tableRead('写一集创业的故事',lines),[]);
  const after=crisis.tableRead('逃税服刑完毕，出狱了',[{speaker:'owner',text:'刚出来。'},{speaker:'xiaodu',text:'谁的债？'}]);
  assert.equal(after.length,1);assert.match(after[0].question,/谁欠谁/);
  const during=crisis.tableRead('逃税追责',[{speaker:'owner',text:'律师等我。'},{speaker:'xiaodu',text:'谁签字了？'}]);
  assert.match(during[1].question,/决定申报/);
  assert.equal(crisis.check('逃税案',[{speaker:'xiaodu',text:'去补税就先看通知。'}]).length,0);
});
