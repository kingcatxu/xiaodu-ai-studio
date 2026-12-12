import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudDB} from '../worker/db.js';
import {CloudSeed} from '../worker/seed.js';
import {CloudGuestCast} from '../worker/guest-cast.js';
import {CloudAppearance} from '../worker/appearance.js';
import {CloudCharacterStyles} from '../worker/character-styles.js';
import {CloudXiaoduHuman} from '../worker/character-human.js';
import {CloudXiaoduCinema,CloudSupportingCinema} from '../worker/character-cinema.js';
import {CloudXiaoduComic} from '../worker/character-comic.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

async function fixture(){
 const directory=await mkdtemp(join(tmpdir(),'xiaodu-appearance-'));
 const env=await createLocalEnv({directory,memory:true});
 for(const collection of ['actors','assets','projects'])for(const value of CloudSeed[collection])await CloudDB.put(env,collection,value);
 return {env,close:async()=>{env.DB.close?.();await rm(directory,{recursive:true,force:true});}};
}

test('legacy appearance upgrades preserve the seven new portraits, history, voices and original art',async()=>{
 const f=await fixture();try{
  const original=await CloudDB.get(f.env,'actors','xiaodu');
  const originals=await CloudDB.list(f.env,'actors');
  const historical=await CloudDB.list(f.env,'projects');
  const oldArt=await CloudDB.get(f.env,'assets','portrait_xiaodu');
  await CloudAppearance.ensure(f.env,CloudDB);
  await CloudAppearance.ensure(f.env,CloudDB);
  const actor=await CloudDB.get(f.env,'actors','xiaodu');
  assert.equal(actor.active_visual_version_id,'xiaodu_cinema_v6');
  assert.equal(actor.portrait_asset_id,'portrait_xiaodu_cinema_v6');
  assert.match(actor.look,/三维动画/);
  assert.deepEqual(actor.voice,original.voice);
  assert.deepEqual(actor.sample,original.sample);
  assert.deepEqual(await CloudDB.list(f.env,'projects'),historical);
  assert.deepEqual(await CloudDB.get(f.env,'assets','portrait_xiaodu'),oldArt);
  assert.equal(actor.visual_versions.length,6);
  assert.match(actor.visual_versions.find(v=>v.id==='xiaodu_urban_v3').look,/女性棕熊/);
  assert.deepEqual([...CloudCharacterStyles,...CloudGuestCast.actors].map(s=>s.id).sort(),CloudSeed.actors.map(a=>a.id).sort());
  for(const before of originals){
   const after=await CloudDB.get(f.env,'actors',before.id);
   if(CloudGuestCast.actors.some(a=>a.id===before.id)){
    assert.deepEqual(after,before);
    continue;
   }
   const recast=['doctorTang','producerSong','foremanDeng','growerDu'].includes(before.id);
   assert.equal(after.active_visual_version_id,before.id==='xiaodu'||recast?before.id+'_cinema_v6':`${before.id}_urban_v3`);
   assert.deepEqual(after.voice,before.voice);
   assert.deepEqual(after.sample,before.sample);
   assert.equal(after.name,before.name);
   assert.equal(after.role,before.role);
   assert.equal(after.visual_versions.length,before.id==='xiaodu'?6:recast?3:2);
  }
  await CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'xiaodu_classic_v1',expected_active_id:'xiaodu_cinema_v6'});
  await CloudAppearance.ensure(f.env,CloudDB);
  const restored=await CloudDB.get(f.env,'actors','xiaodu');
  assert.equal(restored.active_visual_version_id,'xiaodu_classic_v1');
  assert.equal(restored.portrait_url,original.portrait_url);
  assert.deepEqual(restored.voice,original.voice);
  assert.deepEqual(await CloudDB.list(f.env,'projects'),historical);
 }finally{await f.close();}
});

for(const style of [CloudXiaoduCinema,...CloudSupportingCinema,...CloudGuestCast.assets])test(style.id+' is a full resolution RGBA PNG served with matching metadata',async()=>{
 const bytes=await readFile(new URL('../assets/seed/'+style.url.slice('/media/seed/'.length),import.meta.url));
 assert.equal(createHash('sha256').update(bytes).digest('hex'),style.sha256);
 assert.equal(style.mime,'image/png');
 assert.equal(bytes.length,style.size);
 assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20),bytes[25]],[style.width,style.height,6]);
});

