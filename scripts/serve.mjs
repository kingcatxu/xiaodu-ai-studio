import {createServer} from 'node:http';
import {isAbsolute} from 'node:path';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';
import {createWorkspaces} from './workspaces.mjs';
import {createAccess} from './account.mjs';
import worker from '../dist/server/index.js';

process.umask(0o077);
const directory=process.env.XIAODU_DATA_DIR,origin=process.env.XIAODU_ORIGIN;
if(!isAbsolute(directory||'')||!origin||!origin.startsWith('https://')||new URL(origin).origin!==origin)
  throw Error('Set XIAODU_DATA_DIR and an HTTPS XIAODU_ORIGIN.');
const access=await createAccess(directory,origin);
const pending=new Set();
const ctx={waitUntil(promise){
  const task=Promise.resolve(promise).catch(error=>console.error('background',error.name)).finally(()=>pending.delete(task));
  pending.add(task);
}};
const spaces=createWorkspaces({directory,access,worker,origin,ctx});
await spaces.sync();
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
    const identity=await access(req,res,url.pathname);
    if(!identity){
      if(url.pathname==='/account/users'&&req.method==='POST'&&res.statusCode===200)await spaces.sync();
      return;
    }
    const logo=identity===true&&url.pathname==='/brand/logo.webp'&&['GET','HEAD'].includes(req.method);
    if(!logo&&(identity===true||!identity.id||req.headers['x-xiaodu-space']&&req.headers['x-xiaodu-space']!==identity.id)){
      res.writeHead(401,{'X-Xiaodu-Login':'required'}).end();return;
    }
    const env=logo?{}:await spaces.resolve(identity);
    if(!env){res.writeHead(401,{'X-Xiaodu-Login':'required'}).end();return;}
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
    // Scope browser preferences and detect a login change in another tab.
    // The tag is a stale-page guard only. It never authorizes a request.
    if(!logo&&response.status===200&&req.method==='GET'&&response.headers.get('content-type')?.startsWith('text/html')&&['/','/index.html'].includes(url.pathname)){
      const html=(await response.text()).replace('<html ', '<html data-space-id="'+identity.id+'" ');
      res.writeHead(200,{...Object.fromEntries(response.headers),'content-length':Buffer.byteLength(html),'cache-control':'private, no-store',vary:'Cookie'});
      res.end(html);return;
    }
    res.writeHead(response.status,{...Object.fromEntries(response.headers),'cache-control':'private, no-store',vary:'Cookie'});
    if(response.body)await pipeline(Readable.fromWeb(response.body),res);
    else res.end();
  }catch(error){
    if(abort.signal.aborted||res.destroyed)return;
    console.error('http',error.name);
    if(!res.headersSent){res.writeHead(500,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify({detail:'服务暂时出错，请重试。'}));}
    else res.destroy();
  }
});
server.listen(3000,'0.0.0.0',()=>{
  console.log('Xiaodu standalone ready');
});
process.once('SIGTERM',async()=>{
  const closed=new Promise(resolve=>server.close(resolve));
  await Promise.all([closed,spaces.stop()]);
  await Promise.allSettled([...pending]);await spaces.close();
});
