import { CloudNoirCast } from './noir-cast.js';
import { CloudCharacterStyles } from './character-styles.js';
import { CloudXiaoduHuman } from './character-human.js';
import { CloudXiaoduComic } from './character-comic.js';
import { CloudXiaoduCinema, CloudSupportingCinema } from './character-cinema.js';

// Versioned character art. An appearance change never rewrites voice settings,
// finished projects, paid task snapshots, or their review/export revisions.
export const CloudAppearance = (() => {
  const migration = 'xiaodu_appearance_urban_v2_graphite';
  const versionId = 'xiaodu_urban_v2';
  const assetId = 'portrait_xiaodu_urban_graphite_v2';
  const url = '/media/seed/actors/xiaodu-urban-graphite-v2.png';
  const look = '焦糖棕色小熊，保留圆耳、头顶毛束、棕色眼睛、奶白口鼻和蓝金圆形胸章；腰腹收窄、四肢修长，利落的石墨黑立领短夹克、银色拉链、奶白圆领内搭、炭灰锥形长裤、奶白低帮运动鞋。服装不使用绿色或青绿色。保持参考图的同一张脸、轻巧体态和服装，不还原旧版宽腹马甲造型。';
  const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
  const withVersion = (actor, version) => ({...actor, active_visual_version_id:version.id,
    portrait_asset_id:version.portrait_asset_id, preview_asset_id:version.preview_asset_id,
    portrait_url:version.portrait_url, preview_url:version.preview_url, look:version.look});

  async function ensureLegacy(env, db) {
    if(await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(migration).first())return;
    const actor = await db.get(env,'actors','xiaodu');
    if(!actor)return;
    const assets = await db.list(env,'assets');
    const previousPortrait = assets.find(a=>a.id===actor.portrait_asset_id)||assets.find(a=>a.url===actor.portrait_url)||assets.find(a=>a.id==='portrait_xiaodu');
    const previousPreview = assets.find(a=>a.id===actor.preview_asset_id)||assets.find(a=>a.url===actor.preview_url)||previousPortrait;
    if(!previousPortrait||!previousPreview)fail(409,'小都原始形象记录缺失，尚未切换新形象。');
    const stamp=db.now();
    const original={id:'xiaodu_classic_v1',label:'经典形象 · v1',portrait_asset_id:previousPortrait.id,
      preview_asset_id:previousPreview.id,portrait_url:previousPortrait.url,preview_url:previousPreview.url,
      look:actor.look||'',created_at:actor.created_at||stamp};
    const current={id:versionId,label:'都市轻潮 · v2',portrait_asset_id:assetId,preview_asset_id:assetId,
      portrait_url:url,preview_url:url,look,created_at:stamp};
    const versions=[...(Array.isArray(actor.visual_versions)?actor.visual_versions:[])].filter(v=>v.id!==current.id);
    if(!versions.some(v=>v.id===original.id))versions.push(original);
    versions.push(current);
    const updated=db.stamp({...withVersion(actor,current),visual_versions:versions});
    const asset=db.stamp({id:assetId,name:'小都_石墨黑都市轻潮_v2.png',kind:'image',mime:'image/png',url,
      duration:0,width:1086,height:1448,size:1169674,sha256:'30d6063bb9ca450045e9b2224ca9575bed9f639d0dd80edc0b54a247453bcb12',
      origin:'character-version',actor_id:'xiaodu',visual_version_id:versionId,created_at:stamp});
    const results=await env.DB.batch([
      db.putStatement(env,'assets',asset,true),
      env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='actors' AND id='xiaodu' AND payload=? AND NOT EXISTS(SELECT 1 FROM metadata WHERE key=?)")
        .bind(JSON.stringify(updated),updated.updated_at,JSON.stringify(actor),migration),
      env.DB.prepare("INSERT OR IGNORE INTO metadata(key,value) SELECT ?,? WHERE EXISTS(SELECT 1 FROM records WHERE collection='actors' AND id='xiaodu' AND json_extract(payload,'$.active_visual_version_id')=?)")
        .bind(migration,stamp,versionId)
    ]);
    if(results[1].meta?.changes!==1&&!await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(migration).first())
      fail(409,'小都形象设置同时发生更新，请重新载入后继续。');
  }

  async function ensureUrban(env, db) {
    const rollout = 'cast_appearance_urban_v3';
    if(await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(rollout).first())return;
    await ensureLegacy(env, db);
    const assets = await db.list(env, 'assets');
    for(const style of CloudCharacterStyles) {
      const marker = `${rollout}_${style.id}`;
      if(await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(marker).first())continue;
      const actor = await db.get(env, 'actors', style.id);
      if(!actor)fail(409, `${style.name}的角色记录缺失，尚未切换新形象。`);
      const previousPortrait = assets.find(a=>a.id===actor.portrait_asset_id)||assets.find(a=>a.url===actor.portrait_url)||assets.find(a=>a.id===`portrait_${actor.id}`);
      const previousPreview = assets.find(a=>a.id===actor.preview_asset_id)||assets.find(a=>a.url===actor.preview_url)||previousPortrait;
      if(!previousPortrait||!previousPreview)fail(409, `${actor.name}的原始形象记录缺失，尚未切换新形象。`);
      const stamp=db.now(), currentId=`${actor.id}_urban_v3`, currentAssetId=`portrait_${actor.id}_urban_v3`;
      const original={id:`${actor.id}_classic_v1`,label:'经典形象 · v1',portrait_asset_id:previousPortrait.id,
        preview_asset_id:previousPreview.id,portrait_url:previousPortrait.url,preview_url:previousPreview.url,
        look:actor.look||'',created_at:actor.created_at||stamp};
      const current={id:currentId,label:actor.id==='xiaodu'?'女性小熊 · 潮流 v3':'潮流职场 · v3',
        portrait_asset_id:currentAssetId,preview_asset_id:currentAssetId,
        portrait_url:style.url,preview_url:style.url,look:style.look,created_at:stamp};
      const versions=[...(Array.isArray(actor.visual_versions)?actor.visual_versions:[])].filter(v=>v.id!==currentId);
      if(!versions.some(v=>v.id===original.id))versions.push(original);
      versions.push(current);
      const updated=db.stamp({...withVersion(actor,current),visual_versions:versions});
      const asset=db.stamp({id:currentAssetId,name:`${actor.name}_潮流_v3.webp`,kind:'image',mime:'image/webp',url:style.url,
        duration:0,width:style.width,height:style.height,size:style.size,sha256:style.sha256,
        origin:'character-version',actor_id:actor.id,visual_version_id:currentId,created_at:stamp});
      const results=await env.DB.batch([
        db.putStatement(env,'assets',asset,true),
        env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='actors' AND id=? AND payload=? AND NOT EXISTS(SELECT 1 FROM metadata WHERE key=?)")
          .bind(JSON.stringify(updated),updated.updated_at,actor.id,JSON.stringify(actor),marker),
        env.DB.prepare("INSERT OR IGNORE INTO metadata(key,value) SELECT ?,? WHERE EXISTS(SELECT 1 FROM records WHERE collection='actors' AND id=? AND json_extract(payload,'$.active_visual_version_id')=?)")
          .bind(marker,stamp,actor.id,currentId)
      ]);
      if(results[1].meta?.changes!==1&&!await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(marker).first())
        fail(409, `${actor.name}的形象设置同时发生更新，请重新载入后继续。`);
    }
    await env.DB.prepare('INSERT OR IGNORE INTO metadata(key,value) VALUES(?,?)').bind(rollout,db.now()).run();
  }

  async function ensureHuman(env, db) {
    const marker='xiaodu_appearance_human_v4';
    if(await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(marker).first())return;
    const actor=await db.get(env,'actors','xiaodu');
    if(!actor)fail(409,'小都角色记录缺失，尚未添加写实人像。');
    const style=CloudXiaoduHuman, stamp=db.now();
    const current={id:style.id,label:style.label,portrait_asset_id:style.asset_id,
      preview_asset_id:style.asset_id,portrait_url:style.url,preview_url:style.url,
      look:style.look,created_at:stamp};
    const versions=[...(Array.isArray(actor.visual_versions)?actor.visual_versions:[])].filter(v=>v.id!==style.id);
    versions.push(current);
    const updated=db.stamp({...withVersion(actor,current),visual_versions:versions});
    const asset=db.stamp({id:style.asset_id,name:style.name,kind:'image',mime:'image/webp',url:style.url,
      duration:0,width:style.width,height:style.height,size:style.size,sha256:style.sha256,
      origin:'character-version',actor_id:actor.id,visual_version_id:style.id,created_at:stamp});
    const results=await env.DB.batch([
      db.putStatement(env,'assets',asset,true),
      env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='actors' AND id='xiaodu' AND payload=? AND NOT EXISTS(SELECT 1 FROM metadata WHERE key=?)")
        .bind(JSON.stringify(updated),updated.updated_at,JSON.stringify(actor),marker),
      env.DB.prepare("INSERT OR IGNORE INTO metadata(key,value) SELECT ?,? WHERE EXISTS(SELECT 1 FROM records WHERE collection='actors' AND id='xiaodu' AND json_extract(payload,'$.active_visual_version_id')=?)")
        .bind(marker,stamp,style.id)
    ]);
    if(results[1].meta?.changes!==1&&!await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(marker).first())
      fail(409,'小都形象设置同时发生更新，请重新载入后继续。');
  }

  async function ensureVersion(env, db, style, marker, previous, member) {
    if(await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(marker).first())return;
    const actor=await db.get(env,'actors',style.actor_id||'xiaodu');
    if(!actor)fail(409,'角色记录缺失，尚未添加新形象。');
    const stamp=db.now();
    const current={id:style.id,label:style.label,portrait_asset_id:style.asset_id,preview_asset_id:style.asset_id,portrait_url:style.url,preview_url:style.url,look:style.look,identity_id:style.identity_id,approval_status:style.approval_status,logo_url:style.logo_url,created_at:stamp};
    const versions=[...(Array.isArray(actor.visual_versions)?actor.visual_versions:[])].filter(version=>version.id!==style.id);
    versions.push(current);
    // On upgrade, keep hand-selected portraits and custom artwork. Add the
    // new choice for these owners without silently replacing their selection.
    const activateNow=!previous||(
      actor.active_visual_version_id===previous.id&&actor.portrait_asset_id===previous.asset_id&&
      actor.portrait_url===previous.url&&actor.look===previous.look&&
      actor.preview_asset_id===previous.asset_id&&actor.preview_url===previous.url
    );
    const updated=db.stamp({...(activateNow?withVersion(actor,current):actor),visual_versions:versions,
      ...(member?CloudNoirCast.register(actor,member):{}),
      ...(style.identity_id?{brand_identity_id:style.identity_id}:{})});
    const asset=db.stamp({id:style.asset_id,name:style.name,kind:'image',mime:style.mime||'image/webp',url:style.url,duration:0,width:style.width,height:style.height,size:style.size,sha256:style.sha256,origin:'character-version',actor_id:actor.id,visual_version_id:style.id,approval_status:style.approval_status,created_at:stamp});
    const results=await env.DB.batch([
      db.putStatement(env,'assets',asset,true),
      ...(member?[db.putStatement(env,'assets',db.stamp({...member.sample,created_at:stamp}),true)]:[]),
      env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='actors' AND id=? AND payload=? AND NOT EXISTS(SELECT 1 FROM metadata WHERE key=?)").bind(JSON.stringify(updated),updated.updated_at,actor.id,JSON.stringify(actor),marker),
      env.DB.prepare("INSERT OR IGNORE INTO metadata(key,value) SELECT ?,? WHERE EXISTS(SELECT 1 FROM records WHERE collection='actors' AND id=? AND payload=?)").bind(marker,stamp,actor.id,JSON.stringify(updated))
    ]);
    if(results[member?2:1].meta?.changes!==1&&!await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(marker).first())fail(409,'角色形象同时发生更新，请重新载入后继续。');
  }
  async function ensure(env, db) {
    await ensureUrban(env, db);
    // Independent marker: an existing v3 rollout must not skip the v4 addition.
    await ensureHuman(env, db);
    await ensureVersion(env,db,CloudXiaoduComic,'xiaodu_appearance_comic_v5');
    await ensureVersion(env,db,CloudXiaoduCinema,'xiaodu_appearance_cinema_v6',CloudXiaoduComic);
    for(const style of CloudSupportingCinema){
      const prior=CloudCharacterStyles.find(s=>s.id===style.actor_id),id=style.actor_id+'_urban_v3';
      await ensureVersion(env,db,style,'cast_appearance_'+style.id,{...prior,id,asset_id:'portrait_'+id});
    }
  }

  async function activate(env, db, actorId, payload) {
    if(!payload||typeof payload!=='object'||Array.isArray(payload)||Object.keys(payload).some(k=>!['version_id','expected_active_id'].includes(k)))fail(400,'形象切换参数无效。');
    if(typeof payload.version_id!=='string'||typeof payload.expected_active_id!=='string')fail(428,'请从角色页面选择形象版本后重试。');
    const actor=await db.get(env,'actors',actorId);
    if(!actor)fail(404,'角色不存在。');
    const version=actor.visual_versions?.find(v=>v.id===payload.version_id);
    if(!version)fail(404,'该角色形象版本不存在。');
    if(actor.active_visual_version_id!==payload.expected_active_id)fail(409,'当前形象已被修改，请重新载入后再选择。');
    if(actor.active_visual_version_id===version.id)return actor;
    for(const id of new Set([version.portrait_asset_id,version.preview_asset_id])){
      const asset=await db.get(env,'assets',id);
      if(!asset||asset.kind!=='image'||asset.actor_id!==actor.id)fail(409,'形象素材不可用，尚未切换。');
    }
    const updated=db.stamp(withVersion(actor,version));
    const result=await env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='actors' AND id=? AND payload=?")
      .bind(JSON.stringify(updated),updated.updated_at,actor.id,JSON.stringify(actor)).run();
    if(result.meta?.changes!==1)fail(409,'角色设置同时发生更新，请重新载入后重试。');
    return updated;
  }
  async function ensureEnsemble(env,db){
    const key='cast_noir_v8';
    if(await env.DB.prepare('SELECT value FROM metadata WHERE key=?').bind(key).first())return;
    for(const member of CloudNoirCast.entries){
      const {id,visual,original}=member;
      const legacy=CloudCharacterStyles.find(c=>c.id===id);
      const prior=id==='xiaodu'?CloudXiaoduCinema:CloudSupportingCinema.find(c=>c.actor_id===id)||
        (legacy?{...legacy,id:id+'_urban_v3',asset_id:'portrait_'+id+'_urban_v3'}:
        {id:original.active_visual_version_id,asset_id:original.portrait_asset_id,url:original.portrait_url,look:original.look});
      await ensureVersion(env,db,visual,key+'_'+id,prior,member);
    }
    await env.DB.prepare("INSERT OR IGNORE INTO metadata(key,value) VALUES(?,?)").bind(key,db.now()).run();
  }
  return {ensure,ensureEnsemble,activate};
})();
