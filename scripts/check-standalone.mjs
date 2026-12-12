// Run in a disposable container with the built Worker, on its own loopback network.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {makeAccount} from './account.mjs';
import {createLocalEnv} from './local-bindings.mjs';

const origin='https://example.invalid', dir=await mkdtemp(join(tmpdir(),'xd-check-'));
const initial=randomBytes(24).toString('hex'),changed=randomBytes(24).toString('hex');
await writeFile(join(dir,'account.json'),JSON.stringify(await makeAccount(initial)),{mode:0o600});
let child,session='';
async function start(){
  child=spawn(process.execPath,['scripts/serve.mjs'],{env:{...process.env,XIAODU_ORIGIN:origin,XIAODU_DATA_DIR:dir},stdio:['ignore','pipe','inherit']});
  const [result]=await Promise.race([once(child.stdout,'data'),once(child,'exit')]);
  assert.match(String(result),/ready/);
}
async function stop(){
  if(child?.exitCode===null){const end=once(child,'exit');child.kill('SIGTERM');await end;}
}
const call=(path,options={})=>fetch('http://127.0.0.1:3000'+path,{redirect:'manual',...options,headers:{origin,cookie:session,...options.headers}});
const form=(path,fields)=>call(path,{method:'POST',body:new URLSearchParams(fields)});
const modal=(path,fields)=>call(path,{method:'POST',headers:{Accept:'application/json'},body:new URLSearchParams(fields)});
async function login(password){
  const res=await form('/account/login',{username:'xiaodu',password});
  assert.equal(res.status,303);
  const cookie=res.headers.get('set-cookie');
  assert.match(cookie,/Secure; HttpOnly; SameSite=Lax/);
  session=cookie.split(';')[0];
}
try{
  await start();
  assert.equal((await call('/')).status,303);
  for(const path of ['/api/bootstrap','/app.js','/media/seed/actors/xiaodu-comic-v5.webp','/media/seed/actors/xiaodu-cinema-v6.png','/media/seed/actors/guests/taxGu.png'])assert.equal((await call(path)).status,401);
  assert.equal((await form('/account/login',{username:'xiaodu',password:'wrong'})).status,401);
  await login(initial);
  assert.equal((await call('/account')).headers.get('location'),'/');
  const failed=await modal('/account/password',{username:'xiaodu',password:'wrong',next:changed,confirm:changed});
  assert.equal(failed.status,401);
  assert.equal(failed.headers.get('X-Xiaodu-Login'),null);
  assert.match((await failed.json()).detail,/当前密码/);
  assert.equal((await modal('/account/password',{username:'xiaodu',password:initial,next:changed,confirm:'mismatch'})).status,400);
  assert.equal((await call('/api/projects',{method:'POST',headers:{origin:'https://wrong.invalid'}})).status,403);
  const index=await (await call('/')).text();
  assert.match(index,/id="accountDialog"/);
  assert.match(index,/data-view="settings"/);
  assert.doesNotMatch(index,/class="statusbar"/);
  const state=await (await call('/api/bootstrap')).json();
  assert.equal(state.privateAccount,true);assert.equal(state.actors.length,25);
  assert.deepEqual([state.topics.length,state.projects.length,state.jobs.length],[0,0,0]);
  const project=await (await call('/api/projects',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:'独立部署验证',format:'口播'})})).json();
  assert.ok(project.id);
  const updated=await modal('/account/password',{username:'xiaodu',password:initial,next:changed,confirm:changed});
  assert.equal(updated.status,200);assert.equal((await updated.json()).ok,true);
  assert.match(updated.headers.get('set-cookie'),/Max-Age=0/);
  assert.equal((await call('/api/bootstrap')).status,401);
  await stop();
  const env=await createLocalEnv({directory:dir});
  const job={id:'job_awaiting_export',project_id:project.id,status:'completed',result:{awaiting_browser_render:true}};
  const now=new Date().toISOString();
  await env.DB.prepare('INSERT INTO records(collection,id,payload,created_at,updated_at) VALUES(?,?,?,?,?)').bind('jobs',job.id,JSON.stringify(job),now,now).run();
  env.DB.close();
  await start();
  await login(changed);
  const latest=await (await call('/api/bootstrap')).json();
  assert.equal(latest.project.id,project.id);assert.equal(latest.jobs[0].result.awaiting_browser_render,true);
  const remove=confirm=>call('/api/projects/'+project.id,{method:'DELETE',headers:{'content-type':'application/json'},body:JSON.stringify({expected_revision:project.revision,stop_pending_exports:confirm})});
  assert.equal((await remove(false)).status,409);
  const deleted=await (await remove(true)).json();
  assert.equal(deleted.ok,true);assert.equal(deleted.next_project_id,null);
  assert.equal((await (await call('/api/bootstrap')).json()).project,null);
  const logout=await modal('/account/logout',{});
  assert.equal(logout.status,200);assert.equal((await logout.json()).ok,true);
  assert.equal((await call('/api/health')).status,401);
  console.log('Standalone HTTP checks passed: login, fresh workspace, password rotation, restart, pending export, last deletion and logout.');
}finally{
  await stop();await rm(dir,{force:true,recursive:true});
}
