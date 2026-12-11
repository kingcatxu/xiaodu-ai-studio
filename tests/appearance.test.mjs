import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudDB} from '../worker/db.js';
import {CloudSeed} from '../worker/seed.js';
import {CloudAppearance} from '../worker/appearance.js';
import {CloudCharacterStyles} from '../worker/character-styles.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

async function fixture(){
 const directory=await mkdtemp(join(tmpdir(),'xiaodu-appearance-'));
 const env=await createLocalEnv({directory,memory:true});
 for(const collection of ['actors','assets','projects'])for(const value of CloudSeed[collection])await CloudDB.put(env,collection,value);
 return {env,close:async()=>{env.DB.close?.();await rm(directory,{recursive:true,force:true});}};
}

test('all 18 appearance upgrades keep historical projects, every voice and original art; run only once',async()=>{
 const f=await fixture();try{
  const original=await CloudDB.get(f.env,'actors','xiaodu');
  const originals=await CloudDB.list(f.env,'actors');
  const historical=await CloudDB.list(f.env,'projects');
  const oldArt=await CloudDB.get(f.env,'assets','portrait_xiaodu');
  await CloudAppearance.ensure(f.env,CloudDB);
  await CloudAppearance.ensure(f.env,CloudDB);
  const actor=await CloudDB.get(f.env,'actors','xiaodu');
  assert.equal(actor.active_visual_version_id,'xiaodu_urban_v3');
  assert.equal(actor.portrait_asset_id,'portrait_xiaodu_urban_v3');
  assert.match(actor.look,/女性棕熊/);
  assert.deepEqual(actor.voice,original.voice);
  assert.deepEqual(actor.sample,original.sample);
  assert.deepEqual(await CloudDB.list(f.env,'projects'),historical);
  assert.deepEqual(await CloudDB.get(f.env,'assets','portrait_xiaodu'),oldArt);
  assert.equal(actor.visual_versions.length,3);
  assert.deepEqual(CloudCharacterStyles.map(s=>s.id).sort(),CloudSeed.actors.map(a=>a.id).sort());
  for(const before of originals){
   const after=await CloudDB.get(f.env,'actors',before.id);
   assert.equal(after.active_visual_version_id,`${before.id}_urban_v3`);
   assert.deepEqual(after.voice,before.voice);
   assert.deepEqual(after.sample,before.sample);
   assert.equal(after.name,before.name);
   assert.equal(after.role,before.role);
   assert.equal(after.visual_versions.length,before.id==='xiaodu'?3:2);
  }
  await CloudAppearance.activate(f.env,CloudDB,'xiaodu',{version_id:'xiaodu_classic_v1',expected_active_id:'xiaodu_urban_v3'});
  await CloudAppearance.ensure(f.env,CloudDB);
  const restored=await CloudDB.get(f.env,'actors','xiaodu');
  assert.equal(restored.active_visual_version_id,'xiaodu_classic_v1');
  assert.equal(restored.portrait_url,original.portrait_url);
  assert.deepEqual(restored.voice,original.voice);
  assert.deepEqual(await CloudDB.list(f.env,'projects'),historical);
 }finally{await f.close();}
});

test('every current appearance points to a real, hash-matched WebP asset',async()=>{
 assert.equal(CloudCharacterStyles.length,18);
 for(const style of CloudCharacterStyles){
  const bytes=await readFile(new URL('../assets/seed/'+style.url.replace('/media/seed/',''),import.meta.url));
  assert.equal(bytes.length,style.size,style.id);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),style.sha256,style.id);
  assert.equal(bytes.toString('ascii',0,4),'RIFF');
  assert.equal(bytes.toString('ascii',8,12),'WEBP');
  assert.ok(style.width>=1024&&style.height>=1448);
 }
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
