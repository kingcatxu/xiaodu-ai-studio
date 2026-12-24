import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {createAccess,makeAccount} from '../scripts/account.mjs';

const origin='https://studio.invalid';
const secret=()=>randomBytes(18).toString('base64url');
const adminPassword=secret();
const root=await makeAccount(adminPassword);
const create=(username,password,company='独立工作室')=>({action:'create',username,password,confirm:password,company});
const publicFields=['company','enabled','id','role','username'];
async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'xd-users-'));
  const original=JSON.stringify(root);
  const file=join(dir,'account.json'),registry=join(dir,'users.json');
  await writeFile(file,original,{mode:0o600});
  let gate=await createAccess(dir,origin);
  const server=createServer(async(req,res)=>{
    try{
      const user=await gate(req,res,new URL(req.url,origin).pathname);
      if(user)res.writeHead(200,{'content-type':'application/json'}).end(JSON.stringify(user));
    }catch(error){res.writeHead(500).end(error.name);}
  });
  t.after(async()=>{
    const closed=once(server,'close');
    server.close();
    server.closeAllConnections();
    await closed;
    await rm(dir,{recursive:true,force:true});
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const call=(path,cookie='',fields,headers={})=>fetch('http://127.0.0.1:'+server.address().port+path,{
    redirect:'manual',headers:{accept:'application/json',cookie,origin,...headers},
    ...(fields?{method:'POST',body:new URLSearchParams(fields)}:{})
  });
  async function login(username='xiaodu',password=adminPassword){
    const res=await call('/account/login','',{username,password});
    assert.equal(res.status,303);
    const header=res.headers.get('set-cookie');
    assert.match(header,/^__Host-xiaodu=[a-f0-9]{64}; Path=\/; Secure; HttpOnly; SameSite=Lax;/);
    return header.split(';')[0];
  }
  const manage=(cookie,body,headers)=>call('/account/users',cookie,body,headers);
  const restart=async()=>{gate=await createAccess(dir,origin);};
  return {call,login,manage,dir,registry,file,original,restart,list:()=>gate.list()};
}

test('legacy owner keeps the original file, creates independent users and can rename their company',async t=>{
  const {call,login,manage,list,file,original,registry,restart}=await fixture(t);
  const page=await (await call('/account/login')).text();
  assert.match(page,/短视频创作空间/);
  assert.doesNotMatch(page,/xiaodu|子都|小都/);
  assert.equal((await call('/account/me')).status,401);
  assert.equal((await manage('')).status,401);
  const admin=await login();
  const owner={id:'root',username:'xiaodu',company:'深圳市子都信息咨询有限公司',enabled:true,role:'admin'};
  assert.deepEqual(list(),[owner]);
  assert.deepEqual(await (await call('/account/me',admin)).json(),{user:owner});
  const password=secret(),other=secret();
  const responses=await Promise.all([manage(admin,create('Alice',password)),manage(admin,create('bob',other))]);
  const [a,b]=await Promise.all(responses.map(async res=>{
    assert.equal(res.status,200);
    const {ok,user}=await res.json();
    assert.equal(ok,true);
    assert.match(user.id,/^[a-f0-9]{32}$/);
    assert.deepEqual(Object.keys(user).sort(),publicFields);
    assert.equal(user.role,'user');
    return user;
  }));
  assert.notEqual(a.id,b.id);
  assert.equal(a.username,'alice');
  assert.equal(a.company,b.company);
  assert.equal((await manage(admin,create('ALICE',secret()))).status,409);
  const alice=await login('alice',password);
  assert.deepEqual(await (await call('/api/bootstrap',alice)).json(),a);
  assert.deepEqual(await (await call('/account/me',alice)).json(),{user:a});
  assert.equal((await manage(alice)).status,403);
  assert.equal((await manage(alice,create('eve',secret()))).status,403);
  const next={...a,company:'今天拍什么 · 工作室'};
  const response=await manage(admin,{action:'rename',id:a.id,company:next.company});
  assert.deepEqual(await response.json(),{ok:true,user:next});
  assert.deepEqual(await (await call('/media/test',alice)).json(),next);
  assert.equal(await readFile(file,'utf8'),original);
  const data=await readFile(registry,'utf8');
  assert.ok(![password,other,root.hash,root.salt].some(v=>data.includes(v)));
  await restart();
  assert.equal((await call('/api/bootstrap',alice)).status,401);
  const admin2=await login();
  const directory=await (await manage(admin2)).json();
  assert.deepEqual(directory.users,list());
  assert.equal(directory.users.length,3);
  assert.deepEqual(directory.users.find(u=>u.id===a.id),next);
  assert.deepEqual(await (await call('/api/bootstrap',await login('BOB',other))).json(),b);
  const copy=list();copy[0].role='user';
  assert.deepEqual(list()[0],owner);
});

test('disable, reset, logout and self-service password rotation revoke only the intended sessions',async t=>{
  const {call,login,manage,restart}=await fixture(t);
  const admin=await login(),old=secret(),fresh=secret(),changed=secret();
  const {user:{id}}=await (await manage(admin,create('alice',old))).json();
  const one=await login('alice',old),two=await login('alice',old);
  assert.equal((await manage(admin,{action:'disable',id})).status,200);
  for(const token of [one,two])assert.equal((await call('/api/bootstrap',token)).status,401);
  assert.equal((await call('/account/login','',{username:'alice',password:old})).status,401);
  const reset=await manage(admin,{action:'reset',id,password:fresh,confirm:fresh});
  assert.equal((await reset.json()).user.enabled,false);
  assert.equal((await manage(admin,{action:'enable',id})).status,200);
  assert.equal((await call('/account/login','',{username:'alice',password:old})).status,401);
  const three=await login('alice',fresh);
  assert.equal((await manage(admin,{action:'reset',id,password:changed,confirm:changed})).status,200);
  assert.equal((await call('/account/me',three)).status,401);
  const four=await login('alice',changed),five=await login('alice',changed);
  const fail=await call('/account/password',four,{username:'xiaodu',password:changed,next:fresh,confirm:fresh});
  assert.equal(fail.status,401);
  assert.equal(fail.headers.get('X-Xiaodu-Login'),null);
  const done=await call('/account/password',four,{password:changed,next:fresh,confirm:fresh});
  assert.equal(done.status,200);
  assert.match(done.headers.get('set-cookie'),/Max-Age=0/);
  for(const token of [four,five])assert.equal((await call('/api/bootstrap',token)).status,401);
  const six=await login('alice',fresh);
  const next=secret();
  const doneAdmin=await call('/account/password',admin,{username:'xiaodu',password:adminPassword,next,confirm:next});
  assert.equal(doneAdmin.status,200);
  assert.equal((await manage(admin)).status,401);
  assert.equal((await call('/api/bootstrap',six)).status,200);
  assert.equal((await call('/account/logout',six,{})).status,200);
  assert.equal((await call('/api/bootstrap',six)).status,401);
  await restart();
  assert.equal((await manage(await login('xiaodu',next))).status,200);
  assert.equal((await call('/api/bootstrap',await login('alice',fresh))).status,200);
});

test('creation validates the request and rejects duplicate users without touching any other company',async t=>{
  const {call,login,manage,list}=await fixture(t);
  const admin=await login(),input=create('desk_83',secret());
  assert.equal((await manage(admin,input,{origin:'https://wrong.invalid'})).status,403);
  assert.equal((await manage(admin,input,{'sec-fetch-site':'cross-site'})).status,403);
  assert.equal((await manage(admin,input,{'x-xiaodu-space':'not-the-active-user'})).status,401);
  assert.equal((await manage(admin,input,{'content-type':'text/plain'})).status,415);
  assert.equal((await manage(admin,{...input,company:'a'.repeat(8193)})).status,413);
  for(const fields of [{role:'admin'},{id:'root'},{company:''},{company:'<demo>'},{company:'一'.repeat(81)},
    {confirm:secret()},{password:'abc',confirm:'abc'},{username:'root'},{username:'admin'},{username:'xiaodu'},
    {username:'has spaces'},{username:'aa'},{username:'a'.repeat(33)},{action:'remove'}])
    assert.equal((await manage(admin,{...input,...fields})).status,400);
  for(const action of ['enable','disable','reset','rename'])
    assert.equal((await manage(admin,{action,id:'root'})).status,403);
  assert.equal(list().length,1);
  const writes=await Promise.all([manage(admin,input),manage(admin,input)]);
  assert.deepEqual(writes.map(r=>r.status).sort(),[200,409]);
  assert.equal(list().length,2);
  const unauth=await call('/api/bootstrap');
  assert.equal(unauth.headers.get('X-Xiaodu-Login'),'required');
});

test('invalid user registry cannot grant access or silently replace a workspace',async t=>{
  const {registry,restart}=await fixture(t);
  await writeFile(registry,JSON.stringify({version:1,users:[{...root,id:'root',username:'other',company:'工作室',enabled:true}]}));
  await assert.rejects(restart,/Invalid user registry/);
});
