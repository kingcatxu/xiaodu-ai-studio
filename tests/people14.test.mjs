import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {harness,deferred} from './creative-ui-harness.mjs';

function directory() {
  const h=harness(),body=h.box.document.body,requests=[];
  body.innerHTML='<nav id="workspaceSidebar"><div><button id="privateAccount"></button></div></nav>'+
    '<dialog id="accountDialog"><div class="account-row"><strong></strong></div><form id="accountForm"><input name="username"></form></dialog>';
  const admin={role:'admin',id:'root',username:'admin',company:'甲公司',enabled:true};
  const member={role:'user',id:'second',username:'company02',company:'乙公司',enabled:false};
  h.box.fetch=async(path,init)=>{
    requests.push([path,init.method]);
    return {ok:true,json:async()=>({users:[admin,member]})};
  };
  h.run(readFileSync(new URL('../web/spaces.js',import.meta.url),'utf8'));
  const find=s=>body.querySelector(s),fire=(el,type='click')=>h.events.get(el.key+':'+type)({preventDefault(){},stopPropagation(){}});
  h.box.window.XiaoduSpaces.sync(admin);
  fire(find('#workspaceSidebar .space-entry'));
  return {requests,find,fire,all:s=>body.querySelectorAll(s)};
}

test('account status and text filters intersect and recover locally from zero matches',async()=>{
  const {requests,find,fire,all}=directory();
  await new Promise(resolve=>setImmediate(resolve));
  const filters=all('.space-filters button');
  fire(filters[2]);
  assert.equal(all('.space-user').length,1);
  assert.match(find('.space-user').textContent,/company02/);
  const search=find('.space-search');
  search.value='甲';fire(search,'input');
  assert.equal(all('.space-user').length,0);
  fire(find('.space-empty button'));
  assert.equal(all('.space-user').length,2);
  assert.equal(search.value,'');
  assert.deepEqual(requests,[['/account/users','GET']]);
});

test('an unsaved user form survives close until the administrator explicitly discards it',async()=>{
  const {requests,find,fire,all}=directory();
  await new Promise(resolve=>setImmediate(resolve));
  fire(find('.space-toolbar button'));
  const field=find('.space-form input');
  field.value='新公司';
  fire(find('.space-close'));
  assert.equal(find('.space-form').inert,true);
  fire(find('.space-unsaved button'));
  assert.equal(find('.space-form input').value,'新公司');
  assert.equal(find('.space-form').inert,false);
  fire(find('.space-footer button'));
  fire(all('.space-unsaved button')[1]);
  assert.equal(find('.space-form'),null);
  assert.equal(all('.space-user').length,2);
  assert.equal(requests.length,1);
});

test('the actor editor preserves unsaved values on lock or cancelled navigation',async()=>{
  const h=harness();
  h.run(`state.dialogView='actors';state.actors=[{id:'xiaodu'}];state.actorEditor='xiaodu';state.dialogDirty=true;
    globalThis.edits=[];globalThis.updates=[];
    confirmAction=async()=>false;renderActorsDialog=id=>edits.push(id);api=async path=>updates.push(path);`);
  await h.run('handleAction("edit-actor",{dataset:{id:"owner"}})');
  await assert.rejects(h.run('handleAction("toggle-actor-lock",{dataset:{id:"xiaodu"}})'),/先保存/);
  assert.equal(h.run('edits.length + updates.length'),0);
  assert.equal(h.run('state.dialogDirty'),true);
});

test('a late portrait upload is never selected as another actor’s picture',async()=>{
  const h=harness(),upload=deferred();
  h.box.upload=upload;
  h.run(`state.dialogView='actors';window.CloudExport.inspectMedia=async()=>({});api=()=>upload.promise;
    globalThis.selection=0;globalThis.owner={};globalThis.next={};globalThis.active=owner;
    document.querySelector=q=>q==='#actorForm'?active:{append(){selection++;}};toast=()=>{};`);
  const pending=h.run('uploadPortrait({type:"image/png",size:109})');
  h.run('active=next');
  upload.resolve({id:'new-picture',name:'image.png'});
  await pending;
  assert.equal(h.run('selection'),0);
  assert.equal(h.run('state.dialogDirty'),false);
});
