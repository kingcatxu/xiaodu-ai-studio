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
vm.runInNewContext(readFileSync(new URL('../web/source-check.js',import.meta.url),'utf8'),{window});
const {compare,indexSource,readFile}=window.SourceCheck;
const source='第一行\n三家公司的开票额接近 500 万元。\n税务代理可能已离职。\n139 家下游企业被立案检查。';
const input={source,rows:['三家公司的开票额接近 500 万元。','有 139 家下游企业被检查。']};
const items=[{id:1,status:'match',quote:input.rows[0]},{id:2,status:'match',quote:'139 家下游企业被立案检查。'}];
const origin='https://test.local';
async function env(t){
  const e=await createLocalEnv({memory:true});
  t.after(()=>e.DB.close());
  return Object.assign(e,{XIAODU_STANDALONE:true,XIAODU_USER:{role:'user',id:'space',company:'测试店'},
    XIAODU_LLM_API_KEY:'local-test-key',XIAODU_LLM_MODEL:'local-test'});
}
async function call(e,data,method='POST'){
  try{
    const res=await CloudAPI.handle(new Request(origin+'/api/source-check',{method,headers:{origin,'content-type':'application/json'},body:JSON.stringify(data)}),e,{});
    return {status:res.status,body:await res.json()};
  }catch(err){if(!err.status)throw err;return {status:err.status,body:{detail:err.message}};}
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>assert.fail('no network')));
test.afterEach(()=>assert.equal(globalThis.fetch.mock.callCount(),0));


test('本机定位精确句、相似数字、否定与不相关内容',()=>{
  const idx=indexSource(source);
  const a=compare(idx,input.rows[0]);
  assert.equal(a.status,'same');assert.equal(a.start,4);
  const b=compare(idx,'三家公司的开票额接近 600 万元。');
  assert.equal(b.status,'number');assert.deepEqual([...b.missing],['600万元']);assert.equal(b.source,input.rows[0]);
  assert.equal(compare(idx,'税务代理已离职。').status,'unclear');
  assert.equal(compare(idx,'客户的付款回执到底在哪？').source,'');
  assert.equal(compare(idx,'这家公司的开票额接近500公里。').status,'number');
  assert.equal(compare(idx,'139 家',{quote:'139 家',start:0,status:'match'}).status,'unclear');
});
test('拒绝仅有链接或超长文本，无外部请求',()=>{
  for(const q of ['https://www.douyin.com/user/test','www.example.com','甲'.repeat(12001),'  '])assert.throws(()=>indexSource(q));
});
test('导入字幕仅去除序号和时间码，文本保留原文',()=>{
  assert.equal(readFile('片.srt','1\r\n00:00:00,000 --> 00:00:02,000\r\n原文。\r\n\r\n2\r\n00:00:02,000 --> 00:00:04,000\r\n第二句。'),'原文。\n第二句。');
  assert.equal(readFile('片.vtt','WEBVTT\n\n00:00.000 --> 00:02.000\n原句。'),'原句。');
  assert.equal(readFile('材料.md','文字。\n甲'),'文字。\n甲');
  assert.throws(()=>readFile('片.srt','没有字幕'));
  assert.throws(()=>readFile('图片.png','无'));
});
test('不接受网址、隐含字段、超限资料或无效行，不调用模型',async t=>{
  const e=await env(t),spy=t.mock.method(CloudProviders,'chatJSON',async()=>({data:{items}}));
  for(const patch of [{source:'https://example.com'},{source:'甲'.repeat(8001)},{rows:['www.example.com']},{rows:[]},{rows:['a\nb']},{rows:Array(61).fill('原句')},{rows:['甲'.repeat(401)]},{rows:Array(31).fill('甲'.repeat(100))},{id:1}]){
    assert.equal((await call(e,{...input,...patch})).status,400);
  }
  assert.equal((await call(e,undefined,'GET')).status,405);assert.equal(spy.mock.callCount(),0);
});
test('只调用本空间模型一次，只给出实际引文和位置，未改写原稿',async t=>{
  const e=await env(t);
  const spy=t.mock.method(CloudProviders,'chatJSON',async(config,prompt,data,_,opt)=>{
    assert.equal(config.model,'local-test');assert.equal(opt.profile,'script');assert.match(prompt,/唯一依据/);
    assert.equal(data.workspace.company,'测试店');assert.equal(data.task,'source_check');assert.equal(data.source,source);
    assert.doesNotMatch(JSON.stringify(data),/local-test-key/);
    return {data:{items},request_id:'hidden'};
  });
  const r=await call(e,input);assert.equal(r.status,200,r.body.detail);
  assert.deepEqual(r.body.items,items.map(x=>({...x,start:source.indexOf(x.quote)})));
  assert.equal(spy.mock.callCount(),1);
  for(const key of ['projects','jobs','posts','desk_drafts','versions'])assert.deepEqual(await CloudDB.list(e,key),[]);
});
test('拦截假引文、拼接、改写的标点、错误数字和条件',async t=>{
  const e=await env(t),data={items:structuredClone(items)};
  t.mock.method(CloudProviders,'chatJSON',async()=>({data}));
  for(const quote of ['三家公司的开票额接近 500 万元！','三家公司139 家','支付回执在哪？','…','',null]){
    data.items[0].quote=quote;
    const r=await call(e,input);assert.equal(r.status,200);
    assert.deepEqual(r.body.items[0],{id:1,status:'unclear',quote:'',start:-1});assert.equal(r.body.items[1].status,'match');
  }
  data.items[0].quote=input.rows[0];
  assert.equal((await call(e,{source,rows:['金额 500 元。',input.rows[1]]})).body.items[0].status,'number');
  data.items[0].quote='税务代理可能已离职。';
  assert.equal((await call(e,{source,rows:['税务代理已离职。',input.rows[1]]})).body.items[0].status,'unclear');
});
test('顺序、字段或数量异常时不返回，模型异常不回传内部详情',async t=>{
  const e=await env(t),data={items:[]};
  const spy=t.mock.method(CloudProviders,'chatJSON',async()=>({data}));
  for(const a of [[],items.toReversed(),[items[0],items[0]],[{...items[0],extra:'x'},items[1]]]){
    data.items=a;assert.equal((await call(e,input)).status,502);
  }
  spy.mock.mockImplementation(async()=>{throw Error('private failure');});
  const r=await call(e,input);assert.equal(r.status,502);assert.doesNotMatch(JSON.stringify(r.body),/private/);
});
