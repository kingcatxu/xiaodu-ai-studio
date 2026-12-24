import { CloudSeed } from './seed.js';
import { CloudGuestCast } from './guest-cast.js';
import { CloudAppearance } from './appearance.js';
import { CloudWorkflow } from './workflow.js';

// All SQL tables are provisioned by the committed Sites D1 migration.
export const CloudDB = (() => {
  const clone = value => JSON.parse(JSON.stringify(value));
  const now = () => new Date().toISOString();
  const uid = prefix => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;
  const error = (status, message) => Object.assign(new Error(message), { status });
  function database(env) {
    if (!env?.DB) throw error(503, '站点数据库尚未连接，请稍后重试。');
    return env.DB;
  }
  async function get(env, collection, id) {
    const row = await database(env).prepare('SELECT payload FROM records WHERE collection=? AND id=?').bind(collection, id).first();
    return row ? JSON.parse(row.payload) : null;
  }
  async function list(env, collection) {
    const rows = await database(env).prepare('SELECT payload FROM records WHERE collection=? ORDER BY created_at DESC,id').bind(collection).all();
    return (rows.results || []).map(row => JSON.parse(row.payload));
  }
  function stamp(value) {
    const next = clone(value);
    if (!next.id || typeof next.id !== 'string') throw error(400, '记录缺少 ID。');
    next.created_at ||= now();
    next.updated_at = now();
    return next;
  }
  function putStatement(env, collection, value, ignore = false) {
    return database(env).prepare(ignore
      ? 'INSERT OR IGNORE INTO records(collection,id,payload,created_at,updated_at) VALUES(?,?,?,?,?)'
      : 'INSERT INTO records(collection,id,payload,created_at,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(collection,id) DO UPDATE SET payload=excluded.payload,updated_at=excluded.updated_at')
      .bind(collection, value.id, JSON.stringify(value), value.created_at, value.updated_at);
  }
  async function put(env, collection, value) {
    const record = stamp(value);
    await putStatement(env, collection, record).run();
    return record;
  }
  async function batchPut(env, entries) {
    const records = entries.map(({ collection, value }) => ({ collection, value: stamp(value) }));
    if (records.length) await database(env).batch(records.map(({ collection, value }) => putStatement(env, collection, value)));
    return records.map(record => record.value);
  }
  async function del(env, collection, id) {
    const result = await database(env).prepare('DELETE FROM records WHERE collection=? AND id=?').bind(collection, id).run();
    return (result.meta?.changes || 0) > 0;
  }
  function projectContent(project) {
    const visualOnly = new Set(['theme','safe_area','timeline_zoom','playhead','library_collapsed']);
    const fields = ['name','format','topic_id','width','height','fps','script','scenes','clips'];
    const value = Object.fromEntries(fields.map(key => [key,key === 'topic_id' ? project[key] || null : project[key]]));
    value.settings = Object.fromEntries(Object.entries(project.settings || {}).filter(([key]) => !visualOnly.has(key)));
    const stable = item => Array.isArray(item) ? item.map(stable) : item && typeof item === 'object' ? Object.fromEntries(Object.keys(item).sort().map(key => [key,stable(item[key])])) : item;
    return JSON.stringify(stable(value));
  }
  async function updateProject(env, id, patch, expectedRevision, contentChange = true, seriesEdit = false) {
    const current = await get(env, 'projects', id);
    if (!current) throw error(404, '项目不存在。');
    if (current.deleted_at) throw error(410, '作品已移入已删除，请先恢复后再操作。');
    if (!Number.isInteger(expectedRevision) || expectedRevision !== current.revision) throw error(409, '项目已被其他操作修改，请重新载入后再保存。');
    const next = { ...current };
    const protectedFields = new Set(['id', 'revision', 'created_at', 'updated_at', 'review_status', 'deleted_at', 'workflow']);
    for (const [key, value] of Object.entries(patch)) if (!protectedFields.has(key)) next[key] = key === 'topic_id' && !value ? null : clone(value);
    // Story notes have an independent revision. A restore, media edit or
    // older tab can change the work without reverting its series lineage.
    if(seriesEdit){
      if(patch.settings?.series_version!==(current.settings?.series_version||0)+1)
        throw error(409,'系列设定已变更，请刷新再保存。');
    }else if(patch.settings){
      for(const key of ['series','series_version']){
        if(Object.hasOwn(current.settings||{},key))next.settings[key]=clone(current.settings[key]);
        else delete next.settings[key];
      }
    }
    // Empty topic links and editor-only preferences do not change the produced content.
    // Keep the revision CAS above even when a client submits an equivalent full snapshot.
    CloudWorkflow.reconcile(current,next);
    const changed = contentChange && projectContent(next) !== projectContent(current);
    if (changed) {
      next.revision += 1;
      next.review_status = 'pending';
    }
    next.updated_at = now();
    // Review decisions have their own lifecycle and may change without a new
    // creative revision. A whole-project save must not resurrect a withdrawn
    // approval or overwrite a concurrently accepted rewrite requirement.
    const currentPayload=JSON.stringify(current);
    const update = database(env).prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='projects' AND id=? AND CAST(json_extract(payload,'$.revision') AS INTEGER)=? AND json_extract(payload,'$.deleted_at') IS NULL AND payload=?")
      .bind(JSON.stringify(next), next.updated_at, id, expectedRevision, currentPayload);
    let result;
    if(changed && CloudWorkflow.enabled(current)) {
      const version=stamp({id:`${id}_auto_r${current.revision}`,project_id:id,project_revision:current.revision,label:`自动保存 · 第 ${current.revision} 稿`,snapshot:current,automatic:true});
      const archive=database(env).prepare("INSERT OR IGNORE INTO records(collection,id,payload,created_at,updated_at) SELECT 'versions',?,?,?,? WHERE EXISTS(SELECT 1 FROM records WHERE collection='projects' AND id=? AND CAST(json_extract(payload,'$.revision') AS INTEGER)=? AND json_extract(payload,'$.deleted_at') IS NULL AND payload=?)").bind(version.id,JSON.stringify(version),version.created_at,version.updated_at,id,expectedRevision,currentPayload);
      const results=await database(env).batch([archive,update]);result=results[1];
    } else result=await update.run();
    if (result.meta?.changes !== 1) throw error(409, '项目保存时发生版本冲突，请重新载入。');
    return next;
  }
  async function setProjectDeleted(env, id, expectedRevision, deleted, {stopPendingExports=false}={}) {
    const current = await get(env, 'projects', id);
    if (!current) throw error(404, '作品不存在。');
    if (!Number.isInteger(expectedRevision) || expectedRevision !== current.revision) throw error(409, '作品版本已变化，请刷新后再操作。');
    if (Boolean(current.deleted_at) === deleted) return current;
    // Trash is a lifecycle action, not a content edit: leave revision and review
    // unchanged so restoring preserves every existing output/version link.
    const next = {...current, updated_at:now()};
    if (deleted) next.deleted_at = next.updated_at; else delete next.deleted_at;
    const guard = deleted ? ` AND NOT EXISTS (
      SELECT 1 FROM records AS jobs WHERE jobs.collection='jobs' AND json_extract(jobs.payload,'$.project_id')=?
      AND (json_extract(jobs.payload,'$.status') IN ('queued','running')
        OR (?=0 AND json_extract(jobs.payload,'$.result.awaiting_browser_render')=1 AND json_extract(jobs.payload,'$.status') NOT IN ('cancelled','failed')))
    )` : '';
    const db=database(env), nextPayload=JSON.stringify(next);
    const update=db.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='projects' AND id=? AND payload=?" + guard)
      .bind(nextPayload,next.updated_at,id,JSON.stringify(current),...(deleted ? [id,stopPendingExports?1:0] : []));
    let result;
    if (deleted && stopPendingExports) {
      // Bootstrap can omit old jobs. Stop all completed waits in the same
      // transaction, and only after this exact project update succeeded.
      const stop=db.prepare(`UPDATE records SET payload=json_set(payload,
        '$.result.awaiting_browser_render',json('false'),'$.phase','export_cancelled',
        '$.message',?,'$.updated_at',?),updated_at=?
        WHERE collection='jobs' AND json_extract(payload,'$.project_id')=?
          AND json_extract(payload,'$.status')='completed' AND json_extract(payload,'$.result.awaiting_browser_render')=1
          AND EXISTS(SELECT 1 FROM records WHERE collection='projects' AND id=? AND payload=?)`)
        .bind('已停止等待自动导出，恢复作品后可手动导出。',next.updated_at,next.updated_at,id,id,nextPayload);
      [result]=await db.batch([update,stop]);
    } else result=await update.run();
    if (result.meta?.changes !== 1) {
      if (deleted) {
        const jobs=(await list(env,'jobs')).filter(job=>job.project_id===id);
        if (jobs.some(job=>['queued','running'].includes(job.status))) throw error(409,'作品仍在制作，请先完成或停止任务后再删除。');
        if (!stopPendingExports && jobs.some(job=>job.result?.awaiting_browser_render && !['cancelled','failed'].includes(job.status))) throw error(409,'作品正在等待导出，请先完成或停止导出后再删除。');
      }
      throw error(409, '作品状态已变化，请刷新后再操作。');
    }
    return next;
  }
  function conversationFields(record) {
    return {
      conversation_title:typeof record?.title==='string'&&record.title?record.title:null,
      pinned_at:typeof record?.pinned_at==='string'&&record.pinned_at?record.pinned_at:null,
      conversation_version:Number.isInteger(record?.version)?record.version:0,
      conversation_updated_at:record?.updated_at||null
    };
  }
  async function updateConversation(env, id, patch, expectedVersion) {
    const project=await get(env,'projects',id);
    if(!project)throw error(404,'对话不存在。');
    if(project.deleted_at)throw error(410,'对话已删除，请先恢复后再操作。');
    const previous=await get(env,'conversation_metadata',id),version=previous?.version||0;
    if(!Number.isInteger(expectedVersion)||expectedVersion!==version)throw error(409,'这条对话的标题或置顶状态已更新，请刷新后重试。');
    const title='title' in patch?patch.title:previous?.title||null;
    const pinned='pinned' in patch?patch.pinned:Boolean(previous?.pinned_at);
    if(title===(previous?.title||null)&&pinned===Boolean(previous?.pinned_at))return conversationFields(previous);
    const timestamp=now(),next={
      id,project_id:id,title,pinned_at:pinned?previous?.pinned_at||timestamp:null,
      version:version+1,created_at:previous?.created_at||timestamp,updated_at:timestamp
    };
    // Conversation labels are independent of production content. Writing a
    // separate record lets a model save its result concurrently without
    // erasing the owner's title or causing a false creative revision conflict.
    const active="EXISTS(SELECT 1 FROM records WHERE collection='projects' AND id=? AND json_extract(payload,'$.deleted_at') IS NULL)";
    const write=previous
      ?database(env).prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='conversation_metadata' AND id=? AND payload=? AND "+active).bind(JSON.stringify(next),timestamp,id,JSON.stringify(previous),id)
      :database(env).prepare("INSERT OR IGNORE INTO records(collection,id,payload,created_at,updated_at) SELECT 'conversation_metadata',?,?,?,? WHERE "+active).bind(id,JSON.stringify(next),next.created_at,timestamp,id);
    const result=await write.run();
    if(result.meta?.changes!==1){
      const latest=await get(env,'projects',id);
      if(!latest)throw error(404,'对话不存在。');
      if(latest.deleted_at)throw error(410,'对话已删除，请先恢复后再操作。');
      throw error(409,'这条对话的标题或置顶状态已更新，请刷新后重试。');
    }
    return conversationFields(next);
  }
  function createProject(name = '未命名项目', format = '口播') {
    return {
      id: uid('project'), cast_edition:8, name, format, topic_id: null, width: 1080, height: 1920, fps: 25, revision: 1,
      script: { title: name, hook: '', body: '', cta: '', source_ids: [], mode: 'manual' },
      scenes: [], clips: [], settings: { theme: 'dark', safe_area: true, auto_caption: true, brand_mark: false },
      review_status: 'pending', created_at: now(), updated_at: now()
    };
  }
  const guestMarker='cast_recurring_guests_v1';
  async function ensureGuestCast(env) {
    // The old seed marker already exists in established studios. Add only
    // the seven new actor/portrait pairs and a marker in one transaction.
    // Keeping existing IDs intact also protects an interrupted rollout or
    // a user-edited voice when two bootstrap requests arrive together.
    const db=database(env);
    if(await db.prepare('SELECT value FROM metadata WHERE key=?').bind(guestMarker).first())return;
    const statements=[];
    for(const collection of ['assets','actors']){
      for(const row of CloudGuestCast[collection])statements.push(putStatement(env,collection,stamp(row),true));
    }
    statements.push(db.prepare('INSERT OR IGNORE INTO metadata(key,value) VALUES(?,?)').bind(guestMarker,now()));
    await db.batch(statements);
  }
  // Copy only bundled, unbranded starter portraits. Never read the owner's
  // database or apply XiaoDu-specific character migrations to a company.
  const companyCast=[
    ['hrNing','xiaodu','小禾','主讲人','像跟朋友聊天一样，把一件事讲清楚。'],
    ['founderZhe','owner','阿远','搭档','遇到不明白的地方就问，别替别人下结论。'],
    ['producerSong','guestSong','宋然','访谈嘉宾','先听完对方的话，再说自己亲身遇到的事。'],
    ['chefZhou','guestZhou','老周','生活达人','边做边讲，手上的动作跟说的话对得上。']
  ];
  const companyMediaPaths=new Set(companyCast.flatMap(([ref])=>['preview','portrait'].map(field=>
    decodeURIComponent(CloudSeed.assets.find(a=>a.id===field+'_'+ref).url))));
  async function ensureCompanySeed(env){
    const db=database(env);
    if(await db.prepare("SELECT value FROM metadata WHERE key='company_seed_v1'").first())return;
    const statements=[];
    for(const [ref,id,name,role,performance] of companyCast){
      const original=CloudSeed.actors.find(a=>a.id===ref);
      const actor={id,name,role,performance,look:original.look,scenes:'按本片需要选角',company_actor:true,
        asset_version:1,voice:{...original.voice,locked:false,audition_status:'pending'}};
      for(const field of ['preview','portrait']){
        const source=CloudSeed.assets.find(a=>a.id===field+'_'+ref);
        const asset={...source,id:field+'_'+id,name:name+(field==='portrait'?'人物参考':'预览图')};
        actor[field+'_asset_id']=asset.id;
        actor[field+'_url']=asset.url;
        statements.push(putStatement(env,'assets',stamp(asset),true));
      }
      statements.push(putStatement(env,'actors',stamp(actor),true));
    }
    statements.push(db.prepare("INSERT OR IGNORE INTO metadata(key,value) VALUES('company_seed_v1','1')"));
    await db.batch(statements);
  }
  async function ensureSeed(env) {
    if(env.XIAODU_USER?.role==='user')return ensureCompanySeed(env);
    const db = database(env);
    if (await db.prepare("SELECT value FROM metadata WHERE key='seed_version'").first()) {
      await ensureGuestCast(env);
      await CloudAppearance.ensure(env, CloudDB);
      await CloudAppearance.ensureEnsemble(env, CloudDB);
      return;
    }
    const statements = [];
    for (const collection of ['actors', 'assets', 'topics', 'knowledge', 'projects']) {
      // Private server starts with the reference cast and no demo conversations.
      if(env.XIAODU_STANDALONE===true&&['projects','topics'].includes(collection))continue;
      for (const value of CloudSeed[collection] || []) statements.push(putStatement(env, collection, stamp(value), true));
    }
    // INSERT OR IGNORE is safe when two first visits initialize concurrently.
    for (let offset = 0; offset < statements.length; offset += 35) await db.batch(statements.slice(offset, offset + 35));
    // A new studio has already received the expanded CloudSeed.
    await db.batch([
      db.prepare("INSERT OR IGNORE INTO metadata(key,value) VALUES('seed_version','1')"),
      db.prepare('INSERT OR IGNORE INTO metadata(key,value) VALUES(?,?)').bind(guestMarker,now())
    ]);
    await CloudAppearance.ensure(env, CloudDB);
    await CloudAppearance.ensureEnsemble(env, CloudDB);
  }
  async function invalidateAffected(env, { actor_id, knowledge_id } = {}, extraStatements = []) {
    const stampTime = now();
    const statements = [...extraStatements];
    if (actor_id) statements.push(database(env).prepare("UPDATE records SET payload=json_set(json_remove(payload,'$.workflow.approvals.storyboard','$.workflow.approvals.final'),'$.revision',CAST(json_extract(payload,'$.revision') AS INTEGER)+1,'$.review_status','pending','$.updated_at',?),updated_at=? WHERE collection='projects' AND EXISTS (SELECT 1 FROM json_each(records.payload,'$.scenes') AS s WHERE json_extract(s.value,'$.actor_id')=? OR EXISTS(SELECT 1 FROM json_each(s.value,'$.visible_actor_ids') AS visible WHERE visible.value=?) OR EXISTS(SELECT 1 FROM json_each(s.value,'$.direction.visible_actor_ids') AS visible WHERE visible.value=?))").bind(stampTime, stampTime, actor_id, actor_id, actor_id));
    if (knowledge_id) statements.push(database(env).prepare("UPDATE records SET payload=json_set(json_remove(payload,'$.workflow.approvals'),'$.revision',CAST(json_extract(payload,'$.revision') AS INTEGER)+1,'$.review_status','pending','$.updated_at',?),updated_at=? WHERE collection='projects' AND EXISTS (SELECT 1 FROM json_each(records.payload,'$.script.source_ids') AS s WHERE s.value=?)").bind(stampTime, stampTime, knowledge_id));
    if (statements.length) await database(env).batch(statements);
  }
  return { get, list, put, del, batchPut, updateProject, setProjectDeleted, conversationFields, updateConversation, ensureSeed, companyMediaPaths, createProject, now, uid, error, stamp, putStatement, invalidateAffected };
})();
