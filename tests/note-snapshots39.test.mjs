import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';

const origin='https://studio.example';
const line={id:'n1',text:'这句再短一点。\n<第二行>',done:false,start:null,end:null,row:0};
const range={id:'n2',text:'这里要留半秒。',done:true,start:3400,end:3900,row:null};
const point={...range,id:'n3',end:null};
const empty={version:0,notes:[],updated_at:''};
const path='/api/projects/film/note-snapshot?revision=1&output=';
async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'notes39-'));
  const env=await createLocalEnv({memory:true,directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'owner',role:'admin'};
  await CloudDB.ensureSeed(env);
  const project=await CloudDB.put(env,'projects',{...CloudDB.createProject('那张小票','短剧'),id:'film'});
  const job=await CloudDB.put(env,'jobs',{
    id:'render1',kind:'render',project_id:'film',status:'completed',
    result:{output_revision:1,video_url:'/media/outputs/film/video.mp4'}
  });
  const send=async(method,url,data,{source=origin,beforeRead}={})=>{
    const req=new Request(origin+url,{method,body:JSON.stringify(data),headers:{origin:source,'content-type':'application/json'}});
    if(beforeRead){
      const text=req.text.bind(req);
      req.text=async()=>{await beforeRead();return text();};
    }
    const response=await CloudAPI.handle(req,env,{});
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.status,200);
    return response.json();
  };
  return {env,project,job,send,load:(out='')=>send('GET',path+out),
    put:(version,notes=[line],out='',opts)=>send('PUT',path+out,{version,notes},opts),
    drop:(version,out='')=>send('DELETE',path+out,{version})};
}
test('稿件、各个成片和不同空间各自保存，发布资料和首页不携带审片意见',async t=>{
  const a=await fixture(t),b=await fixture(t);
  const {send,env,project,job,load,put}=a;
  await CloudDB.put(env,'jobs',{...job,id:'render2',kind:'video',options:{video_engine:'happywan'}});
  assert.deepEqual(await load(),empty);
  const one=await put(0),two=await put(0,[range,point],'render1');
  assert.deepEqual(one,{version:1,notes:[line],updated_at:one.updated_at});
  assert.ok(Number.isFinite(Date.parse(one.updated_at)));
  assert.deepEqual(await load(),one);
  assert.deepEqual((await load('render1')).notes,[range,point]);
  assert.deepEqual(await load('render2'),empty);
  assert.deepEqual(await b.load('render1'),empty);
  const foreign=await b.put(0,[point],'render1');
  assert.deepEqual(await b.load('render1'),foreign);
  assert.deepEqual(await load('render1'),two);
  assert.deepEqual(await CloudDB.get(env,'projects','film'),project);
  assert.deepEqual(await CloudDB.get(env,'jobs','render1'),job);
  for(const url of ['/api/bootstrap','/api/projects/film','/api/projects/film/versions','/api/projects/film/outcomes']){
    const response=await send('GET',url);
    assert.doesNotMatch(JSON.stringify(response),/这句再短一点|这里要留半秒|note_snapshots/);
  }
});
test('只接受本机六个字段，拒绝错误位置、重复、过长、隐藏数据与跨站写入',async t=>{
  const {send,load,put}=await fixture(t);
  for(const notes of [
    [],'x',[null],[line,line],[{...line,token:'x'}],[{...line,id:''}],[{...line,id:'a'.repeat(129)}],
    [{...line,text:'\n'}],[{...line,text:'x'.repeat(801)}],[{...line,text:'\0'}],[{...line,done:0}],
    [{...line,row:1.1}],[{...line,row:-1}],[{...line,start:0}],[{...line,row:null}],
    [{...range,end:3400}],[{...range,end:86400001}],[{...range,start:null}],[{...range,start:'1'}],
    [{...range,end:undefined}],Array.from({length:251},(_,i)=>({...line,id:'n'+i}))
  ])await assert.rejects(put(0,notes),{status:400});
  for(const extra of [{owner:'x'},{id:'a'},{project_id:'p'},{version:'0'},{version:undefined},{version:-1}]){
    await assert.rejects(send('PUT',path,{version:0,notes:[line],...extra}),{status:400});
  }
  for(const params of ['revision=-1','revision=','revision=1.5','revision=1&revision=2','revision=1&output=a&output=b','revision=1&company=other','output=abc']){
    await assert.rejects(send('GET',path.split('?')[0]+'?'+params),{status:400});
  }
  await assert.rejects(send('PUT',path,{version:0,notes:[line]},{source:'https://elsewhere.example'}),{status:403});
  await assert.rejects(send('POST',path,{version:0,notes:[line]}),{status:405});
  await assert.rejects(send('DELETE',path,{version:0,notes:[]}),{status:400});
  assert.deepEqual(await load(),empty);
  const max=Array.from({length:250},(_,i)=>({...point,id:'n'+i,text:'字'.repeat(800),start:86400000}));
  await put(0,max);assert.deepEqual((await load()).notes,max);
});
test('同一版本并发写只接受一份，删除后清空内容且旧窗口不能覆盖重新建立的备份',async t=>{
  const {load,put,drop,env}=await fixture(t);
  const race=async version=>{
    const results=await Promise.allSettled([put(version,[line]),put(version,[point])]);
    assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(results.find(x=>x.status==='rejected').reason.status,409);
    assert.deepEqual(await load(),results.find(x=>x.status==='fulfilled').value);
  };
  await race(0);await race(1);
  await assert.rejects(drop(1),{status:409});
  const deleted=await drop(2);
  assert.deepEqual(deleted,{version:3,notes:[],updated_at:deleted.updated_at});
  assert.deepEqual(await load(),deleted);
  assert.doesNotMatch(JSON.stringify(await CloudDB.list(env,'note_snapshots')),/这句再短一点|这里要留半秒/);
  await assert.rejects(put(0),{status:409});
  await assert.rejects(drop(3),{status:404});
  const saved=await put(3,[range]);
  assert.equal(saved.version,4);
  await assert.rejects(put(1),{status:409});
  await assert.rejects(drop(2),{status:409});
  assert.deepEqual(await load(),saved);
});
test('限制成片来源和版本，已删除作品先恢复，新稿不会误取旧稿意见',async t=>{
  const {env,job,put,load,drop,send}=await fixture(t);
  const saved=await put(0,[range],'render1');
  await CloudDB.setProjectDeleted(env,'film',1,true);
  await assert.rejects(load('render1'),{status:410});
  await assert.rejects(drop(1,'render1'),{status:410});
  await CloudDB.setProjectDeleted(env,'film',1,false);
  assert.deepEqual(await load('render1'),saved);
  await assert.rejects(load('other'),{status:404});
  await CloudDB.put(env,'jobs',{...job,project_id:'other'});
  await assert.rejects(put(1,[point],'render1'),{status:404});
  for(const patch of [{status:'running'},{kind:'review'},{result:{...job.result,stale:true}},
    {result:{...job.result,output_revision:2}},...['','https://remote.test/film.mp4','/media/outputs/../a.mp4','/media/outputs/unsafe%2F..'].map(video_url=>({result:{...job.result,video_url}}))]){
    await CloudDB.put(env,'jobs',{...job,...patch});
    await assert.rejects(load('render1'),{status:409});
  }
  await put(0);
  await CloudDB.updateProject(env,'film',{name:'新版本'},1);
  await assert.rejects(load(),{status:409});
  await assert.rejects(put(1),{status:409});
  assert.deepEqual(await send('GET',path.replace('revision=1','revision=2')),empty);
});
test('请求读取途中发生作品或成片变化，最后一次数据库写入仍检查版本和状态',async t=>{
  const {env,job,put,load}=await fixture(t);
  const saved=await put(0,[point],'render1');
  const beforeRead=()=>CloudDB.put(env,'jobs',{...job,result:{...job.result,stale:true}});
  await assert.rejects(put(1,[range],'render1',{beforeRead}),{status:409});
  await CloudDB.put(env,'jobs',job);
  assert.deepEqual(await load('render1'),saved);
  await assert.rejects(put(0,[line],'',{beforeRead:()=>CloudDB.setProjectDeleted(env,'film',1,true)}),{status:409});
  await CloudDB.setProjectDeleted(env,'film',1,false);
  assert.deepEqual(await load(),empty);
});