for(const custom of [false,true])test('v6 rollout preserves snapshots and respects portrait overrides: custom='+custom,async()=>{
 const f=await fixture();try{
  await CloudAppearance.ensure(f.env,CloudDB);
  const activate=(version_id,expected_active_id)=>CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id,expected_active_id});
  await activate(CloudXiaoduComic.id,CloudXiaoduCinema.id);
  const prior=await CloudDB.get(f.env,'actors','xiaodu');
  prior.visual_versions=prior.visual_versions.filter(v=>v.id!==CloudXiaoduCinema.id);
  if(custom)prior.portrait_url='/media/uploads/custom.png';
  await CloudDB.put(f.env,'actors',prior);
  await CloudDB.del(f.env,'assets',CloudXiaoduCinema.asset_id);
  await f.env.DB.prepare('DELETE FROM metadata WHERE key=?').bind('xiaodu_appearance_cinema_v6').run();
  const snapshot={settings:{actor_visual_snapshots:{xiaodu:{visual_version_id:CloudXiaoduComic.id,portrait_asset_id:CloudXiaoduComic.asset_id}}}};
  await CloudDB.put(f.env,'projects',{...snapshot,id:'old-v5'});
  await CloudDB.put(f.env,'jobs',{id:'paid-v5',status:'running',project_id:'old-v5',_draft:snapshot});
  const history=await CloudDB.list(f.env,'projects'),jobs=await CloudDB.list(f.env,'jobs');
  await CloudAppearance.ensure(f.env,CloudDB);
  const current=await CloudDB.get(f.env,'actors','xiaodu');
  assert.equal(current.active_visual_version_id,custom?CloudXiaoduComic.id:CloudXiaoduCinema.id);
  assert.equal(current.portrait_url,custom?prior.portrait_url:CloudXiaoduCinema.url);
  assert.equal(current.visual_versions.length,6);
  assert.deepEqual(current.voice,prior.voice);
  assert.equal((await CloudDB.get(f.env,'assets',CloudXiaoduCinema.asset_id)).mime,'image/png');
  if(!custom)await activate(CloudXiaoduComic.id,CloudXiaoduCinema.id);
  await CloudAppearance.ensure(f.env,CloudDB);
  assert.equal((await CloudDB.get(f.env,'actors','xiaodu')).active_visual_version_id,CloudXiaoduComic.id);
  assert.deepEqual(await CloudDB.list(f.env,'projects'),history);
  assert.deepEqual(await CloudDB.list(f.env,'jobs'),jobs);
 }finally{await f.close();}
});

test('every previous appearance points to a real, hash-matched WebP asset',async()=>{
 assert.equal(CloudCharacterStyles.length,18);
 for(const style of [...CloudCharacterStyles,CloudXiaoduHuman,CloudXiaoduComic]){
  const bytes=await readFile(new URL('../assets/seed/'+style.url.replace('/media/seed/',''),import.meta.url));
  assert.equal(bytes.length,style.size,style.id);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),style.sha256,style.id);
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.ok(style.width>=1024&&style.height>=1448);
 }
});

test('v4 runs after an already-completed v3 rollout and preserves selected bear version after switching back',async()=>{
 const f=await fixture();try{
  await CloudAppearance.ensure(f.env,CloudDB);
  await CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'xiaodu_urban_v3',expected_active_id:'xiaodu_cinema_v6'});
  const previous=await CloudDB.get(f.env,'actors','xiaodu');
  previous.visual_versions=previous.visual_versions.filter(v=>v.id!=='xiaodu_human_v4');
  previous.voice={...previous.voice,locked:true,revision:9,custom_preserved:'voice-state'};
  await CloudDB.put(f.env,'actors',previous);
  await CloudDB.del(f.env,'assets','portrait_xiaodu_human_v4');
  await f.env.DB.prepare('DELETE FROM metadata WHERE key=?').bind('xiaodu_appearance_human_v4').run();
  assert.ok(await f.env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind('cast_appearance_urban_v3').first());
  const projects=await CloudDB.list(f.env,'projects');
  const others=(await CloudDB.list(f.env,'actors')).filter(a=>a.id!=='xiaodu');
  await CloudDB.put(f.env,'jobs',{id:'paid-bear-task',project_id:'historical',status:'running',result:{task_id:'already-paid',actor_visual_snapshots:{xiaodu:{visual_version_id:'xiaodu_urban_v3',portrait_asset_id:'portrait_xiaodu_urban_v3'}}}});
  const jobs=await CloudDB.list(f.env,'jobs');
  await CloudAppearance.ensure(f.env,CloudDB);
  const human=await CloudDB.get(f.env,'actors','xiaodu');
  assert.equal(human.active_visual_version_id,'xiaodu_human_v4');
  assert.equal(human.visual_versions.length,6);
  assert.deepEqual(human.voice,previous.voice);
  assert.deepEqual(human.sample,previous.sample);
  assert.deepEqual((await CloudDB.list(f.env,'actors')).filter(a=>a.id!=='xiaodu'),others);
  assert.deepEqual(await CloudDB.list(f.env,'projects'),projects);
  assert.deepEqual(await CloudDB.list(f.env,'jobs'),jobs);
  await CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'xiaodu_urban_v3',expected_active_id:'xiaodu_human_v4'});
  await CloudAppearance.ensure(f.env,CloudDB);
  const restored=await CloudDB.get(f.env,'actors','xiaodu');
  assert.equal(restored.active_visual_version_id,'xiaodu_urban_v3');
  assert.deepEqual(restored.voice,previous.voice);
 }finally{await f.close();}
});

