import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as delay} from 'node:timers/promises';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {advanceMediaQueue,startMediaQueue} from '../scripts/media-queue.mjs';
import {CloudDB} from '../worker/db.js';

async function queueFixture(t){
  const directory=await mkdtemp(join(tmpdir(),'queue-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_STANDALONE:true,XIAODU_MEDIA_QUEUE:true});
  const save=async(id,fields={})=>CloudDB.put(env,'jobs',{id,project_id:'film',server_managed:true,status:'running',kind:'video',options:{video_engine:'happywan',happywan_mode:'audio_track'},...fields});
  await CloudDB.put(env,'projects',{id:'film'});
  const paths=[];
  const context={env,origin:'https://studio.example',ctx:{},worker:{async fetch(req){
    assert.equal(req.method,'POST');
    paths.push(new URL(req.url).pathname);
    return Response.json({phase:'video',status:'running'});
  }}};
  return {env,save,context,paths};
}

test('the standalone timer never retries, forks, revives, or claims browser and text requests',async t=>{
  const {env,save,context,paths}=await queueFixture(t);
  await CloudDB.put(env,'projects',{id:'gone',deleted_at:'2026-12-13'});
  for(const [i,fields] of [
    {status:'failed'},{status:'completed'},{status:'cancelled'},{project_id:'gone'},{project_id:'absent'},
    {kind:'script'},{kind:'discussion'},{kind:'render'},{server_managed:false},{server_managed:undefined},
    {options:{video_engine:'ark'}},{_lease:'live',_lease_until:Date.now()+100000},
    {diagnostics:{uncertain_external_request:true}}
  ].entries())await save('ineligible'+i,fields);
  assert.equal(await advanceMediaQueue(context),null);
  await save('approved',{status:'queued'});
  env.XIAODU_MEDIA_QUEUE=false;
  assert.equal(await advanceMediaQueue(context),null);
  env.XIAODU_MEDIA_QUEUE=true;
  assert.equal((await advanceMediaQueue(context)).id,'approved');
  assert.deepEqual(paths,['/api/jobs/approved/advance']);
});

test('a slow submission is never overlapped, and shutdown drains it without scheduling the next step',async t=>{
  const {context,save}=await queueFixture(t);
  await save('film_job');
  let calls=0,release,drained=false;
  const gate=new Promise(resolve=>{release=resolve;});
  context.worker.fetch=async()=>{calls++;await gate;return Response.json({status:'running',phase:'video'});};
  const stop=startMediaQueue(context,{interval:5});
  for(let i=0;i<100&&!calls;i++)await delay(5);
  await delay(30);
  assert.equal(calls,1);
  const shutdown=stop().then(()=>{drained=true;});
  await delay(10);
  assert.equal(drained,false);
  release();
  await shutdown;
  await delay(25);
  assert.equal(calls,1);
});
