import { CloudDB } from './db.js';

// Save the search criteria only. New projects and updated review figures are
// matched by the library when a view is opened, never copied into the view.
export const CloudShelfViews = (() => {
  const fields = ['name','query','stage','mode','sort','pinned'];
  const stages = new Set(['','构思中','有剧本','有分镜','制作中','有成片','有旧版','已填复盘','待填复盘']);
  const sorts = new Set(['','updated','created','views','inquiries']);
  const limit = 24;
  const fail = (status,message) => { throw CloudDB.error(status,message); };
  const present = ({created_at,...view}) => view;

  function line(value,max,label) {
    if (typeof value !== 'string' || value.length > max*2 || [...value].length > max ||
        /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200b\u202a-\u202e\u2066-\u2069]/u.test(value)) {
      fail(400,label+'请用一行文字，最多 '+max+' 个字。');
    }
    return value.trim();
  }
  function criteria(input) {
    const name = line(input.name,24,'筛选名').normalize('NFC');
    const query = line(input.query,120,'搜索词');
    // Direction names also include custom / legacy formats from the library.
    const mode = line(input.mode,40,'创作方向');
    const {stage,sort,pinned} = input;
    if (!name || !/[^\p{Cf}\s]/u.test(name)) fail(400,'给这个筛选起个名字。');
    if (!stages.has(stage) || !sorts.has(sort) || typeof pinned !== 'boolean')
      fail(400,'请重新选择进度、排序和置顶条件。');
    if (!query && !stage && !mode && !sort && !pinned) fail(400,'请先搜索、筛选或调整作品排序。');
    return {name,query,stage,mode,sort,pinned};
  }
  async function route(env,method,id,read) {
    if (!id && method === 'GET') {
      const rows = await CloudDB.list(env,'shelf_views');
      return {views:rows.sort((a,b)=>b.updated_at.localeCompare(a.updated_at)).map(present)};
    }
    if (id ? !['PUT','DELETE'].includes(method) : method !== 'POST') fail(405,'不支持这个操作。');
    const input = await read(), deleting = method === 'DELETE';
    const keys = deleting ? ['version'] : id ? [...fields,'version'] : fields;
    if (Object.keys(input).some(key=>!keys.includes(key))) fail(400,'请检查筛选内容。');
    if (id && (!Number.isSafeInteger(input.version) || input.version < 1)) fail(400,'请重新打开常用筛选后再试。');
    const stale = () => fail(409,'这个筛选刚有人改过，请重新读取后再试。');
    const previous = id ? await CloudDB.get(env,'shelf_views',id) : null;
    if (id && !previous) fail(404,'这个筛选已不存在，请重新读取。');
    if (id && previous.version !== input.version) stale();
    if (deleting) {
      const result = await env.DB.prepare("DELETE FROM records WHERE collection='shelf_views' AND id=? AND json_extract(payload,'$.version')=?")
        .bind(id,input.version).run();
      if (!result.meta.changes) stale();
      return {ok:true};
    }
    const view = CloudDB.stamp({
      id:id || CloudDB.uid('view'), ...criteria(input),
      version:(previous?.version || 0)+1, created_at:previous?.created_at
    });
    // Keep uniqueness, quota and version checks inside the write. Two tabs can
    // submit the same name or try to claim the final slot concurrently.
    const unique = "NOT EXISTS(SELECT 1 FROM records WHERE collection='shelf_views' AND id<>? AND json_extract(payload,'$.name')=?)";
    const write = id
      ? env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='shelf_views' AND id=? AND json_extract(payload,'$.version')=? AND "+unique)
          .bind(JSON.stringify(view),view.updated_at,id,input.version,id,view.name)
      : env.DB.prepare("INSERT INTO records(collection,id,payload,created_at,updated_at) SELECT 'shelf_views',?,?,?,? WHERE (SELECT count(*) FROM records WHERE collection='shelf_views')<? AND "+unique)
          .bind(view.id,JSON.stringify(view),view.created_at,view.updated_at,limit,view.id,view.name);
    const result = await write.run();
    if (!result.meta.changes) {
      const rows = await CloudDB.list(env,'shelf_views');
      if (rows.some(row=>row.id!==id && row.name===view.name)) fail(409,'这个筛选名已经用过了，换个名字再保存。');
      if (!id && rows.length >= limit) fail(409,'最多保存 '+limit+' 个筛选，请先删掉不用的。');
      stale();
    }
    return {view:present(view)};
  }
  return {route};
})();
