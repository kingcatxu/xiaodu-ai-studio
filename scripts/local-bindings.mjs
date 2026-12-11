// Local adapter for deterministic tests and the Sites-managed preview.
// Production uses real D1/R2, never these filesystem implementations.
import {DatabaseSync} from 'node:sqlite';
import {mkdir,readFile,writeFile,rm} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';

export async function createLocalEnv(options={}) {
  const root=resolve(import.meta.dirname,'..');
  const state=options.directory?resolve(options.directory):resolve(root,'.local');
  await mkdir(state,{recursive:true});
  const sql=new DatabaseSync(options.memory?':memory:':resolve(state,'records.sqlite'));
  sql.exec('PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;');
  const tables=sql.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='records'").get();
  // Schema migrations run only in this local harness, never production requests.
  if(!tables)sql.exec(await readFile(resolve(root,'drizzle/0000_cloud_records.sql'),'utf8'));
  const statement=(query,args=[])=>({
    bind(...values){return statement(query,values);},
    async first(column){const row=sql.prepare(query).get(...args);return row?(column?row[column]:{...row}):null;},
    async all(){return {results:sql.prepare(query).all(...args).map(row=>({...row})),success:true,meta:{}};},
    async run(){const result=sql.prepare(query).run(...args);return {success:true,meta:{changes:Number(result.changes),last_row_id:Number(result.lastInsertRowid)}};},
    _query:query,_args:args
  });
  const DB={
    prepare:statement,
    async batch(statements){
      sql.exec('BEGIN IMMEDIATE');
      try{const results=[];for(const stmt of statements){if(/^\s*(SELECT|WITH)\b/i.test(stmt._query))results.push(await stmt.all());else results.push(await stmt.run());}sql.exec('COMMIT');return results;}catch(error){sql.exec('ROLLBACK');throw error;}
    },
    async exec(query){sql.exec(query);return {count:1,duration:0};},
    close(){sql.close();}
  };
  const bucketRoot=resolve(state,'bucket');
  await mkdir(bucketRoot,{recursive:true});
  const fileFor=key=>{const path=resolve(bucketRoot,key);if(!path.startsWith(bucketRoot+'/'))throw new Error('Invalid bucket key');return path;};
  const info=async key=>{try{const meta=JSON.parse(await readFile(fileFor(key)+'.meta','utf8'));return {...meta,key,uploaded:new Date(meta.uploaded),httpEtag:`"${meta.etag}"`,writeHttpMetadata(headers){if(meta.httpMetadata?.contentType)headers.set('Content-Type',meta.httpMetadata.contentType);if(meta.httpMetadata?.contentDisposition)headers.set('Content-Disposition',meta.httpMetadata.contentDisposition);}};}catch(error){if(error.code==='ENOENT')return null;throw error;}};
  const BUCKET={
    async put(key,value,options={}){
      let data;
      if(typeof value==='string')data=Buffer.from(value);
      else if(value instanceof ArrayBuffer||ArrayBuffer.isView(value))data=Buffer.from(value instanceof ArrayBuffer?value:value.buffer,value.byteOffset||0,value.byteLength);
      else data=Buffer.from(await new Response(value).arrayBuffer());
      const file=fileFor(key);await mkdir(dirname(file),{recursive:true});await writeFile(file,data);
      const meta={size:data.length,etag:createHash('sha256').update(data).digest('hex'),uploaded:new Date().toISOString(),httpMetadata:options.httpMetadata||{},customMetadata:options.customMetadata||{}};
      await writeFile(file+'.meta',JSON.stringify(meta));return info(key);
    },
    head:info,
    async get(key,options={}){
      const meta=await info(key);if(!meta)return null;
      const full=await readFile(fileFor(key));let bytes=full;
      if(options.range){const range=options.range;const offset=range.suffix?Math.max(0,full.length-range.suffix):(range.offset||0);bytes=full.subarray(offset,range.length!=null?offset+range.length:undefined);meta.range={offset,length:bytes.length};}
      const copy=new Uint8Array(bytes);
      return {...meta,body:new ReadableStream({start(controller){controller.enqueue(copy);controller.close();}}),arrayBuffer:async()=>copy.buffer,text:async()=>new TextDecoder().decode(copy),json:async()=>JSON.parse(new TextDecoder().decode(copy))};
    },
    async delete(key){for(const value of Array.isArray(key)?key:[key]){await rm(fileFor(value),{force:true});await rm(fileFor(value)+'.meta',{force:true});}}
  };
  const env={DB,BUCKET,XIAODU_CONFIG_KEY:randomBytes(32).toString('base64')};
  if(!options.memory){const keyPath=join(state,'preview-key');try{env.XIAODU_CONFIG_KEY=await readFile(keyPath,'utf8');}catch(error){if(error.code!=='ENOENT')throw error;await writeFile(keyPath,env.XIAODU_CONFIG_KEY,{mode:0o600});}}
  return env;
}
