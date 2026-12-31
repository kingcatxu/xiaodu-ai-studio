import { CloudDB } from './db.js';

// One explicit comparison bookmark per project in the signed-in workspace.
// Nothing is written by playback or by reading a stale bookmark.
export const CloudFilmPlace=(()=>{
  const fail=(status,message)=>{throw CloudDB.error(status,message);};
  const fields=['asset_id','other_id','at_ms','revision'];
  const filmId=id=>typeof id==='string'&&/^asset_\w{1,100}$/.test(id);
  function valid(value){
    return value&&filmId(value.asset_id)&&filmId(value.other_id)&&value.asset_id!==value.other_id&&
      Number.isSafeInteger(value.revision)&&value.revision>0&&
      Number.isSafeInteger(value.at_ms)&&value.at_ms>=0&&value.at_ms<86400000;
  }
  async function film(env,project,revision,id){
    const row=await env.DB.prepare("SELECT payload FROM records WHERE collection='assets' AND id=?").bind(id).first();
    if(!row)return null;
    const a=JSON.parse(row.payload),key='uploads/'+id+'.mp4';
    const savedRevision=Object.hasOwn(a,'reference_revision')?a.reference_revision:1;
    if(a.id!==id||a.origin!=='upload'||a.reference_project_id!==project||savedRevision!==revision||
       a.kind!=='video'||a.mime!=='video/mp4'||a.url!=='/media/'+key||a.deleted_at||
       !Number.isFinite(a.duration)||a.duration<=0||a.duration>86400)return null;
    const file=await env.BUCKET.head(key);
    if(!file?.size||file.httpMetadata?.contentType!=='video/mp4')return null;
    return {payload:row.payload,duration:Math.round(a.duration*1000)};
  }
  async function route(env,project,method,read){
    if(method!=='GET'&&method!=='PUT')fail(405,'请使用 GET 或 PUT。');
    const save=method==='PUT',input=save?await read():null;
    if(save&&(!valid(input)||Array.isArray(input)||Object.keys(input).length!==fields.length||
       !fields.every(k=>Object.hasOwn(input,k))))fail(400,'请核对两版成片、稿号和播放位置。');
    const row=await env.DB.prepare(`SELECT json_extract(p.payload,'$.revision') AS revision,
        json_extract(p.payload,'$.deleted_at') AS deleted,b.payload AS bookmark
      FROM records p LEFT JOIN records b ON b.collection='film_places' AND b.id=p.id
      WHERE p.collection='projects' AND p.id=?`).bind(project).first();
    if(!row)fail(404,'未找到这部作品。');
    if(row.deleted)fail(410,'作品已移入回收站，请先恢复。');
    const mark=save?input:JSON.parse(row.bookmark||'null');
    if(!valid(mark)||mark.revision!==row.revision){
      if(save)fail(409,'作品已改稿，请重新打开成片。');
      return {place:null};
    }
    const {asset_id,other_id,at_ms,revision}=mark;
    const [a,b]=await Promise.all([asset_id,other_id].map(id=>film(env,project,revision,id)));
    if(!a||!b||at_ms>=Math.min(a.duration,b.duration)){
      if(!save)return {place:null};
      if(!a||!b)fail(409,'有一版成片不可用，请重新选择。');
      fail(400,'请选两版都能播放的位置。');
    }
    const updated_at=save?CloudDB.now():mark.updated_at;
    const place={asset_id,other_id,at_ms,revision,updated_at};
    if(save){
      // Recheck both assets and the creative revision after storage I/O.
      const result=await env.DB.prepare(`INSERT INTO records(collection,id,payload,created_at,updated_at)
        SELECT 'film_places',?,?,?,? WHERE EXISTS (
          SELECT 1 FROM records WHERE collection='projects' AND id=?
          AND json_extract(payload,'$.revision')=? AND json_extract(payload,'$.deleted_at') IS NULL)
        AND EXISTS (SELECT 1 FROM records WHERE collection='assets' AND id=? AND payload=?)
        AND EXISTS (SELECT 1 FROM records WHERE collection='assets' AND id=? AND payload=?)
        ON CONFLICT(collection,id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at`)
        .bind(project,JSON.stringify(place),updated_at,updated_at,project,revision,
          asset_id,a.payload,other_id,b.payload).run();
      if(result.meta?.changes!==1)fail(409,'作品或成片刚有变化，请重新打开。');
    }
    return {place};
  }
  return {route};
})();
