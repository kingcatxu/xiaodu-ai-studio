import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudJobs} from '../worker/jobs.js';
import {CloudBranding} from '../worker/branding.js';
import {CloudProviders} from '../worker/providers.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {asLegacyProject} from './legacy-fixtures.mjs';

async function fixture(t){const directory=await mkdtemp(join(tmpdir(),'xiaodu-brand-')),env=await createLocalEnv({directory,memory:true});t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});await CloudDB.ensureSeed(env);return env;}
async function api(env,path,data,method='POST'){const response=await CloudAPI.handle(new Request('https://studio.example'+path,{method,headers:{'content-type':'application/json'},...(method==='GET'?{}:{body:JSON.stringify(data||{})})}),env,{});return response.json();}
async function draft(env,scenes=[]){return asLegacyProject(env,await api(env,'/api/projects',{name:'片头片尾与删除验收',format:'情景剧',scenes}));}
const story = {id:'core_dialogue',title:'正文',actor_id:'xiaodu',text:'先把每一笔退款和到账记录逐项核对清楚。',caption:'先把每一笔退款和到账记录逐项核对清楚。',duration:6,asset_id:'portrait_xiaodu'};
async function context(env){return {actors:await CloudDB.list(env,'actors'),assets:await CloudDB.list(env,'assets')};}
function wav(seconds=3){const data=new Uint8Array(44+Math.round(48000*seconds)),view=new DataView(data.buffer);for(const [offset,text] of [[0,'RIFF'],[8,'WAVE'],[12,'fmt '],[36,'data']])data.set(new TextEncoder().encode(text),offset);view.setUint32(4,data.length-8,true);view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,1,true);view.setUint32(24,24000,true);view.setUint32(28,48000,true);view.setUint16(32,2,true);view.setUint16(34,16,true);view.setUint32(40,data.length-44,true);return data;}
async function drive(env,job){for(let i=0;i<20&&['queued','running'].includes(job.status);i++)job=await api(env,`/api/jobs/${job.id}/advance`,{});return job;}

test('historical manual draft retains exact idempotent XiaoDu bookends and uses the active visual snapshot',async t=>{
  const env=await fixture(t),old=JSON.stringify(await CloudDB.get(env,'projects','project_demo')),p=await draft(env,[story]),ctx=await context(env);
  assert.equal(p.settings.brand_bookends,true);assert.equal(p.scenes.length,3);assert.equal(p.scenes[0].text,CloudBranding.intro);assert.equal(p.scenes.at(-1).text,CloudBranding.outro);assert.ok(p.scenes.filter(s=>s.brand_role).every(s=>s.actor_id==='xiaodu'));
  assert.equal(p.settings.actor_visual_snapshots.xiaodu.visual_version_id,'xiaodu_noir_v8');
  const before=JSON.stringify(p);CloudBranding.ensure(p,ctx);assert.equal(JSON.stringify(p),before);
  assert.equal(JSON.stringify(await CloudDB.get(env,'projects','project_demo')),old);
  const normalized=CloudBranding.script({hook:'小都：大家好，我是小都。',body:'小都：大家好，我是小都。\n店主：这一笔退款，咱们再认真核对一次。',cta:'小都：关注小都，企业经营不迷路。'});
  assert.equal(normalized.body,'店主：这一笔退款，咱们再认真核对一次。');assert.deepEqual(CloudBranding.script(normalized),normalized);
});

test('45 second planning includes both bookends and has no millisecond overflow at the ten-reference limit',async t=>{
  const env=await fixture(t),p=await draft(env),ctx=await context(env);
  for(const lines of [[story.text],Array.from({length:8},(_,i)=>'核'.repeat(12+((i*7+5*3)%40))+'。')]){
    const script={hook:'小都：'+CloudBranding.intro,body:lines.map(text=>'小都：'+text).join('\n'),cta:'小都：'+CloudBranding.outro};
    const planned=CloudJobs.storyboard({...p,script},ctx,{duration:45,actor_ids:['xiaodu']});
    assert.equal(Math.round(planned.scenes.reduce((sum,s)=>sum+s.duration,0)*1000),45000);
    assert.equal(planned.scenes[0].duration,3);assert.equal(planned.scenes.at(-1).duration,4);assert.ok(planned.scenes.every(s=>s.asset_id==='portrait_xiaodu_noir_v8'));
    assert.equal(planned.scenes.length,lines.length+2);
  }
  const tooMany=Array.from({length:9},(_,i)=>({...story,id:'core_'+i}));
  await assert.rejects(draft(env,tooMany),e=>e.status===400&&/最多 8/.test(e.message));
});

