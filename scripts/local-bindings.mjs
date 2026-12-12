// Node bindings for standalone hosting, local preview and tests.
// The Sites bundle continues to use its own D1 and R2 bindings.
import {DatabaseSync} from 'node:sqlite';
import {openAsBlob,readFileSync,writeFileSync} from 'node:fs';
import {mkdir,readFile,rename,rm,writeFile} from 'node:fs/promises';
import {resolve,dirname,join} from 'node:path';
import {createHash,randomBytes} from 'node:crypto';

// DatabaseSync shares a connection between HTTP requests. Never yield between
// BEGIN and COMMIT or a concurrent write can become part of someone else's batch.
function transaction(sql,work) {
  sql.exec('BEGIN IMMEDIATE');
  try {
    const result=work();
    sql.exec('COMMIT');
    return result;
  } catch(error) {
    if(sql.isTransaction)sql.exec('ROLLBACK');
    throw error;
  }
}

function database(sql) {
  function run(prepared,args) {
    const result=prepared.run(...args);
    return {success:true,meta:{changes:Number(result.changes),last_row_id:Number(result.lastInsertRowid)}};
  }
  function all(prepared,args) {
    return {results:prepared.all(...args).map(row=>({...row})),success:true,meta:{}};
  }
  const statement=(query,args=[])=>({
    bind(...values){return statement(query,values);},
    async first(column){const row=sql.prepare(query).get(...args);return row?(column?row[column]:{...row}):null;},
    async all(){return all(sql.prepare(query),args);},
    async run(){return run(sql.prepare(query),args);},
    _query:query,_args:args
  });
  return {
    prepare:statement,
    async batch(statements){
      return transaction(sql,()=>statements.map(({_query:query,_args:args})=>{
        const prepared=sql.prepare(query);
        return prepared.columns().length?all(prepared,args):run(prepared,args);
      }));
    },
    async exec(query){sql.exec(query);return {count:1,duration:0};},
    close(){sql.close();}
  };
}

// Preserve the previous local key location across upgrades. Startup runs under
// the SQLite write lock so two first launches cannot generate different keys.
function configKey(sql,state) {
  const path=join(state,'preview-key');
  try {
    const key=readFileSync(path,'utf8').trim();
    const bytes=Buffer.from(key,'base64');
    if(bytes.length!==32||bytes.toString('base64')!==key)throw new Error('Invalid workspace encryption key');
    return key;
  } catch(error) {
    if(error.code!=='ENOENT')throw error;
    if(sql.prepare("SELECT 1 FROM records WHERE collection='settings' AND id='workspace'").get()){
      throw new Error('Missing workspace encryption key. Restore the original preview-key alongside records.sqlite.');
    }
    const key=randomBytes(32).toString('base64');
    writeFileSync(path,key,{mode:0o600,flag:'wx',flush:true});
    return key;
  }
}

