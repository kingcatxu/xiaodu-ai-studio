import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudJobEvents} from '../worker/job-events.js';

const requestFor=(id,options={})=>new Request('https://studio.example/api/jobs/'+id+'/events',options);
const readEvent=async reader=>{
  const {value,done}=await reader.read();if(done)return null;
  const raw=new TextDecoder().decode(value),event=/^event: (.+)$/m.exec(raw)?.[1],id=/^id: (.+)$/m.exec(raw)?.[1],data=/^data: (.+)$/m.exec(raw)?.[1];
  return {event,id,data:data?JSON.parse(data):null,raw};
};
async function fixture(t,{status='running'}={}){
  const directory=await mkdtemp(join(tmpdir(),'job-events-')),env=await createLocalEnv({directory,memory:true});
  const readers=[];t.after(async()=>{await Promise.all(readers.map(reader=>reader.cancel().catch(()=>{})));env.DB.close();await rm(directory,{recursive:true,force:true});});
  const project=await CloudDB.put(env,'projects',CloudDB.createProject('一句话写文案'));
  const job=await CloudDB.put(env,'jobs',{id:'stream_job',project_id:project.id,project_revision:1,kind:'script',status,progress:12,phase:'script',live_preview:{title:'把问题说清楚',body:'给会计一张截图，他还会追问什么？',assistant_note:'正在整理口播开头。',phase:'streaming'}});
  const open=async(options={},request=requestFor(job.id))=>{const response=await CloudJobEvents.open(request,env,job.id,{pollIntervalMs:5,maxDurationMs:300,...options}),reader=response.body.getReader();readers.push(reader);return {response,reader};};
  return {env,project,job,open,readers};
}

test('the API returns an immediate real SSE snapshot without entering the job runner or writing to storage',async t=>{
  const {env,job,readers}=await fixture(t),before=await CloudDB.get(env,'jobs',job.id),originalHandle=CloudJobs.handle,originalSeed=CloudDB.ensureSeed;
  CloudJobs.handle=()=>{throw new Error('An event subscription must not invoke the job route');};CloudDB.ensureSeed=()=>{throw new Error('A read-only event route must not initialize or mutate data');};
  t.after(()=>{CloudJobs.handle=originalHandle;CloudDB.ensureSeed=originalSeed;});
  const response=await CloudAPI.handle(requestFor(job.id),env,{});assert.equal(response.status,200);assert.match(response.headers.get('content-type'),/^text\/event-stream/);assert.match(response.headers.get('cache-control'),/no-store/);
  const reader=response.body.getReader();readers.push(reader);const first=await readEvent(reader);
  assert.equal(first.event,'job');assert.equal(first.data.job.id,job.id);assert.equal(first.data.job.status,'running');assert.equal(first.data.job.live_preview.body,job.live_preview.body);assert.match(first.id,/^v1-[a-f0-9]{32}$/);
  await reader.cancel();assert.deepEqual(await CloudDB.get(env,'jobs',job.id),before);assert.equal((await CloudDB.list(env,'jobs')).length,1);
});

test('saved preview changes replace the snapshot and the real terminal state closes the stream',async t=>{
  const {env,job,open}=await fixture(t),{reader}=await open();const first=await readEvent(reader);
  const next=await CloudDB.put(env,'jobs',{...job,progress:50,live_preview:{...job.live_preview,body:job.live_preview.body+' 先把日期和业务用途说清楚。'}});
  const changed=await readEvent(reader);assert.equal(changed.event,'job');assert.notEqual(changed.id,first.id);assert.equal(changed.data.job.live_preview.body,next.live_preview.body);
  const finished=await CloudDB.put(env,'jobs',{...next,status:'completed',progress:100,live_preview:{...next.live_preview,phase:'saved'}});
  const final=await readEvent(reader);assert.equal(final.event,'final');assert.equal(final.data.job.status,'completed');assert.equal(final.data.job.live_preview.body,finished.live_preview.body);assert.equal(await readEvent(reader),null);
});

test('already completed, failed and cancelled jobs send one final snapshot then finish immediately',async t=>{
  for(const status of ['completed','failed','cancelled'])await t.test(status,async t=>{
    const {open,job}=await fixture(t,{status}),{reader}=await open(),final=await readEvent(reader);
    assert.equal(final.event,'final');assert.equal(final.data.job.status,status);assert.equal(final.data.job.id,job.id);assert.equal(await readEvent(reader),null);
  });
});

