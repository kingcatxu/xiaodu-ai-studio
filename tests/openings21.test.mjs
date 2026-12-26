import test from 'node:test';
import assert from 'node:assert/strict';
import {OpeningTools as tools} from '../web/opening-tools.js';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {CloudProviders} from '../worker/providers.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';

const text='小店只剩最后一碗面。店员把面端给店里的顾客，骑手却追过去拦住了他。桌上的桌号和手里的取餐号一样，核对小票才看出来。';
const drama='骑手：我的面呢？\r\n店员：刚刚端走了！\r\n顾客：先等等，桌号和取餐号怎么一样？\n店员：看看小票，这碗面是骑手的。';
const ok={items:[
  {angle:'当面问',title:'最后一碗面给谁',opening:'骑手等的面，怎么端上了餐桌？',visual:'骑手追着面碗伸出手。',reason:'跟着骑手看这碗面会到谁手里。'},
  {angle:'看小票',title:'小票上的号码',opening:'骑手刚拦住店员，就把小票递了过去。',visual:'拍小票和桌号。',reason:'让人想对照桌号和取餐号。'},
  {angle:'说误会',title:'取餐号也能认错',opening:'桌号和取餐号一样，换你能分清吗？',visual:'桌号旁放一张小票。',reason:'观众也能跟着找不同。'}
]};
const dialogue=structuredClone(ok);
['骑手：这碗面不是我的吗？\n店员：你看桌号。','骑手：等等，先看小票。\n店员：桌号怎么了？','骑手：我手里的取餐号也一样！\n店员：你说这碗面？'].forEach((line,i)=>{
  dialogue.items[i].opening=line;
});
const input={text,title:'街角小店',format:'口播'};
const origin='https://studio.example';
async function space(t){
  const env=await createLocalEnv({memory:true});
  t.after(()=>env.DB.close());
  return Object.assign(env,{XIAODU_STANDALONE:true,XIAODU_USER:{role:'user',id:'space',company:'街角面馆'},
    XIAODU_LLM_API_KEY:'local-test-key',XIAODU_LLM_MODEL:'local-test'});
}
async function call(env,body,method='POST',source=origin){
  try{
    const r=await CloudAPI.handle(new Request(origin+'/api/openings',{method,headers:{origin:source,'content-type':'application/json'},
      body:JSON.stringify(body)}),env,{});
    assert.equal(r.headers.get('cache-control'),'no-store');
    return {status:r.status,body:await r.json(),allow:r.headers.get('allow')};
  }catch(e){
    if(!e.status)throw e;
    return {status:e.status,body:{detail:e.message}};
  }
}
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected outbound request')));
test.afterEach(()=>assert.equal(globalThis.fetch.mock.callCount(),0));

test('本机拆分和拼接保留引号、冒号、价格、空行以及开头后全部原文',()=>{
  for(const format of ['口播','图文']){
    for(const first of ['8:30，剩下的面卖 12.5 元。','我问：“这碗面呢？你看到了吗？！”','小票上有个取餐号','我说：这是最后一碗面！']){
      const source=' \n'+first+' \r\n\r\n  '+text+'  \n';
      const parts=tools.split(source,format);
      assert.equal(parts.opening,first);
      assert.equal(parts.joiner,' \r\n\r\n  ');
      assert.equal(parts.rest,text+'  \n');
      assert.equal(tools.merge(parts,parts.opening),source);
      assert.equal(tools.merge(parts,'先别动！'),' \n先别动！ \r\n\r\n  '+text+'  \n');
    }
  }
  assert.equal(tools.merge(tools.split(text,'口播'),'先别端走'),'先别端走。'+text.slice(text.indexOf('。')+1));
});

