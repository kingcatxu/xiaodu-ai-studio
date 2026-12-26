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
const sample={title:'今天的便当怎么搭',brief:'午休只有半小时，怎么把饭菜提前备好？',
  date:'2028-02-29',time:'00:00',kind:'post',status:'draft'};
async function workspace(t,id='first'){
  const directory=await mkdtemp(join(tmpdir(),'plans18-'));
  const env=await createLocalEnv({memory:true,directory});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id,role:'user',company:'便当店'+id};
  return env;
}
async function call(env,method='GET',path='/plans',input,source=origin){
  const init={method,headers:{origin:source,'content-type':'application/json'},body:JSON.stringify(input)};
  try{
    const response=await CloudAPI.handle(new Request(origin+'/api'+path,init),env,{});
    assert.equal(response.headers.get('cache-control'),'no-store');
    return {status:response.status,body:await response.json()};
  }catch(error){
    if(!error.status)throw error;
    return {status:error.status,body:{detail:error.message}};
  }
}
const create=(env,values=sample)=>call(env,'POST','/plans',values);
const ideas=(env,values={brief:sample.brief})=>call(env,'POST','/plans/ideas',values);
const proposal={items:[
  {title:'上班前，便当来得及做吗？',brief:'先看锅里的饭，再看钟。把能前一晚洗好的菜先挑出来。',kind:'video'},
  {title:'饭盒满了，怎么盖不上？',brief:'封面拍两个装法，后面按大小摆好食材再盖上。',kind:'post'},
  {title:'带饭要不要把汤分开装？',brief:'拿两个不同的盒子，装水试试漏不漏。',kind:'video'}
]};
test.beforeEach(t=>{t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected outbound request'));});
test.afterEach(()=>{assert.equal(globalThis.fetch.mock.callCount(),0);});

test('未定日期的计划和手动标记为已发布的计划都不会创建制作任务或对外发布',async t=>{
  const env=await workspace(t);
  const llm=t.mock.method(CloudProviders,'chatJSON',async()=>assert.fail('unexpected model call'));
  assert.deepEqual((await call(env)).body,{items:[]});
  const {status,body:plan}=await create(env,{title:'  选一份便当  '});
  assert.equal(status,201);
  assert.match(plan.id,/^plan_[a-f0-9]{16}$/);
  assert.deepEqual(plan,{id:plan.id,created_at:plan.created_at,updated_at:plan.updated_at,revision:1,
    title:'选一份便当',brief:'',date:'',time:'',kind:'video',status:'idea',source_id:'',deleted_at:null});
  const path='/plans/'+plan.id;
  const {body:scheduled}=await call(env,'PATCH',path,{...sample,expected_revision:1});
  assert.equal(scheduled.time,'00:00');assert.equal(scheduled.date,sample.date);
  const {body:done}=await call(env,'PATCH',path,{status:'published',expected_revision:2});
  assert.equal(done.revision,3);assert.equal(done.status,'published');assert.equal(done.created_at,plan.created_at);
  assert.deepEqual((await call(env)).body,{items:[done]});
  for(const key of ['projects','posts','jobs','publications','versions'])assert.deepEqual(await CloudDB.list(env,key),[]);
  assert.equal(llm.mock.callCount(),0);
});

test('同一版本同时改稿只能成功一次，旧请求不能删除或恢复新版本',async t=>{
  const env=await workspace(t),{body:plan}=await create(env),path='/plans/'+plan.id;
  const requests=await Promise.all(['上午','下午'].map(title=>call(env,'PATCH',path,{title,expected_revision:1})));
  assert.deepEqual(requests.map(r=>r.status).sort(),[200,409]);
  const winner=requests.find(r=>r.status===200).body;
  assert.equal((await call(env,'DELETE',path,{expected_revision:1})).status,409);
  assert.equal((await call(env,'POST',path+'/restore',{expected_revision:2})).status,409);
  const {body:trash}=await call(env,'DELETE',path,{expected_revision:2});
  assert.equal(trash.revision,3);assert.ok(trash.deleted_at);
  assert.equal((await call(env,'PATCH',path,{expected_revision:3,title:'已删'})).status,410);
  assert.equal((await call(env,'POST',path+'/restore',{expected_revision:2})).status,409);
  assert.deepEqual((await call(env)).body.items,[trash]);
  const {body:back}=await call(env,'POST',path+'/restore',{expected_revision:3});
  assert.equal(back.deleted_at,null);assert.equal(back.revision,4);assert.equal(back.title,winner.title);
  assert.equal((await call(env,'DELETE',path,{expected_revision:3})).status,409);
});

test('公司之间的计划、视频、图文隔离，绑定时不限定使用方式',async t=>{
  const a=await workspace(t),b=await workspace(t,'other');
  const video=await CloudDB.put(a,'projects',{id:'project_home_01234567890abcdef',name:'采访'});
  const {body:post}=await call(a,'POST','/posts',{title:'上班带饭',pages:[{title:'选饭盒'}]});
  for(const [id,kind] of [[video.id,'post'],[post.id,'video']]){
    const values={...sample,source_id:id,kind};
    assert.equal((await create(b,values)).status,400);
    const saved=await create(a,values);assert.equal(saved.status,201,saved.body.detail);
    assert.equal(saved.body.source_id,id);
    const path='/plans/'+saved.body.id;
    for(const [method,target,body] of [['PATCH',path,{title:'不行'}],['DELETE',path,{}],['POST',path+'/restore',{}]])
      assert.equal((await call(b,method,target,{expected_revision:1,...body})).status,404);
  }
  assert.equal((await call(a)).body.items.length,2);
  assert.deepEqual((await call(b)).body,{items:[]});
});

test('原作品删除后仍能改计划、解除关联和恢复，不能新绑定已删除的图文或项目',async t=>{
  const env=await workspace(t);
  const video=await CloudDB.put(env,'projects',{id:'project_demo',deleted_at:CloudDB.now()});
  const {body:post}=await call(env,'POST','/posts',{title:'工作日',pages:[{title:'带饭'}]});
  const {body:plan}=await create(env,{...sample,source_id:post.id}),path='/plans/'+plan.id;
  assert.equal((await call(env,'DELETE','/posts/'+post.id,{expected_revision:1})).status,200);
  assert.equal((await create(env,{...sample,source_id:post.id})).status,400);
  assert.equal((await call(env,'PATCH',path,{source_id:video.id,expected_revision:1})).status,400);
  assert.equal((await call(env,'PATCH',path,{source_id:post.id,date:'2029-12-31',expected_revision:1})).status,200);
  assert.equal((await call(env,'DELETE',path,{expected_revision:2})).status,200);
  assert.equal((await call(env,'POST',path+'/restore',{expected_revision:3})).status,200);
  assert.equal((await call(env,'PATCH',path,{expected_revision:4,source_id:''})).status,200);
  assert.equal((await call(env,'PATCH',path,{expected_revision:5,source_id:post.id})).status,400);
  assert.equal((await CloudDB.get(env,'plans',plan.id)).source_id,'');
  assert.ok((await CloudDB.get(env,'posts',post.id)).deleted_at);
});

test('日历只接受有效日期、24 小时时刻、计划字段以及完整的版本号',async t=>{
  const env=await workspace(t);
  for(const patch of [{id:'fake'},{workspace:'wrong'},{source_id:'not_here'},{source_id:[]},{title:' '},
    {title:'字'.repeat(81)},{brief:'字'.repeat(2001)},{brief:null},{brief:'\0'},{kind:'audio'},{status:'active'},
    {date:'0000-01-01'},{date:'2025-02-29'},{date:'2024-13-01'},{date:'2026-04-31'},{date:'2028-2-2'},
    {date:'2028-02-28T12:00:00Z'},{time:'24:00'},{time:'9:10'},{time:'01:60'},{date:''},{time:null},
    {revision:7},{expected_revision:1},{deleted_at:'x'},{published:true},{owner:'admin'}]){
    assert.equal((await create(env,{...sample,...patch})).status,400,JSON.stringify(patch).slice(0,80));
  }
  assert.deepEqual((await call(env)).body.items,[]);
  const {body:plan}=await create(env,{...sample,brief:'好'.repeat(2000),time:'23:59'}),path='/plans/'+plan.id;
  assert.equal(plan.time,'23:59');
  for(const [method,target,extra] of [['PATCH',path,{title:'新'}],['DELETE',path,{}],['POST',path+'/restore',{}]]){
    assert.equal((await call(env,method,target,extra)).status,428);
    for(const expected_revision of ['1',-1,1.1,null])assert.equal((await call(env,method,target,{...extra,expected_revision})).status,400);
  }
  assert.equal((await call(env,'PATCH',path,{expected_revision:1})).status,400);
  assert.equal((await call(env,'PATCH',path,{expected_revision:1,date:''})).status,400);
  assert.equal((await call(env,'PATCH',path,{expected_revision:1,date:'',time:''})).status,200);
  assert.equal((await call(env,'POST','/plans',sample,'https://different.example')).status,403);
  assert.equal((await call(env,'PUT','/plans',sample)).status,405);
  assert.equal((await call(env,'GET',path)).status,405);
  assert.equal((await call(env,'PATCH','/plans/not-a-plan',sample)).status,404);
});

test('本地服务重启后保留日历时间、回收站与计划版本',async t=>{
  const directory=await mkdtemp(join(tmpdir(),'plans18-restart-'));
  t.after(async()=>rm(directory,{recursive:true,force:true}));
  const env=await createLocalEnv({directory});
  let trash;
  try{
    const {body:plan}=await create(env);
    trash=(await call(env,'DELETE','/plans/'+plan.id,{expected_revision:1})).body;
  }finally{env.DB.close();}
  const restored=await createLocalEnv({directory});
  try{
    assert.deepEqual((await call(restored)).body.items,[trash]);
    const result=await call(restored,'POST','/plans/'+trash.id+'/restore',{expected_revision:2});
    assert.equal(result.body.date,sample.date);assert.equal(result.body.time,sample.time);
    assert.equal(result.body.revision,3);
  }finally{restored.DB.close();}
});

test('AI 选题只使用本空间配置和给定文字，返回三个备选，不自动排期或写入',async t=>{
  const env=await workspace(t);
  Object.assign(env,{XIAODU_LLM_MODEL:'mock',XIAODU_LLM_API_KEY:'fake-key'});
  await CloudDB.put(env,'workspace',{id:'profile',style:'大人小孩都能看懂'});
  await create(env,{title:'不传给模型的计划'});
  const spy=t.mock.method(CloudProviders,'chatJSON',async(config,prompt,payload,_,opts)=>{
    assert.equal(config.model,'mock');assert.equal(opts.profile,'script');
    assert.equal(payload.task,'calendar_ideas');assert.equal(payload.brief,sample.brief);
    assert.equal(payload.workspace.company,env.XIAODU_USER.company);
    assert.equal(payload.workspace.profile.style,'大人小孩都能看懂');
    assert.doesNotMatch(JSON.stringify([prompt,payload]),/不传给模型的计划|fake-key/);
    assert.match(prompt,/大白话/);assert.match(prompt,/事实与数字只能来自材料/);assert.match(prompt,/不能假装读过链接/);
    return {data:{items:proposal.items.map(item=>({...item,source_id:'abc',status:'published',date:'2028-02-29'}))}};
  });
  for(const method of ['GET','DELETE','PATCH','PUT'])assert.equal((await call(env,method,'/plans/ideas')).status,405);
  for(const input of [{},{brief:''},{brief:'a'.repeat(2001)},{brief:'https://www.douyin.com/user/xyz?modal_id=123'},
    {brief:'用小都口播：\n https://www.douyin.com/user/xyz?modal_id=123'},
    {brief:sample.brief,workspace:'someone-else'},{brief:sample.brief,provider:'new'}])assert.equal((await ideas(env,input)).status,400);
  assert.equal(spy.mock.callCount(),0);
  const result=await ideas(env);
  assert.equal(result.status,200,result.body.detail);assert.deepEqual(result.body,proposal);
  assert.equal(spy.mock.callCount(),1);
  assert.equal((await call(env)).body.items.length,1);
  for(const key of ['posts','jobs','projects','publications'])assert.deepEqual(await CloudDB.list(env,key),[]);
});

test('缺少配置、重复选题、缺项及模型故障都不自动重试或凭空补稿',async t=>{
  const env=await workspace(t);
  assert.equal((await ideas(env)).status,400);
  Object.assign(env,{XIAODU_LLM_MODEL:'mock',XIAODU_LLM_API_KEY:'fake-key'});
  const [first,second,third]=proposal.items;
  let data;
  const model=t.mock.method(CloudProviders,'chatJSON',async()=>{
    if(!data)throw Error('fake-key');
    return {data};
  });
  const fail=[{}, {items:[first,second]}, {items:[first,second,null]}, {items:[first,second,third,first]},
    ...[{kind:'x'},{title:' '},{title:first.title+'!'},{brief:second.brief},{title:'<script>test</script>'},
      {brief:'https://www.example.com'},{brief:' '},{brief:'字'.repeat(2001)}].map(patch=>({items:[first,second,{...third,...patch}]})),null];
  for(const [index,item] of fail.entries()){
    data=item;const result=await ideas(env);
    assert.equal(result.status,502);assert.doesNotMatch(result.body.detail,/fake-key/);
    assert.equal(model.mock.callCount(),index+1);
  }
  assert.deepEqual((await call(env)).body,{items:[]});
});
