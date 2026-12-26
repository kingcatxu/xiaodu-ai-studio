import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {OpeningTools} from '../web/opening-tools.js';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const window={OpeningTools};
vm.runInNewContext(readFileSync(new URL('../web/speech-edit.js',import.meta.url),'utf8'),{window});
const {parse,merge,inspect}=window.SpeechEdit;
const input={format:'短剧',tone:'更有劲',rows:[
  {role:'顾客',text:'我花了 500 万元，可能多扣了。'},
  {role:'店员',text:'在手机上进行核对。'}
]};
const items=[{id:1,text:'我可能多付了 500 万元。'},{id:2,text:'打开手机瞧瞧。'}];
const origin='https://test.local';
async function env(t){
  const e=await createLocalEnv({memory:true});
  t.after(()=>e.DB.close());
  return Object.assign(e,{XIAODU_STANDALONE:true,XIAODU_USER:{role:'user',id:'space',company:'测试店'},
    XIAODU_LLM_API_KEY:'local-test-key',XIAODU_LLM_MODEL:'local-test'});
}
async function call(e,data,method='POST'){
  try{
    const res=await CloudAPI.handle(new Request(origin+'/api/speech-edit',{method,headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)}),e,{});
    return {status:res.status,body:await res.json()};
  }catch(err){if(!err.status)throw err;return {status:err.status,body:{detail:err.message}};}
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>assert.fail('no network')));
test.afterEach(()=>assert.equal(globalThis.fetch.mock.callCount(),0));

test('逐句切分保留小数、引用与空白，手动选择原句恢复原文',()=>{
  const text=' 8:30 到，花了 3.50 元。她问：“钱收到了吗？”我点头！\r\n\r\n 嗯？';
  const rows=parse(text,'口播');
  assert.equal(rows.length,3);
  assert.equal(merge(text,rows),text);
  rows[1].next='我点头说收到了。';rows[1].use=true;
  assert.equal(merge(text,rows),' 8:30 到，花了 3.50 元。我点头说收到了。\r\n\r\n 嗯？');
  rows[1].use=false;assert.equal(merge(text,rows),text);
});
test('角色锁定，手动输入的空行、网址和额外角色被拦截',()=>{
  const text='店员： 你好。钱收到了吗？\n顾客: 到账了！';
  const rows=parse(text,'短剧');
  assert.equal(rows.length,2);assert.equal(merge(text,rows),text);
  rows[1].use=true;
  for(const s of ['','网址 https://www.example.com','店员：换人','收到\n好的','！']){
    rows[1].next=s;assert.throws(()=>merge(text,rows));
  }
  rows[1].next='收到了。';assert.equal(merge(text,rows),'店员： 你好。钱收到了吗？\n顾客: 收到了。');
});
test('手动诊断提示长句、口头套话与缺失正文',()=>{
  assert.equal(inspect('好。').tips.length,0);
  assert.equal(inspect('对这件事进行后续跟进还要花费大量人力财力和物力。').tips.length,2);
  for(const bad of ['https://example.com','店员：你好。','顾客：好。\n去核对','好。'.repeat(61)])assert.throws(()=>parse(bad,'短剧'));
  assert.throws(()=>parse('好。'.repeat(61),'口播'));
});
test('拒绝无效请求和未选语气，未调用模型',async t=>{
  const e=await env(t),spy=t.mock.method(CloudProviders,'chatJSON',async()=>({data:{items}}));
  for(const patch of [{tone:'constructor'},{tone:[]},{format:'口播'},{rows:null},{rows:Array(61).fill(input.rows[0])},
      {rows:[input.rows[0]]},{rows:[{role:'甲',text:'www.example.com'},input.rows[1]]},{key:'no'},{rows:[{role:'甲',text:'一'.repeat(401)},input.rows[1]]}]){
    assert.equal((await call(e,{...input,...patch})).status,400);
  }
  assert.equal((await call(e,undefined,'GET')).status,405);assert.equal(spy.mock.callCount(),0);
});
test('一次调用当前公司文案模型，每句保留角色，未改写作品',async t=>{
  const e=await env(t);
  const spy=t.mock.method(CloudProviders,'chatJSON',async(config,prompt,data,_,opt)=>{
    assert.equal(config.model,'local-test');assert.equal(opt.profile,'script');assert.match(prompt,/大白话/);
    assert.equal(data.workspace.company,'测试店');assert.equal(data.task,'speech_edit');assert.equal(data.rows[0].role,'顾客');
    assert.doesNotMatch(JSON.stringify(data),/local-test-key/);
    return {data:{items},request_id:'do-not-share'};
  });
  const r=await call(e,input);
  assert.equal(r.status,200,r.body.detail);assert.deepEqual(r.body.items,items.map(s=>({...s,warning:''})));
  assert.equal(spy.mock.callCount(),1);
  for(const key of ['projects','jobs','posts','desk_drafts','versions'])assert.deepEqual(await CloudDB.list(e,key),[]);
});
test('挡住数字、单位、条件变化和额外角色，保留其他可用改稿',async t=>{
  const e=await env(t),data={items:structuredClone(items)};
  t.mock.method(CloudProviders,'chatJSON',async()=>({data}));
  for(const v of ['我可能花了 50 万元。','我可能花了500元。','多扣了500万元。','店员：我可能花了500万元。','<i>我可能花了500万元。</i>']){
    data.items[0].text=v;
    const r=await call(e,input);
    assert.equal(r.status,200);assert.ok(r.body.items[0].warning);
    assert.equal(r.body.items[0].text,input.rows[0].text);assert.equal(r.body.items[1].text,items[1].text);
  }
});
test('数量或顺序异常时不返回半份稿，错误不泄露内部详情',async t=>{
  const e=await env(t),data={items:[]};
  const spy=t.mock.method(CloudProviders,'chatJSON',async()=>({data}));
  for(const a of [[],items.toReversed(),[items[0],items[0]]]){
    data.items=a;assert.equal((await call(e,input)).status,502);
  }
  spy.mock.mockImplementation(async()=>{throw Error('private failure');});
  const r=await call(e,input);
  assert.equal(r.status,502);assert.doesNotMatch(JSON.stringify(r.body),/private/);assert.equal(spy.mock.callCount(),4);
});
