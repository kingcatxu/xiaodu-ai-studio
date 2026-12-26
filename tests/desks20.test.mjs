import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const origin='https://studio.example',id='desk_0123456789abcdef',path='/'+id;
const board={title:'工地上的一张发票',format:'短剧',natural:true,
  text:'老板：活是谁干的？\n小都：我们来对一下施工记录。',cast:[['老板','owner'],['小都','guest-1']]};
const result={
  video:{title:'开场',body:'工地在外省，这就有问题吗？'},
  post:{title:'图文',body:'跨省干活很常见。'.repeat(30)},
  follow:{title:'回访',body:'施工记录找到了吗？'}
};
const content={text:'三家公司跨省接单。',sourceTitle:'千里接单',audience:'小店老板',purpose:'说大白话',
  active:'post',mode:'write',stale:false,board,result};
const sample={title:'发票故事',content,request_id:id};
const version=expected_revision=>({expected_revision});
const edit=(n,title='第'+(n+1)+'稿')=>({...version(n),title,content:{...content,text:'第'+(n+1)+'次更新'}});
async function workspace(t,user='first'){
  const directory=await mkdtemp(join(tmpdir(),'desks20-'));
  const env=await createLocalEnv({memory:true,directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:user,company:'工作室'+user,role:'user'};
  return env;
}
async function call(env,method='GET',route='',input,source=origin){
  const request=new Request(origin+'/api/desks'+route,{method,headers:{origin:source,'content-type':'application/json'},body:JSON.stringify(input)});
  try{
    const response=await CloudAPI.handle(request,env,{});
    assert.equal(response.headers.get('cache-control'),'no-store');
    return {status:response.status,body:await response.json()};
  }catch(error){
    if(!error.status)throw error;
    return {status:error.status,body:{detail:error.message}};
  }
}
const create=(env,values=sample)=>call(env,'POST','',values);
const read=(env,n)=>call(env,'GET',path+(n===undefined?'':'?revision='+n));
const list=async env=>(await call(env)).body.items;
test.beforeEach(t=>{t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected outbound request'));});
test.afterEach(()=>assert.equal(globalThis.fetch.mock.callCount(),0));

test('云草稿完整保留三种内容、分镜和演员，列表只返回摘要，保存不创建作品或任务',async t=>{
  const env=await workspace(t);
  assert.deepEqual(await list(env),[]);
  const {status,body:one}=await create(env,{...sample,title:'  发票故事  '});
  assert.equal(status,200);
  assert.deepEqual(one,{id,title:sample.title,created_at:one.created_at,updated_at:one.updated_at,revision:1,
    mode:'write',format:'短剧',deleted_at:null,versions:[],has_result:true,preview:result.post.body.slice(0,140)});
  assert.deepEqual(await list(env),[one]);
  assert.deepEqual((await read(env)).body,{id,title:one.title,updated_at:one.updated_at,content,current:1,revision:1});
  const next={...content,mode:'board',stale:true,active:'follow'};
  const {body:two}=await call(env,'PATCH',path,{title:'试排',content:next,...version(1)});
  assert.equal(two.preview,board.text);
  assert.equal(two.created_at,one.created_at);
  assert.deepEqual(two.versions,[{revision:1,title:one.title,updated_at:one.updated_at}]);
  assert.deepEqual((await read(env)).body.content,next);
  const manual={...content,board:{title:'',text:'',format:'口播',natural:false,cast:[]},result:null};
  const {body:three}=await call(env,'PATCH',path,{title:'只存素材',content:manual,...version(2)});
  assert.equal(three.has_result,false);
  assert.equal(three.preview,manual.text);
  assert.equal(three.format,'口播');
  assert.deepEqual((await read(env)).body.content,manual);
  for(const key of ['projects','posts','jobs','plans','publications'])assert.deepEqual(await CloudDB.list(env,key),[]);
});

test('同一个请求重复保存只创建一份，内容或名称不同、原件已修改时不能覆盖',async t=>{
  const env=await workspace(t);
  const [a,b]=await Promise.all([create(env),create(env)]);
  assert.equal(a.status,200);
  assert.deepEqual(b,a);
  assert.deepEqual(await create(env,{...sample,title:' 发票故事 '}),a);
  assert.equal((await create(env,{...sample,title:'同编号改名'})).status,409);
  assert.equal((await create(env,{...sample,content:{...content,stale:true}})).status,409);
  assert.deepEqual(await list(env),[a.body]);
  const saved=await call(env,'PATCH',path,edit(1));
  assert.equal(saved.status,200);
  assert.equal((await create(env)).status,409);
  assert.deepEqual(await list(env),[saved.body]);
});

test('并发改稿只能成功一次，过期版本不可改稿或删除，当前稿加历史仅保留最近五版',async t=>{
  const env=await workspace(t);
  await create(env);
  const races=await Promise.all(['早稿','晚稿'].map(title=>call(env,'PATCH',path,edit(1,title))));
  assert.deepEqual(races.map(r=>r.status).sort(),[200,409]);
  assert.equal((await read(env)).body.title,races.find(r=>r.status===200).body.title);
  assert.equal((await call(env,'PATCH',path,edit(1))).status,409);
  assert.equal((await call(env,'DELETE',path,version(1))).status,409);
  for(let n=2;n<7;n++)assert.equal((await call(env,'PATCH',path,edit(n))).status,200);
  const [last]=await list(env);
  assert.equal(last.revision,7);
  assert.deepEqual(last.versions.map(v=>v.revision),[6,5,4,3]);
  assert.equal((await CloudDB.get(env,'desk_drafts',id)).history.length,4);
  for(const n of [7,6,5,4,3]){
    const {body}=await read(env,n);
    assert.equal(body.revision,n);
    assert.equal(body.current,7);
    assert.equal(body.title,edit(n-1).title);
    assert.deepEqual(body.content,edit(n-1).content);
  }
  for(const n of [1,2,8,0,'3.0','abc'])assert.equal((await read(env,n)).status,404);
  const old=(await read(env,3)).body;
  const restored=await call(env,'PATCH',path,{...version(old.current),title:old.title,content:old.content});
  assert.equal(restored.body.revision,8);
  assert.deepEqual(restored.body.versions.map(v=>v.revision),[7,6,5,4]);
  assert.deepEqual((await read(env)).body.content,old.content);
  assert.deepEqual((await read(env,7)).body.content,edit(6).content);
});

test('回收后正文和历史不可打开，恢复检查最新版本并保留内容历史',async t=>{
  const env=await workspace(t);
  await create(env);
  const {body:saved}=await call(env,'PATCH',path,edit(1));
  assert.equal((await call(env,'POST',path+'/restore',version(2))).status,409);
  const {body:trash}=await call(env,'DELETE',path,version(2));
  assert.ok(trash.deleted_at);
  assert.equal(trash.revision,3);
  assert.deepEqual(await list(env),[trash]);
  assert.equal((await read(env)).status,410);
  assert.equal((await read(env,1)).status,410);
  assert.equal((await call(env,'DELETE',path,version(3))).status,409);
  assert.equal((await call(env,'PATCH',path,edit(3))).status,409);
  assert.equal((await create(env)).status,409);
  assert.equal((await call(env,'POST',path+'/restore',version(2))).status,409);
  const {body:back}=await call(env,'POST',path+'/restore',version(3));
  assert.equal(back.deleted_at,null);
  assert.equal(back.revision,4);
  assert.deepEqual(back.versions,saved.versions);
  assert.equal((await call(env,'DELETE',path,version(3))).status,409);
  assert.deepEqual((await read(env)).body.content,edit(1).content);
  assert.deepEqual((await read(env,1)).body.content,content);
});

test('不同公司使用相同草稿编号仍相互隔离，不能读写、删除或恢复其他公司的草稿',async t=>{
  const a=await workspace(t),b=await workspace(t,'other');
  await create(a);
  await call(a,'PATCH',path,edit(1));
  assert.deepEqual(await list(b),[]);
  assert.equal((await read(b)).status,404);
  assert.equal((await read(b,1)).status,404);
  assert.equal((await call(b,'PATCH',path,edit(2))).status,404);
  assert.equal((await call(b,'DELETE',path,version(2))).status,404);
  await call(a,'DELETE',path,version(2));
  assert.equal((await call(b,'POST',path+'/restore',version(3))).status,404);
  const other={...sample,title:'另一家公司',content:{...content,text:'另一份材料'}};
  assert.equal((await create(b,other)).status,200);
  assert.equal((await read(a)).status,410);
  assert.deepEqual((await read(b,1)).body.content,other.content);
  assert.equal((await call(a,'POST',path+'/restore',version(3))).status,200);
  assert.deepEqual((await read(a)).body.content,edit(1).content);
  assert.equal((await read(b)).body.current,1);
});

test('校验创作模式、正文、各版结果、演员分配和字段白名单，失败时不写入',async t=>{
  const env=await workspace(t);
  const invalid=[
    {request_id:undefined},{request_id:id.toUpperCase()},{request_id:'desk_0123456789ABCDEF'},
    {request_id:'desk_1234'},{request_id:'desk_'+'a'.repeat(41)},{request_id:'desk_'+'g'.repeat(12)},
    {title:' '},{title:'一行\n二行'},{title:'a'.repeat(81)},{title:null},{id},{workspace:'other'},
    {expected_revision:0},{deleted_at:'2028-02-01'},{content:null},
    ...[{text:'\0'},{text:'字'.repeat(6001)},{audience:'字'.repeat(101)},{sourceTitle:'字'.repeat(301)},
      {purpose:'字'.repeat(301)},{mode:'video'},{active:'all'},{stale:0},{result:[]},{result:{video:result.video}},
      {result:{...result,post:{title:'',body:'a'.repeat(2001)}}},{result:{...result,extra:{}}},
      {result:{...result,follow:{...result.follow,generated_url:'x'}}},{api_key:'x'},
      {text:' ',audience:'',purpose:'',result:null,board:{...board,title:'',text:''}}]
      .map(patch=>({content:{...content,...patch}})),
    ...[{cast:null},{cast:[['老板']]},{cast:[['老板','a'],['老板','b']]},{cast:[['老板','actor/path']]},
      {cast:Array.from({length:7},(_,i)=>['人物'+i,'id'+i])},{natural:'true'},{format:'广告'},
      {text:'字'.repeat(6001)},{title:'a'.repeat(81)},{job:'unexpected'}]
      .map(patch=>({content:{...content,board:{...board,...patch}}}))
  ];
  for(const patch of invalid){
    const response=await create(env,{...sample,...patch});
    assert.equal(response.status,400,JSON.stringify(patch).slice(0,90));
  }
  assert.deepEqual(await list(env),[]);
  const allowed={...sample,title:'字'.repeat(80),content:{...content,text:'字'.repeat(6000),audience:'字'.repeat(100),
    sourceTitle:'字'.repeat(300),purpose:'字'.repeat(300),board:{...board,text:'字'.repeat(6000),title:'字'.repeat(80)},
    result:{...result,post:{body:'字'.repeat(2000),title:'字'.repeat(80)}}}};
  assert.equal((await create(env,allowed)).status,200);
  assert.deepEqual((await read(env)).body.content,allowed.content);
});

test('写入只允许同源和正确方法，拒绝缺失或错误的版本号',async t=>{
  const env=await workspace(t);
  assert.equal((await call(env,'POST','',sample,'https://other.example')).status,403);
  assert.equal((await call(env,'GET','/wrong')).status,404);
  for(const [method,target] of [['PATCH',''],['PUT',''],['POST',path],['GET',path+'/restore'],['DELETE',path+'/restore']])
    assert.equal((await call(env,method,target)).status,405);
  const first=await create(env);
  for(const [method,target,input] of [['PATCH',path,{title:sample.title,content}],['DELETE',path,{}],['POST',path+'/restore',{}]]){
    assert.equal((await call(env,method,target,input)).status,428);
    for(const n of ['1',-1,0,null,1.01,Number.MAX_SAFE_INTEGER+1])
      assert.equal((await call(env,method,target,{...input,...version(n)})).status,400);
  }
  assert.equal((await call(env,'PATCH',path,{...edit(1),request_id:id})).status,400);
  assert.equal((await call(env,'DELETE',path,{...version(1),title:'删掉'})).status,400);
  assert.deepEqual(await list(env),[first.body]);
});

test('本地服务重启后回收状态、版本历史和跨版本的演员分配均可恢复',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'desks20-restart-'));
  t.after(async()=>rm(directory,{recursive:true,force:true}));
  const open=async()=>({...await createLocalEnv({directory}),XIAODU_STANDALONE:true,
    XIAODU_USER:{id:'first',company:'工作室',role:'user'}});
  const before=await open();
  const changed={...content,mode:'board',board:{...board,cast:[['老板','guest-2'],['小都','guest-3']]}};
  let trash;
  try{
    assert.equal((await create(before)).status,200);
    assert.equal((await call(before,'PATCH',path,{...edit(1),content:changed})).status,200);
    trash=(await call(before,'DELETE',path,version(2))).body;
    assert.equal(trash.revision,3);
  }finally{before.DB.close();}
  const after=await open();
  try{
    assert.deepEqual(await list(after),[trash]);
    assert.equal((await call(after,'POST',path+'/restore',version(3))).status,200);
    assert.deepEqual((await read(after,1)).body.content,content);
    assert.deepEqual((await read(after)).body.content,changed);
  }finally{after.DB.close();}
});
