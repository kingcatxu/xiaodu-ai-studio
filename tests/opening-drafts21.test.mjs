import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {OpeningTools} from '../web/opening-tools.js';

const window={OpeningTools};
runInNewContext(readFileSync(new URL('../web/openings.js',import.meta.url),'utf8'),{window});
const {timing,readAt}=window.OpeningStudio;
const read=(plan,t)=>Array.from(readAt(plan,t));
const tick=1/4.6;
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-9,a+' ≈ '+b);

test('前三秒试读按整字推进，合并连续标点停顿，边界字只读一次',()=>{
  const plan=timing('看？！第３站。','口播');
  assert.deepEqual(read(plan,0),['','看？！第３站。']);
  assert.deepEqual(read(plan,tick),['看','？！第３站。']);
  near(plan[2].at,tick+.18);
  assert.deepEqual(read(plan,plan[2].at),['看？！','第３站。']);
  near(plan.at(-1).at,4*tick+2*.18);
  assert.deepEqual(read(plan,99),['看？！第３站。','']);
  assert.deepEqual(read(timing('','图文'),3),['','']);
  const symbols=timing('𠮷🙂B。','图文');
  assert.equal(symbols.length,4);
  assert.deepEqual(read(symbols,tick),['𠮷🙂','B。']);
  near(symbols.at(-1).at,2*tick+.18);
});

test('短剧去除角色名，保留时间冒号和对白字符，换人、标点与读稿卡使用同一估算',()=>{
  const head='前台：8:30 开门！\r\n送餐员: 能再早点吗？';
  const plan=timing(head,'短剧');
  assert.deepEqual(read(plan,Infinity),['8:30 开门！\n能再早点吗？','']);
  for(const separator of ['\u2028','\u2029'])assert.deepEqual(timing(head.replace('\r\n',separator),'短剧'),plan);
  assert.equal(read(timing(head,'口播'),Infinity)[0],head);
  assert.equal(read(timing('时间：8:30','图文'),Infinity)[0],'时间：8:30');
  near(plan.at(-1).at,10*tick+2*.18);
  assert.equal(Number(plan.at(-1).at.toFixed(1)),OpeningTools.stats(head,'短剧').seconds);
  near(timing('甲：行\n乙：好','短剧').at(-1).at,2*tick+.18);
});

test('倍速同时作用于停顿和读字，三秒预览随语速变化，反复拖回不改变时间表',()=>{
  const line='落雨了，今天最后一碗面，怎么还留在柜台上？';
  const original=timing(line,'口播');
  const progress=[];
  for(const speed of [.85,1,1.15,1.3]){
    const plan=timing(line,'口播',speed);
    for(const [i,entry] of plan.entries()){
      near(entry.at*speed,original[i].at);
      if(i)assert.ok(entry.at>=plan[i-1].at);
    }
    const [before,after]=read(plan,3);
    assert.equal(before+after,line);
    assert.deepEqual(read(plan,0),['',line]);
    assert.deepEqual(read(plan,3),[before,after]);
    progress.push(before.length);
  }
  assert.deepEqual(progress,[...progress].sort((a,b)=>a-b));
  assert.ok(progress.at(-1)>progress[0]);
});

const origin='https://studio.example',id='desk_0123aaee9901',path='/'+id;
const blank={angle:'自己写',title:'',opening:'',visual:'',reason:''};
const original={
  mode:'openings',format:'短剧',selected:2,sourceTitle:'打烊之后',audience:'在外跑单的人',
  text:'师傅：怎么还没收摊？\r\n小林：再等会儿吧。\r\n师傅：等谁？\r\n小林：还有个骑手没顾上吃呢。',
  items:[
    {angle:'先问一句',title:'这碗面给谁',opening:'师傅：怎么又煮了一碗？\n小林：还有个人没吃。',visual:'一双筷子放在空座旁。',reason:'顾客都走了，还有谁？'},
    {angle:'门口的雨衣',title:'门口还有人',opening:'师傅：门口谁的雨衣？\n小林：咱们再等等。',visual:'手捏着拉门。',reason:'还没关上的门让人想知道他在等谁。'},
    {...blank,visual:'卷帘门只落到一半。'}
  ]
};
const title='面馆短剧，试三个开头';
async function space(t,user='first'){
  const env=await createLocalEnv({memory:true});
  t.after(()=>env.DB.close());
  return Object.assign(env,{XIAODU_STANDALONE:true,XIAODU_USER:{id:user,company:user,role:'user'}});
}
async function request(env,method='GET',suffix='',input){
  const req=new Request(origin+'/api/desks'+suffix,{method,headers:{origin,'content-type':'application/json'},body:JSON.stringify(input)});
  try{
    const r=await CloudAPI.handle(req,env,{});
    assert.equal(r.headers.get('cache-control'),'no-store');
    return {status:r.status,body:await r.json()};
  }catch(e){
    if(!e.status)throw e;
    return {status:e.status,body:{detail:e.message}};
  }
}
const create=(env,content=original)=>request(env,'POST','',{request_id:id,title,content});
const put=(env,expected_revision,content)=>request(env,'PATCH',path,{expected_revision,title,content});
const get=(env,n)=>request(env,'GET',path+(n?'?revision='+n:''));
const list=async env=>(await request(env)).body.items;
test.beforeEach(t=>t.mock.method(globalThis,'fetch',async()=>assert.fail('unexpected external request')));
test.afterEach(()=>assert.equal(globalThis.fetch.mock.callCount(),0));