test('SSE excludes nested private, credential and reasoning fields and allowlists the public preview',async t=>{
  const {env,job,open}=await fixture(t,{status:'completed'});
  await CloudDB.put(env,'jobs',{...job,_raw:'PRIVATE RAW',_draft:{script:'PRIVATE DRAFT'},api_key:'KEY VALUE',reasoning_content:'PRIVATE REASONING',result:{_raw:'NESTED RAW',credentials:{api_key:'NESTED KEY'},reasoning_details:'NESTED REASONING',safe:'public result'},live_preview:{title:'公开标题',body:'公开正文',assistant_note:'公开制作说明',phase:'saved',reasoning_content:'PREVIEW REASONING',raw:'PREVIEW RAW',api_key:'PREVIEW KEY',extra:'PREVIEW EXTRA'}});
  const {reader}=await open(),event=await readEvent(reader),wire=event.raw;
  for(const secret of ['PRIVATE RAW','PRIVATE DRAFT','KEY VALUE','PRIVATE REASONING','NESTED RAW','NESTED KEY','NESTED REASONING','PREVIEW REASONING','PREVIEW RAW','PREVIEW KEY','PREVIEW EXTRA'])assert.equal(wire.includes(secret),false,secret);
  assert.deepEqual(event.data.job.live_preview,{title:'公开标题',body:'公开正文',assistant_note:'公开制作说明',phase:'saved'});assert.equal(event.data.job.result.safe,'public result');
});

test('missing or deleted projects are rejected before opening a stream',async t=>{
  const {env,project,job}=await fixture(t);
  await assert.rejects(CloudJobEvents.open(requestFor('missing'),env,'missing'),error=>error.status===404);
  await CloudDB.put(env,'projects',{...project,deleted_at:new Date().toISOString()});
  await assert.rejects(CloudAPI.handle(requestFor(job.id),env,{}),error=>error.status===410);
  await CloudDB.del(env,'projects',project.id);await assert.rejects(CloudJobEvents.open(requestFor(job.id),env,job.id),error=>error.status===404);
});

test('deleting the project during a subscription sends a closed control frame without more job data',async t=>{
  const {env,project,open}=await fixture(t),{reader}=await open();await readEvent(reader);
  await CloudDB.put(env,'projects',{...project,deleted_at:new Date().toISOString()});
  const closed=await readEvent(reader);assert.equal(closed.event,'closed');assert.equal(closed.data.status,410);assert.equal(closed.data.job,undefined);assert.equal(await readEvent(reader),null);
});

test('reader cancellation and request abort clear polling and connection timers',async t=>{
  for(const mode of ['cancel','abort'])await t.test(mode,async t=>{
    const {env,job,open}=await fixture(t),original=CloudDB.get;let reads=0;
    CloudDB.get=async(...args)=>{if(args[0]===env)reads++;return original(...args);};t.after(()=>{CloudDB.get=original;});
    const abort=new AbortController(),{reader}=await open({pollIntervalMs:10},requestFor(job.id,{signal:abort.signal}));await readEvent(reader);
    if(mode==='cancel')await reader.cancel();else{abort.abort();assert.equal(await readEvent(reader),null);}
    const count=reads;await wait(35);assert.equal(reads,count,'Disconnected listeners must not keep polling D1');
  });
});

test('bounded connections rotate and stable snapshot IDs let reconnecting clients replace a bubble without duplicates',async t=>{
  const {job,open}=await fixture(t),firstConnection=await open({maxDurationMs:100}),first=await readEvent(firstConnection.reader);
  const reconnect=await readEvent(firstConnection.reader);assert.equal(reconnect.event,'reconnect');assert.equal(reconnect.data.retry_ms,1000);assert.equal(await readEvent(firstConnection.reader),null);
  const secondConnection=await open({maxDurationMs:100},requestFor(job.id,{headers:{'Last-Event-ID':first.id}})),again=await readEvent(secondConnection.reader);
  assert.equal(again.event,'job');assert.equal(again.id,first.id);assert.deepEqual(again.data.job,first.data.job);await secondConnection.reader.cancel();
});