const archive='/api/projects/film/note-archive';
const index=(revision=1,output='')=>archive+'?revision='+revision+'&output='+output;
const item=(revision=1,output='')=>archive+'/item?revision='+revision+'&output='+output;
test('历史目录只含本作品其他备份的摘要，改版或删除旧成片任务后仍可查看和删除笔记',async t=>{
  const {env,put,send,load}=await fixture(t);
  const draft=await put(0),film=await put(0,[point,range],'render1');
  const d={revision:1,output:'',updated_at:draft.updated_at,version:1,count:1};
  const f={revision:1,output:'render1',updated_at:film.updated_at,version:1,count:2};
  assert.deepEqual(await send('GET',index()),{items:[f]});
  assert.deepEqual(await send('GET',index(1,'render1')),{items:[d]});
  await CloudDB.updateProject(env,'film',{name:'新稿'},1);
  await CloudDB.del(env,'jobs','render1');
  await assert.rejects(send('GET',index()),{status:409});
  await assert.rejects(load('render1'),{status:409});
  const {items}=await send('GET',index(2));
  assert.deepEqual(items.sort((a,b)=>a.count-b.count),[d,f]);
  assert.deepEqual(await send('GET',item()),draft);
  assert.deepEqual(await send('GET',item(1,'render1')),film);
  const removed=await send('DELETE',item(1,'render1'),{version:1});
  assert.deepEqual(removed,{version:2,updated_at:removed.updated_at,notes:[]});
  await assert.rejects(send('GET',item(1,'render1')),{status:404});
  assert.deepEqual(await send('GET',index(2)),{items:[d]});
  assert.deepEqual(await send('GET',item()),draft);
});
test('历史只读或删除，拒绝越权、已删除项目和旧条件删除，冲突不影响当前版本',async t=>{
  const {env,put,send,load}=await fixture(t),other=await fixture(t);
  await put(0);const latest=await put(1,[point]);
  assert.deepEqual(await other.send('GET',index(1,'render1')),{items:[]});
  await assert.rejects(other.send('GET',item()),{status:404});
  await assert.rejects(other.send('DELETE',item(),{version:2}),{status:404});
  for(const url of [index(),item()]){
    await assert.rejects(send('PUT',url,{version:2,notes:[line]}),{status:405});
    await assert.rejects(send('POST',url,{version:2}),{status:405});
    await assert.rejects(send('GET',url.replace('/film/','/other/')),{status:404});
    await assert.rejects(send('GET',url+'&project=other'),{status:400});
  }
  await assert.rejects(send('DELETE',index(),{version:2}),{status:405});
  await assert.rejects(send('DELETE',item(),{version:1}),{status:409});
  await assert.rejects(send('DELETE',item(),{version:2,notes:[]}),{status:400});
  assert.deepEqual(await load(),latest);
  await CloudDB.updateProject(env,'film',{name:'第二稿'},1);
  const current=await send('PUT',path.replace('revision=1','revision=2'),{version:0,notes:[line]});
  await assert.rejects(send('DELETE',item(),{version:2},{beforeRead:()=>CloudDB.setProjectDeleted(env,'film',2,true)}),{status:409});
  await assert.rejects(send('GET',index(2)),{status:410});
  await assert.rejects(send('GET',item()),{status:410});
  await assert.rejects(send('DELETE',item(),{version:2}),{status:410});
  await CloudDB.setProjectDeleted(env,'film',2,false);
  assert.deepEqual(await send('GET',item()),latest);
  await send('DELETE',item(),{version:2});
  assert.deepEqual(await send('GET',index(2)),{items:[]});
  assert.deepEqual(await send('GET',path.replace('revision=1','revision=2')),current);
});
test('历史按更新时间取最近 100 份，排除同前缀项目、空记录和未来版本',async t=>{
  const {env,send}=await fixture(t);
  const add=async(project,revision,output,notes,when)=>{
    const updated_at=new Date(when*1000).toISOString();
    const id=JSON.stringify([project,revision,output]);
    await env.DB.prepare("INSERT INTO records(collection,id,payload,created_at,updated_at) VALUES('note_snapshots',?,?,?,?)")
      .bind(id,JSON.stringify({version:1,updated_at,notes}),updated_at,updated_at).run();
  };
  for(let i=0;i<=100;i++)await add('film',1,'video'+i,[range],i);
  await add('film-extra',1,'foreign',[line],200);
  await add('film',2,'future',[line],201);
  await add('film',1,'deleted',[],202);
  const {items}=await send('GET',index());
  assert.deepEqual(items.map(r=>r.output),Array.from({length:100},(_,i)=>'video'+(100-i)));
});