test('开头草稿完整保留原稿、当前选择、三版和半写的画面，列表不展示其他版本内容',async t=>{
  const env=await space(t);
  const first=await create(env);
  assert.equal(first.status,200,first.body.detail);
  assert.deepEqual(await create(env),first);
  const [summary]=await list(env);
  assert.equal(summary.mode,'openings');assert.equal(summary.format,'短剧');
  assert.equal(summary.preview,original.items[1].opening);
  assert.doesNotMatch(JSON.stringify(summary),/骑手没顾上|筷子|在外跑单|卷帘门/);
  const data=(await get(env)).body;
  assert.deepEqual(data.content,original);
  const p=OpeningTools.split(data.content.text,data.content.format);
  assert.equal(OpeningTools.merge(p,data.content.items[1].opening),original.items[1].opening+'\r\n'+p.rest);
  const manual={...original,format:'图文',text:'雨夜里的一盏灯。'.repeat(30),selected:0,items:[blank,blank,blank]};
  assert.equal((await put(env,1,manual)).body.preview,manual.text.slice(0,140));
  assert.deepEqual((await get(env)).body.content,manual);
  assert.deepEqual((await get(env,1)).body.content,original);
  const incomplete={...manual,format:'口播',selected:3,items:[blank,blank,{...blank,title:'只起好了名字'}]};
  assert.equal((await put(env,2,incomplete)).body.preview,manual.text.slice(0,140));
  assert.deepEqual((await get(env)).body.content,incomplete);
  for(const key of ['jobs','projects','posts','plans'])assert.deepEqual(await CloudDB.list(env,key),[]);
});

test('两处开头同时保存只接受一版，旧开头与旧选择一起保留，合计五版',async t=>{
  const env=await space(t);
  await create(env);
  const competing=[{...original,selected:0},{...original,selected:3}];
  const races=await Promise.all(competing.map(c=>put(env,1,c)));
  assert.deepEqual(races.map(r=>r.status).sort(),[200,409]);
  assert.deepEqual((await get(env)).body.content,competing[races.findIndex(r=>r.status===200)]);
  assert.equal((await put(env,1,original)).status,409);
  assert.equal((await create(env)).status,409);
  const versions={};
  for(let n=3;n<=7;n++){
    const c=versions[n]=structuredClone(original);
    c.items[1].opening='师傅：这次改第'+n+'版？\n小林：行。';c.selected=n%4;
    assert.equal((await put(env,n-1,c)).status,200);
  }
  const [latest]=await list(env);
  assert.deepEqual(latest.versions.map(v=>v.revision),[6,5,4,3]);
  assert.equal((await get(env,2)).status,404);
  for(const n of [3,4,5,6,7]){
    const old=(await get(env,n)).body;
    assert.equal(old.current,7);assert.equal(old.revision,n);
    assert.deepEqual(old.content,versions[n]);
  }
});

test('不同公司即使使用同一编号，也不能读取、替换或恢复对方的开头',async t=>{
  const a=await space(t),b=await space(t,'second');
  await create(a);
  await put(a,1,{...original,selected:1});
  assert.deepEqual(await list(b),[]);
  assert.equal((await get(b,1)).status,404);
  assert.equal((await put(b,2,original)).status,404);
  assert.equal((await request(b,'DELETE',path,{expected_revision:2})).status,404);
  assert.equal((await request(a,'DELETE',path,{expected_revision:2})).status,200);
  assert.equal((await request(b,'POST',path+'/restore',{expected_revision:3})).status,404);
  const other={...original,text:'新书到店。怎么选？',format:'图文',selected:0,items:[blank,blank,blank]};
  assert.equal((await create(b,other)).status,200);
  assert.equal((await get(a,1)).status,410);
  assert.equal((await request(a,'POST',path+'/restore',{expected_revision:3})).status,200);
  assert.deepEqual((await get(a,1)).body.content,original);
  assert.deepEqual((await get(b)).body.content,other);
  assert.equal((await get(b,2)).status,404);
});

test('开头草稿只接受三份规范字段，选中索引和所有文字检查类型、上限及非法字符',async t=>{
  const env=await space(t);
  const invalid=[
    {board:{}},{actor_id:'someone'},{workspace:'other'},{result:null},{mode:'opening'},{format:'海报'},
    {text:' \r\n '},{text:'文'.repeat(6001)},{sourceTitle:'名'.repeat(81)},{audience:'人'.repeat(101)},
    ...[null,'1',false,-1,4,1.5].map(selected=>({selected})),
    ...[null,{},[],[blank,blank],[blank,null,blank],[blank,blank,blank,blank]].map(items=>({items})),
    ...[{api_key:'x'},{url:'x'},{actor:'x'},{opening:null},{opening:undefined},{visual:3},{reason:'\0'},
      {angle:'角'.repeat(33)},{title:'名'.repeat(81)},{opening:'字'.repeat(301)},
      {visual:'画'.repeat(201)},{reason:'理'.repeat(201)}].map(row=>({items:[blank,{...blank,...row},blank]}))
  ];
  for(const patch of invalid)assert.equal((await create(env,{...original,...patch})).status,400,JSON.stringify(patch).slice(0,60));
  assert.deepEqual(await list(env),[]);
  const limit={...original,text:'文'.repeat(6000),sourceTitle:'名'.repeat(80),audience:'人'.repeat(100),
    items:[blank,{angle:'角'.repeat(32),title:'名'.repeat(80),opening:'字'.repeat(300),visual:'画'.repeat(200),reason:'理'.repeat(200)},blank]};
  assert.equal((await create(env,limit)).status,200);
  assert.equal((await put(env,1,{...original,selected:4})).status,400);
  assert.deepEqual((await get(env)).body.content,limit);
  assert.equal((await get(env)).body.revision,1);
});
