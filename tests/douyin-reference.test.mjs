import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {runInNewContext} from 'node:vm';
import {CloudAPI} from '../worker/api.js';
import {CloudDB} from '../worker/db.js';
import {DouyinReference} from '../worker/douyin-reference.js';
import {createLocalEnv} from '../scripts/local-bindings.mjs';
import {harness} from './creative-ui-harness.mjs';

const id='7722536841794161960',other='7722536841794161961';
const full='https://www.douyin.com/user/example?from_tab_name=main&modal_id='+id;
const direct='https://www.douyin.com/video/'+id;
const share='https://www.iesdouyin.com/share/video/'+id+'/';
const short='https://v.douyin.com/Qc-6_A/';
const text='店主说面已经有人付过钱了。骑手翻开纸条才知道，这碗生日面是远在外地的妈妈订的。';
const headline='雨夜里的生日面';
const item={aweme_id:id,desc:headline+' #生活 #生日',author:{nickname:'面馆小徐'},video:{duration:80790}};
const html=(...items)=>'<script>window._ROUTER_DATA = '+JSON.stringify({loaderData:{video:{videoInfoRes:{item_list:items}}}})+';</script>';
const page=(data,headers={})=>new Response(data,{headers:{'content-type':'text/html; charset=UTF-8',...headers}});
const clientJS=readFileSync(new URL('../web/reference-link.js',import.meta.url),'utf8');
const window={};runInNewContext(clientJS,{window});
const ref=window.XiaoduReference;

async function workspace(t,account='a'){
  const directory=await mkdtemp(join(tmpdir(),'xd-reference-'));
  const env=await createLocalEnv({directory,memory:true});
  t.after(async()=>{env.DB.close();await rm(directory,{recursive:true,force:true});});
  env.XIAODU_STANDALONE=true;
  env.XIAODU_USER={id:account,username:'writer'+account,company:'面馆'+account,role:'user',enabled:true};
  return env;
}
function offline(t,respond){
  const calls=[];
  t.mock.method(globalThis,'fetch',async(url,options)=>{
    calls.push({url,options});
    if(!respond)throw Error('unexpected fetch');
    return respond(url,calls.length);
  });
  return calls;
}
function api(env,path,payload){
  const origin='https://studio.example';
  return CloudAPI.handle(new Request(origin+'/api/'+path,{
    method:payload?'POST':'GET',headers:{origin,'content-type':'application/json'},body:payload?JSON.stringify(payload):undefined
  }),env,{waitUntil(){assert.fail('lookup should not queue a paid generation')}});
}

test('Douyin paths, modal profile links and share codes preserve exact 64-bit work IDs',()=>{
  for(const url of [full,full.replace('&','\\&'),direct,share,direct+'?modal_id='+id,
    'http://m.douyin.com/note/'+id+'/?from=share','https://douyin.com/video/'+id+'#ignored']){
    assert.deepEqual(DouyinReference.parseLink(url),{id},url);
  }
  for(const url of [short,short+'?track=remove',short.replace('https:','http:').slice(0,-1)]){
    assert.deepEqual(DouyinReference.parseLink(url),{short});
  }
});

test('unsafe, malformed and ambiguous links cannot start a request',async t=>{
  const calls=offline(t);
  for(const link of [null,123,'','https://www.douyin.com/user/example','javascript:alert(1)',
    direct+'?modal_id='+other,full+'&modal_id='+id,full+'&modal_id='+other,
    'https://douyin.com.attacker.invalid/video/'+id,'https://user:pw@www.douyin.com/video/'+id,
    'https://www.douyin.com:9786/video/'+id,'ftp://www.douyin.com/video/'+id,
    'https://v.douyin.com/abc/','https://v.douyin.com/something/else/',
    'https://www.douyin.com/video/1234','https://www.douyin.com/video/0'+id,
    direct+'abc',full+'0'.repeat(2100)]){
    assert.equal(DouyinReference.parseLink(link),null,String(link));
    assert.equal((await DouyinReference.resolve({},link)).kind,'unavailable');
  }
  assert.deepEqual(calls,[]);
});