test('fixed intro requests a trailing pause without changing accepted voice or words; all profiles remain reusable',async t=>{
  const env=await fixture(t),p=await draft(env,[story]),voiceBefore=(await CloudDB.get(env,'actors','xiaodu')).voice,calls=[];
  await api(env,'/api/settings',{tts:{api_key:'test-branding-key'}},'PATCH');
  const original=CloudProviders.speech;CloudProviders.speech=async(config,input)=>{calls.push(input);return {bytes:wav(3),mime:'audio/wav',voice_id:input.actor.voice.voiceId,model:config.model};};t.after(()=>{CloudProviders.speech=original;});
  const job=await drive(env,await api(env,'/api/jobs',{project_id:p.id,kind:'voice',options:{}}));assert.equal(job.status,'completed',job.error);assert.equal(calls.length,3);
  assert.equal(calls[0].text,CloudBranding.intro);assert.equal(calls[0].silence_duration,1000);assert.ok(calls.slice(1).every(call=>call.silence_duration===undefined));assert.ok(calls.every(call=>call.actor.voice.speed===.97));
  const intro=job.result.assets.find(asset=>asset.text===CloudBranding.intro);assert.equal(intro.voice_profile.silence_duration,1000);assert.deepEqual(intro.voice_profile.voice_settings,{speed:.97,volume:1.04,pitch:-1});
  const second=await drive(env,await api(env,'/api/jobs',{project_id:p.id,kind:'voice',options:{}}));assert.equal(second.status,'completed',second.error);assert.equal(calls.length,3);
  const current=await CloudDB.get(env,'projects',p.id);assert.equal(current.scenes.length,3);assert.ok(current.settings.effects_plan.scenes.flatMap(scene=>scene.effects).some(effect=>effect.kind==='brand_entrance'&&effect.delivery==='model'));assert.ok(!current.settings.effects_plan.scenes.flatMap(scene=>scene.effects).some(effect=>effect.kind==='brand_intro'));assert.deepEqual((await CloudDB.get(env,'actors','xiaodu')).voice,voiceBefore);
});

test('trash hides only its own work and jobs, restores exact revision/output links and never deletes actor or asset files',async t=>{
  const env=await fixture(t),p=await draft(env),other=await draft(env),actorBefore=JSON.stringify(await CloudDB.get(env,'actors','xiaodu')),assetsBefore=JSON.stringify(await CloudDB.list(env,'assets'));
  const job=await CloudDB.put(env,'jobs',{id:'saved_output',project_id:p.id,project_revision:p.revision,kind:'render',status:'completed',result:{output_revision:p.revision,video_url:'/media/outputs/saved/video.mp4'}});
  const removed=await api(env,`/api/projects/${p.id}`,{expected_revision:p.revision},'DELETE');assert.equal(removed.ok,true);assert.ok(removed.project.deleted_at);assert.equal(removed.project.revision,p.revision);
  assert.ok(!(await api(env,'/api/projects',null,'GET')).some(item=>item.id===p.id));assert.ok((await api(env,'/api/projects?scope=deleted',null,'GET')).some(item=>item.id===p.id));assert.ok(!(await api(env,'/api/jobs',null,'GET')).some(item=>item.id===job.id));
  const state=await api(env,'/api/bootstrap?project_id='+p.id,null,'GET');assert.notEqual(state.project.id,p.id);assert.ok(state.projects.some(item=>item.id===other.id));
  await assert.rejects(api(env,`/api/projects/${p.id}`,{expected_revision:p.revision,name:'不可覆盖'},'PATCH'),e=>e.status===410);
  await assert.rejects(api(env,'/api/jobs',{project_id:p.id,kind:'script',options:{}}),e=>e.status===410);
  await assert.rejects(api(env,`/api/jobs/${job.id}`,null,'GET'),e=>e.status===410);
  await assert.rejects(api(env,`/api/projects/${p.id}/restore`,{expected_revision:99}),e=>e.status===409);
  const restored=await api(env,`/api/projects/${p.id}/restore`,{expected_revision:p.revision});assert.equal(restored.deleted_at,undefined);assert.equal(restored.revision,p.revision);assert.equal(restored.review_status,p.review_status);assert.deepEqual(await CloudDB.get(env,'jobs',job.id),job);
  assert.ok((await api(env,'/api/jobs',null,'GET')).some(item=>item.id===job.id));assert.equal(JSON.stringify(await CloudDB.list(env,'assets')),assetsBefore);assert.equal(JSON.stringify(await CloudDB.get(env,'actors','xiaodu')),actorBefore);
});

