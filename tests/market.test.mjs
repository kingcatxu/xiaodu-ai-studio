import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudMarket as market} from '../worker/market.js';
import {CloudStoryCraft} from '../worker/story-craft.js';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const example='7708194951012510377',marker='参考样本 '+example;
test('public evidence is deduplicated, missing counters stay unknown and the house comparison is reproducible',()=>{
  const {examples,benchmarks}=market.catalog();
  assert.deepEqual(benchmarks.dehui,{total:64,median:42.5,top3_share:96.35,series:9});
  assert.equal(new Set(examples.map(r=>r.id)).size,examples.length);
  assert.ok(examples.length>=125);
  for(const row of examples){
    assert.match(row.id,/^\d{19}$/);
    if(row.shipin)assert.match(row.shipin,/^\d{19}$/);
    for(const field of ['likes','comments','saves','shares','followers'])assert.ok(row[field]===null||Number.isSafeInteger(row[field])&&row[field]>=0);
    assert.ok(row.source&&row.pattern&&row.observation&&row.use);
    assert.equal(row.signal.includes('高粉'),row.followers>=100000);
    assert.equal(row.signal.includes('高收藏'),row.saves>=500);
    assert.equal(row.signal.includes('高赞'),row.likes>=1000);
  }
  assert.equal(market.selected('参考样本 7638597427284561161').signal,'高收藏');
  assert.equal(market.selected('参考样本 7559951797704543530').likes,null);
  assert.equal(market.selected('参考样本 7551810429921856827').signal,'高粉');
  assert.equal(market.selected(marker).saves,2303);
});

test('evidence routes specific owner problems before broad industry, multiple ideas take distinct techniques',()=>{
  for(const [message,id] of [['电商老板合伙','7623593434267323658'],['高收藏的跨境故事','7587753862757371172'],['头程运费','7638597427284561161'],['工作室注册','7448886844542029107'],['报销白条','7637766683821722906'],['高赞',example]]){
    assert.equal(market.references({message})[0].id,id,message);
  }
  const refs=market.references({message:'找题',count:6});
  assert.equal(new Set(refs.map(r=>r.type)).size,6);
  assert.ok(refs.every(r=>r.signal!=='对照'));
  assert.match(market.references({message:'高粉'})[0].signal,/高粉/);
  assert.match(market.references({message:'高收藏'})[0].signal,/高收藏/);
  assert.match(market.guide({message:'跨境'}),/批次、币种/);
  assert.match(market.guide({message:'合伙'}),/劳动报酬/);
});

test('explicit references are allowlisted. Never echo raw user text, author, counters, or research notes in the generated guide',()=>{
  assert.equal(market.selected(marker+'8'),undefined);
  assert.equal(market.selected(marker+' 参考样本 7654801283353758991'),undefined);
  const input='跨境 用户隐私 '+marker;
  const guide=market.guide({message:input});
  assert.match(guide,/现场追问/);
  assert.doesNotMatch(guide,/49000|海南德汇|770819|用户隐私|评论集中/);
  const original=market.guide({message:input,original:true});
  assert.match(original,/原稿优先/);
  assert.doesNotMatch(original,/发票|质问/);
});

test('market review is advisory, isolated to modern drama and does not repeat an ID',()=>{
  const project={settings:{story_workflow_version:2},format:'短剧',script:{body:'小都：各位老板，今天讲做账。\n小都：你连这个都不懂！\n小都：'+marker}};
  const concerns=p=>CloudStoryCraft.quality(p).checks.filter(x=>x.code.startsWith('CRAFT_MARKET_'));
  const checks=concerns(project);
  assert.equal(checks.length,3);
  assert.ok(checks.every(r=>r.severity==='warning'&&r.line&&!JSON.stringify(r).includes(example)));
  assert.deepEqual(concerns({...project,format:'口播'}),[]);
  assert.deepEqual(concerns({...project,settings:{}}),[]);
  assert.deepEqual(concerns({...project,script:{body:'老板：你这份表，把我十万块算哪儿去了？'}}),[]);
});

test('private GET totals use only active, explicitly attributed work with views. No creative text, project IDs or contact details are returned',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'market-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  await CloudDB.ensureSeed(env);
  for(const [i,views] of [1000,2000,3000,4000,0,6000].entries()){
    const id='hidden-work-'+i;
    const brief='private-client '+(i===2?'电商':i===5?marker+' 参考样本 7654801283353758991':marker);
    await CloudDB.put(env,'projects',{id,settings:{production_brief:brief},...(i===3?{deleted_at:'2026-12-13'}:{})});
    await CloudDB.put(env,'project_outcomes',{id,views,inquiries:5,appointments:2,contracts:1});
  }
  const endpoint=method=>CloudAPI.handle(new Request('https://studio.invalid/api/market-examples',{method,headers:{Origin:'https://studio.invalid'}}),env,{});
  const response=await endpoint('GET');
  assert.equal(response.status,200);
  assert.equal(response.headers.get('cache-control'),'no-store');
  const data=await response.json();
  assert.equal(data.examples.length,market.catalog().examples.length);
  assert.deepEqual(data.results,[{id:example,works:2,views:3000,inquiries:10,appointments:4,contracts:2}]);
  assert.doesNotMatch(JSON.stringify(data),/hidden-work|private-client/);
  assert.equal((await endpoint('POST')).status,405);
});
