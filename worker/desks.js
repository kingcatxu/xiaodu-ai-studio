import { CloudDB } from './db.js';

// Named, manually saved work in progress. The owner is the authenticated
// workspace DB. Do not store request ids, credentials, generated URLs or jobs.
export const CloudDesks=(()=>{
  const fail=(status,msg)=>{throw CloudDB.error(status,msg);};
  const variants=['video','post','follow'];
  function only(input,keys){
    if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!keys.includes(k)))
      fail(400,'草稿字段不完整或不受支持。');
  }
  function text(s,limit,key){
    if(typeof s!=='string'||s.length>limit||s.includes('\0'))fail(400,key+'最多 '+limit+' 字。');
    return s;
  }
  // Persist the actual three candidates and their original source together.
  // This is work in progress, so a half-written line is allowed here.
  function openingDraft(input){
    only(input,['mode','text','sourceTitle','audience','format','selected','items']);
    const {format,selected,items}=input;
    if(!['口播','短剧','图文'].includes(format)||!Number.isInteger(selected)||selected<0||selected>3||
      !Array.isArray(items)||items.length!==3)fail(400,'请检查开头对比的格式和三份备选稿。');
    const result={mode:'openings',format,selected,text:text(input.text,6000,'原稿'),
      sourceTitle:text(input.sourceTitle,80,'标题'),audience:text(input.audience,100,'受众'),
      items:items.map(row=>{
        only(row,['angle','title','opening','visual','reason']);
        return {angle:text(row.angle,32,'角度'),title:text(row.title,80,'备选标题'),opening:text(row.opening,300,'开头'),
          visual:text(row.visual,200,'画面'),reason:text(row.reason,200,'说明')};
      })};
    if(!result.text.trim())fail(400,'先放入原稿，再存草稿。');
    return result;
  }
  function draft(input){
    if(input?.mode==='openings')return openingDraft(input);
    only(input,['text','sourceTitle','audience','purpose','result','active','mode','stale','board']);
    const {board:b,result,mode,active,stale}=input;
    if(!['write','board'].includes(mode)||!variants.includes(active)||typeof stale!=='boolean')fail(400,'请检查草稿的创作模式。');
    only(b,['title','text','format','natural','cast']);
    if(!['短剧','口播'].includes(b.format)||typeof b.natural!=='boolean'||!Array.isArray(b.cast)||b.cast.length>6)fail(400,'请检查分镜和演员选择。');
    const cast=b.cast.map(pair=>{
      if(!Array.isArray(pair)||pair.length!==2||typeof pair[1]!=='string'||!/^[\w-]{1,128}$/.test(pair[1]))fail(400,'请检查草稿中的演员。');
      return [text(pair[0],80,'角色名'),pair[1]];
    });
    if(new Set(cast.map(([label])=>label)).size!==cast.length)fail(400,'草稿里有重复的角色名。');
    const clean={mode,active,stale,text:text(input.text,6000,'材料'),sourceTitle:text(input.sourceTitle,300,'原题'),
      audience:text(input.audience,100,'受众'),purpose:text(input.purpose,300,'要求'),
      board:{title:text(b.title,80,'片名'),text:text(b.text,6000,'台词'),format:b.format,natural:b.natural,cast},result:null};
    if(result!==null){
      only(result,variants);clean.result={};
      for(const k of variants){
        const item=result[k];only(item,['title','body']);
        clean.result[k]={title:text(item.title,80,'标题'),body:text(item.body,2000,'正文')};
      }
    }
    if(![clean.text,clean.board.text,clean.board.title,clean.audience,clean.purpose,...Object.values(clean.result||{}).map(r=>r.body)].some(v=>v.trim()))
      fail(400,'先填入材料或台词，再存草稿。');
    return clean;
  }
  function summary(record){
    const {id,title,revision,created_at,updated_at,deleted_at,content:c}=record;
    const focus=c.mode==='openings'?c.items[c.selected-1]?.opening:c.mode==='board'?c.board.text:c.result?.[c.active]?.body;
    return {id,title,revision,created_at,updated_at,deleted_at,mode:c.mode,format:c.format||c.board.format,
      preview:(focus||c.text).slice(0,140),has_result:!!c.result,
      versions:record.history.map(v=>({revision:v.revision,title:v.title,updated_at:v.updated_at}))};
  }
  const snapshot=({title,content,revision,updated_at})=>({title,content,revision,updated_at});
  async function get(env,id){
    const r=await CloudDB.get(env,'desk_drafts',id);
    if(!r)fail(404,'没有找到这份草稿。');
    return r;
  }
  async function save(env,id,op,input){
    const create=op==='create',edit=op==='edit',update=create||edit;
    only(input,[...(create?['request_id']:['expected_revision']),...(update?['title','content']:[])]);
    const expected=input.expected_revision;
    if(!create&&expected===undefined)fail(428,'请先刷新草稿版本。');
    if(!create&&(!Number.isSafeInteger(expected)||expected<1))fail(400,'草稿版本不正确。');
    if(create&&(typeof input.request_id!=='string'||!/^desk_[\da-f]{12,40}$/.test(input.request_id)))
      fail(400,'请重新打开创作台，再保存。');
    const prev=create?null:await get(env,id);
    const conflict=()=>fail(409,'这份草稿在别处已变更。当前内容还在，可以另存一份。');
    if(!create&&prev.revision!==expected)conflict();
    if(!create&&!!prev.deleted_at!==(op==='restore'))fail(409,'这份草稿的状态有变化，请刷新。');
    const title=update?text(input.title,80,'草稿名').trim():prev.title;
    if(!title||/[\r\n]/.test(title))fail(400,'草稿名请写在一行。');
    const content=update?draft(input.content):prev.content;
    const history=edit?[snapshot(prev),...prev.history].slice(0,4):prev?.history||[];
    const record=CloudDB.stamp({id:create?input.request_id:id,created_at:prev?.created_at,title,content,history,
      revision:create?1:expected+1,deleted_at:op==='trash'?CloudDB.now():null});
    const write=create?CloudDB.putStatement(env,'desk_drafts',record,true):
      env.DB.prepare("UPDATE records SET payload=?,updated_at=? WHERE collection='desk_drafts' AND id=? AND json_extract(payload,'$.revision')=?")
      .bind(JSON.stringify(record),record.updated_at,id,expected);
    const result=await write.run();
    if(!result.meta.changes){
      if(create){
        const existing=await get(env,record.id);
        if(existing.revision===1&&title===existing.title&&JSON.stringify(content)===JSON.stringify(existing.content))return summary(existing);
      }
      conflict();
    }
    return summary(record);
  }
  async function route(env,path,method,url,read){
    const match=/^\/api\/desks(?:\/(desk_[a-f\d]{12,40})(\/restore)?)?$/.exec(path);
    if(!match)fail(404,'草稿地址不存在。');
    const [,id,restore]=match;
    if(method==='GET'&&!restore){
      if(!id){
        const records=await CloudDB.list(env,'desk_drafts');
        return {items:records.map(summary).sort((a,b)=>b.updated_at.localeCompare(a.updated_at))};
      }
      const record=await get(env,id);
      if(record.deleted_at)fail(410,'这份草稿已删除，可以先恢复。');
      const v=url.searchParams.get('revision');
      const item=v==null?record:[record,...record.history].find(r=>String(r.revision)===v);
      if(!item)fail(404,'找不到这一版，请刷新后再查看。');
      return {...snapshot(item),id,current:record.revision};
    }
    const op=!id?(method==='POST'?'create':''):restore?(method==='POST'?'restore':''):method==='DELETE'?'trash':method==='PATCH'?'edit':'';
    if(!op)fail(405,'请从草稿箱操作。');
    return save(env,id,op,await read());
  }
  return {route};
})();
