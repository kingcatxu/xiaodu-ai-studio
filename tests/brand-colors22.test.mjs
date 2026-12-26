import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {CloudAPI} from '../worker/api.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const window={},storage=new Map();
vm.runInNewContext(readFileSync(new URL('../web/brand-colors.js',import.meta.url),'utf8'),
  {window,localStorage:{getItem:key=>storage.get(key)}});
const colors=window.BrandColors;
const workspace=async t=>{
  const env=await createLocalEnv({memory:true});t.after(()=>env.DB.close());
  return Object.assign(env,{XIAODU_STANDALONE:true,XIAODU_USER:{id:'starter',role:'user',company:'咖啡店'}});
};
async function post(env,method,path='',data){
  const origin='https://test.local';
  const request=new Request(origin+'/api/posts'+path,{method,headers:{origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
  try{
    const response=await CloudAPI.handle(request,env,{});
    return {status:response.status,data:await response.json()};
  }catch(e){
    if(!e.status)throw e;return {status:e.status};
  }
}

test('a saved post carries a compact theme key, not the reference image or a client CSS string',async t=>{
  const a=await workspace(t),b=await workspace(t);
  const item={title:'三杯拿铁',theme:'brand:10A372:night',pages:[{title:'牛奶先热好'}]};
  const first=await post(a,'POST','',item);
  assert.ok([200,201].includes(first.status));assert.equal(first.data.theme,item.theme);
  assert.deepEqual((await post(b,'GET')).data.items,[]);
  assert.equal((await post(a,'GET')).data.items[0].theme,item.theme);
  const id='/'+first.data.id;
  const second=await post(a,'PATCH',id,{theme:'brand:F80Ba1:mist',expected_revision:1});
  assert.equal(second.status,200);assert.equal(second.data.theme,'brand:F80Ba1:mist');
  assert.equal((await post(a,'PATCH',id,{theme:'brand:F80BA1:pop',expected_revision:1})).status,409);
  const third=await post(a,'PATCH',id,{theme:'paper',expected_revision:2});assert.equal(third.data.theme,'paper');
});

test('the front and back end reject ambiguous theme keys',async t=>{
  const env=await workspace(t);
  for(const theme of ['brand:FFFFFF:night;','brand:123:pop','brand:FFFFFF',[],{},'brand:abcabc:mint','brand:FFFFgg:night','brand:FFFFFF:mist\n','brand:ffffff:pop;url(x)']){
    assert.equal(colors.parse(theme),null);
    assert.equal((await post(env,'POST','',{title:'开店日记',theme,pages:[{body:'第一次开店'}]})).status,400);
  }
});

test('text and accents have contrast against both ends of each generated gradient',()=>{
  const values=['#FFFFFF','#000000','#777777','#808080','#FFFA00','#040020','#C6EF28','#FE1237'];
  for(let n=0;n<200;n++)values.push('#'+(n*8310329%16777216).toString(16).padStart(6,'0'));
  for(const color of values)for(const mood of ['mist','night','pop']){
    const key=colors.theme(color,mood),t=colors.tones(key);
    assert.equal(t.color,color.toUpperCase());
    for(const text of [t.title,t.body,t.accent])for(const bg of [t.base,t.top])
      assert.ok(colors.contrast(text,bg)>=4.5,key+' '+text+' '+bg);
  }
});

test('local sampling ignores transparency and merges similar shades',()=>{
  const bytes=[0,0,0,0,255,255,255,255,210,25,32,255,213,30,36,255,32,155,44,255];
  const picks=Array.from(colors.extract(bytes));
  assert.equal(picks.length,3);
  assert.ok(!picks.includes('#000000'));
  assert.ok(picks.includes('#FFFFFF'));assert.ok(picks.includes('#209B2C'));
  assert.equal(colors.extract([12,43,55,0]).length,0);
  assert.ok(colors.extract(Array.from({length:4096},(_,i)=>i%4===3?255:i*17%256)).length<=6);
});

test('local palette shortcuts are scoped by workspace and account, capped and validated',()=>{
  const a=colors.key('b-c','a'),b=colors.key('c','a-b');
  assert.notEqual(a,b);assert.notEqual(a,colors.key('b-c','admin'));
  assert.equal(colors.key('','missing'),'');
  storage.set(a,JSON.stringify(['bogus',null,'brand:123456:pop','brand:123456:pop','brand:FFFFFF:night']));
  assert.equal(colors.recent(a).length,2);assert.equal(colors.recent(b).length,0);
  storage.set(a,JSON.stringify(Array.from({length:10},(_,i)=>'brand:11111'+i+':night')));
  assert.equal(colors.recent(a).length,6);
  storage.set(a,'[corrupt');assert.equal(colors.recent(a).length,0);
});