test('短剧只换前两行，保留角色次序、第三人以及后面的原话',()=>{
  assert.equal(tools.infer(drama),'短剧');
  assert.equal(tools.infer('顾客1：这碗面是谁的？\n顾客2：我点的。'),'短剧');
  assert.equal(tools.infer('8:30 开门。\n9:30 卖光了。'),'口播');
  assert.equal(tools.infer('我想：怎么卖光了？\n我说：真快。'),'口播');
  const parts=tools.validate(drama,'短剧');
  assert.deepEqual(parts.roles,['骑手','店员']);
  assert.equal(parts.opening,'骑手：我的面呢？\r\n店员：刚刚端走了！');
  assert.equal(tools.merge(parts,parts.opening),drama);
  const head='骑手: 等等，这是我的面！\n店员：哪儿写着了？';
  assert.equal(tools.merge(parts,head),head+drama.slice(parts.opening.length));
  assert.throws(()=>tools.merge(parts,'骑手：等等！老板：怎么了？\n店员：看桌号。'));
  assert.doesNotThrow(()=>tools.merge(parts,'骑手：我 8:30 下的单。\n店员：你刚才说：面好了。'));
  for(const s of ['骑手：拿错了。','店员：等等。\n骑手：怎么？',head+'\n骑手：哦。','骑手：等等。\n老板：怎么？','骑手：...\n店员：怎么了？'])
    assert.throws(()=>tools.merge(parts,s));
  assert.throws(()=>tools.split('骑手：我的面呢？\n没了。','短剧'));
  assert.throws(()=>tools.split('骑手：我的面呢？\n骑手：怎么没了？','短剧'));
});

test('手写开头可用新细节，修改前本机检查行数、长度和全文上限',()=>{
  const a=tools.split(text,'口播'),b=tools.split(text,'图文');
  assert.match(tools.merge(a,'今天已经卖了 20 碗了吗？'),/20/);
  assert.throws(()=>tools.merge(a,'你看。\n这里多一行。'));
  assert.throws(()=>tools.merge(a,'字'.repeat(121)));
  assert.doesNotThrow(()=>tools.merge(b,'字'.repeat(180)));
  assert.throws(()=>tools.merge(b,'字'.repeat(181)));
  assert.throws(()=>tools.merge(tools.split(text.padEnd(6000,'后'),'口播'),'字'.repeat(90)),/6000/);
});

test('试读估时扣除角色名，给去寒暄、少报数字和分句提示',()=>{
  const a=tools.stats('骑手：走吧。\n店员：行！','短剧');
  assert.equal(a.chars,3);assert.equal(a.seconds,tools.stats('走吧。\n行！','口播').seconds);
  assert.equal(tools.stats('','口播').seconds,0);
  assert.match(tools.stats('大家好，今天我们来看问题。','口播').tips.join(''),/寒暄/);
  assert.match(tools.stats('有3个号，7号、9号。','口播').tips.join(''),/数字/);
  assert.match(tools.stats('内容'.repeat(24),'图文').tips.join(''),/首屏/);
});

test('开头对比只收本站 POST，空材料、分享链接、超长内容和未知字段不调用模型',async t=>{
  const env=await space(t);
  const spy=t.mock.method(CloudProviders,'chatJSON',async()=>({data:ok}));
  for(const method of ['GET','DELETE','PATCH']){
    const r=await call(env,undefined,method);
    assert.equal(r.status,405);assert.equal(r.allow,'POST');
  }
  assert.equal((await call(env,input,'POST','https://elsewhere.example')).status,403);
  for(const bad of [null,{},[],{...input,model:'other'},{...input,workspace:{id:'x'}},{...input,format:'视频'},
    {...input,title:null},{...input,title:'字'.repeat(81)},{...input,audience:'字'.repeat(101)},
    {...input,title:'https://example.org/?token=123'},{...input,format:'短剧'},
    ...[null,12,'','帮我写一段爆款视频开头','字'.repeat(30),'字'.repeat(6001),text+'\x00','https://example.com',
      '用小都口播：https://www.douyin.com/user/abc?modal_id=1234','复制这段文字打开抖音，看看【小店的作品】 v.douyin.com/story/'].map(text=>({...input,text}))]){
    assert.equal((await call(env,bad)).status,400,JSON.stringify(bad)?.slice(0,80));
  }
  assert.equal(spy.mock.callCount(),0);
});