function bucket(root) {
  function fileFor(key) {
    // Only slash-separated object names, on both Windows and Linux. Reject
    // aliases of the metadata sidecar, drive names and backslash traversal.
    if(typeof key!=='string'||key.split('/').some(part=>
      !/^[\w.-]+$/.test(part)||part.endsWith('.')||/\.meta$/i.test(part)||
      /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(part)
    ))throw new Error('Invalid bucket key');
    return join(root,key);
  }
  async function metadata(file) {
    try {
      const meta=JSON.parse(await readFile(file+'.meta','utf8'));
      if(meta.version!==undefined&&!/^[a-f0-9]{32}$/.test(meta.version))throw new Error('Invalid object version');
      return meta;
    } catch(error) {
      if(error.code==='ENOENT')return null;
      throw error;
    }
  }
  // Legacy objects used the key as the file name. New objects are immutable
  // until an atomic sidecar rename publishes both bytes and metadata together.
  const dataFile=(file,meta)=>meta.version?file+'.'+meta.version:file;
  function describe(key,{version,...meta}) {
    return {...meta,key,uploaded:new Date(meta.uploaded),httpEtag:'"'+meta.etag+'"',
      writeHttpMetadata(headers){
        if(meta.httpMetadata?.contentType)headers.set('Content-Type',meta.httpMetadata.contentType);
        if(meta.httpMetadata?.contentDisposition)headers.set('Content-Disposition',meta.httpMetadata.contentDisposition);
      }
    };
  }
  const writes=new Map();
  async function mutate(file,work) {
    const pending=(writes.get(file)||Promise.resolve()).then(work,work);
    writes.set(file,pending);
    try{return await pending;}
    finally{if(writes.get(file)===pending)writes.delete(file);}
  }
  return {
    async put(key,value,options={}){
      const file=fileFor(key);
      return mutate(file,async()=>{
        let data;
        if(typeof value==='string')data=Buffer.from(value);
        else if(value instanceof ArrayBuffer||ArrayBuffer.isView(value))data=Buffer.from(value instanceof ArrayBuffer?value:value.buffer,value.byteOffset||0,value.byteLength);
        else data=Buffer.from(await new Response(value).arrayBuffer());
        await mkdir(dirname(file),{recursive:true,mode:0o700});
        const previous=await metadata(file);
        const meta={version:randomBytes(16).toString('hex'),size:data.length,
          etag:createHash('sha256').update(data).digest('hex'),uploaded:new Date().toISOString(),
          httpMetadata:options.httpMetadata||{},customMetadata:options.customMetadata||{}};
        const target=dataFile(file,meta),temp=target+'.meta';
        const flags={flag:'wx',mode:0o600,flush:true};
        try {
          await writeFile(target,data,flags);
          await writeFile(temp,JSON.stringify(meta),flags);
          await rename(temp,file+'.meta');
        } catch(error) {
          await Promise.all([target,temp].map(path=>rm(path,{force:true})));
          throw error;
        }
        if(previous)await rm(dataFile(file,previous),{force:true});
        return describe(key,meta);
      });
    },
    async head(key){
      const meta=await metadata(fileFor(key));
      return meta?describe(key,meta):null;
    },
    async get(key,options={}){
      const file=fileFor(key),meta=await metadata(file);
      if(!meta)return null;
      // Range reads for the browser video player must not buffer an entire MP4.
      let blob=await openAsBlob(dataFile(file,meta));
      const result=describe(key,meta);
      if(options.range){
        const {suffix,length}=options.range;
        const offset=suffix!=null?Math.max(0,blob.size-suffix):(options.range.offset??0);
        blob=blob.slice(offset,length!=null?offset+length:undefined);
        result.range={offset,length:blob.size};
      }
      return {...result,body:blob.stream(),arrayBuffer:()=>blob.arrayBuffer(),text:()=>blob.text(),json:async()=>JSON.parse(await blob.text())};
    },
    async delete(key){
      const files=(Array.isArray(key)?key:[key]).map(fileFor);
      for(const file of files)await mutate(file,async()=>{
        const meta=await metadata(file);
        if(!meta)return;
        await rm(file+'.meta',{force:true});
        await rm(dataFile(file,meta),{force:true});
      });
    }
  };
}

export async function createLocalEnv(options={}) {
  const root=resolve(import.meta.dirname,'..');
  const state=options.directory?resolve(options.directory):resolve(root,'.local');
  const bucketRoot=resolve(state,'bucket');
  await mkdir(bucketRoot,{recursive:true,mode:0o700});
  const sql=new DatabaseSync(options.memory?':memory:':resolve(state,'records.sqlite'));
  try {
    // SQLite can spill a large UPDATE/INSERT SELECT to an anonymous file.
    // The container root is read-only. Only transient b-trees belong in RAM;
    // the database and durable WAL remain on the mounted data volume.
    sql.exec('PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; PRAGMA temp_store=MEMORY;');
    const key=transaction(sql,()=>{
      if(!sql.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='records'").get()){
        sql.exec(readFileSync(resolve(root,'drizzle/0000_cloud_records.sql'),'utf8'));
      }
      return options.memory?randomBytes(32).toString('base64'):configKey(sql,state);
    });
    return {DB:database(sql),BUCKET:bucket(bucketRoot),XIAODU_CONFIG_KEY:key};
  } catch(error) {
    sql.close();
    throw error;
  }
}
