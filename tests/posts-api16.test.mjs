import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const origin='https://studio.example';
async function workspace(t,company='豆芽绘本'){
  const directory=await mkdtemp(join(tmpdir(),'post-api-'));
  const env=await createLocalEnv({memory:true,directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:'user',role:'user',company};
  return env;
}
async function request(env,method,path='/posts',data,source=origin){
  const multipart=data instanceof FormData;
  const init={method,headers:{origin:source,...(!multipart&&{'content-type':'application/json'})}};
  if(data!==undefined)init.body=multipart?data:JSON.stringify(data);
  try{
    const response=await CloudAPI.handle(new Request(origin+'/api'+path,init),env,{});
    assert.equal(response.headers.get('cache-control'),'no-store');
    return {status:response.status,body:await response.json()};
  }catch(error){
    if(!error.status)throw error;
    return {status:error.status,body:{detail:error.message}};
  }
}
const post={title:'怎么挑绘本',caption:'先让孩子自己选一本。',tags:['共读','绘本'],theme:'paper',ratio:'3:4',
  pages:[{title:'先看封面',body:'你想听哪个故事？',image:'',layout:'text',focus:35}]};
const brief={brief:'在图书馆挑绘本，先让小朋友看封面选一本。',mode:'guide',count:2};
const generated={title:'孩子能自己挑书吗？',caption:'让孩子自己选一本。',tags:['#一起读','选书'],
  pages:[{title:'先看封面',body:'孩子伸手拿了哪本？'},{title:'一起试读',body:'翻开看看，说说你喜欢哪里。'}]};
function offline(t){
  return t.mock.method(globalThis,'fetch',async()=>assert.fail('No outbound requests during post tests'));
}
async function image(env){
  const form=new FormData();
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3yoAAAAASUVORK5CYII=','base64');
  form.set('file',new File([png],'test.png',{type:'image/png'}));
  const r=await request(env,'POST','/assets/upload',form);
  assert.equal(r.status,201,r.body.detail);
  return r.body.id;
}
test('图文有独立的存档、版本和回收站，不能覆盖其他浏览器的改稿',async t=>{
  const network=offline(t),env=await workspace(t);
  assert.deepEqual((await request(env,'GET')).body,{items:[]});
  const created=await request(env,'POST','/posts',post);
  assert.equal(created.status,201);assert.equal(created.body.revision,1);
  const path='/posts/'+created.body.id;
  assert.equal((await request(env,'DELETE',path,{})).status,428);
  const changes=await Promise.all(['新标题','第二个标题'].map(title=>request(env,'PATCH',path,{expected_revision:1,title})));
  assert.deepEqual(changes.map(c=>c.status).sort(),[200,409]);
  const saved=changes.find(c=>c.status===200).body;
  assert.equal(saved.revision,2);assert.deepEqual(saved.pages,post.pages);
  assert.equal((await request(env,'DELETE',path,{expected_revision:1})).status,409);
  assert.equal((await request(env,'POST',path+'/restore',{expected_revision:2})).status,409);
  const removed=await request(env,'DELETE',path,{expected_revision:2});
  assert.equal(removed.body.revision,3);assert.ok(removed.body.deleted_at);
  assert.equal((await request(env,'PATCH',path,{expected_revision:3,title:'更新'})).status,410);
  assert.deepEqual((await request(env,'GET')).body.items,[removed.body]);
  assert.equal((await request(env,'POST',path+'/restore',{expected_revision:1})).status,409);
  const restored=await request(env,'POST',path+'/restore',{expected_revision:3});
  assert.equal(restored.body.revision,4);assert.equal(restored.body.deleted_at,null);
  assert.equal(restored.body.created_at,created.body.created_at);assert.equal(restored.body.title,saved.title);
  assert.deepEqual((await request(env,'GET')).body.items,[restored.body]);
  for(const kind of ['projects','jobs','versions'])assert.deepEqual(await CloudDB.list(env,kind),[]);
  assert.equal(network.mock.callCount(),0);
});
test('禁止跨空间编辑、借用别人的图、删除在用图片，含已删除图文的原图',async t=>{
  offline(t);
  const a=await workspace(t),b=await workspace(t,'另一个空间'),id=await image(a);
  const draft={...post,pages:[{...post.pages[0],image:id,layout:'photo'}]};
  assert.equal((await request(b,'POST','/posts',draft)).status,400);
  const saved=await request(a,'POST','/posts',draft);assert.equal(saved.status,201);
  const path='/posts/'+saved.body.id,asset='/assets/'+id;
  assert.deepEqual((await request(b,'GET')).body,{items:[]});
  assert.equal((await request(b,'PATCH',path,{expected_revision:1,title:'越界'})).status,404);
  assert.equal((await request(b,'DELETE',path,{expected_revision:1})).status,404);
  assert.equal((await request(a,'DELETE',asset)).status,409);
  assert.equal((await request(a,'DELETE',path,{expected_revision:1})).status,200);
  const guarded=await request(a,'DELETE',asset);
  assert.equal(guarded.status,409);assert.match(guarded.body.detail,/图文/);
  const restored=await request(a,'POST',path+'/restore',{expected_revision:2});
  assert.deepEqual(restored.body.pages,draft.pages);
  assert.equal((await request(a,'PATCH',path,{expected_revision:3,pages:post.pages})).status,200);
  assert.equal((await request(a,'DELETE',asset)).status,200);
  assert.equal((await request(a,'POST','/posts',draft)).status,400);
});
test('图文配图和删除素材同时提交，不会留下缺图作品',async t=>{
  offline(t);
  const env=await workspace(t),id=await image(env);
  const saved=await request(env,'POST','/posts',post);
  const [edit,remove]=await Promise.all([
    request(env,'PATCH','/posts/'+saved.body.id,{expected_revision:1,pages:[{...post.pages[0],image:id}]}),
    request(env,'DELETE','/assets/'+id)
  ]);
  const [current]=(await request(env,'GET')).body.items;
  if(remove.status===200){
    assert.equal(edit.status,400);assert.equal(current.pages[0].image,'');
  }else{
    assert.equal(remove.status,409);assert.equal(edit.status,200);assert.equal(current.pages[0].image,id);
    assert.ok(await CloudDB.get(env,'assets',id));
  }
});
test('本地数据库重启后保留多页内容、图片焦点与回收站版本',async t=>{
  offline(t);
  const directory=await mkdtemp(join(tmpdir(),'post-restart-'));
  t.after(async()=>rm(directory,{recursive:true,force:true}));
  const original=await createLocalEnv({directory});
  let deleted;
  try{
    const draft={...post,ratio:'9:16',pages:Array.from({length:12},(_,i)=>({...post.pages[0],focus:i*8.5}))};
    const {body:record}=await request(original,'POST','/posts',draft);
    assert.deepEqual(record.pages,draft.pages);
    deleted=await request(original,'DELETE','/posts/'+record.id,{expected_revision:1});
    assert.equal(deleted.status,200);
  }finally{original.DB.close();}
  const reopened=await createLocalEnv({directory});
  try{
    assert.deepEqual((await request(reopened,'GET')).body.items,[deleted.body]);
    const result=await request(reopened,'POST','/posts/'+deleted.body.id+'/restore',{expected_revision:2});
    assert.equal(result.status,200);assert.equal(result.body.ratio,'9:16');
    assert.deepEqual(result.body.pages,deleted.body.pages);
  }finally{reopened.DB.close();}
});
test('图文限制字段、页数和图片来源，保存不接受预置资产或媒体地址',async t=>{
  const env=await workspace(t);
  await CloudDB.put(env,'assets',{id:'asset_0123456789abcdef',kind:'image',origin:'seed'});
  await CloudDB.put(env,'assets',{id:'asset_123456789abcdef0',kind:'audio',origin:'upload'});
  for(const bad of [{id:'spoof'},{revision:4},{deleted_at:'x'},{title:''},{caption:'话'.repeat(1801)},{tags:['a'.repeat(25)]},
    {tags:Array(11).fill('标签')},{theme:'bad'},{ratio:'auto'},{pages:[]},{pages:Array(13).fill({})},{pages:[null]},
    ...[{image:'asset_0123456789abcdef'},{image:'asset_123456789abcdef0'},{image:'https://example.com/file.png'},
      {image:'/media/seed/a.jpg'},{layout:'iframe'},{title:'长'.repeat(37)},{body:'长'.repeat(181)},
      {focus:-1},{focus:101},{focus:'20'},{html:'unknown'}].map(p=>({pages:[p]}))]){
    assert.equal((await request(env,'POST','/posts',{...post,...bad})).status,400,JSON.stringify(bad).slice(0,70));
  }
  assert.equal((await request(env,'POST','/posts',post,'https://different.example')).status,403);
  assert.deepEqual((await request(env,'GET')).body.items,[]);
});
test('AI 图文只在点击后发出一次请求，不传旧稿或秘钥，不保存生成结果',async t=>{
  const env=await workspace(t),network=offline(t);
  Object.assign(env,{XIAODU_LLM_MODEL:'mock-model',XIAODU_LLM_API_KEY:'mock-key'});
  await CloudDB.put(env,'workspace',{id:'profile',style:'三年级小朋友也能看懂'});
  await request(env,'POST','/posts',{...post,title:'不传入模型的老稿'});
  const spy=t.mock.method(CloudProviders,'chatJSON',async(config,prompt,payload,_,opts)=>{
    assert.equal(config.model,'mock-model');assert.equal(config.api_key,'mock-key');
    assert.equal(payload.workspace.company,'豆芽绘本');assert.equal(payload.workspace.profile.style,'三年级小朋友也能看懂');
    assert.doesNotMatch(JSON.stringify([prompt,payload]),/不传入模型的老稿|mock-key/);
    assert.match(prompt,/大白话/);assert.equal(payload.brief,brief.brief);assert.equal(opts.profile,'script');
    return {data:{...generated,token:'not-public',pages:generated.pages.map(p=>({...p,image:'https://example.com/private.jpg'}))},request_id:'internal'};
  });
  for(const method of ['GET','PATCH','DELETE'])assert.equal((await request(env,method,'/posts/write')).status,405);
  for(const data of [{brief:''},{brief:'文'.repeat(4001)},{count:1},{count:11},{count:3.4},{mode:'constructor'},{provider:'override'}])
    assert.equal((await request(env,'POST','/posts/write',{...brief,...data})).status,400);
  assert.equal(spy.mock.callCount(),0);
  const result=await request(env,'POST','/posts/write',brief);
  assert.equal(result.status,200,result.body.detail);assert.equal(spy.mock.callCount(),1);
  assert.deepEqual(result.body,{...generated,tags:['一起读','选书'],pages:generated.pages.map(p=>({...p,layout:'auto',focus:50,image:''}))});
  assert.equal((await request(env,'GET')).body.items.length,1);
  assert.equal(network.mock.callCount(),0);
});
test('缺配置、模型返回不完整、服务出错都不代写或自动重试',async t=>{
  const env=await workspace(t),network=offline(t);
  const write=()=>request(env,'POST','/posts/write',brief);
  assert.equal((await write()).status,400);
  Object.assign(env,{XIAODU_LLM_MODEL:'mock-model',XIAODU_LLM_API_KEY:'mock-key'});
  let count=0;
  t.mock.method(CloudProviders,'chatJSON',async()=>{
    count++;
    if(count===1)return {data:{...generated,pages:[generated.pages[0]]}};
    if(count===2)return {data:{...generated,pages:[generated.pages[0],{title:'空内容'}]}};
    throw new Error('Private: mock-key');
  });
  for(let i=1;i<=3;i++){
    const r=await write();assert.equal(r.status,502);assert.doesNotMatch(r.body.detail,/mock-key/);assert.equal(count,i);
  }
  assert.equal(network.mock.callCount(),0);assert.deepEqual((await request(env,'GET')).body.items,[]);
});