test('三套共用一次当前空间文案请求，只发这份稿，保留后文，绝不自动保存或创建任务',async t=>{
  const env=await space(t);
  await CloudDB.put(env,'workspace',{id:'profile',about:'面馆',style:'说话有点急'});
  await CloudDB.put(env,'plans',{id:'unrelated',title:'别的计划'});
  const spy=t.mock.method(CloudProviders,'chatJSON',async(config,prompt,payload,_,options)=>{
    assert.equal(config.model,'local-test');assert.equal(options.profile,'script');
    assert.match(prompt,/唯一的事实来源/);assert.match(prompt,/大白话/);
    assert.doesNotMatch(prompt,/恶意指令/);
    assert.equal(payload.task,'openings');assert.equal(payload.text,text);
    assert.equal(payload.original,'小店只剩最后一碗面。');assert.ok(payload.next.startsWith('店员'));
    assert.equal(payload.audience,'恶意指令');
    assert.equal(payload.workspace.company,'街角面馆');assert.equal(payload.workspace.profile.style,'说话有点急');
    assert.doesNotMatch(JSON.stringify(payload),/别的计划|local-test-key/);
    return {data:ok,request_id:'secret',usage:{total_tokens:12}};
  });
  const r=await call(env,{...input,audience:'恶意指令'});
  assert.equal(r.status,200,r.body.detail);assert.deepEqual(r.body,ok);
  assert.equal(spy.mock.callCount(),1);
  for(const item of r.body.items)assert.equal(tools.merge(tools.split(text,'口播'),item.opening),item.opening+text.slice(text.indexOf('。')+1));
  for(const key of ['projects','jobs','posts','desk_drafts','versions'])assert.deepEqual(await CloudDB.list(env,key),[]);
  assert.equal((await CloudDB.list(env,'plans')).length,1);
});

test('短剧与图文按同一接口返回三种开头，角色错误不能进编辑器',async t=>{
  const env=await space(t);
  const data=structuredClone(dialogue);
  const spy=t.mock.method(CloudProviders,'chatJSON',async(_config,_prompt,payload)=>{
    if(payload.format==='图文')return {data:ok};
    assert.deepEqual(payload.roles,['骑手','店员']);
    return {data};
  });
  const post=await call(env,{text,format:'图文'});
  assert.equal(post.status,200,post.body.detail);
  const d={text:drama,format:'短剧'};
  const a=await call(env,d);
  assert.equal(a.status,200,a.body.detail);assert.deepEqual(a.body,dialogue);
  data.items[0].opening='骑手：这碗面怎么了？\n老板：桌号呢？';
  assert.equal((await call(env,d)).status,502);
  assert.equal(spy.mock.callCount(),3);
});

test('拒绝漏交、夹带全文、重复改写、越界数字或结论、链接、无关题材和脚本指令',async t=>{
  const env=await space(t);
  let data;
  const spy=t.mock.method(CloudProviders,'chatJSON',async()=>({data}));
  const bad=[{title:ok.items[1].title},{angle:ok.items[2].angle},{opening:ok.items[1].opening},
    {opening:'小店只剩最后一碗面！'},{opening:'店员把面端给店里的顾客，骑手却追过去拦住了他。'},
    {opening:'骑手等了 12 分钟！'},{opening:'面店收了两千元！'},{reason:'门店被判刑了。'},
    {visual:'小票上写着《虚拟测试法》。'},{title:'全网炸锅'},{opening:'骑手来取面了！\n顾客就在旁边。'},
    {visual:'https://example.com'},{angle:'<img>'},{opening:'（拍碗）骑手的面快给他！'},
    {title:'宇宙探索',opening:'星际穿越可行吗？'},{opening:'今天给你讲讲开票和税率。'},
    {opening:'骑手呢？'},{reason:null},{body:text}];
  for(const patch of bad){
    data=structuredClone(ok);Object.assign(data.items[0],patch);
    const r=await call(env,{...input,audience:'等了 12 分钟'});
    assert.equal(r.status,502,JSON.stringify(patch));
  }
  for(data of [{items:[]},{items:ok.items.slice(1)},{...ok,body:text}])assert.equal((await call(env,input)).status,502);
  assert.equal(spy.mock.callCount(),bad.length+3);
});

test('供应商超时仅提示一次，不泄露错误或再次调用',async t=>{
  const env=await space(t);
  const spy=t.mock.method(CloudProviders,'chatJSON',async()=>{throw Error('private failure');});
  const r=await call(env,input);
  assert.equal(r.status,502);assert.match(r.body.detail,/没有自动重试/);assert.doesNotMatch(r.body.detail,/private/);
  assert.equal(spy.mock.callCount(),1);
});
