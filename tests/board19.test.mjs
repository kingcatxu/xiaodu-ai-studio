import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';

const host='https://test.local';
async function setup(t,company=false){
  const env=await createLocalEnv({memory:true});
  t.after(()=>env.DB.close());
  env.XIAODU_STANDALONE=true;
  if(company)env.XIAODU_USER={id:'c1',company:'星光面馆',role:'user'};
  await CloudAPI.handle(new Request(host+'/api/bootstrap'),env,{});
  const save=async(data,method='POST')=>{
    const req=new Request(host+'/api/rework/board',{method,headers:{origin:host,'Content-Type':'application/json'},body:method==='GET'?undefined:JSON.stringify(data)});
    const res=await CloudAPI.handle(req,env,{});
    const result=await res.json();
    if(!res.ok)throw Object.assign(new Error(result.detail),{status:res.status});
    return result;
  };
  return {save,env};
}
const payload={request_id:'board_12345678',title:'早餐店里的最后一个包子',format:'短剧',lines:[
  {actor_id:'owner',text:'最后一个包子，给你留着呢！'},
  {actor_id:'xiaodu',text:'你怎么知道我要来？'},
  {actor_id:'owner',text:'你上回说过，今天要出远门。'},
  {actor_id:'xiaodu',text:'我自己都忘了，你还记得。'}
]};
test('原稿直接生成分镜和时间线，不覆盖剧本，不生成付费任务，重试幂等',async t=>{
  const {save,env}=await setup(t);
  t.mock.method(globalThis,'fetch',async()=>assert.fail('outbound'));
  const before=await CloudDB.list(env,'projects');
  const result=await save(payload);
  assert.equal(result.count,4);
  assert.deepEqual(await save(payload),result);
  const p=await CloudDB.get(env,'projects',result.id);
  assert.equal((await CloudDB.list(env,'projects')).length,before.length+1);
  assert.deepEqual(p.scenes.map(({actor_id,text})=>({actor_id,text})),payload.lines);
  assert.ok(p.clips.length>=4);
  assert.equal(p.scenes[1].direction.shot_size,'过肩近景');
  assert.equal(p.scenes[1].direction.beat,'追问');
  assert.deepEqual(p.script.scene_directions[1],p.scenes[1].direction);
  assert.ok(p.scenes.every(s=>s.caption===s.text&&!s.text.includes(s.direction.action)));
  assert.equal(p.settings.brand_ai_label,false);
  assert.equal(p.settings.delivery_style,'lively');
  assert.deepEqual(await CloudDB.list(env,'jobs'),[]);
  await assert.rejects(save({...payload,title:'不同片名'}),{status:409});
  assert.equal(globalThis.fetch.mock.callCount(),0);
});
test('口播用所选演员，可保留句子里的时间与冒号',async t=>{
  const {save,env}=await setup(t);
  const row={...payload,format:'口播',lines:['8:30，我看见店门已经开了。','我心想：今天这么早？'].map(text=>({actor_id:'owner',text}))};
  const result=await save(row);
  const p=await CloudDB.get(env,'projects',result.id);
  assert.deepEqual(p.scenes.map(({actor_id,text})=>({actor_id,text})),row.lines);
});
test('公司空间原稿可独立指定两位演员，默认主持人不会替换选角',async t=>{
  const {save,env}=await setup(t,true);
  const row={...payload,lines:payload.lines.map((l,i)=>({...l,actor_id:i%2?'guestZhou':'owner'}))};
  const result=await save(row);
  const p=await CloudDB.get(env,'projects',result.id);
  assert.deepEqual(p.scenes.map(({actor_id,text})=>({actor_id,text})),row.lines);
});
test('错误选角、多余参数、链接和过长原稿不会留下半成品',async t=>{
  const {save,env}=await setup(t),before=await CloudDB.list(env,'projects');
  for(const patch of [{lines:[]},{format:'口播',lines:Array(11).fill(payload.lines[0])},{lines:payload.lines.slice(0,1)},{format:'口播'},{lines:Array(61).fill(payload.lines[0])},{request_id:'test'},{title:' '},{settings:{}},
    ...[{actor_id:'not_here'},{text:'https://example.org'},{text:'首句\n下一句'},{text:'字'.repeat(121)},{asset_id:'other'}].map(changes=>({lines:[{...payload.lines[0],...changes},...payload.lines.slice(1)]}))])
    await assert.rejects(save({...payload,...patch}),{status:400});
  await assert.rejects(save({},'GET'),{status:405});
  assert.deepEqual(await CloudDB.list(env,'projects'),before);
});