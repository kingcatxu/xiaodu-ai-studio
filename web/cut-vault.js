'use strict';

// Explicit local saves only. The shelf contains small metadata and thumbnails;
// loading it, renaming an item and enforcing quotas never read video bytes.
window.CutVault=(()=>{
  const mb=1048576,limit=768*mb,cap=12;
  const tools=['paceStudio','motionStudio','clipJoin','transcriptCut','sceneSplit','pauseCut'];
  const active=new Set();
  let identity=()=>null,epoch=0;
  class LocalError extends Error {}
  const check=(ok,message='这份剪辑草稿不完整，无法打开。')=>{if(!ok)throw new LocalError(message);};
  function requireOwner(owner,version){
    check(typeof owner==='string'&&owner.length>0&&owner.length<=128&&version===epoch&&identity()===owner,
      '当前账号已变化，请重新打开本机草稿。');
  }
  function reset(){
    epoch++;
    for(const tx of active)try{tx.abort();}catch{/* Already committed. */}
  }
  function init(getOwner){reset();identity=getOwner;}
  function message(e){
    if(e instanceof LocalError)return e;
    if(e?.name==='QuotaExceededError')return new Error('浏览器空间不足。请先释放空间，再保存草稿。');
    if(['SecurityError','NotAllowedError'].includes(e?.name))return new Error('浏览器禁止了本机存储，请检查站点权限。');
    if(['NotReadableError','NotFoundError'].includes(e?.name))return new Error('原文件已移动或无法读取，请重新选片。');
    return new Error('无法使用本机草稿，请检查浏览器存储和可用空间后重试。');
  }
  function connect(){
    return new Promise((resolve,reject)=>{
      const req=window.indexedDB.open('xiaodu-cut-drafts',1);
      let blocked=false;
      req.onblocked=()=>{
        blocked=true;
        reject(new LocalError('本机草稿正在升级，请关闭其他小都标签页再试。'));
      };
      req.onupgradeneeded=()=>{
        const db=req.result;
        db.createObjectStore('shelf',{keyPath:['owner','id']}).createIndex('owner','owner');
        db.createObjectStore('content');
      };
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const db=req.result;
        db.onversionchange=()=>db.close();
        if(blocked)db.close();else resolve(db);
      };
    });
  }
  // Issue dependent writes synchronously in the IndexedDB success callback.
  // Adding checks the per-account limit and inserts both records in one
  // transaction, including when two tabs save the last available slot.
  async function run(owner,version,write,content,start){
    requireOwner(owner,version);
    let db;
    try{
      db=await connect();
      requireOwner(owner,version);
      const result=await new Promise((resolve,reject)=>{
        const tx=db.transaction(content?['shelf','content']:['shelf'],write?'readwrite':'readonly');
        active.add(tx);
        let value,error;
        tx.oncomplete=()=>{active.delete(tx);resolve(value);};
        tx.onerror=e=>{error??=e.target.error;};
        tx.onabort=()=>{active.delete(tx);reject(error||tx.error);};
        function step(fn){
          try{requireOwner(owner,version);value=fn();}
          catch(e){error=e;tx.abort();}
        }
        function after(req,fn){req.onsuccess=()=>step(()=>fn(req.result));}
        step(()=>start(tx.objectStore('shelf'),content&&tx.objectStore('content'),after));
      });
      requireOwner(owner,version);
      return result;
    }catch(e){requireOwner(owner,version);throw message(e);}
    finally{db?.close();}
  }
  function title(name){
    const s=typeof name==='string'?name.trim():'';
    check(s&&Array.from(s).length<=96&&!/[\x00-\x1f\x7f]/.test(s),'请给草稿起一个 1 到 96 字的名字。');
    return s;
  }
  function info(input){
    const {tool,name,detail='',time=0,duration=0,thumb=null}=input;
    check(tools.includes(tool),'这种剪辑暂时不能存为本机草稿。');
    check(typeof detail==='string'&&Array.from(detail).length<=160&&
      [time,duration].every(t=>Number.isFinite(t)&&t>=0&&t<=86400),'请检查剪辑时间和草稿说明。');
    check(thumb===null||thumb instanceof Blob&&thumb.size<=mb/2&&/^image\/(jpeg|webp|png)$/.test(thumb.type),
      '预览图需要是 512 KB 以内的 JPG、PNG 或 WebP。');
    return {tool,name:title(name),detail,time,duration,thumb};
  }
  function entry(row,owner){
    check(row?.owner===owner,'没有找到这份本机草稿。');
    const {id,at,size}=row;
    check(typeof id==='string'&&Number.isSafeInteger(at)&&at>0&&Number.isSafeInteger(size)&&size>0&&size<=limit);
    return {id,at,size,...info(row)};
  }
  function list(owner){
    return run(owner,epoch,false,false,(shelf,_,after)=>{
      after(shelf.index('owner').getAll(owner,cap),rows=>rows.map(row=>entry(row,owner)).sort((a,b)=>b.at-a.at));
    });
  }
  function pack(data){
    try{
      const json=JSON.stringify(data,(_,v)=>{
        if(v instanceof Blob||typeof v==='number'&&!Number.isFinite(v))throw new Error();
        return v;
      });
      check(json&&typeof data==='object'&&data!==null);
      check(new Blob([json]).size<=2*mb,'剪辑参数和字幕合计不能超过 2 MB。');
      return json;
    }catch(e){throw e instanceof LocalError?e:new LocalError('无法保存剪辑参数，请检查剪辑内容。');}
  }
  function sources(files){
    check(Array.isArray(files)&&files.length>=1&&files.length<=32&&
      files.every(f=>f instanceof File&&f.size>0&&f.name.length>0&&f.name.length<=512),'没有可保存的原片或素材。');
    const size=files.reduce((n,f)=>n+f.size,0);
    check(size<=400*mb,'单份剪辑的文件合计不能超过 400 MB。');
    return size;
  }
  // A slice of a selected File can still reference a path outside the browser.
  // Detach in bounded chunks before opening the write transaction. Keep no
  // JS array of raw frames or file-sized ArrayBuffers.
  async function copy(file,owner,version){
    const parts=[],chunk=4*mb;
    for(let at=0;at<file.size;at+=chunk){
      requireOwner(owner,version);
      const bytes=await file.slice(at,at+chunk).arrayBuffer();
      check(bytes.byteLength===Math.min(file.size-at,chunk),'读取原片失败，请重新选择文件。');
      parts.push(new Blob([bytes]));
    }
    return new File(parts,file.name,{type:file.type,lastModified:file.lastModified});
  }
  async function add(owner,input){
    const version=epoch;
    requireOwner(owner,version);
    const head=info(input||{}),json=pack(input.data);
    const size=sources(input.files)+(head.thumb?.size||0)+new Blob([json]).size;
    const files=[];
    try{
      for(const f of input.files.slice())files.push(await copy(f,owner,version));
    }catch(e){requireOwner(owner,version);throw message(e);}
    return run(owner,version,true,true,(shelf,body,after)=>{
      after(shelf.index('owner').getAll(owner,cap),rows=>{
        check(rows.length<cap,'这个账号已有 12 份本机草稿，请先删除不需要的草稿。');
        check(rows.reduce((n,row)=>n+entry(row,owner).size,size)<=limit,
          '这个账号的本机草稿合计不能超过 768 MB，请先删除不需要的草稿。');
        const item={...head,id:crypto.randomUUID(),at:Date.now(),size};
        shelf.add({owner,...item});
        body.add({json,files},[owner,item.id]);
        return item;
      });
    });
  }
  function one(owner,id,write,content,action){
    return run(owner,epoch,write,content,(shelf,body,after)=>{
      check(typeof id==='string'&&id.length===36,'没有找到这份本机草稿。');
      const key=[owner,id];
      after(shelf.get(key),row=>{
        check(row?.owner===owner&&row.id===id,'没有找到这份本机草稿。');
        return action(row,shelf,body,key,after);
      });
    });
  }
  function get(owner,id){
    return one(owner,id,false,true,(row,_,body,key,after)=>{
      const item=entry(row,owner);
      after(body.get(key),value=>{
        check(typeof value?.json==='string'&&value.json.length<=2*mb);
        const {json,files}=value;
        check(sources(files)+new Blob([json]).size+(item.thumb?.size||0)===item.size);
        return {...item,data:JSON.parse(json),files};
      });
    });
  }
  async function rename(owner,id,name){
    const clean=title(name);
    return one(owner,id,true,false,(row,shelf)=>{
      const item={...entry(row,owner),name:clean};
      shelf.put({owner,...item});
      return item;
    });
  }
  function drop(owner,id){
    return one(owner,id,true,true,(_,shelf,body,key)=>{
      shelf.delete(key);
      body.delete(key);
      return true;
    });
  }
  return {init,reset,list,add,get,rename,drop};
})();
