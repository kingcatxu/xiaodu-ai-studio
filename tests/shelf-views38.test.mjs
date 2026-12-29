import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const origin='https://studio.example';
const blank={name:'常用',query:'',stage:'',mode:'',sort:'',pinned:false};
const example={name:'税务案例',query:'千里 接单',mode:'普法短剧',stage:'有分镜',sort:'updated',pinned:true};
async function workspace(t){
  const directory=await mkdtemp(join(tmpdir(),'shelf38-'));
  const env=await createLocalEnv({memory:true,directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'owner',role:'admin'};
  t.mock.method(globalThis,'fetch',async()=>assert.fail('saving a filter should not use the network'));
  const send=async(method,id,input,source=origin)=>{
    const headers={origin:source,'content-type':'application/json'};
    const request=new Request(origin+'/api/shelf-views'+(id?'/'+id:''),{method,headers,body:JSON.stringify(input)});
    const response=await CloudAPI.handle(request,env,{});
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.status,method==='POST'?201:200);
    return response.json();
  };
  return {
    env,send,
    list:async()=>(await send('GET')).views,
    create:async(fields=example)=>(await send('POST','',fields)).view,
    update:async(id,version,fields=example)=>(await send('PUT',id,{...fields,version})).view,
    remove:(id,version)=>send('DELETE',id,{version})
  };
}

test('作品筛选只保存条件，排序或只看置顶也可独立使用，删除不改作品',async t=>{
  const {env,list,create,update,remove}=await workspace(t);
  const original=await CloudDB.put(env,'projects',{id:'project_one',name:'千里接单'});
  assert.deepEqual(await list(),[]);
  const saved=await create({...example,name:'  税务案例 ',query:' 千里 接单 '});
  const {id,updated_at}=saved;
  assert.match(id,/^view_[a-f0-9]{16}$/);
  assert.ok(Number.isFinite(Date.parse(updated_at)));
  assert.deepEqual(saved,{...example,id,version:1,updated_at});
  assert.deepEqual(await list(),[saved]);
  const conditions=[{stage:'待填复盘'},{stage:'已填复盘'},{sort:'inquiries'},{sort:'views'},{sort:'created'},
    {mode:'AI 导演'},{pinned:true},{query:'台词'},{name:'字'.repeat(24),query:'字'.repeat(120)}];
  let current=saved;
  for(const [index,patch] of conditions.entries()){
    current=await update(id,current.version,{...blank,...patch});
    assert.deepEqual(current,{...blank,...patch,id,updated_at:current.updated_at,version:index+2});
  }
  assert.deepEqual(await list(),[current]);
  assert.deepEqual(await remove(id,current.version),{ok:true});
  assert.deepEqual(await list(),[]);
  await assert.rejects(remove(id,current.version),{status:404});
  assert.deepEqual(await CloudDB.list(env,'projects'),[original]);
  assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
});

test('拒绝空条件、越界或隐藏字符、跨站写入、额外字段和缺失版本',async t=>{
  const {send,create,list,update,remove}=await workspace(t);
  const saved=await create();
  for(const invalid of [
    blank,{...blank,query:'  '},{name:' '},{name:'\u200d'},{name:'a\u0000b'},{name:'字'.repeat(25)},
    {query:'字'.repeat(121)},{query:['接单']},{mode:'字'.repeat(41)},{mode:'一\n二'},{mode:null},
    {stage:'待发布'},{sort:'name'},{pinned:1},{pinned:undefined},{version:1},
    {owner:'someone'},{project_ids:['project_one']},{id:saved.id},{updated_at:saved.updated_at}
  ]){
    await assert.rejects(create({...example,...invalid}),{status:400});
  }
  await assert.rejects(send('POST','',example,'https://elsewhere.example'),{status:403});
  await assert.rejects(send('PATCH',saved.id,{...example,version:1}),{status:405});
  await assert.rejects(send('DELETE',saved.id,{version:1,name:'忽略'}),{status:400});
  await assert.rejects(update(saved.id,1,{...example,company_id:'foreign'}),{status:400});
  for(const invalid of [0,-1,'1',1.1,null,undefined]){
    await assert.rejects(remove(saved.id,invalid),{status:400});
    await assert.rejects(update(saved.id,invalid),{status:400});
  }
  assert.deepEqual(await list(),[saved]);
});

async function oneWinner(operations){
  const results=await Promise.allSettled(operations);
  const winners=results.filter(r=>r.status==='fulfilled');
  assert.equal(winners.length,1);
  for(const result of results)if(result.status==='rejected')assert.equal(result.reason.status,409);
  return winners[0].value;
}

test('同名并发保存、同版并发编辑各成功一次，旧页面无权删新版',async t=>{
  const {create,list,update,remove}=await workspace(t);
  const saved=await oneWinner([create(),create({...example,name:' 税务案例 ',query:'新搜索'})]);
  const {id}=saved;
  const second=await create({...example,name:'常用'});
  await assert.rejects(update(id,1,{...example,name:'常用'}),{status:409});
  const edited=await oneWinner(['新标题','旧栏目'].map(name=>update(id,1,{...example,name})));
  assert.equal(edited.version,2);
  await assert.rejects(remove(id,1),{status:409});
  await assert.rejects(update(id,1),{status:409});
  assert.deepEqual((await list()).find(row=>row.id===id),edited);
  assert.deepEqual((await list()).find(row=>row.id===second.id),second);
});

test('两个页面同时争最后一个名额不超限，满额时仍能改名，删一份后可补上',async t=>{
  const {create,list,update,remove}=await workspace(t);
  const save=i=>create({...example,name:'筛选'+i});
  await Promise.all(Array.from({length:23},(_,i)=>save(i)));
  const last=await oneWinner([save(23),save(24)]);
  assert.equal((await list()).length,24);
  await assert.rejects(save(25),{status:409});
  const edited=await update(last.id,1);
  await remove(last.id,edited.version);
  await save(25);
  assert.equal((await list()).length,24);
});
