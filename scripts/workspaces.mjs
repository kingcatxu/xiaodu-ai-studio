import {join} from 'node:path';
import {existsSync} from 'node:fs';
import {createLocalEnv} from './local-bindings.mjs';
import {startMediaQueue} from './media-queue.mjs';

// The resolver only accepts identities from the server's own account store.
// Never use a username, company, request path or request header as a directory.
export function spaceDirectory(root,user) {
  if(user?.role==='admin'&&user.id==='root')return root;
  if(user?.role!=='user'||typeof user.id!=='string'||!/^[0-9a-f]{32}$/.test(user.id))throw Error('Invalid workspace account');
  return join(root,'spaces',user.id);
}

export function createWorkspaces({directory,access,worker,origin,ctx,queue=startMediaQueue}){
  const entries=new Map();
  let closing=false;
  function principal(id){return access.list().find(u=>u.id===id&&u.enabled);}
  function open(user){
    if(closing)throw Error('Workspace closing');
    const path=spaceDirectory(directory,user);
    const cached=entries.get(user.id);
    if(cached)return cached;
    // Install the promise before the first await. A concurrent first page load
    // must not create two encryption keys, queues or database connections.
    const opening=createLocalEnv({directory:path}).then(env=>{
      env.XIAODU_STANDALONE=true;
      env.XIAODU_MEDIA_QUEUE=true;
      for(const key of ['XIAODU_ALLOWED_LLM_HOSTS','XIAODU_ALLOWED_MEDIA_HOSTS'])env[key]=process.env[key]||'';
      return {env,queue:null,stopping:null};
    }).catch(error=>{entries.delete(user.id);throw error;});
    entries.set(user.id,opening);
    return opening;
  }
  function bind(entry,user){
    // Capture an immutable public identity per request. The database and
    // bucket stay the same across a company rename or password change.
    return {...entry.env,XIAODU_USER:Object.freeze({...user})};
  }
  async function schedule(entry,id){
    if(entry.stopping)await entry.stopping;
    if(closing||entry.queue||!principal(id))return;
    const scopedWorker={fetch(request,_,context){
      const user=principal(id);
      return user&&!closing?worker.fetch(request,bind(entry,user),context):new Response('{}');
    }};
    entry.queue=queue({worker:scopedWorker,env:entry.env,ctx,origin});
  }
  async function halt(entry){
    if(entry.stopping)return entry.stopping;
    if(!entry.queue)return;
    const stop=entry.queue;
    entry.queue=null;
    entry.stopping=Promise.resolve(stop()).finally(()=>{entry.stopping=null;});
    return entry.stopping;
  }
  async function resolve(user){
    const entry=await open(user);
    await schedule(entry,user.id);
    const current=principal(user.id);
    if(!current)return null;
    return bind(entry,current);
  }
  async function sync(){
    for(const user of access.list()){
      if(!user.enabled){
        const entry=entries.get(user.id);
        if(entry)await halt(await entry);
        continue;
      }
      if(user.role==='admin'||entries.has(user.id)||existsSync(join(spaceDirectory(directory,user),'records.sqlite'))){
        try{await resolve(user);}
        catch(error){
          if(user.role==='admin')throw error;
          // The owner and other companies must remain able to sign in if
          // one workspace needs a database or key restored from backup.
          console.error('workspace unavailable',error.name);
        }
      }
    }
  }
  async function stop(){
    closing=true;
    const active=await Promise.all([...entries.values()]);
    await Promise.all(active.map(halt));
  }
  async function close(){
    await stop();
    for(const entry of entries.values())(await entry).env.DB.close();
    entries.clear();
  }
  return {resolve,sync,stop,close};
}
