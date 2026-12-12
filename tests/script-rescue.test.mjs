import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {closedDialogue} from '../worker/script-rescue.js';
const original='《谁签了单》\n场景：仓库打烊后，桌上摆着一张送货单。\n店主：（垂下眼睛）我看见三十箱东西运出去了。\n陈姐：你看，客户在这里签了字。\n顾老师：等一下，日期怎么是昨天？\n小都：今天签收的是另外一笔。\n店主：那就把两张签收单都找出来。';
const ids=['owner','accountantChen','taxGu','xiaodu'];
test('partial previews cannot supply unclosed, nested or malformed spoken words',()=>{
  assert.equal(closedDialogue('{"title":"title","body":"text","more":[').body,'text');
  for(const bad of ['{"meta":{"body":"nested"}}','{"body":"abc','{"body":"word""','{"body":"\\u0000",','{"body":"\\ud800",','[{"body":"abc"}]','{"title":"a","title":"b","body":"c"}'])assert.equal(closedDialogue(bad),null);
});
for(const kind of ['valid','request_timeout','invalid_model_content','output_length_limit','legacy','filter'])test('four speaking roles, complete source, no duplicate payments: '+kind,async t=>{
  const directory=await mkdtemp(join(tmpdir(),'studio-recover-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  Object.assign(env,{XIAODU_LLM_MODEL:'mock-drama',XIAODU_LLM_API_KEY:'fixture-only'});
  const call=async(path,value)=>(await CloudAPI.handle(new Request('https://example.invalid/api/'+path,value?{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value)
  }:{}),env,{})).json();
  let requests=0;
  t.mock.method(globalThis,'fetch',async()=>assert.fail('network disabled'));
  t.mock.method(CloudProviders,'chatJSON',async(config,sys,payload,_,{onContent})=>{
    requests++;
    const row=(await CloudDB.list(env,'jobs')).find(v=>v.status==='running');
    assert.ok(row._lease_until>Date.now()+420000);
    assert.equal(payload.output_schema.properties.casting.maxItems,4);
    assert.deepEqual(new Set(payload.actors.map(a=>a.id)),new Set(ids));
    const data={title:'谁签了单',casting:ids.map(actor_id=>({actor_id})),body:'owner：我看见三十箱东西运出去了。\naccountantChen：你看，客户在这里签了字。\ntaxGu：等一下，日期怎么是昨天？\nxiaodu：今天签收的是另外一笔。\nowner：那就把两张签收单都找出来。'};
    if(kind==='valid')return {model:config.model,data};
    onContent('',kind==='invalid_model_content'?JSON.stringify(data).slice(0,-1)+',bad':'{"title":"被截断","body":"只剩半句');
    throw Object.assign(new Error('model failure'),{status:502,provider_code:kind==='filter'||kind==='legacy'?'content_filter':kind,received_chars:64,elapsed_ms:91000});
  });
  const p=await call('projects',{name:'旧单',format:'短剧',settings:{creator_mode:'simple'}});
  let j=await call('jobs',{kind:'script',project_id:p.id,expected_revision:p.revision,options:{mode:'ai',format:'短剧',original_drama_text:original}});
  const drive=async()=>{for(let i=0;i<4&&['queued','running'].includes(j.status);i++)j=await call('jobs/'+j.id+'/advance',{});};
  await drive();
  if(kind==='filter'){assert.equal(j.status,'failed');assert.equal(j.restore_original_available,undefined);return;}
  if(kind==='legacy'){
    const old=await CloudDB.get(env,'jobs',j.id);old.diagnostics.provider_code='request_timeout';
    await CloudDB.put(env,'jobs',old);
    assert.equal((await call('jobs/'+j.id)).restore_original_available,true);
    j=await call('jobs/'+j.id+'/retry',{});await drive();
  }
  assert.equal(j.status,'completed',j.error);assert.equal(requests,1);
  const s=await CloudDB.get(env,'projects',p.id);
  assert.equal(s.scenes.length,5);assert.deepEqual(new Set(s.scenes.map(x=>x.actor_id)),new Set(ids));
  assert.ok(s.scenes.every(x=>x.direction.visible_actor_ids.includes(x.actor_id)));
  assert.ok(!s.script.body.includes('半句'));assert.match(s.script.body,/两张签收单/);
  if(kind!=='valid'){assert.equal(s.script.original_dialogue_restored,true);assert.equal(s.scenes[0].direction.action,'垂下眼睛');}
});
