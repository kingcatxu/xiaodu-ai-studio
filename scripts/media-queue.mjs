// Only step media jobs already started or resumed by the owner. Use the
// normal /advance path so leases, review, limits, cancellation and saved
// provider IDs have exactly the same semantics as interactive production.
export async function advanceMediaQueue({env,worker,origin,ctx}){
  if(env.XIAODU_STANDALONE!==true||env.XIAODU_MEDIA_QUEUE!==true)return null;
  const row=await env.DB.prepare(`SELECT j.id FROM records j
    JOIN records p ON p.collection='projects' AND p.id=json_extract(j.payload,'$.project_id')
    WHERE j.collection='jobs' AND json_extract(j.payload,'$.status') IN ('queued','running')
      AND json_extract(j.payload,'$.server_managed')=1
      AND json_extract(j.payload,'$.kind') IN ('voice','video','pipeline')
      AND json_extract(j.payload,'$.options.video_engine')='happywan'
      AND json_extract(j.payload,'$.options.happywan_mode')='audio_track'
      AND json_extract(j.payload,'$.diagnostics.uncertain_external_request') IS NOT 1
      AND json_extract(p.payload,'$.deleted_at') IS NULL
      AND (json_extract(j.payload,'$._lease') IS NULL OR COALESCE(json_extract(j.payload,'$._lease_until'),0)<=?)
    ORDER BY j.updated_at,j.id LIMIT 1`).bind(Date.now()).first();
  if(!row)return null;
  const request=new Request(origin+'/api/jobs/'+encodeURIComponent(row.id)+'/advance',{
    method:'POST',headers:{'Content-Type':'application/json'},body:'{}'
  });
  const response=await worker.fetch(request,env,ctx);
  if(!response.ok){
    await response.body?.cancel();
    throw Object.assign(new Error('Media queue advance failed'),{status:response.status});
  }
  const job=await response.json();
  return {id:row.id,status:job.status,phase:job.phase,
    completed:job.steps?.find(s=>s.kind===job.phase)?.completed||0};
}

export function startMediaQueue(context,{interval=3000}={}){
  let timer,current,stopped=false,previous='';
  async function tick(){
    if(stopped)return;
    let delay=interval;
    try{
      const result=await advanceMediaQueue(context);
      // Never put scripts, API keys, provider URLs or returned media in logs.
      const key=result&&JSON.stringify(result);
      if(key&&key!==previous)console.log('media-queue',key);
      previous=key;
    }catch(error){
      delay=15000;
      console.error('media-queue',error.status||error.name||'error');
    }finally{
      if(!stopped)schedule(delay);
    }
  }
  function schedule(delay){
    timer=setTimeout(()=>{current=tick();},delay);
    timer.unref();
  }
  schedule(interval);
  return async function stop(){
    stopped=true;
    clearTimeout(timer);
    await current;
  };
}
