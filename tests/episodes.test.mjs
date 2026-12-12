import test from 'node:test';
import assert from 'node:assert/strict';
import {tmpdir} from 'node:os';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {CloudSeries} from '../worker/series.js';
import {CloudAPI} from '../worker/api.js';
import {CloudWorkflow} from '../worker/workflow.js';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

async function fixture(t){
 const directory=await mkdtemp(join(tmpdir(),'studio-episode-'));
 const env=await createLocalEnv({directory,memory:true});
 t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
 env.XIAODU_STANDALONE=true;
 t.mock.method(globalThis,'fetch',async()=>assert.fail('no model calls for metadata or sequels'));
 await CloudDB.ensureSeed(env);
 const call=async(path,value,method=value?'POST':'GET')=>{
  const req=new Request('https://example.test/api/'+path,{method,headers:{'Content-Type':'application/json'},body:value?JSON.stringify(value):undefined});
  const response=await CloudAPI.handle(req,env,{});
  assert.ok(response.ok);
  return response.json();
 };
 const add=(s,body='小都：星期一，店不是没开门吗？')=>call('projects',{format:'短剧',name:'星期一',script:{body,mode:'manual'},settings:{series:s}});
 const set=(p,series,number=p.settings.series_version||0)=>call('projects/'+p.id,{expected_revision:p.revision,expected_series_version:number,settings:{series}},'PATCH');
 const next=(p,options={})=>call('projects/'+p.id+'/next-episode',{request_id:'next_'+p.id,expected_revision:p.revision,series_id:p.settings.series?.id||'audit',...options});
 return {env,call,add,set,next};
}

test('13 formats, 25 relationships, six varied slots with the proposed editorial mix',async t=>{
 const {call}=await fixture(t),b=await call('bootstrap');
 assert.equal(b.series_catalog.length,13);
 assert.equal(new Set(b.series_catalog.map(s=>s.id)).size,13);
 assert.equal(b.series_catalog.find(s=>s.id==='partners').season.length,10);
 assert.equal(b.actors.length,25);
 assert.ok(b.actors.every(a=>a.relationship&&a.acting_profile.voice));
 assert.ok(b.actors.find(a=>a.id==='laborQin').aliases.includes('劳动局'));
 assert.ok(b.series_catalog.flatMap(s=>s.cast).every(id=>b.actors.some(a=>a.id===id)));
 const counts={};
 let seed=7;
 t.mock.method(Math,'random',()=>((seed=seed*16807%2147483647)/2147483647));
 for(let i=0;i<2000;i++){
  const batch=CloudSeries.choose(6);
  assert.equal(new Set(batch.map(s=>s.id)).size,6);
  for(const row of batch)counts[row.group]=(counts[row.group]||0)+1;
 }
 assert.deepEqual(Object.values(counts).map(n=>Math.round(n/120)).sort((a,b)=>a-b),[5,10,15,20,25,25]);
});

test('assigning, editing and leaving a series keeps media approval and protects simultaneous edits',async t=>{
 const {call,add,set,env}=await fixture(t);
 const raw=await add(null);
 const original=await CloudDB.get(env,'projects',raw.id);
 const linked=await set(raw,{id:'audit',facts:'周一闭店',threads:'是谁退款'});
 assert.equal(linked.revision,raw.revision);
 assert.equal(linked.settings.series_version,1);
 const saved=await CloudDB.get(env,'projects',raw.id);
 for(const stage of ['script','storyboard','final'])assert.equal(await CloudWorkflow.fingerprint(original,stage),await CloudWorkflow.fingerprint(saved,stage));
 await assert.rejects(()=>set(raw,{id:'audit',facts:'覆盖'}),e=>e.status===409);
 const detached=await set(linked,null);
 assert.equal(detached.settings.series,null);
 assert.equal((await call('bootstrap')).jobs.length,0);
});

test('a script version cannot roll back the new story notes, even with racing edits',async t=>{
 const {add,set,call}=await fixture(t);
 const p=await add(null),path='projects/'+p.id;
 const v=await call(path+'/versions',{label:'原稿'});
 const results=await Promise.allSettled(['先查流水','先问店主'].map(facts=>set(p,{id:'audit',facts})));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 assert.equal(results.find(r=>r.status==='rejected').reason.status,409);
 const current=await call(path);
 const restored=await call(path+'/versions/'+v.id+'/restore',{expected_revision:current.revision});
 assert.deepEqual(restored.settings.series,current.settings.series);
 assert.equal(restored.settings.series_version,1);
});

