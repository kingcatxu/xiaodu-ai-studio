import { CloudDB } from './db.js';

// Only the edit decisions live here. Saving a draft never changes a film,
// a project revision, an approval or the reviewer's notes.
export const CloudReviewCuts = (() => {
  const fail=(status,message)=>{throw CloudDB.error(status,message);};
  const conflict=()=>fail(409,'作品或剪辑草稿已变化，请重新读取后再操作。');
  const exact=(obj,keys)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
    Object.keys(obj).length===keys.length&&keys.every(k=>Object.hasOwn(obj,k));
  const validId=id=>typeof id==='string'&&/^[\w.-]{1,128}$/.test(id);

  function validate({duration,cuts}){
    if(!Number.isSafeInteger(duration)||duration<=0||duration>86400000||
       !Array.isArray(cuts)||!cuts.length||cuts.length>100)
      fail(400,'请核对原片时长，每份草稿可存 1 至 100 个剪口。');
    const seen=new Set();
    for(const cut of cuts){
      if(!exact(cut,['id','start','end'])||!validId(cut.id)||seen.has(cut.id)||
         !Number.isSafeInteger(cut.start)||!Number.isSafeInteger(cut.end)||
         cut.start<0||cut.start>=cut.end||cut.end>duration)
        fail(400,'请检查剪口编号和起止时间，剪口不能超出原片。');
      seen.add(cut.id);
    }
    // Count overlaps once, preserve even a 1 ms gap, keep the editor's order.
    let kept=duration,last=0;
    for(const {start,end} of [...cuts].sort((a,b)=>a.start-b.start)){
      kept-=Math.max(0,end-Math.max(start,last));
      last=Math.max(last,end);
    }
    if(kept<500)fail(400,'剪完至少要保留半秒，请缩短要剪掉的片段。');
  }

  function target(project,params){
    const rev=params.get('revision'),revision=Number(rev),output=params.get('output');
    if(params.size!==2||!/^(0|[1-9]\d*)$/.test(rev)||!Number.isSafeInteger(revision)||!validId(output))
      fail(400,'请核对作品版本和成片编号。');
    return {project,revision,output,id:JSON.stringify([project,revision,output])};
  }
  const ready=`json_extract(j.payload,'$.status')='completed'
    AND (json_extract(j.payload,'$.kind')='render' OR json_extract(j.payload,'$.options.video_engine')='happywan')
    AND COALESCE(json_extract(j.payload,'$.result.stale'),0)=0
    AND CAST(json_extract(j.payload,'$.result.output_revision') AS TEXT)=?`;
  const lookup=`SELECT json_extract(p.payload,'$.revision') AS revision,
      json_extract(p.payload,'$.deleted_at') AS deleted,d.payload AS draft,
      json_extract(j.payload,'$.project_id') AS owner,
      CASE WHEN ${ready} THEN json_extract(j.payload,'$.result.video_url') END AS url
    FROM records AS p
    LEFT JOIN records AS j ON j.collection='jobs' AND j.id=?
    LEFT JOIN records AS d ON d.collection='review_cuts' AND d.id=?
    WHERE p.collection='projects' AND p.id=?`;
  const guard=`EXISTS(SELECT 1 FROM records AS p JOIN records AS j ON json_extract(j.payload,'$.project_id')=p.id
    WHERE p.collection='projects' AND p.id=? AND json_extract(p.payload,'$.revision')=?
    AND json_extract(p.payload,'$.deleted_at') IS NULL AND j.collection='jobs' AND j.id=?
    AND ${ready} AND json_extract(j.payload,'$.result.video_url')=?)`;

  async function load(env,{project,revision,output,id}){
    const row=await env.DB.prepare(lookup).bind(String(revision),output,id,project).first();
    if(!row)fail(404,'未找到作品。');
    if(row.deleted)fail(410,'作品已删除，请先恢复。');
    if(row.revision!==revision)conflict();
    if(row.owner!==project)fail(404,'未找到这部作品的成片。');
    if(typeof row.url!=='string'||!/^\/media\/(?:outputs|uploads)\/[\w./-]+$/.test(row.url)||
       row.url.slice(7).split('/').some(s=>!s||s==='.'||s==='..'))
      fail(409,'成片与当前版本不符，请重新打开作品。');
    const empty={version:0,duration:0,cuts:[],updated_at:''};
    if(row.draft===null)return {url:row.url,draft:empty};
    try{
      const {version,duration,cuts,updated_at}=JSON.parse(row.draft);
      if(!Number.isSafeInteger(version)||version<1||typeof updated_at!=='string')conflict();
      if(duration!==0||!Array.isArray(cuts)||cuts.length)validate({duration,cuts});
      return {url:row.url,draft:{version,duration,cuts,updated_at}};
    }catch{fail(409,'无法读取这份剪辑草稿，请保留本机修改。');}
  }

  async function route(env,method,project,params,read){
    if(!['GET','PUT','DELETE'].includes(method))fail(405,'请使用 GET、PUT 或 DELETE。');
    const key=target(project,params);
    const {url,draft}=await load(env,key);
    if(method==='GET')return draft;
    const input=await read(),remove=method==='DELETE';
    if(!exact(input,remove?['version']:['version','duration','cuts'])||
       !Number.isSafeInteger(input.version)||input.version<0)fail(400,'请核对草稿版本和剪口。');
    if(input.version!==draft.version||draft.version===Number.MAX_SAFE_INTEGER)conflict();
    if(remove&&!draft.cuts.length)fail(404,'这版还没有剪辑草稿。');
    if(!remove)validate(input);

    // Retain a version on deletion so a stale writer cannot recreate the draft.
    // The final statement rechecks both film and project even after a slow PUT.
    const stamp=CloudDB.now();
    const next={version:draft.version+1,duration:remove?0:input.duration,cuts:remove?[]:input.cuts,updated_at:stamp};
    const payload=JSON.stringify(next),args=[project,key.revision,key.output,String(key.revision),url];
    const statement=draft.version===0
      ?env.DB.prepare("INSERT OR IGNORE INTO records(collection,id,payload,created_at,updated_at) SELECT 'review_cuts',?,?,?,? WHERE "+guard)
        .bind(key.id,payload,stamp,stamp,...args)
      :env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='review_cuts' AND id=? AND json_extract(payload,'$.version')=? AND "+guard)
        .bind(payload,stamp,key.id,draft.version,...args);
    if((await statement.run()).meta?.changes!==1)conflict();
    return next;
  }
  return {route};
})();
