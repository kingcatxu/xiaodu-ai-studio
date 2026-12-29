import { CloudDB } from './db.js';

// A private, opt-in copy. Keep it out of project payloads, versions, public
// exports, approvals and bootstrap. Each workspace has its own records store.
export const CloudNoteSnapshots = (() => {
  const fail=(status,message)=>{throw CloudDB.error(status,message);};
  const conflict=()=>fail(409,'作品或备份已变化，请重新读取后再操作。');
  const fields=['id','text','done','start','end','row'];
  const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
    Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
  const point=n=>Number.isSafeInteger(n)&&n>=0&&n<=86400000;

  function validNotes(notes){
    if(!Array.isArray(notes)||notes.length>250)return false;
    const ids=new Set();
    for(const note of notes){
      if(!exact(note,fields))return false;
      const {id,text,done,start,end,row}=note;
      if(typeof id!=='string'||!id.trim()||id.length>128||/[\p{Cc}\p{Cs}]/u.test(id)||ids.has(id)||
         typeof text!=='string'||!text.trim()||text.length>800||/[\0\p{Cs}]/u.test(text)||typeof done!=='boolean')return false;
      ids.add(id);
      if(row===null){
        if(!point(start)||end!==null&&(!point(end)||end<=start))return false;
      }else if(!point(row)||start!==null||end!==null)return false;
    }
    return true;
  }
  function filmURL(url){
    if(typeof url!=='string'||!/^\/media\/(?:outputs|uploads)\//u.test(url))return false;
    try{
      const path=decodeURIComponent(url.slice(7));
      return !/[?#%\\\u0000-\u001f]/u.test(path)&&path.split('/').every(s=>s&&s!=='.'&&s!=='..');
    }catch{return false;}
  }
  const filmReady=`j.collection='jobs' AND json_extract(j.payload,'$.status')='completed'
    AND (json_extract(j.payload,'$.kind')='render' OR json_extract(j.payload,'$.options.video_engine')='happywan')
    AND COALESCE(json_extract(j.payload,'$.result.stale'),0)=0
    AND CAST(json_extract(j.payload,'$.result.output_revision') AS TEXT)=?`;
  const lookup=`SELECT json_extract(p.payload,'$.revision') AS revision,
      json_extract(p.payload,'$.deleted_at') AS deleted, n.payload AS snapshot,
      json_extract(j.payload,'$.project_id') AS owner,
      CASE WHEN ${filmReady} THEN json_extract(j.payload,'$.result.video_url') END AS url
    FROM records AS p
    LEFT JOIN records AS j ON j.collection='jobs' AND j.id=?
    LEFT JOIN records AS n ON n.collection='note_snapshots' AND n.id=?
    WHERE p.collection='projects' AND p.id=?`;
  const guard=` AND EXISTS(SELECT 1 FROM records AS j WHERE ${filmReady}
    AND j.id=? AND json_extract(j.payload,'$.project_id')=? AND json_extract(j.payload,'$.result.video_url')=?)`;

  function target(project,params){
    const rev=params.get('revision'),revision=Number(rev),output=params.get('output')??'';
    if(!/^(0|[1-9]\d*)$/.test(rev)||!Number.isSafeInteger(revision)||!/^[\w.-]{0,128}$/.test(output)||
       params.getAll('revision').length!==1||params.getAll('output').length>1||
       [...params.keys()].some(key=>key!=='revision'&&key!=='output'))fail(400,'请核对作品版本和成片编号。');
    return {project,revision,output,id:JSON.stringify([project,revision,output])};
  }
  function active(row){
    if(!row)fail(404,'未找到作品。');
    if(row.deleted)fail(410,'作品已删除，请先恢复。');
  }
  // Check project state and backup in a single read. An archived copy may
  // outlive the media job, but its key is still scoped to this exact project.
  async function load(env,{id,project,revision,output},archived=false){
    const row=await env.DB.prepare(lookup).bind(String(revision),archived?'':output,id,project).first();
    active(row);
    if(archived){
      if(revision>row.revision||row.snapshot===null)fail(404,'未找到这份历史备份。');
    }else if(row.revision!==revision)conflict();
    else if(output){
      if(row.owner!==project)fail(404,'未找到这部作品的成片。');
      if(!filmURL(row.url))fail(409,'成片与当前版本不符，请重新打开作品。');
    }
    if(row.snapshot===null)return {previous:{version:0,notes:[],updated_at:''},revision,url:row.url};
    const {version,notes,updated_at}=JSON.parse(row.snapshot);
    if(!Number.isSafeInteger(version)||version<1||typeof updated_at!=='string'||!validNotes(notes))
      fail(409,'这份备份无法读取，请先导出本机笔记。');
    if(archived&&!notes.length)fail(404,'这份历史备份已删除。');
    return {previous:{version,notes,updated_at},revision:row.revision,url:archived?null:row.url};
  }
  async function write(env,{id,project,output},{previous,revision,url},input,remove){
    if(!exact(input,remove?['version']:['version','notes'])||!Number.isSafeInteger(input.version)||input.version<0)
      fail(400,'请提交当前备份版本和笔记内容。');
    if(previous.version!==input.version||previous.version>=Number.MAX_SAFE_INTEGER)conflict();
    if(remove&&!previous.notes.length)fail(404,'这版还没有备份。');
    if(!remove&&(!validNotes(input.notes)||!input.notes.length))
      fail(400,'请检查笔记内容和时间。每版可存 1 至 250 条，每条最多 800 字。');

    // A tombstone drops all text, but keeps the version monotonic. Recheck the
    // project and film atomically with the write, even if reading the body was slow.
    const next={version:previous.version+1,notes:remove?[]:input.notes,updated_at:CloudDB.now()};
    const json=JSON.stringify(next),time=next.updated_at;
    const scope="EXISTS(SELECT 1 FROM records WHERE collection='projects' AND id=? AND json_extract(payload,'$.revision')=? AND json_extract(payload,'$.deleted_at') IS NULL)";
    const args=[project,revision];
    const film=output&&url?guard:'';
    if(film)args.push(String(revision),output,project,url);
    const statement=previous.version===0
      ?env.DB.prepare("INSERT OR IGNORE INTO records(collection,id,payload,created_at,updated_at) SELECT 'note_snapshots',?,?,?,? WHERE "+scope+film)
        .bind(id,json,time,time,...args)
      :env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='note_snapshots' AND id=? AND json_extract(payload,'$.version')=? AND "+scope+film)
        .bind(json,time,id,previous.version,...args);
    if((await statement.run()).meta?.changes!==1)conflict();
    return next;
  }
  async function route(env,method,project,params,read){
    if(!['GET','PUT','DELETE'].includes(method))fail(405,'请使用 GET、PUT 或 DELETE。');
    const key=target(project,params),state=await load(env,key);
    if(method==='GET')return state.previous;
    return write(env,key,state,await read(),method==='DELETE');
  }
  // Never send note text, a media URL or an unrelated project's data in the
  // index. Restrict the scan to this project's canonical JSON tuple prefix.
  const index=`SELECT json_extract(p.payload,'$.revision') AS revision,
      json_extract(p.payload,'$.deleted_at') AS deleted,n.id,n.updated_at,
      json_extract(n.payload,'$.version') AS version,json_array_length(n.payload,'$.notes') AS count
    FROM records AS p
    LEFT JOIN records AS n ON n.collection='note_snapshots' AND n.id>=? AND n.id<?
      AND n.id<>? AND json_extract(n.id,'$[1]')<=? AND json_array_length(n.payload,'$.notes')>0
    WHERE p.collection='projects' AND p.id=?
    ORDER BY n.updated_at DESC,n.id DESC LIMIT 100`;
  async function archive(env,method,project,item,params,read){
    if(method!=='GET'&&!(item&&method==='DELETE'))fail(405,'历史备份只能查看或删除。');
    const key=target(project,params);
    if(item){
      const state=await load(env,key,true);
      if(method==='GET')return state.previous;
      return write(env,key,state,await read(),true);
    }
    // Valid keys start with [<JSON project ID>,<decimal revision>,...].
    const prefix='['+JSON.stringify(project)+',';
    const {results}=await env.DB.prepare(index).bind(prefix+'0',prefix+':',key.id,key.revision,project).all();
    active(results[0]);
    if(results[0].revision!==key.revision)conflict();
    const items=results.filter(row=>row.id).map(({id,version,updated_at,count})=>{
      const [,revision,output]=JSON.parse(id);
      return {revision,output,version,updated_at,count};
    });
    return {items};
  }
  return {route,archive};
})();