test('retry-safe continuation reads only direct ancestors, a deleted predecessor stops the chain',async t=>{
 const {add,next,call,set,env}=await fixture(t);
 const p=await add({id:'audit',threads:'那张小票从哪来？'});
 const before=await CloudDB.get(env,'projects',p.id);
 const [a,b]=await Promise.all([next(p),next(p)]);
 assert.equal(a.id,b.id);
 assert.deepEqual(await CloudDB.get(env,'projects',p.id),before);
 assert.equal(a.script.body,'');
 assert.deepEqual(a.scenes,[]);
 assert.equal(a.settings.series.episode,2);
 assert.equal(a.series_memory[0].threads,p.settings.series.threads);
 await set(await next(p,{request_id:'other'}),{...a.settings.series,facts:'另一条时间线'});
 const part=await set(a,{...a.settings.series,facts:'查清了退款账号',threads:'账号是谁授权的'});
 const c=await next(part);
 assert.deepEqual(c.series_memory.map(m=>m.episode),[2,1]);
 assert.ok(!JSON.stringify(c.series_memory).includes('另一条时间线'));
 assert.deepEqual((await call('bootstrap?project_id='+c.id)).project.series_memory,c.series_memory);
 await assert.rejects(()=>set(p,{id:'loss'}),e=>e.status===409);
 await assert.rejects(()=>next(a,{request_id:'stale',expected_series_version:0}),e=>e.status===409);
 await call('projects/'+a.id,{expected_revision:part.revision},'DELETE');
 assert.deepEqual((await call('projects/'+c.id)).series_memory,[]);
 await call('projects/'+a.id+'/restore',{expected_revision:part.revision});
 assert.equal((await call('projects/'+c.id)).series_memory.length,2);
 assert.equal((await call('projects')).length,4);
});

test('double-ending continuation requires a choice and only carries the selected outcome',async t=>{
 const {add,next,set}=await fixture(t);
 const p=await add({id:'fork'});
 await assert.rejects(()=>next(p),e=>e.status===400);
 const [a,b]=await Promise.all([next(p,{branch:'A'}),next(p,{branch:'B',request_id:'forkB'})]);
 assert.notEqual(a.id,b.id);
 assert.equal(a.series_memory[0].branch,'A');
 assert.equal(b.settings.series.branch,'B');
 await assert.rejects(()=>next(p,{branch:'B'}),e=>e.status===409);
 await assert.rejects(()=>set(a,{...a.settings.series,branch:'B'}),e=>e.status===400);
 const script={body:'起点\n只付订金\n承受损失\n重新选择\n改走月结\n保住现金',story_design:{beats:[
  {line:3,role:'payoff',change:'承受损失'},{line:4,role:'bridge'},{line:6,role:'payoff',change:'保住现金'}]}};
 const read=async()=>({...p,script});
 const one=await CloudSeries.memory(a,read),two=await CloudSeries.memory(b,read);
 assert.match(one[0].recap,/承受损失/);assert.doesNotMatch(one[0].recap,/保住现金/);
 assert.match(two[0].recap,/保住现金/);assert.doesNotMatch(two[0].recap,/承受损失/);
});

test('episode context cannot be injected, retrofitted onto unrelated work, or spawned from an empty draft',async t=>{
 const {add,next,set,call,env}=await fixture(t);
 const p=await add(null),bad={id:'audit',episode:2,parent_id:p.id};
 await assert.rejects(()=>add(bad),e=>e.status===400);
 await assert.rejects(()=>set(p,bad),e=>e.status===400);
 for(const s of [{id:'unknown'},{id:'audit',facts:'字'.repeat(601)},{id:'audit',previous:['abc']},{id:'audit',episode:1,branch:'A'}]){
  await assert.rejects(()=>add(s),e=>e.status===400);
 }
 const child=await next(p);
 assert.equal(child.series_memory[0].episode,1);
 await assert.rejects(()=>next(child),e=>e.status===400);
 const form=new FormData();
 form.append('file',new Blob([JSON.stringify(child)],{type:'application/json'}),'film.json');
 const res=await CloudAPI.handle(new Request('https://example.test/api/projects/import',{method:'POST',body:form}),env,{});
 const imported=await res.json();
 assert.equal(imported.settings.series.parent_id,null);
 assert.deepEqual(imported.series_memory,[]);
 assert.ok(!(await call('bootstrap')).jobs.length);
});

test('source review differentiates unsupported definite sanctions from characters asking questions',async t=>{
 const {env,add}=await fixture(t);
 const flagged=async text=>(await CloudJobs.checkProject(await add({id:'risk'},text),env)).findings.some(f=>f.code==='CLAIM_WITHOUT_SOURCE');
 assert.ok(await flagged('律师：这样肯定会被判刑。'));
 assert.ok(await flagged('店主：法律规定必须退一赔三。'));
 assert.equal(await flagged('店主：一定会被判刑吗？'),false);
 assert.equal(await flagged('林律师：有争议不代表一定构成犯罪。'),false);
});