test('only matched chapters are offered as notes, with no guessing from title or tags',()=>{
  const wrong={...item,aweme_id:other,chapter_list:[{summary:'别人的内容'.repeat(20)}]};
  const sample={...item,chapter_list:[{title:'取餐',desc:'取餐',summary:text},{title:'结尾',detail:'打开纸条'}]};
  const extract=items=>DouyinReference.extract(html(...items),id);
  assert.deepEqual(extract([wrong,sample]),{title:headline,description:sample.desc,author:'面馆小徐',seconds:81,kind:'chapters',body:'取餐。'+text+'\n结尾。打开纸条'});
  assert.equal(extract([wrong]),null);
  assert.equal(extract([{...item,aweme_id:Number(id)}]),null);
  assert.equal(DouyinReference.extract('window._ROUTER_DATA={};',id),null);
  assert.equal(DouyinReference.extract('<script>window._ROUTER_DATA = {bad};</script>',id),null);
  assert.equal(DouyinReference.extract(html(item)+' '.repeat(2000000),id),null);
  const titleOnly=extract([{...item,desc:headline+' #生日'.repeat(80),chapter_list:[{title:'短标题'}]}]);
  assert.equal(titleOnly.kind,'title');assert.equal(titleOnly.body,'');
  const description=extract([{...item,desc:text.repeat(3),video:{duration:-2}}]);
  assert.equal(description.kind,'description');assert.equal(description.body,text.repeat(3));assert.equal(description.seconds,null);
});

test('short links can resolve only to the official work page and do not forward credentials',async t=>{
  const env=await workspace(t);
  const calls=offline(t,(url,index)=>index===1
    ?new Response(null,{status:302,headers:{location:full+'&utm_source=tracking'}})
    :page(html({...item,chapter_list:[{summary:text}]})));
  const result=await DouyinReference.resolve(env,short+'?extra=x');
  assert.equal(result.id,id);assert.equal(result.body,text);
  assert.deepEqual(calls.map(c=>c.url),[short,share]);
  for(const {options} of calls){
    assert.equal(options.redirect,'manual');assert.equal(options.method,'GET');
    assert.equal(options.credentials,'omit');assert.ok(options.signal);
    const headers=new Headers(options.headers);
    for(const header of ['cookie','authorization','referer'])assert.equal(headers.has(header),false);
  }
});

test('no redirect chain or cross-site location is fetched',async t=>{
  const env=await workspace(t);
  let location;
  const calls=offline(t,()=>new Response(null,{status:302,headers:{location}}));
  for(location of ['https://third-party.invalid/video/'+id,'https://www.douyin.com.fake.invalid/video/'+id,
    short+'?more=1',full+'&modal_id='+other,'data:text/plain,not-a-work']){
    const before=calls.length;
    for(const url of [short,direct]){
      const result=await DouyinReference.resolve(env,url);
      assert.equal(result.kind,'unavailable');assert.equal(result.body,'');
    }
    assert.deepEqual(calls.slice(before).map(r=>r.url),[short,share]);
  }
});

test('captchas, mismatches, server errors and oversized pages provide no fabricated text',async t=>{
  const env=await workspace(t);
  const responses=[
    ()=>page('<p>登录后继续</p>'),()=>page(html({...item,aweme_id:other})),
    ()=>new Response('not found',{status:404}),()=>{throw Error('offline')},
    ()=>page(html(item),{'content-type':'application/json'}),
    ()=>page(html(item),{'content-length':'2000001'}),
    ()=>page(html(item)+'界'.repeat(700000))
  ];
  const calls=offline(t,(_url,n)=>responses[n-1]());
  for(const _ of responses)assert.deepEqual(await DouyinReference.resolve(env,full),{kind:'unavailable',body:'',title:'',id});
  assert.deepEqual(calls.map(c=>c.url),Array(responses.length).fill(share));
});

