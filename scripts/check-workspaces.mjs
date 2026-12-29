// Exercise the packaged application through its real HTTP and session boundary.
// All records, uploaded pixels, model placeholders and accounts are temporary.
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {randomBytes} from 'node:crypto';
import {mkdtemp,writeFile,readFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import assert from 'node:assert/strict';
import {makeAccount} from './account.mjs';

const origin='https://spaces-check.invalid';
const host='http://127.0.0.1:3000';
const directory=await mkdtemp(join(tmpdir(),'xd-spaces-'));
const secret=()=>randomBytes(20).toString('hex');
const owner={username:'xiaodu',password:secret(),id:'root'};
const alice={username:'test_alice',company:'甲方花店',password:secret(),actor:'阿梅',model:'local-a',script:'新买的花为什么才两天就蔫了？'};
const bob={username:'test_bob',company:'乙方甜品屋',password:secret(),actor:'小松',model:'local-b',script:'在家烤面包，外皮发硬怎么办？'};
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aDVkAAAAASUVORK5CYII=','base64');
let child;
async function start(){
  child=spawn(process.execPath,[join(import.meta.dirname,'serve.mjs')],{
    env:{...process.env,XIAODU_ORIGIN:origin,XIAODU_DATA_DIR:directory},
    stdio:['ignore','pipe','inherit']
  });
  const [startup]=await Promise.race([once(child.stdout,'data'),once(child,'exit')]);
  assert.match(String(startup),/Xiaodu standalone ready/);
}
async function stop(){
  if(child?.exitCode===null&&child.signalCode===null){
    const end=once(child,'exit');
    child.kill('SIGTERM');await end;
  }
}
const request=(user,path,options={})=>fetch(host+path,{
  redirect:'manual',signal:AbortSignal.timeout(20000),...options,
  headers:{origin,cookie:user?.cookie||'',...options.headers}
});
async function expectStatus(response,expected){
  const res=await response;
  assert.equal(res.status,expected,new URL(res.url).pathname+' returned '+res.status);
  await res.body?.cancel();
}
async function read(response){
  const res=await response;
  if(!res.ok){
    const data=await res.json().catch(()=>({}));
    throw Error(new URL(res.url).pathname+' returned '+res.status+' '+(data.detail||''));
  }
  return res.json();
}
const json=(user,path,body,method='POST',headers={})=>request(user,path,{
  method,body:JSON.stringify(body),headers:{'content-type':'application/json',...headers}
});
const form=(user,path,fields)=>request(user,path,{method:'POST',body:new URLSearchParams(fields)});
async function login(user){
  const res=await form(null,'/account/login',{username:user.username,password:user.password});
  assert.equal(res.status,303);
  user.cookie=res.headers.get('set-cookie').split(';')[0];
  assert.ok(user.cookie.startsWith('__Host-xiaodu='));
}
async function create(user){
  const {username,password,company}=user;
  const result=await read(form(owner,'/account/users',{action:'create',username,password,company,confirm:password}));
  assert.equal(result.user.role,'user');
  assert.match(result.user.id,/^[0-9a-f]{32}$/);
  user.id=result.user.id;
  await login(user);
}
async function bootstrap(user){
  const state=await read(request(user,'/api/bootstrap'));
  assert.equal(state.current_user.id,user.id);
  assert.equal(state.current_user.username,user.username);
  assert.equal(state.current_user.role,user===owner?'admin':'user');
  if(user!==owner)assert.equal(state.current_user.company,user.company);
  assert.ok(!('hash' in state.current_user)&&!('salt' in state.current_user));
  return state;
}
const recipes=user=>read(request(user,'/api/recipes'));
const recipePath=user=>'/api/recipes/'+user.recipe.id;
async function saveRecipe(user){
  assert.deepEqual(await recipes(user),{items:[]});
  // Deliberately use the same name in both companies. Only the cast and
  // the brief differ. Never let a client supply a storage owner or id.
  const fields={name:'门店日常',brief:user.script,shape:'portrait',tone:'warm',kind:'口播',cast:[user.actorId]};
  const response=await json(user,'/api/recipes',fields);
  assert.equal(response.status,201);
  const created=await read(response);
  const {id,created_at,updated_at}=created;
  assert.match(id,/^recipe_[a-f0-9]{16}$/);
  assert.ok(created_at&&updated_at);
  assert.deepEqual(created,{...fields,id,created_at,updated_at,revision:1});
  const path='/api/recipes/'+id;
  const edit={...fields,kind:'短剧',shape:'landscape',cast:[user.actorId,'owner'],revision:1};
  // Two tabs save the same version at once. Exactly one may win.
  const saves=await Promise.all(['生活短剧','门店故事'].map(name=>json(user,path,{...edit,name},'PATCH')));
  assert.deepEqual(saves.map(r=>r.status).sort(),[200,409]);
  const winner=saves.findIndex(r=>r.ok);
  const saved=await read(saves[winner]);
  await saves[1-winner].body?.cancel();
  assert.deepEqual(saved,{...edit,id,created_at,updated_at:saved.updated_at,revision:2,name:['生活短剧','门店故事'][winner]});
  user.recipe=saved;
  await expectStatus(json(user,path,edit,'PATCH'),409);
  await expectStatus(json(user,path,{revision:1},'DELETE'),409);
  await expectStatus(json(user,path,fields,'PATCH'),409);
  await expectStatus(json(user,'/api/recipes',{...fields,id}),400);
  await expectStatus(json(user,'/api/recipes',{...fields,settings:{model:user.model}}),400);
  for(const cast of [['missing_actor'],[user.actorId,'owner']]){
    await expectStatus(json(user,'/api/recipes',{...fields,cast}),400);
  }
  assert.deepEqual(await recipes(user),{items:[saved]});
}
async function verifyRecipes(user,other){
  assert.deepEqual(await recipes(user),{items:[user.recipe]});
  const fields={name:'跨账号覆盖',brief:'测试',tone:'warm',kind:'短剧',shape:'square',cast:[user.actorId,'owner']};
  const path=recipePath(user),foreign=recipePath(other);
  await expectStatus(json(user,foreign,{...fields,revision:other.recipe.revision},'PATCH'),404);
  await expectStatus(json(user,foreign,{revision:other.recipe.revision},'DELETE'),404);
  await expectStatus(json(user,'/api/recipes',{...fields,id:other.recipe.id}),400);
  await expectStatus(json(user,'/api/recipes',{...fields,company_id:other.id}),400);
  for(const cast of [[other.actorId,'owner'],[user.actorId,user.actorId],[user.actorId]]){
    await expectStatus(json(user,'/api/recipes',{...fields,cast}),400);
    await expectStatus(json(user,path,{...fields,cast,revision:user.recipe.revision},'PATCH'),400);
  }
  await expectStatus(json(user,path,{revision:user.recipe.revision},'DELETE',{'x-xiaodu-space':other.id}),401);
  assert.deepEqual(await recipes(user),{items:[user.recipe]});
  assert.deepEqual(await recipes(other),{items:[other.recipe]});
}
const shelf='/api/shelf-views';
const views=user=>read(request(user,shelf));
const viewPath=user=>shelf+'/'+user.view.id;
const viewFields=user=>({name:'等我复盘',query:user.actor,mode:'口播',stage:'待填复盘',sort:'updated',pinned:false});
async function saveView(user){
  assert.deepEqual(await views(user),{views:[]});
  const fields=viewFields(user);
  const {view}=await read(json(user,shelf,fields));
  assert.match(view.id,/^view_[a-f0-9]{16}$/);
  assert.deepEqual(view,{...fields,id:view.id,version:1,updated_at:view.updated_at});
  const path=shelf+'/'+view.id;
  const edit={...fields,pinned:true,version:1};
  const saves=await Promise.all([json(user,path,edit,'PUT'),json(user,path,edit,'PUT')]);
  assert.deepEqual(saves.map(r=>r.status).sort(),[200,409]);
  user.view=(await read(saves.find(r=>r.ok))).view;
  await saves.find(r=>!r.ok).body?.cancel();
  assert.deepEqual(user.view,{...edit,id:view.id,version:2,updated_at:user.view.updated_at});
  await expectStatus(json(user,path,{version:1},'DELETE'),409);
}
async function verifyViews(user,other){
  assert.deepEqual(await views(user),{views:[user.view]});
  const version=other.view.version;
  await expectStatus(json(user,viewPath(other),{...viewFields(user),version},'PUT'),404);
  await expectStatus(json(user,viewPath(other),{version},'DELETE'),404);
  await expectStatus(json(user,shelf,{...viewFields(user),company_id:other.id}),400);
  await expectStatus(json(user,viewPath(user),{version:user.view.version},'DELETE',{'x-xiaodu-space':other.id}),401);
  assert.deepEqual(await views(other),{views:[other.view]});
}
const notePath=project=>'/api/projects/'+project.id+'/note-snapshot?revision='+project.revision+'&output=';
const noNotes={version:0,notes:[],updated_at:''};
async function saveNotes(user){
  const path=notePath(user.project);
  assert.deepEqual(await read(request(user,path)),noNotes);
  const notes=[{id:'same-note',text:'审片意见只给'+user.actor+'看',start:700,end:830,row:null,done:false}];
  const result=await read(json(user,path,{version:0,notes},'PUT'));
  assert.deepEqual(result,{version:1,notes,updated_at:result.updated_at});
  assert.ok(Number.isFinite(Date.parse(result.updated_at)));
  user.snapshot=result;
  await expectStatus(json(user,path,{version:0,notes},'PUT'),409);
}
async function verifyNotes(user,other){
  const {version,notes}=user.snapshot,path=notePath(user.project),foreign=notePath(other.project);
  assert.deepEqual(await read(request(user,path)),user.snapshot);
  await expectStatus(request(user,foreign),404);
  await expectStatus(json(user,foreign,{version,notes},'PUT'),404);
  await expectStatus(json(user,foreign,{version},'DELETE'),404);
  await expectStatus(json(user,path,{version,notes},'PUT',{'x-xiaodu-space':other.id}),401);
  assert.deepEqual(await read(request(other,foreign)),other.snapshot);
}
const cutsPath=(user,output=user.output)=>'/api/projects/'+user.project.id+'/review-cuts?revision='+user.project.revision+'&output='+output;
async function saveCuts(user){
  // Register a local HTTP fixture, never submit a paid generation job.
  const upload=new FormData();
  upload.append('file',new Blob(['0000ftypisom'],{type:'video/mp4'}),'测试成片.mp4');
  upload.append('project_id',user.project.id);
  upload.append('expected_revision',String(user.project.revision));
  upload.append('metadata',JSON.stringify({renderer:'browser-mp4',presentation_version:4,width:540,height:960,fps:25,duration:6}));
  const film=await read(request(user,'/api/jobs/client-render',{method:'POST',body:upload}));
  user.output=film.id;
  const path=cutsPath(user);
  assert.deepEqual(await read(request(user,path)),{version:0,duration:0,cuts:[],updated_at:''});
  const draft={version:0,duration:6000,cuts:[{id:'cut-'+user.id,start:100,end:1200}]};
  const saved=await read(json(user,path,draft,'PUT'));
  assert.deepEqual(saved,{...draft,version:1,updated_at:saved.updated_at});
  user.edit=saved;
  await expectStatus(json(user,path,draft,'PUT'),409);
}
async function verifyCuts(user,other){
  const {version,duration,cuts}=user.edit,own=cutsPath(user),foreign=cutsPath(other);
  assert.deepEqual(await read(request(user,own)),user.edit);
  await expectStatus(request(user,foreign),404);
  await expectStatus(request(user,cutsPath(user,other.output)),404);
  await expectStatus(json(user,foreign,{version,duration,cuts},'PUT'),404);
  await expectStatus(json(user,foreign,{version},'DELETE'),404);
  await expectStatus(json(user,own,{version},'DELETE',{'x-xiaodu-space':other.id}),401);
  assert.deepEqual(await read(request(other,foreign)),other.edit);
}
async function populate(user){
  const page=await request(user,'/');
  assert.equal(page.status,200);
  assert.ok((await page.text()).includes('data-space-id="'+user.id+'"'));
  const empty=await bootstrap(user);
  for(const actor of empty.actors)await expectStatus(request(user,actor.preview_url),200);
  await expectStatus(request(user,'/media/seed/actors/xiaodu-comic-v5.webp'),404);
  assert.equal(empty.projects.length,0);
  assert.equal(empty.knowledge.length,0);
  assert.equal(empty.settings.llm.api_key_configured,false);
  assert.equal(empty.actors.find(a=>a.id==='xiaodu')?.name,'小禾');
  const profile={about:user.company+'的门店',audience:user.actor+'的邻居',style:'用大白话教人做事'};
  await read(json(user,'/api/space-profile',profile,'PATCH'));
  user.profile=profile;
  const upload=new FormData();
  upload.append('file',new Blob([pixel],{type:'image/png'}),'角色照.png');
  const asset=await read(request(user,'/api/assets/upload',{method:'POST',body:upload}));
  assert.match(asset.url,/^\/media\/uploads\//);
  user.asset=asset;
  const mp4=new FormData();
  mp4.append('file',new Blob(['0000ftypisom'],{type:'video/mp4'}),'剪辑版.mp4');
  mp4.append('metadata',JSON.stringify({cut_version:{series:user.company,label:'初剪'}}));
  user.cut=await read(request(user,'/api/assets/upload',{method:'POST',body:mp4}));
  assert.equal(user.cut.cut_version.series,user.company);
  const actor=await read(json(user,'/api/actors',{name:user.actor,role:'主理人',portrait_asset_id:asset.id,voice_actor_id:'xiaodu'}));
  assert.ok(actor?.id);
  user.actorId=actor.id;
  user.actorRole=user.company+'店员';
  await read(json(user,'/api/actors/owner',{role:user.actorRole},'PATCH'));
  const item=await read(json(user,'/api/knowledge',{title:user.company+'的备忘录',content:user.script}));
  user.item=item.id;
  const project=await read(json(user,'/api/projects',{name:user.company+'的第一条',format:'口播',script:{body:user.script,mode:'manual'}}));
  assert.ok(project.id);
  user.project=project;
  await saveRecipe(user);
  await saveView(user);
  await saveNotes(user);
  await saveCuts(user);
  const draft={
    request_id:'desk_'+user.recipe.id.slice(7),title:'开业前一天',
    content:{mode:'board',text:user.script,sourceTitle:'',audience:'',purpose:'',result:null,active:'video',stale:false,
      board:{title:'原稿',text:user.script,format:'口播',natural:true,cast:[['主讲人',user.actorId]]}}
  };
  const saved=await read(json(user,'/api/desks',draft));
  assert.equal(saved.id,draft.request_id);
  user.draft=draft;
  // Only save a random placeholder to the temporary store. Never test a provider.
  const settings=await read(json(user,'/api/settings',{llm:{model:user.model,api_key:secret()}},'PATCH'));
  assert.equal(settings.llm.api_key,'');
}
async function verify(user,other){
  const drafts=await read(request(user,'/api/desks'));
  assert.deepEqual(drafts.items.map(d=>d.id),[user.draft.request_id]);
  assert.deepEqual((await read(request(user,'/api/desks/'+user.draft.request_id))).content,user.draft.content);
  const path='/api/desks/'+other.draft.request_id;
  await expectStatus(request(user,path+'?revision=1'),404);
  await expectStatus(json(user,path,{expected_revision:1,title:'覆盖',content:user.draft.content},'PATCH'),404);
  await expectStatus(json(user,path,{expected_revision:1},'DELETE'),404);
  await verifyRecipes(user,other);
  await verifyViews(user,other);
  await verifyNotes(user,other);
  await verifyCuts(user,other);
  const state=await bootstrap(user);
  assert.ok(!JSON.stringify(state).includes(user.snapshot.notes[0].text));
  assert.ok(!JSON.stringify(state).includes(user.edit.cuts[0].id));
  for(const [key,value] of Object.entries(user.profile))assert.equal(state.space_profile[key],value);
  assert.deepEqual(state.projects.map(p=>p.id),[user.project.id]);
  assert.equal(state.project.script.body,user.script);
  assert.deepEqual(state.knowledge.map(k=>k.id),[user.item]);
  assert.equal(state.settings.llm.model,user.model);
  assert.equal(state.settings.llm.api_key_configured,true);
  assert.ok(!state.settings.llm.api_key);
  assert.equal(state.actors.find(a=>a.id===user.actorId)?.name,user.actor);
  assert.equal(state.actors.find(a=>a.id==='owner')?.role,user.actorRole);
  assert.equal(state.actors.some(a=>a.id===other.actorId),false);
  assert.equal(state.assets.some(a=>a.id===other.asset.id),false);
  assert.ok(state.assets.some(a=>a.id===user.asset.id));
  const own=await request(user,user.asset.url);
  assert.equal(own.status,200);
  assert.match(own.headers.get('cache-control'),/no-store/);
  assert.deepEqual(Buffer.from(await own.arrayBuffer()),pixel);
  await expectStatus(request(user,other.asset.url),404);
  assert.equal(await (await request(user,user.cut.url)).text(),'0000ftypisom');
  await expectStatus(request(user,other.cut.url),404);
  await expectStatus(request(user,other.cut.url,{headers:{range:'bytes=0-2'}}),404);
  await expectStatus(request(user,other.asset.url,{headers:{range:'bytes=0-2'}}),404);
  await expectStatus(request(user,'/api/projects/'+other.project.id),404);
  const foreign='/api/projects/'+other.project.id;
  await expectStatus(request(user,foreign+'/versions'),404);
  await expectStatus(json(user,foreign+'/versions',{expected_revision:other.project.revision,label:'跨空间保存'}),404);
  await expectStatus(json(user,foreign+'/fork',{expected_revision:other.project.revision,request_id:'cross_space'}),404);
  await expectStatus(json(user,'/api/projects/'+other.project.id,{expected_revision:other.project.revision,name:'跨空间修改'},'PATCH'),404);
  await expectStatus(json(user,'/api/actors/'+other.actorId,{role:'跨空间修改'},'PATCH'),404);
  await expectStatus(json(user,'/api/knowledge/'+other.item,{title:'跨空间修改'},'PATCH'),404);
  await expectStatus(request(user,'/account/users'),403);
  // An old tab still has the previous space's id, but another user now owns the cookie.
  await expectStatus(request(user,'/api/bootstrap',{headers:{'x-xiaodu-space':other.id}}),401);
  await expectStatus(json(user,'/api/projects',{name:'不应创建'},'POST',{'x-xiaodu-space':other.id}),401);
  await expectStatus(request(user,'/api/bootstrap',{headers:{'x-xiaodu-space':user.id}}),200);
}
async function verifyOwner(){
  const state=await bootstrap(owner);
  assert.deepEqual(await recipes(owner),{items:[]});
  assert.deepEqual(await views(owner),{views:[]});
  assert.deepEqual(await read(request(owner,'/api/desks')),{items:[]});
  assert.equal(state.projects.length,0);
  assert.equal(state.knowledge.length,0);
  assert.equal(state.settings.llm.api_key_configured,false);
  assert.ok(!state.actors.some(a=>[alice.actorId,bob.actorId].includes(a.id)));
  for(const user of [alice,bob]){
    await expectStatus(request(owner,notePath(user.project)),404);
    await expectStatus(request(owner,cutsPath(user)),404);
    await expectStatus(json(owner,viewPath(user),{version:user.view.version},'DELETE'),404);
    await expectStatus(json(owner,recipePath(user),{revision:user.recipe.revision},'DELETE'),404);
    await expectStatus(request(owner,user.asset.url),404);
    await expectStatus(request(owner,'/api/projects/'+user.project.id),404);
  }
}

try{
  const account=JSON.stringify(await makeAccount(owner.password));
  await writeFile(join(directory,'account.json'),account,{mode:0o600,flag:'wx'});
  await start();
  await expectStatus(request(null,'/api/recipes'),401);
  await expectStatus(request(null,shelf),401);
  await login(owner);
  await create(alice);await create(bob);
  assert.notEqual(alice.id,bob.id);
  await Promise.all([populate(alice),populate(bob)]);
  await expectStatus(request(null,notePath(alice.project)),401);
  await expectStatus(request(null,cutsPath(alice)),401);
  assert.notEqual(alice.recipe.id,bob.recipe.id);
  assert.notEqual(alice.view.id,bob.view.id);
  await verify(alice,bob);
  await verify(bob,alice);
  await verifyOwner();
  await read(form(owner,'/account/users',{action:'disable',id:alice.id}));
  await expectStatus(request(alice,'/api/bootstrap'),401);
  await expectStatus(request(alice,'/api/recipes'),401);
  await expectStatus(request(alice,shelf),401);
  await expectStatus(request(alice,notePath(alice.project)),401);
  await expectStatus(request(alice,cutsPath(alice)),401);
  await expectStatus(request(alice,'/api/desks'),401);
  await expectStatus(request(alice,alice.asset.url),401);
  await expectStatus(form(null,'/account/login',{username:alice.username,password:alice.password}),401);
  await read(form(owner,'/account/users',{action:'enable',id:alice.id}));
  await expectStatus(request(alice,'/api/bootstrap'),401);
  await login(alice);
  const password=secret();
  await read(form(owner,'/account/users',{action:'reset',id:alice.id,password,confirm:password}));
  await expectStatus(request(alice,'/api/bootstrap'),401);
  await expectStatus(form(null,'/account/login',{username:alice.username,password:alice.password}),401);
  alice.password=password;
  await login(alice);await bootstrap(bob);
  await read(form(owner,'/account/users',{action:'rename',id:bob.id,company:'乙方烘焙坊'}));
  bob.company='乙方烘焙坊';
  await bootstrap(bob);
  await stop();await start();
  await expectStatus(request(owner,'/account/me'),401);
  await login(owner);await login(alice);await login(bob);
  await verify(alice,bob);
  await verify(bob,alice);
  await verifyOwner();
  const remove=()=>json(alice,recipePath(alice),{revision:alice.recipe.revision},'DELETE');
  assert.deepEqual(await read(json(alice,viewPath(alice),{version:alice.view.version},'DELETE')),{ok:true});
  assert.deepEqual(await views(alice),{views:[]});
  assert.deepEqual(await views(bob),{views:[bob.view]});
  assert.deepEqual(await read(remove()),{ok:true});
  await expectStatus(remove(),404);
  assert.deepEqual(await recipes(alice),{items:[]});
  assert.deepEqual(await recipes(bob),{items:[bob.recipe]});
  assert.deepEqual((await bootstrap(alice)).projects.map(p=>p.id),[alice.project.id]);
  const original='/api/projects/'+alice.project.id, expected_revision=alice.project.revision;
  const checkpoint=await read(json(alice,original+'/versions',{label:'开头第一版',expected_revision}));
  assert.equal(checkpoint.snapshot.script.body,alice.script);
  assert.ok(!JSON.stringify(checkpoint).includes(alice.snapshot.notes[0].text));
  assert.ok((await read(request(alice,original+'/versions'))).some(v=>v.id===checkpoint.id));
  const fork=()=>read(json(alice,original+'/fork',{name:'换个结尾',expected_revision,request_id:'my_new_ending'}));
  const copy=await fork();
  assert.equal(copy.name,'换个结尾');
  assert.equal(copy.script.body,alice.script);
  assert.notEqual(copy.id,alice.project.id);
  assert.deepEqual(await read(request(alice,notePath(copy))),noNotes);
  await expectStatus(request(alice,cutsPath({...alice,project:copy})),404);
  const cleared=await read(json(alice,cutsPath(alice),{version:1},'DELETE'));
  assert.deepEqual(cleared,{version:2,duration:0,cuts:[],updated_at:cleared.updated_at});
  assert.deepEqual(await read(request(alice,cutsPath(alice))),cleared);
  assert.deepEqual(await read(request(bob,cutsPath(bob))),bob.edit);
  const removed=await read(json(alice,notePath(alice.project),{version:1},'DELETE'));
  assert.deepEqual(removed,{version:2,notes:[],updated_at:removed.updated_at});
  assert.deepEqual(await read(request(alice,notePath(alice.project))),removed);
  assert.deepEqual(await read(request(bob,notePath(bob.project))),bob.snapshot);
  assert.equal((await fork()).id,copy.id);
  assert.deepEqual((await bootstrap(alice)).projects.map(p=>p.id).sort(),[alice.project.id,copy.id].sort());
  for(const other of [bob,owner]){
    await expectStatus(request(other,original+'/versions'),404);
    await expectStatus(request(other,'/api/projects/'+copy.id),404);
    await expectStatus(json(other,original+'/fork',{name:copy.name,expected_revision,request_id:'my_new_ending'}),404);
  }
  assert.ok(await readFile(join(directory,'account.json'),'utf8')===account);
  console.log('Workspace HTTP checks passed for admin and two companies, including restart, session revocation, shelf views, review cuts, review note snapshots, saved drafts, recipes, versions, forks, scripts, profiles, actors, media, settings and knowledge.');
}finally{
  await stop();
  await rm(directory,{recursive:true,force:true});
}