test('appearance activation rejects stale state and missing assets without touching actor or works',async()=>{
 const f=await fixture();try{
  await CloudAppearance.ensure(f.env,CloudDB);
  const before=await CloudDB.get(f.env,'actors','xiaodu');
  await assert.rejects(()=>CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'xiaodu_classic_v1',expected_active_id:'old'}),e=>e.status===409);
  await assert.rejects(()=>CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'unknown',expected_active_id:before.active_visual_version_id}),e=>e.status===404);
  await assert.rejects(()=>CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'xiaodu_classic_v1',expected_active_id:before.active_visual_version_id,voice:{speed:2}}),e=>e.status===400);
  await CloudDB.del(f.env,'assets','portrait_xiaodu');
  await assert.rejects(()=>CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'xiaodu_classic_v1',expected_active_id:before.active_visual_version_id}),e=>e.status===409);
  assert.deepEqual(await CloudDB.get(f.env,'actors','xiaodu'),before);
 }finally{await f.close();}
});

test('comic rollout upgrades an existing live-action host once, keeping Vivi and paid snapshots untouched',async()=>{
 const f=await fixture();try{
  await CloudAppearance.ensure(f.env,CloudDB);
  await CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'xiaodu_human_v4',expected_active_id:'xiaodu_cinema_v6'});
  const previous=await CloudDB.get(f.env,'actors','xiaodu');
  previous.visual_versions=previous.visual_versions.filter(version=>version.id!=='xiaodu_comic_v5');
  previous.voice={...previous.voice,voiceId:'zh_female_vv_uranus_bigtts',model:'doubao-seed-tts-2.0',speed:1,locked:true,revision:7};
  await CloudDB.put(f.env,'actors',previous);
  await f.env.DB.prepare('DELETE FROM metadata WHERE key=?').bind('xiaodu_appearance_comic_v5').run();
  const history=await CloudDB.list(f.env,'projects');
  await CloudDB.put(f.env,'jobs',{id:'paid-v4-task',status:'running',project_id:'historical',_draft:{settings:{actor_visual_snapshots:{xiaodu:{visual_version_id:'xiaodu_human_v4',portrait_asset_id:'portrait_xiaodu_human_v4'}}}}});
  const paid=await CloudDB.get(f.env,'jobs','paid-v4-task');
  await CloudAppearance.ensure(f.env,CloudDB);
  const current=await CloudDB.get(f.env,'actors','xiaodu');
  assert.equal(current.active_visual_version_id,'xiaodu_comic_v5');
  assert.deepEqual(current.voice,previous.voice);
  assert.equal(current.visual_versions.find(version=>version.id==='xiaodu_comic_v5').approval_status,'candidate_not_approved');
  assert.deepEqual(await CloudDB.get(f.env,'jobs','paid-v4-task'),paid);
  assert.deepEqual(await CloudDB.list(f.env,'projects'),history);
  await CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'xiaodu_human_v4',expected_active_id:'xiaodu_comic_v5'});
  await CloudAppearance.ensure(f.env,CloudDB);
  assert.equal((await CloudDB.get(f.env,'actors','xiaodu')).active_visual_version_id,'xiaodu_human_v4','a later explicit version selection is never silently reset');
 }finally{await f.close();}
});
