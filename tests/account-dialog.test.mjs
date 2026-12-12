import test from 'node:test';
import assert from 'node:assert/strict';
import {harness} from './creative-ui-harness.mjs';

function setup(){
  const h=harness(),calls=[],redirects=[];
  h.node('#accountForm').reset=()=>{for(const field of ['#currentPassword','#newPassword','#repeatPassword'])h.node(field).value='';};
  Object.assign(h.box,{
    URLSearchParams,fields:new URLSearchParams({password:'current-fixture',next:'updated-fixture',confirm:'updated-fixture'}),
    location:{replace:url=>redirects.push(url)},
    fetch:async(url,options)=>{calls.push({url,options});return Response.json({ok:true});}
  });
  h.run('state.privateAccount=true;openAccount()');
  return {...h,calls,redirects};
}

test('account actions remain in the modal and are hidden outside private mode',()=>{
  const h=setup();
  assert.equal(h.node('#accountDialog').open,true);
  assert.equal(h.run('state.view'),'create');
  h.run('state.connected=true;renderHeader();renderStatus()');
  assert.equal(h.node('#privateAccount').hidden,false);
  assert.equal(h.node('#connectionError').hidden,true);
  h.run('state.connected=false;renderStatus()');
  assert.equal(h.node('#connectionError').hidden,false);
  h.run("$('#accountDialog').close();state.privateAccount=false;renderHeader();openAccount()");
  assert.equal(h.node('#privateAccount').hidden,true);
  assert.equal(h.node('#accountDialog').open,false);
});

test('invalid passwords stay editable without redirecting the workspace',async()=>{
  const h=setup();
  h.box.fields.set('confirm','different');
  await h.run("updateAccount('password',fields)");
  assert.match(h.node('#accountError').textContent,/不一致/);
  assert.equal(h.calls.length,0);
  h.box.fields.set('confirm',h.box.fields.get('next'));
  h.box.fetch=async()=>Response.json({detail:'当前密码错误'},{status:401});
  await h.run("updateAccount('password',fields)");
  assert.equal(h.node('#accountError').textContent,'当前密码错误');
  assert.equal(h.node('#accountDialog').open,true);
  assert.equal(h.node('#accountDialog').dataset.busy,'false');
  assert.deepEqual(h.redirects,[]);
});

test('changing password submits once, clears the password and returns to login',async()=>{
  const h=setup();
  h.node('#currentPassword').value='current-fixture';
  await h.run("Promise.all([updateAccount('password',fields),updateAccount('password',fields)])");
  assert.equal(h.calls.length,1);
  assert.equal(h.calls[0].url,'/account/password');
  assert.equal(h.calls[0].options.headers.Accept,'application/json');
  assert.equal(h.calls[0].options.body.get('next'),'updated-fixture');
  assert.equal(h.node('#currentPassword').value,'');
  assert.equal(h.node('#accountDialog').open,false);
  assert.deepEqual(h.redirects,['/account/login']);
});

test('logout is cancellable and sends no password fields',async()=>{
  const h=setup();
  await h.run("confirmAction=async()=>false;updateAccount('logout')");
  assert.equal(h.calls.length,0);
  assert.equal(h.node('#accountDialog').open,true);
  await h.run("confirmAction=async()=>true;updateAccount('logout')");
  assert.equal(h.calls[0].url,'/account/logout');
  assert.equal(h.calls[0].options.body.toString(),'');
  assert.deepEqual(h.redirects,['/account/login']);
});
