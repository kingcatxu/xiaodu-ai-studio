import {createServer} from 'node:http';
import {Readable} from 'node:stream';
import {createLocalEnv} from './local-bindings.mjs';
import {execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import {readFile,mkdtemp} from 'node:fs/promises';
import {tmpdir} from 'node:os';
const root=resolve(import.meta.dirname,'..');
execFileSync(process.execPath,[resolve(root,'scripts/build.mjs')],{cwd:root,stdio:'inherit'});
const worker=(await import('../dist/server/index.js')).default;
const qaStream=process.env.XIAODU_QA_STREAM==='1';
let qa;
const env=await createLocalEnv(qaStream?{directory:await mkdtemp(resolve(tmpdir(),'xiaodu-stream-qa-')),memory:true}:{});
if(qaStream){const {installQaStreamProvider,QA_STREAM_ENV}=await import('./qa-stream-provider.mjs');Object.assign(env,QA_STREAM_ENV);qa=installQaStreamProvider();console.log('Local stream QA enabled: isolated memory data; outgoing provider requests are simulated or blocked.');}
const index=process.argv.indexOf('--port');
const port=Number(index>=0?process.argv[index+1]:(process.env.PORT||3000));
const server=createServer(async(req,res)=>{
  try{
    if(qaStream&&req.url==='/__qa/stream'&&req.method==='GET'){
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});
      res.end(await readFile(resolve(root,'scripts/qa-stream.html')));return;
    }
    if(qaStream&&req.url==='/__qa/stream/status'&&req.method==='GET'){
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify(qa.status()));return;
    }
    if(qaStream&&req.url==='/__qa/stream/reset'&&req.method==='POST'){
      if(qa.status().active_requests){res.writeHead(409,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({detail:'当前演示仍在接收数据，请等待结束后再开始。'}));return;}
      let raw='';for await(const chunk of req){raw+=chunk;if(raw.length>1024)throw new Error('Local QA request is too large.');}
      const input=JSON.parse(raw||'{}');if(input.fixture!==undefined&&input.fixture!=='scene-quotes')throw new Error('Unknown local QA fixture.');
      await env.DB.batch([env.DB.prepare('DELETE FROM records'),env.DB.prepare('DELETE FROM metadata')]);qa.reset();
      const fixture=input.fixture==='scene-quotes'?await (await import('./qa-stream-fixture.mjs')).prepareSceneQuoteFixture(env,worker):null;
      res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});res.end(JSON.stringify({ready:true,isolated_memory:true,...(fixture?{fixture}:{})}));return;
    }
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
