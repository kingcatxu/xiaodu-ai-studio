import {createServer} from 'node:http';
import {isAbsolute} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createLocalEnv} from './local-bindings.mjs';
import {createAccess} from './account.mjs';
import {startMediaQueue} from './media-queue.mjs';
import worker from '../dist/server/index.js';

process.umask(0o077);
const directory=process.env.XIAODU_DATA_DIR,origin=process.env.XIAODU_ORIGIN;
if(!isAbsolute(directory||'')||!origin||!origin.startsWith('https://')||new URL(origin).origin!==origin)
  throw Error('Set XIAODU_DATA_DIR and an HTTPS XIAODU_ORIGIN.');
const access=await createAccess(directory,origin);
const env=await createLocalEnv({directory});
env.XIAODU_STANDALONE=true;
env.XIAODU_MEDIA_QUEUE=true;
for(const key of ['XIAODU_ALLOWED_LLM_HOSTS','XIAODU_ALLOWED_MEDIA_HOSTS'])env[key]=process.env[key]||'';
const pending=new Set();
const ctx={waitUntil(promise){
  const task=Promise.resolve(promise).catch(error=>console.error('background',error.name)).finally(()=>pending.delete(task));
  pending.add(task);
}};
const server=createServer(async(req,res)=>{
  const started=Date.now();
  const abort=new AbortController();
  res.on('close',()=>{if(!res.writableFinished)abort.abort();});
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  res.setHeader('Referrer-Policy','same-origin');
  try{
    if(!req.url.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\')){
      res.writeHead(400).end();return;
    }
    const url=new URL(origin+req.url);
    if(!await access(req,res,url.pathname))return;
    // Authentication ends at this boundary. Never forward cookies or proxy headers.
    const headers=new Headers();
    for(const name of ['accept','content-type','content-length','origin','sec-fetch-site','range','if-none-match','last-event-id'])
      if(req.headers[name])headers.set(name,req.headers[name]);
    const options={method:req.method,headers,signal:abort.signal};
    if(!['GET','HEAD'].includes(req.method)){options.body=Readable.toWeb(req);options.duplex='half';}
    const response=await worker.fetch(new Request(url,options),env,ctx);
    if(response.status>=400){
      const category=/^\/api\/(jobs|settings|assets|projects|bootstrap|inspiration)\b/.exec(url.pathname)?.[1]||'other';
      console.warn(JSON.stringify({category,method:req.method,status:response.status,ms:Date.now()-started}));
    }
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if(response.body)await pipeline(Readable.fromWeb(response.body),res);
    else res.end();
  }catch(error){
    if(abort.signal.aborted||res.destroyed)return;
    console.error('http',error.name);
    if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({detail:'服务暂时出错，请重试。'}));}
    else res.destroy();
  }
});
let stopQueue;
server.listen(3000,'0.0.0.0',()=>{
  stopQueue=startMediaQueue({worker,env,origin,ctx});
  console.log('Xiaodu standalone ready');
});
process.once('SIGTERM',async()=>{
  const closed=new Promise(resolve=>server.close(resolve));
  await Promise.all([closed,stopQueue?.()]);
  await Promise.allSettled([...pending]);env.DB.close();
});
