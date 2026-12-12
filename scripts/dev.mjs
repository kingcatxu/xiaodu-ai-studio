import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {createLocalEnv} from './local-bindings.mjs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
const root=resolve(import.meta.dirname,'..');
execFileSync(process.execPath,[resolve(root,'scripts/build.mjs')],{cwd:root,stdio:'inherit'});
const worker=(await import('../dist/server/index.js')).default;
const env=await createLocalEnv();
const index=process.argv.indexOf('--port');
const port=Number(index>=0?process.argv[index+1]:(process.env.PORT||3000));
const server=createServer(async(req,res)=>{
  try{
    if(req.url==='/__qa/responsive'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(await readFile(resolve(root,'scripts/qa-responsive.html')));return;
    }
    const proto=req.headers['x-forwarded-proto']||'http';
    const url=`${proto}://${req.headers.host}${req.url}`;
    const options={method:req.method,headers:req.headers};
    if(!['GET','HEAD'].includes(req.method)){options.body=Readable.toWeb(req);options.duplex='half';}
    const pending=[];
    const response=await worker.fetch(new Request(url,options),env,{waitUntil(p){pending.push(Promise.resolve(p).catch(()=>{}));}});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    if(response.body)Readable.fromWeb(response.body).pipe(res);else res.end();
    void Promise.allSettled(pending);
  }catch(error){res.writeHead(500,{'Content-Type':'application/json'});res.end(JSON.stringify({detail:'预览服务异常。'}));console.error(error.message);}
});
server.listen(port,'0.0.0.0',()=>console.log(`Local preview bound to port ${port}. Open only the URL returned by sites-preview.`));