test('deletion rejects active generation and awaiting export, then permits explicit export cancellation',async t=>{
  const env=await fixture(t),p=await draft(env);
  for(const status of ['queued','running']){await CloudDB.put(env,'jobs',{id:'active',project_id:p.id,status});await assert.rejects(api(env,`/api/projects/${p.id}`,{expected_revision:p.revision},'DELETE'),e=>e.status===409&&/仍在制作/.test(e.message));}
  await CloudDB.put(env,'jobs',{id:'active',project_id:p.id,status:'completed',kind:'pipeline',phase:'awaiting_browser_render',result:{awaiting_browser_render:true,video_url:'/media/outputs/original/video.mp4'}});
  await assert.rejects(api(env,`/api/projects/${p.id}`,{expected_revision:p.revision},'DELETE'),e=>e.status===409);
  const stopped=await api(env,'/api/jobs/active/cancel',{});assert.equal(stopped.status,'completed');assert.equal(stopped.result.awaiting_browser_render,false);assert.equal(stopped.result.video_url,'/media/outputs/original/video.mp4');
  assert.equal((await api(env,`/api/projects/${p.id}`,{expected_revision:p.revision},'DELETE')).ok,true);
});

test('concurrent generation submit and deletion cannot leave a running job on a deleted project',async t=>{
  const env=await fixture(t),p=await draft(env);
  const results=await Promise.allSettled([api(env,'/api/jobs',{project_id:p.id,kind:'script',request_id:'brand-trash-race-00001',options:{}}),api(env,`/api/projects/${p.id}`,{expected_revision:p.revision},'DELETE')]);
  assert.equal(results.filter(result=>result.status==='fulfilled').length,1);
  const current=await CloudDB.get(env,'projects',p.id),jobs=(await CloudDB.list(env,'jobs')).filter(job=>job.project_id===p.id);
  assert.equal(Boolean(current.deleted_at)&&jobs.some(job=>['queued','running'].includes(job.status)),false);
});

test('retry and trash use an atomic active-project check as well as the content revision',async t=>{
  const env=await fixture(t),p=await draft(env);
  const submitted=await api(env,'/api/jobs',{project_id:p.id,kind:'script',options:{}}),stored=await CloudDB.get(env,'jobs',submitted.id);
  stored.status='failed';stored.error='test pause';await CloudDB.put(env,'jobs',stored);
  await Promise.allSettled([api(env,`/api/jobs/${stored.id}/retry`,{}),api(env,`/api/projects/${p.id}`,{expected_revision:p.revision},'DELETE')]);
  const project=await CloudDB.get(env,'projects',p.id),job=await CloudDB.get(env,'jobs',stored.id);
  assert.equal(Boolean(project.deleted_at)&&['queued','running'].includes(job.status),false);
});

test('a deletion during browser file upload prevents render registration and removes only the unregistered upload',async t=>{
  const env=await fixture(t),p=await draft(env),put=env.BUCKET.put.bind(env.BUCKET);let uploaded;
  env.BUCKET.put=async(key,value,options)=>{const result=await put(key,value,options);if(key.endsWith('/video.mp4')){uploaded=key;await CloudDB.setProjectDeleted(env,p.id,p.revision,true);}return result;};
  const bytes=new Uint8Array([0,0,0,24,102,116,121,112,105,115,111,109,0,0,0,0]),form=new FormData();form.append('file',new File([bytes],'test.mp4',{type:'video/mp4'}));form.append('project_id',p.id);form.append('expected_revision',String(p.revision));form.append('metadata',JSON.stringify({renderer:'browser-mp4',width:1080,height:1920,fps:25,duration:1}));
  await assert.rejects(CloudAPI.handle(new Request('https://studio.example/api/jobs/client-render',{method:'POST',body:form}),env,{}),e=>e.status===410);
  assert.ok(uploaded);assert.equal(await env.BUCKET.head(uploaded),null);assert.equal((await CloudDB.list(env,'jobs')).filter(job=>job.project_id===p.id).length,0);
});
