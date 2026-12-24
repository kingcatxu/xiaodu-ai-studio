import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {harness} from './creative-ui-harness.mjs';

const source=readFileSync(new URL('../web/spaces.js',import.meta.url),'utf8');
const admin={id:'root',username:'xiaodu',company:'小都工作室',role:'admin',enabled:true};
const member={id:'first',username:'studio01',company:'南方工作室',role:'user',enabled:true};

function fixture(){
  const h=harness(),{document,window}=h.box,body=document.body,calls=[],redirects=[];
  body.innerHTML='<nav id="workspaceSidebar"><a class="brand"><span class="brand-mark"></span><div class="brand-wordmark"><strong>小都</strong></div></a><div><button id="privateAccount"></button></div></nav>'+
    '<dialog id="accountDialog"><div class="account-row"><strong>xiaodu</strong></div><form id="accountForm"><input name="username" value="xiaodu"></form></dialog>';
  h.box.URLSearchParams=URLSearchParams;
  window.location={replace:path=>redirects.push(path)};
  const respond=(data,status=200)=>({ok:status===200,status,json:async()=>data});
  let reply=()=>respond({users:[admin,member]});
  h.box.fetch=async (path,init)=>{
    calls.push({path,method:init.method||'GET',data:init.body?Object.fromEntries(init.body):null,headers:init.headers});
    return reply();
  };
  h.run(source);
  const find=selector=>body.querySelector(selector);
  const fire=(el,type='click')=>{
    const fn=h.events.get(el.key+':'+type);
    assert.ok(fn,'handler for '+type);
    return fn({stopPropagation(){},preventDefault(){}});
  };
  const open=async()=>{
    window.XiaoduSpaces.sync(admin);
    fire(find('#workspaceSidebar .space-entry'));
    await new Promise(resolve=>setImmediate(resolve));
  };
  return {find,open,body,fire,sync:window.XiaoduSpaces.sync,calls,redirects,
    submit:()=>fire(find('.space-form'),'submit'),
    identityCheck:()=>h.events.get('visibilitychange')(),
    response:(data,status)=>{reply=()=>respond(data,status);}};
}

test('sync is idempotent and an ordinary account has a private brand and no admin controls',()=>{
  const f=fixture();
  f.sync();
  assert.equal(f.find('.space-identity'),null);
  f.sync(member);f.sync({...member});
  assert.equal(f.body.querySelectorAll('.space-identity').length,2);
  assert.equal(f.find('.space-entry'),null);
  assert.equal(f.find('.brand-wordmark strong').textContent,member.company);
  assert.equal(f.find('#accountForm input').defaultValue,member.username);
  assert.equal(f.find('.account-row strong').textContent,member.username);
  f.sync({...member,company:'公司 <img src=x>'});
  assert.equal(f.find('.space-identity img'),null);
  assert.equal(f.find('.space-identity strong').textContent,'公司 <img src=x>');
  assert.equal(f.calls.length,0);
});

test('the administrator alone can request users and change a company, never the administrator account',async()=>{
  const f=fixture();
  f.sync(admin);f.sync({...admin});
  assert.equal(f.calls.length,0);
  assert.equal(f.body.querySelectorAll('.space-entry').length,2);
  await f.open();
  assert.equal(f.calls.length,1);
  assert.equal(f.calls[0].path,'/account/users');
  assert.equal(f.body.querySelectorAll('.space-user').length,2);
  assert.equal(f.body.querySelectorAll('.space-actions').length,1);
  f.fire(f.find('.space-actions button'));
  const input=f.find('.space-form input');
  assert.equal(input.value,member.company);
  input.value='第二家公司';
  f.response({ok:true,user:{...member,company:input.value}});
  await f.submit();
  assert.deepEqual(f.calls[1].data,{action:'rename',company:'第二家公司',id:'first'});
  assert.equal(f.calls[1].headers['X-Xiaodu-Space'],admin.id);
  assert.match(f.find('.space-rows').textContent,/第二家公司/);
});

test('a password mismatch and a duplicate click cannot submit an extra account',async()=>{
  const f=fixture();
  await f.open();
  f.fire(f.find('.space-toolbar button'));
  const fields=f.body.querySelectorAll('.space-form input');
  assert.deepEqual(fields.map(el=>el.name),['company','username','password','confirm']);
  fields.forEach((el,i)=>el.value=['新公司','new01','demo-only-12345','mismatched-123'][i]);
  await f.submit();
  assert.equal(f.calls.length,1);
  assert.match(f.find('.space-error').textContent,/不一致/);
  fields[3].value=fields[2].value;
  f.response({ok:true,user:{...member,id:'second',username:'new01',company:'新公司'}});
  await Promise.all([f.submit(),f.submit()]);
  assert.equal(f.calls.length,2);
  assert.equal(f.calls[1].data.action,'create');
  assert.equal(f.calls[1].method,'POST');
  assert.equal(f.calls[1].data.username,'new01');
  assert.match(f.find('.space-rows').textContent,/新公司/);
  assert.doesNotMatch(f.body.innerHTML,/demo-only-12345/);
  assert.equal(f.find('.space-form'),null);
});

test('admin changes need a confirmation and use the stable account ID',async()=>{
  for(const action of ['disable','enable','reset']){
    const f=fixture();
    f.response({users:[admin,{...member,enabled:action!=='enable'}]});
    await f.open();
    const btn=f.body.querySelectorAll('.space-actions button').find(b=>b.dataset.kind===action);
    f.fire(btn);
    assert.equal(f.calls.length,1);
    for(const el of f.body.querySelectorAll('.space-form input')) el.value='demo-only-12345';
    f.response({detail:'不允许该操作'},400);
    await f.submit();
    assert.equal(f.calls[1].data.id,member.id);
    assert.equal(f.calls[1].data.action,action);
    assert.match(f.find('.space-error').textContent,/不允许/);
  }
});

test('recovering a tab with an expired or changed session never reuses its old workspace',async()=>{
  for(const [reply,status] of [[{},401],[{user:member},200]]){
    const f=fixture();
    f.sync(admin);
    f.response(reply,status);
    await f.identityCheck();
    assert.equal(f.calls[0].path,'/account/me');
    assert.deepEqual(f.redirects,['/']);
    assert.equal(f.body.style.visibility,'hidden');
  }
});
