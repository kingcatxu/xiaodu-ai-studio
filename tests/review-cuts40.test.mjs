import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudDB} from '../worker/db.js';
import {CloudAPI} from '../worker/api.js';

const origin='https://studio.example';
const endpoint='/api/projects/film/review-cuts';
const path=endpoint+'?revision=1&output=render1';
const empty={version:0,duration:0,cuts:[],updated_at:''};
const cut={id:'cut-01',start:0,end:1000};
const first={version:0,duration:2000,cuts:[cut]};
async function fixture(t){
  const directory=await mkdtemp(join(tmpdir(),'cuts40-'));
  const env=await createLocalEnv({memory:true,directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'root',role:'admin'};
  await CloudDB.ensureSeed(env);
  const project=await CloudDB.put(env,'projects',{...CloudDB.createProject('那张小票','短剧'),id:'film'});
  const job=await CloudDB.put(env,'jobs',{
    id:'render1',kind:'render',project_id:'film',status:'completed',
    result:{output_revision:1,video_url:'/media/outputs/film/video.mp4'}
  });
  async function send(method,url,data,{source=origin,beforeRead}={}){
    const request=new Request(origin+url,{method,body:JSON.stringify(data),headers:{origin:source,'content-type':'application/json'}});
    if(beforeRead){
      const text=request.text.bind(request);
      request.text=async()=>{await beforeRead();return text();};
    }
    const response=await CloudAPI.handle(request,env,{});
    assert.equal(response.headers.get('cache-control'),'no-store');
    assert.equal(response.status,200);
    return response.json();
  }
  return {env,project,job,send,load:(url=path)=>send('GET',url),
    save:(fields={},options)=>send('PUT',path,{...first,...fields},options),
    drop:(version,options)=>send('DELETE',path,{version},options)};
}

test('重叠或相邻剪口只算一次，保留 1 毫秒空隙和输入顺序，剪完至少留半秒',async t=>{
  const {load,save}=await fixture(t);
  assert.deepEqual(await load(),empty);
  const cuts=[
    {id:'end',start:1001,end:1501},
    {id:'inner',start:300,end:400},
    {id:'middle',start:600,end:1000},
    {id:'overlap',start:200,end:600},
    {id:'first',start:0,end:500}
  ];
  await assert.rejects(save({cuts,duration:1999}),{status:400});
  const saved=await save({cuts});
  assert.deepEqual(saved,{version:1,duration:2000,cuts,updated_at:saved.updated_at});
  assert.ok(Number.isFinite(Date.parse(saved.updated_at)));
  assert.deepEqual(await load(),saved);
  await assert.rejects(save({version:1,cuts:[{...cut,end:2000}]}),{status:400});
  assert.deepEqual(await load(),saved);
  const max=Array.from({length:100},(_,i)=>({id:'id_'+i,start:i*10,end:i*10+10}));
  const update=await save({version:1,cuts:max,duration:1500});
  assert.deepEqual(update.cuts,max);
});

test('严格限制成片编号、时长和剪口字段，不接受笔记内容、媒体地址或跨站写入',async t=>{
  const {load,save,send}=await fixture(t);
  for(const query of ['','revision=1','output=render1','revision=1&output=','revision=1&output=render1&user=other',
    'revision=1&revision=1','revision=1&output=render1&output=other','revision=-1&output=a',
    'revision=01&output=render1','revision=1.2&output=render1','revision=1&output=..%2Fjobs',
    'revision=1&output='+'a'.repeat(129)])
    await assert.rejects(load(endpoint+'?'+query),{status:400});
  for(const fields of [{duration:0},{duration:'3000'},{duration:2000.5},{duration:86400001},{version:-1},
    {version:'0'},{version:undefined},{video_url:'/media/outputs/video.mp4'},{notes:[]},{workspace:'other'},
    {cuts:[]},{cuts:[cut,cut]},{cuts:[null]},{cuts:'a'},{cuts:Array.from({length:101},(_,i)=>({...cut,id:String(i)}))}])
    await assert.rejects(save(fields),{status:400});
  for(const changes of [{id:''},{id:'另一个'},{id:'a'.repeat(129)},{id:2},{id:'bad/'},{start:-1},
    {start:'0'},{start:null},{start:1.5},{end:1000.5},{end:2001},{end:0},{start:1400},
    {end:undefined},{text:'不要上传这条意见'},{done:false},{video:'/media/outputs/a.mp4'}])
    await assert.rejects(save({cuts:[{...cut,...changes}]}),{status:400});
  await assert.rejects(send('DELETE',path,first),{status:400});
  await assert.rejects(send('POST',path,first),{status:405});
  await assert.rejects(save({},{source:'https://other.example'}),{status:403});
  assert.deepEqual(await load(),empty);
});

test('同一编号在两家公司和两个成片之间互不影响，不写入笔记、项目和发布资料',async t=>{
  const {env,job,project,send,save,load}=await fixture(t),other=await fixture(t);
  const second=endpoint+'?revision=1&output=render2';
  await CloudDB.put(env,'jobs',{...job,id:'render2',kind:'video',options:{video_engine:'happywan'}});
  const notes=path.replace('/review-cuts','/note-snapshot');
  const snapshot=await send('PUT',notes,{version:0,notes:[{id:'cut-01',text:'这句短一点',done:false,row:null,start:0,end:1000}]});
  const a=await save();
  assert.deepEqual(await other.load(),empty);
  assert.deepEqual(await load(second),empty);
  const b=await other.save({duration:4000});
  const c=await send('PUT',second,{...first,duration:5000});
  assert.deepEqual(await load(),a);
  assert.deepEqual(await other.load(),b);
  assert.deepEqual(await load(second),c);
  assert.deepEqual(await load(notes),snapshot);
  assert.deepEqual(await CloudDB.get(env,'projects','film'),project);
  assert.deepEqual(await CloudDB.get(env,'jobs','render1'),job);
  assert.doesNotMatch(JSON.stringify(await CloudDB.list(env,'review_cuts')),/这句短一点|video\.mp4/);
  for(const url of ['/api/bootstrap','/api/projects/film','/api/projects/film/versions','/api/projects/film/outcomes'])
    assert.doesNotMatch(JSON.stringify(await load(url)),/review_cuts|cut-01/);
});

test('同时新建、覆盖、删除均核对版本，清空后不留剪口，旧窗口不能复活草稿',async t=>{
  const {save,load,drop,env}=await fixture(t);
  for(const version of [0,1]){
    const results=await Promise.allSettled([save({version}),save({version,duration:3000})]);
    assert.equal(results.filter(x=>x.status==='fulfilled').length,1);
    assert.equal(results.find(x=>x.status==='rejected').reason.status,409);
    assert.deepEqual(await load(),results.find(x=>x.status==='fulfilled').value);
  }
  await assert.rejects(drop(1),{status:409});
  const gone=await drop(2);
  assert.deepEqual(gone,{...empty,version:3,updated_at:gone.updated_at});
  assert.deepEqual(await load(),gone);
  assert.doesNotMatch(JSON.stringify(await CloudDB.list(env,'review_cuts')),/cut-01/);
  await assert.rejects(drop(3),{status:404});
  await assert.rejects(save(),{status:409});
  const fresh=await save({version:3});
  await assert.rejects(drop(2),{status:409});
  assert.deepEqual(await load(),fresh);
});

test('草稿只对应当前作品的有效成片，恢复作品后可以取回，改稿后不能带入旧剪口',async t=>{
  const {env,job,load,save,drop}=await fixture(t);
  const saved=await save();
  await assert.rejects(load(path.replace('/film/','/missing/')),{status:404});
  await assert.rejects(load(path.replace('render1','missing')),{status:404});
  await CloudDB.put(env,'jobs',{...job,project_id:'other'});
  await assert.rejects(load(),{status:404});
  for(const patch of [{kind:'script'},{status:'running'},{result:{...job.result,output_revision:2}},
    {result:{...job.result,stale:true}},...['','https://other.example/film.mp4','/media/outputs/../a.mp4',
      '/media/outputs/unsafe%2F..','/media/uploads//bad.mp4'].map(video_url=>({result:{...job.result,video_url}}))]){
    await CloudDB.put(env,'jobs',{...job,...patch});
    await assert.rejects(load(),{status:409});
  }
  await CloudDB.put(env,'jobs',job);
  await CloudDB.setProjectDeleted(env,'film',1,true);
  await assert.rejects(load(),{status:410});
  await assert.rejects(drop(1),{status:410});
  await CloudDB.setProjectDeleted(env,'film',1,false);
  assert.deepEqual(await load(),saved);
  await CloudDB.updateProject(env,'film',{name:'改稿'},1);
  await assert.rejects(load(),{status:409});
  await assert.rejects(save({version:1}),{status:409});
  await CloudDB.put(env,'jobs',{...job,result:{...job.result,output_revision:2}});
  assert.deepEqual(await load(path.replace('revision=1','revision=2')),empty);
});

test('等待请求正文时成片换源、作品删除或另一设备抢先保存，最后一次写入仍保护旧草稿',async t=>{
  const {env,job,load,save,drop}=await fixture(t);
  const changeFilm=()=>CloudDB.put(env,'jobs',{...job,result:{...job.result,video_url:'/media/outputs/film/new.mp4'}});
  await assert.rejects(save({},{beforeRead:changeFilm}),{status:409});
  await CloudDB.put(env,'jobs',job);
  assert.deepEqual(await load(),empty);
  const initial=await save();
  await assert.rejects(drop(1,{beforeRead:()=>CloudDB.setProjectDeleted(env,'film',1,true)}),{status:409});
  await CloudDB.setProjectDeleted(env,'film',1,false);
  assert.deepEqual(await load(),initial);
  await assert.rejects(drop(1,{beforeRead:()=>save({version:1,duration:3200})}),{status:409});
  assert.equal((await load()).duration,3200);
});
