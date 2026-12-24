import { CloudDB } from './db.js';
import { CloudJobs } from './jobs.js';
import { CloudBranding } from './branding.js';

// A progress subscription only observes saved work. Opening or reconnecting it
// never claims a job, advances a step, or invokes a generation provider.
export const CloudJobEvents = (() => {
  const POLL_MS=250,RECONNECT_MS=1000,MAX_CONNECTION_MS=30000;
  const terminal=status=>['completed','failed','cancelled'].includes(status);
  const encoder=new TextEncoder();
  const hidden=new Set(['path','api_key','token','secret','credentials','reasoning','reasoning_content','reasoning_details','thinking','analysis','chain_of_thought','raw_response']);
  const previewLimits={title:160,body:10000,assistant_note:160,activity:80,phase:40};
  const phases=new Set(['streaming','validating','saved','failed','stale']);
  function publicValue(value){
    if(Array.isArray(value))return value.map(publicValue);
    if(!value||typeof value!=='object')return value;
    return Object.fromEntries(Object.entries(value).filter(([key])=>!key.startsWith('_')&&!hidden.has(key)).map(([key,item])=>{
      if(key==='live_preview'){
        const preview=item&&typeof item==='object'&&!Array.isArray(item)?Object.fromEntries(Object.entries(previewLimits)
          .filter(([field])=>typeof item[field]==='string'&&(field!=='phase'||phases.has(item[field])))
          .map(([field,limit])=>[field,item[field].replace(/\0/g,'').slice(0,limit)])):{};
        return [key,preview];
      }
      return [key,CloudBranding.retiredFlag(key)?false:publicValue(item)];
    }));
  }
  async function readActiveProjectJob(env,id){
    const job=await CloudDB.get(env,'jobs',id);
    if(!job||typeof job.project_id!=='string')throw CloudDB.error(404,'制作任务不存在。');
    const project=await CloudDB.get(env,'projects',job.project_id);
    if(!project)throw CloudDB.error(404,'作品不存在。');
    if(project.deleted_at)throw CloudDB.error(410,'作品已移入已删除，停止读取制作进度。');
    return job;
  }
  async function eventId(serialized){
    const digest=await crypto.subtle.digest('SHA-256',encoder.encode(serialized));
    return 'v1-'+Array.from(new Uint8Array(digest)).slice(0,16).map(byte=>byte.toString(16).padStart(2,'0')).join('');
  }
  async function open(request,env,id,{pollIntervalMs=POLL_MS,maxDurationMs=MAX_CONNECTION_MS}={}){
    // Fail with an ordinary HTTP error before opening the stream if the task
    // or its owner-private project no longer exists.
    const initial=await readActiveProjectJob(env,id);
    let controller,closed=false,pollTimer,lifetimeTimer,wake,previous='';
    const stop=(closeStream=true)=>{
      if(closed)return;closed=true;clearTimeout(pollTimer);clearTimeout(lifetimeTimer);
      request.signal?.removeEventListener('abort',onAbort);
      if(wake){const resolve=wake;wake=null;resolve();}
      if(closeStream)try{controller?.close();}catch{}
    };
    const onAbort=()=>stop();
    const send=(event,data,idValue='')=>{
      if(closed)return false;
      // Keep at most one ordinary snapshot queued for a slow reader.
      // Final/control frames are still sent before closing the connection.
      if(event==='job'&&previous&&controller.desiredSize<=0)return false;
      try{controller.enqueue(encoder.encode(`${!previous?'retry: '+RECONNECT_MS+'\n':''}${idValue?'id: '+idValue+'\n':''}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));return true;}
      catch{stop(false);return false;}
    };
    const pause=()=>new Promise(resolve=>{wake=resolve;pollTimer=setTimeout(()=>{wake=null;resolve();},Math.max(1,pollIntervalMs));});
    const pump=async()=>{
      let current=initial;
      try{
        while(!closed){
          const job=publicValue(CloudJobs.publicJob(current)),serialized=JSON.stringify(job);
          if(serialized!==previous||terminal(job.status)){
            const idValue=await eventId(serialized);if(closed)return;
            const final=terminal(job.status);
            if(send(final?'final':'job',{job},idValue))previous=serialized;
            if(final){stop();return;}
          }
          await pause();if(closed)return;
          current=await readActiveProjectJob(env,id);
        }
      }catch(error){
        if(closed)return;
        if([404,410].includes(error?.status))send('closed',{status:error.status,message:error.message});
        else send('reconnect',{retry_ms:RECONNECT_MS,message:'暂时无法读取进度，正在重新连接。'});
        stop();
      }
    };
    const stream=new ReadableStream({
      start(value){
        controller=value;
        if(request.signal?.aborted){stop();return;}
        request.signal?.addEventListener('abort',onAbort,{once:true});
        lifetimeTimer=setTimeout(()=>{send('reconnect',{retry_ms:RECONNECT_MS});stop();},Math.max(1,Math.min(MAX_CONNECTION_MS,maxDurationMs)));
        void pump();
      },
      cancel(){stop(false);}
    });
    return new Response(stream,{headers:{'Content-Type':'text/event-stream; charset=utf-8','Cache-Control':'private, no-cache, no-store, no-transform','X-Accel-Buffering':'no'}});
  }
  return {open};
})();