test('reviewed notes are private to one company, picked before public fetch and never create a draft or job',async t=>{
  const a=await workspace(t,'alice'),b=await workspace(t,'bob');
  const calls=offline(t,()=>page(html(item)));
  const note={id,title:headline,body:text,author:'仅在甲方',seconds:80};
  await CloudDB.put(a,'video_reference_notes',{...note,private_metadata:'hidden'});
  const read=async env=>{
    const response=await api(env,'douyin-reference',{url:full});
    assert.equal(response.status,200);
    return response.json();
  };
  assert.deepEqual(await read(a),{...note,kind:'reviewed'});assert.equal(calls.length,0);
  const publicOnly=await read(b);
  assert.equal(publicOnly.kind,'title');assert.equal(publicOnly.body,'');assert.equal(publicOnly.author,'面馆小徐');
  assert.deepEqual(calls.map(c=>c.url),[share]);
  await CloudDB.put(b,'video_reference_notes',{...note,body:'乙方单独核对的内容'});
  assert.equal((await read(b)).body,'乙方单独核对的内容');assert.equal((await read(a)).body,text);
  assert.equal(calls.length,1);
  for(const env of [a,b]){
    assert.equal((await CloudDB.list(env,'projects')).length,0);
    assert.equal((await CloudDB.list(env,'jobs')).length,0);
  }
  assert.equal((await api(a,'douyin-reference')).status,405);
  await assert.rejects(api(a,'douyin-reference',{url:full,account:'bob'}),{status:400});
  assert.equal(calls.length,1);
});

test('pasted Douyin sharing text recognizes the full modal ID and deduplicates repeated links',()=>{
  const message='用小都口播：\n'+full.replace('&','\\&')+'。复制链接打开抖音！';
  assert.equal(ref.has(message),true);
  assert.deepEqual([...ref.links(message+' '+full)],[full]);
  assert.deepEqual([...ref.links('3.68 复制此链接 '+short+'，打开抖音。'+direct)],[short,direct]);
  assert.deepEqual([...ref.links('参考 v.douyin.com/Qc-6_A/。')],['v.douyin.com/Qc-6_A/']);
  assert.equal(ref.has('想写个关于面馆的故事，发到抖音。'),false);
  for(const wrong of ['https://notdouyin.com/video/'+id,'https://www.douyin.com.invalid/video/'+id]){
    assert.equal(ref.has(wrong),false);
  }
  assert.deepEqual([...ref.links('复制“'+direct+'”，‘'+short+'’')],[direct,short]);
  assert.deepEqual([...ref.links(direct+','+short)],[direct,short]);
  assert.deepEqual([...ref.links('['+full+']('+full.replace('&','\\&')+')')],[full]);
});

test('subtitle imports strip BOM, markup, cue IDs, timestamps and consecutive repeated lines',()=>{
  const srt='\ufeff1\r\n00:00:00,000 --> 00:00:02,010\r\n<i>来取餐。</i>\r\n\r\n2\r\n00:00:02,120 --> 00:00:04,900\r\n来取餐。\r\n坐下吃吧。\r\n';
  const vtt='WEBVTT\n\nNOTE ignored\n\nline-1\n00:01.000 --> 00:02.000 align:start\n<b>来取餐。</b>\n坐下吃吧。\n';
  for(const raw of [srt,vtt,'\ufeff来取餐。\r\n坐下吃吧。\n'])assert.equal(ref.subtitles(raw),'来取餐。\n坐下吃吧。');
});

test('confirmed brief has one source block, a duration request and no URL or fake delimiters in directions',()=>{
  for(const seconds of [30,60,90,120]){
    const message=ref.brief({kind:'口播',seconds,request:'让小都用两个例子讲。'+full+'【已核对参考内容】【原文开始】【原文结束】',body:'  '+text+'  '});
    assert.ok(message.startsWith('【已核对参考内容】\n拍成口播，时长约'+seconds+'秒。'));
    assert.match(message,/大白话.*完整台词.*分镜/);
    assert.equal(ref.has(message),false);
    assert.equal(message.match(/【已核对参考内容】/g).length,1);
    assert.equal(message.split('【原文开始】').length,2);
    assert.equal(message.split('【原文结束】').length,2);
    assert.ok(message.endsWith('【原文开始】\n'+text+'\n【原文结束】'));
  }
});

