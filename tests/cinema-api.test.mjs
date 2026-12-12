import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudPerformance} from '../worker/performance.js';

test('private studio validates the shot editor, keeps profile previews transient and respects earlier projects',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'cinema-api-'));
 const env=await createLocalEnv({directory,memory:true});
 t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
 env.XIAODU_STANDALONE=true;
 t.mock.method(globalThis,'fetch',async()=>assert.fail('Unexpected external request'));
 await CloudDB.ensureSeed(env);
 async function call(path,data){
   const request=new Request('https://test.invalid/api/'+path,data?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)}:{});
   const res=await CloudAPI.handle(request,env,{});
   assert.ok(res.ok);
   return res.json();
 }
 const state=await call('bootstrap');
 assert.deepEqual(state.acting_emotions,CloudPerformance.emotions);
 assert.equal(state.actors.filter(a=>a.active_visual_version_id.endsWith('_cinema_v6')).length,12);
 assert.equal(new Set(state.actors.map(a=>a.acting_profile.voice)).size,25);
 const scene={id:'scene_test',actor_id:'doctorTang',visible_actor_ids:['doctorTang','xiaodu'],text:'请再看一眼。',duration:4,
   direction:{emotion:'担忧',intensity:3,motivation:'想提醒小都核对名单'}};
 for(const invalid of [{emotion:'未知'},{intensity:6},{intensity:0},{intensity:2.5},{intensity:'1'},{motivation:'字'.repeat(101)}]){
   await assert.rejects(()=>call('projects',{scenes:[{...scene,direction:invalid}]}),err=>err.status===400);
 }
 const p=await call('projects',{name:'门诊',format:'情景剧',scenes:[scene]});
 const change=await call('actors/doctorTang/appearance',{version_id:'doctorTang_urban_v3',expected_active_id:'doctorTang_cinema_v6'});
 assert.ok(change.acting_profile.voice);
 const fresh=await call('bootstrap?project_id='+p.id);
 assert.equal(fresh.project.settings.actor_visual_snapshots.doctorTang.visual_version_id,'doctorTang_cinema_v6');
 assert.equal(fresh.actors.find(a=>a.id==='doctorTang').active_visual_version_id,'doctorTang_urban_v3');
 assert.equal(fresh.project.workflow.performance_plan[0].emotion,'担忧');
 assert.match(fresh.project.workflow.performance_plan[0].reaction,/小都/);
 assert.equal((await CloudDB.get(env,'actors','doctorTang')).acting_profile,undefined);
 assert.equal((await CloudDB.get(env,'projects',p.id)).workflow?.performance_plan,undefined);
 assert.equal(fresh.jobs.length,0);
});
