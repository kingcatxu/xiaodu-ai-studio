import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {harness} from './creative-ui-harness.mjs';

const source=readFileSync(new URL('../web/spaces.js',import.meta.url),'utf8');
const wait=()=>new Promise(resolve=>setImmediate(resolve));
async function directory(){
  const h=harness(),{document,window}=h.box,body=document.body,requests=[];
  body.innerHTML='<nav id="workspaceSidebar"><div><button id="privateAccount"></button></div></nav>'+
    '<dialog id="accountDialog"><div class="account-row"><strong></strong></div><form id="accountForm"><input name="username"></form><p id="accountError"></p></dialog>';
  const admin={id:'root',username:'xiaodu',company:'小都',enabled:true,role:'admin'};
  const users=[admin,...Array.from({length:20},(_,i)=>({
    role:'user',id:String(i+1),username:'corp'+(i+1),company:'杭州 分部'+(i+1),enabled:i%3!==0
  }))];
  let offline=false;
  h.box.URLSearchParams=URLSearchParams;
  h.box.fetch=async (path,options)=>{
    const data=options.body&&Object.fromEntries(options.body);
    requests.push({path,data,method:options.method});
    if(offline)throw Error('no response');
    if(data?.action==='rename')users.find(u=>u.id===data.id).company=data.company;
    return {ok:true,json:async()=>data?{ok:true,user:users.find(u=>u.id===data.id)}:{users}};
  };
  h.run(source);
  const find=s=>body.querySelector(s),all=s=>body.querySelectorAll(s);
  const fire=(el,type='click',ev={})=>h.events.get(el.key+':'+type)({preventDefault(){},stopPropagation(){},...ev});
  const search=value=>{const field=find('.space-search');field.value=value;fire(field,'input');};
  window.XiaoduSpaces.sync(admin);
  fire(find('.space-entry'));
  await wait();
  return {find,all,fire,requests,search,disconnect:()=>{offline=true;},connect:()=>{offline=false;}};
}

test('company directory pages, jumps and counts matching users locally with case and width normalized',async()=>{
  const {find,all,fire,requests,search}=await directory();
  assert.equal(all('.space-user').length,8);
  const [prev,next]=all('.space-pager button');
  assert.equal(prev.disabled,true);
  fire(next);
  assert.equal(find('.space-page').value,'1');
  assert.match(find('.space-user').textContent,/corp8/);
  const choose=find('.space-page');choose.value='2';fire(choose,'change');
  assert.equal(all('.space-user').length,5);
  assert.equal(next.disabled,true);
  fire(prev);
  assert.equal(all('.space-user').length,8);
  search('杭州  ＣＯＲＰ１');
  assert.equal(choose.value,'0');
  assert.deepEqual(all('.space-filters button').map(b=>b.textContent),['全部 11','已启用 6','已停用 5']);
  fire(all('.space-filters button')[2]);
  assert.equal(all('.space-user').length,5);
  assert.equal(find('.space-pager').hidden,true);
  fire(find('.space-tools button'));
  assert.equal(find('.space-search').value,'');
  assert.equal(requests.length,1);
});

test('closing a nested company editor returns to the same list, search, page and scroll position',async()=>{
  const {find,all,fire,requests,search}=await directory();
  search('corp');
  fire(all('.space-pager button')[1]);
  const rows=find('.space-rows'),input=find('.space-search');
  rows.scrollTop=148;
  fire(find('.space-actions button'));
  assert.equal(all('.space-manager').length,2);
  fire(find('.space-editor .space-close'));
  assert.equal(all('.space-manager').length,1);
  assert.equal(find('.space-rows'),rows);
  assert.equal(rows.scrollTop,148);
  assert.equal(find('.space-search'),input);
  assert.equal(input.value,'corp');
  assert.equal(find('.space-page').value,'1');
  assert.equal(requests.length,1);
});

test('renaming a user on page two keeps query, position and stable id on save and refresh',async()=>{
  const {find,all,fire,requests,search}=await directory();
  search('ＣＯＲＰ');
  fire(all('.space-pager button')[1]);
  fire(find('.space-actions button'));
  find('.space-form input').value='新公司名称';
  await fire(find('.space-form'),'submit');
  assert.equal(requests[1].data.id,'9');
  assert.equal(find('.space-search').value,'ＣＯＲＰ');
  assert.equal(find('.space-page').value,'1');
  assert.match(find('.space-updated').textContent,/新公司名称corp9/);
  await fire(all('.space-tools button')[1]);
  assert.equal(find('.space-page').value,'1');
  assert.match(find('.space-user').textContent,/新公司名称corp9/);
  assert.deepEqual(requests.map(r=>r.method),['GET','POST','GET']);
});

test('the administrator cannot accidentally repeat an unacknowledged write or lose the form',async()=>{
  const {find,all,fire,requests,disconnect,connect}=await directory();
  fire(find('.space-actions button'));
  find('.space-form input').value='未获回执';
  disconnect();
  await fire(find('.space-form'),'submit');
  assert.equal(find('.space-form').inert,true);
  assert.match(find('.space-error').textContent,/没有收到/);
  await fire(find('.space-form'),'submit');
  assert.equal(requests.length,2);
  fire(find('.space-unsaved button'));
  assert.equal(find('.space-form').inert,false);
  assert.equal(find('.space-form input').value,'未获回执');
  await fire(find('.space-form'),'submit');
  connect();
  await fire(all('.space-unsaved button')[1]);
  assert.equal(find('.space-form'),null);
  assert.equal(requests.at(-1).method,'GET');
});

test('oversized password paste never truncates silently or displays the pasted value',async()=>{
  const {find,fire,all,requests}=await directory();
  fire(find('.space-toolbar button'));
  const field=all('.space-form input')[2];
  field.value='original';field.selectionStart=0;field.selectionEnd=8;
  let prevented=0;
  const paste=text=>fire(find('.space-form'),'paste',{target:field,clipboardData:{getData:()=>text},preventDefault(){prevented++;}});
  paste('private'.repeat(19));
  assert.equal(prevented,1);
  assert.equal(field.value,'original');
  assert.match(find('.space-error').textContent,/128/);
  assert.doesNotMatch(find('.space-error').textContent,/private/);
  paste('short');
  assert.equal(prevented,1);
  assert.equal(requests.length,1);
});

test('repeated Escape presses never bypass the unsaved account guard',async()=>{
  const {find,fire,requests}=await directory();
  let prevented=0;
  const escape=repeat=>fire(find('.space-manager'),'keydown',{
    key:'Escape',repeat,preventDefault(){prevented++;}
  });
  for(let i=0;i<3;i++){
    fire(find('.space-toolbar button'));
    escape(false);
    assert.ok(find('.space-search'));
  }
  fire(find('.space-toolbar button'));
  find('.space-form input').value='保留本次填写';
  escape(false);
  escape(true);
  assert.equal(prevented,5);
  assert.ok(find('.space-unsaved'));
  assert.equal(find('.space-form input').value,'保留本次填写');
  assert.equal(requests.length,1);
});