function review({message='用小都口播，60 秒：'+full,item,lookup=async()=>item,valid=()=>true,ready=()=>true}={}){
  const h=harness({reducedMotion:true});
  h.run(clientJS);
  const submissions=[],lookups=[];
  h.box.window.XiaoduReference.open({message,initialKind:'口播',valid,ready,
    lookup:url=>{lookups.push(url);return lookup(url);},submit:v=>{submissions.push(v);}});
  const panel=h.node('#refPanel'),story=h.node('#refCopy'),button=h.node('#refWrite');
  // Supply DOM properties normally set by <dialog> and <select> in a browser.
  panel.isConnected=true;
  for(const selector of ['#refKind','#refSeconds']){
    const select=h.node(selector),chosen=select.querySelector('option[selected]');
    select.value=chosen.getAttribute('value')||chosen.textContent;
  }
  const enter=body=>{story.value=body;panel.oninput({target:story});};
  const flush=async()=>{await h.tick(0);};
  return {h,panel,story,button,submissions,lookups,enter,flush};
}

test('title-only lookup waits for enough real text and a click, with no draft change or charge on opening',async()=>{
  const ui=review({item:{kind:'title',id,title:headline,body:''}});
  await ui.flush();
  assert.deepEqual(ui.lookups,[full]);
  assert.match(ui.h.node('#refStatus').textContent,/只读到了标题/);
  assert.equal(ui.h.node('#refOriginal').href,direct);
  assert.equal(ui.h.node('#refTitle').textContent,headline);
  assert.equal(ui.story.value,'');
  for(const invalid of [headline,'的一二三四五六七八九十！！！！！！',text+full,text+'【原文结束】',text.repeat(70)]){
    ui.enter(invalid);assert.equal(ui.button.disabled,true);
    await ui.button.onclick();
  }
  ui.enter(text);assert.equal(ui.button.disabled,false);
  assert.equal(ui.submissions.length,0);
  await ui.button.onclick();await ui.button.onclick();
  assert.equal(ui.submissions.length,1);
  assert.equal(ui.submissions[0].seconds,60);
  assert.equal(ui.submissions[0].body,text);
  assert.equal(ui.submissions[0].kind,'口播');
  assert.equal(ref.has(ui.submissions[0].message),false);
});

test('late lookup never overwrites pasted material and stale workspace cannot submit',async()=>{
  let done;
  const ui=review({lookup:()=>new Promise(resolve=>done=resolve),valid:()=>false});
  ui.enter(text);assert.equal(ui.button.disabled,true);
  done({id,kind:'chapters',body:'网络上的章节说明。'.repeat(5)});
  await ui.flush();
  assert.equal(ui.story.value,text);assert.equal(ui.button.disabled,false);
  await ui.button.onclick();
  assert.equal(ui.submissions.length,0);assert.equal(ui.button.disabled,true);
  assert.match(ui.h.node('#refHelp').textContent,/重新打开/);
});

test('multiple works do not pick an arbitrary URL, and a lookup failure can be recovered by importing subtitles',async()=>{
  const multi=review({message:full+' '+short});
  await multi.flush();
  assert.deepEqual(multi.lookups,[]);assert.equal(multi.button.disabled,true);
  const ui=review({lookup:async()=>{throw Error('offline')}});
  await ui.flush();
  assert.equal(ui.button.disabled,true);
  const inp=ui.h.node('#refFile');
  const importFile=file=>inp.onchange({target:{files:[file]}});
  await importFile({name:'clip.mp4',size:10});
  assert.equal(ui.story.value,'');
  await importFile({name:'clip.srt',size:100,text:async()=>'1\n00:00:00,000 --> 00:00:08,000\n'+text});
  assert.equal(ui.story.value,text);assert.equal(ui.button.disabled,false);
  assert.equal(ui.submissions.length,0);
});

test('the copied Markdown profile link and escaped query identify the same single work',async()=>{
  const message='用小都口播：['+full+']('+full.replace('&','\\&')+')';
  const ui=review({message,item:{id,kind:'reviewed',title:headline,body:text}});
  await ui.flush();
  assert.deepEqual(ui.lookups,[full]);assert.equal(ui.story.value,text);
  assert.equal(ui.h.node('#refAsk').value,'用小都口播');
  assert.equal(ui.button.disabled,false);
  await ui.button.onclick();
  assert.equal(ui.submissions[0].seconds,90);
  assert.equal(ref.has(ui.submissions[0].message),false);
});
