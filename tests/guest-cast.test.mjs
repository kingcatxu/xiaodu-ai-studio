import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudSeed} from '../worker/seed.js';
import {CloudDB} from '../worker/db.js';
import {CloudAppearance} from '../worker/appearance.js';
import {CloudGuestCast} from '../worker/guest-cast.js';
import {CloudPerformance} from '../worker/performance.js';
import {CloudProviders} from '../worker/providers.js';

const roles=[
  ['taxGu','顾老师','税务局'],['marketLuo','罗科长','工商局'],
  ['policeShen','沈警官','公安'],['cityGao','高队长','城管'],
  ['lawyerLin','林律师','律师'],['laborQin','秦老师','劳动局'],['socialSu','苏老师','人社局']
];

test('each professional has one identity, one portrait, its own voice model and unambiguous casting aliases',()=>{
  assert.equal(CloudSeed.actors.length,25);
  assert.equal(new Set(CloudSeed.actors.map(a=>a.voice.voiceId)).size,25);
  const known=new Set(CloudSeed.actors.flatMap(a=>[a.id,a.name,a.name.split('（')[0]]));
  for(const [id,short,request] of roles){
    const actor=CloudSeed.actors.find(a=>a.id===id);
    assert.equal(actor.name.split('（')[0],short);
    assert.ok(CloudGuestCast.aliases(id).includes(request));
    for(const label of CloudGuestCast.aliases(id)){
      assert.ok(!known.has(label),'avoidable ambiguity for '+label);
      known.add(label);
    }
    const image=CloudSeed.assets.find(a=>a.id===actor.portrait_asset_id);
    assert.equal(image.actor_id,id);
    assert.equal(image.url,actor.preview_url);
    assert.equal(image.url,actor.portrait_url);
    assert.equal(actor.active_visual_version_id,id+'_cinema_v6');
    assert.equal(image.visual_version_id,actor.active_visual_version_id);
    assert.equal(actor.visual_versions[0].portrait_asset_id,image.id);
    assert.equal(image.sha256,actor.portrait.sha256);
    assert.equal(actor.voice.audition_status,'pending');
    assert.ok(actor.voice.locked);
    const requestProfile=CloudProviders.speechProfile({base_url:'https://voice.cn-beijing.volces.com'},actor);
    assert.equal(requestProfile.voice_id,actor.voice.voiceId);
    assert.equal(requestProfile.model,['marketLuo','policeShen'].includes(id)?'doubao-seed-tts-2.0':'doubao-seed-tts-3.0');
    const [shot]=CloudPerformance.plan([{actor_id:'xiaodu',text:'那天发生了什么？',visible_actor_ids:['xiaodu',id],
      direction:{interaction:request+'低头看了一眼'}}],CloudSeed.actors);
    assert.ok(shot.reaction.startsWith(short+'低头看了一眼'),shot.reaction);
  }
  assert.deepEqual(CloudGuestCast.aliases('owner'),[]);
  assert.deepEqual(CloudGuestCast.aliases('__proto__'),[]);
});

async function previousStudio(t){
  const directory=await mkdtemp(join(tmpdir(),'cast-upgrade-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  t.mock.method(globalThis,'fetch',async()=>assert.fail('No provider requests during migration'));
  for(const collection of ['actors','assets']){
    const old=CloudSeed[collection].filter(row=>!CloudGuestCast[collection].some(v=>v.id===row.id));
    for(const item of old)await CloudDB.put(env,collection,item);
  }
  await env.DB.prepare("INSERT INTO metadata(key,value) VALUES('seed_version','1')").run();
  await CloudAppearance.ensure(env,CloudDB);
  assert.equal((await CloudDB.list(env,'actors')).length,18);
  const host=await CloudDB.get(env,'actors','xiaodu');
  await CloudDB.put(env,'actors',{...host,voice:{...host.voice,revision:9,label:'保留原声'}});
  const project=await CloudDB.put(env,'projects',CloudDB.createProject('历史剧本'));
  await CloudDB.put(env,'jobs',{id:'pending',status:'running',project_id:project.id,
    _draft:{...project,_casting_candidates:await CloudDB.list(env,'actors')}});
  return env;
}

test('upgrading a running studio inserts seven recurring actors once without reopening projects or changing queued candidates',async t=>{
  const env=await previousStudio(t);
  const old=[];
  for(const collection of ['actors','assets','projects','jobs'])for(const value of await CloudDB.list(env,collection))old.push([collection,value]);
  await Promise.all([CloudDB.ensureSeed(env),CloudDB.ensureSeed(env)]);
  assert.equal((await CloudDB.list(env,'actors')).length,25);
  for(const [collection,value] of old){
    const after=await CloudDB.get(env,collection,value.id);
    if(collection!=='actors'){assert.deepEqual(after,value);continue;}
    assert.deepEqual(after.visual_versions.slice(0,-1),value.visual_versions);
    assert.deepEqual(after.previous_cast?.voice||after.voice,value.voice);
    assert.equal(after.name,value.name);
    if(value.id==='xiaodu')assert.equal(after.voice.label,'保留原声');
  }
  const guest=await CloudDB.get(env,'actors','taxGu');
  const custom=await CloudDB.put(env,'actors',{...guest,portrait_url:'/media/uploads/custom.png',voice:{...guest.voice,speed:1.15}});
  await CloudDB.ensureSeed(env);
  assert.deepEqual(await CloudDB.get(env,'actors','taxGu'),custom);
  assert.deepEqual(await CloudDB.list(env,'topics'),[]);
});

test('a failed rollout rolls back both records and marker and can retry without overwriting an existing role',async t=>{
  const env=await previousStudio(t);
  const current=await CloudDB.put(env,'actors',{...CloudGuestCast.actors[0],name:'自选称呼'});
  await env.DB.exec("CREATE TRIGGER reject_actor BEFORE INSERT ON records WHEN NEW.collection='actors' AND NEW.id='socialSu' BEGIN SELECT RAISE(ABORT,'simulated abort'); END");
  await assert.rejects(()=>CloudDB.ensureSeed(env),/simulated abort/);
  assert.equal(await CloudDB.get(env,'assets',current.portrait_asset_id),null);
  assert.equal((await CloudDB.list(env,'actors')).length,19);
  await env.DB.exec('DROP TRIGGER reject_actor');
  await CloudDB.ensureSeed(env);
  assert.equal((await CloudDB.list(env,'actors')).length,25);
  const upgraded=await CloudDB.get(env,'actors',current.id);
  assert.equal(upgraded.name,current.name);
  assert.deepEqual(upgraded.visual_versions.slice(0,-1),current.visual_versions);
  assert.deepEqual(upgraded.previous_cast.voice,current.voice);
  assert.ok(await CloudDB.get(env,'assets',current.portrait_asset_id));
});
