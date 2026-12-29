'use strict';
// The header keeps only small descriptors. Media stays in IndexedDB until
// the owner selects one draft. The editor never writes during playback.
window.CutDrafts=(()=>{
  const vault=window.CutVault;
  const names={paceStudio:'节奏剪辑',motionStudio:'动效剪辑',clipJoin:'拼视频',
    sceneSplit:'智能拆镜',transcriptCut:'按字幕剪',pauseCut:'剪停顿'};
  let owner,launch,changed,channel,account=null,rows=[],epoch=0,ticket=0;
  let form,shelf,writing=false;
  const has=id=>!!id&&account===owner()&&rows.some(r=>r.id===id);
  const count=()=>account===owner()?rows.length:0;
  const mb=n=>n===0?'0 MB':n<1048576?Math.max(1,Math.ceil(n/1024))+' KB':(n/1048576).toFixed(n<10485760?1:0)+' MB';
  const time=t=>String(Math.floor(t/60)).padStart(2,'0')+':'+String(Math.floor(t%60)).padStart(2,'0');
  const message=e=>/[\u4e00-\u9fff]/.test(e?.message||'')?e.message:'无法完成操作，请检查本机文件和浏览器存储。';
  const current=(user,version)=>!!user&&version===epoch&&user===owner();
  function reset(){
    epoch++;ticket++;account=null;rows=[];writing=false;
    vault.reset();form?.dispose();shelf?.dispose();
  }
  function init(opts){
    ({owner,launch,changed}=opts);
    vault.init(owner);
    try{
      channel=new BroadcastChannel('xiaodu-cut-drafts-changed');
      channel.onmessage=()=>void check(true);
    }catch{/* Focus also refreshes the shelf in browsers without channels. */}
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)void check(true);});
    window.addEventListener('pageshow',event=>{if(event.persisted)void check(true);});
  }
  function update(list){
    const ids=rows.map(r=>r.id).join();
    rows=list;
    if(ids!==list.map(r=>r.id).join())changed();
    shelf?.render();
  }
  async function check(force=false){
    if(!owner)return;
    const user=owner();
    if(account&&account!==user){reset();changed();}
    if(!user||!force&&account===user)return;
    account=user;
    const request=++ticket,version=epoch;
    try{
      const list=await vault.list(user);
      if(current(user,version)&&request===ticket)update(list);
    }catch(e){
      if(current(user,version)&&request===ticket)shelf?.error(message(e));
    }
  }
  function publish(list){
    ++ticket;update(list);
    try{channel?.postMessage('refresh');}catch{}
  }
  function sheet(id,title,glyph){
    const d=document.createElement('dialog');
    d.className='sl-sheet cv-sheet';d.id=id;d.setAttribute('aria-labelledby',id+'Title');
    d.innerHTML='<header><h2 id="'+id+'Title">'+icon(glyph)+title+'</h2>'+
      '<button type="button" data-sl-exit aria-label="关闭'+title+'">'+icon('close')+'</button></header>';
    document.body.append(d);
    return d;
  }
  function bind(d,scope){
    d.querySelector('[data-sl-exit]').onclick=scope.close;
    d.addEventListener('cancel',event=>{event.preventDefault();scope.close();});
    d.addEventListener('keydown',event=>{
      if(event.isComposing||event.key!=='Escape')return;
      event.stopPropagation();event.preventDefault();if(!event.repeat)scope.close();
    });
    d.addEventListener('close',()=>{if(d.isConnected)scope.dispose();},{once:true});
    d.showModal();
  }
  function save(e,canvas){edit({e,canvas});}
  function thumbnail(canvas){
    if(!canvas)return Promise.resolve(null);
    return new Promise(resolve=>{
      try{canvas.toBlob(resolve,'image/jpeg',.8);}catch{resolve(null);}
    });
  }
  function edit({e,canvas,row}){
    const user=owner(),version=epoch;
    if(!user||form||writing)return;
    const f=e?.frame||row,stamp=e?.at,tool=e?.d.id||row.tool;
    const d=sheet('cutDraftForm',row?'修改草稿名':'存到本机',row?'edit':'download');
    const title=row?row.name:Array.from((f.name||names[tool]).replace(/\.(mov|m4v|mp4|webm)$/i,'')).slice(0,76).join('')+' · '+names[tool];
    const summary=names[tool]+' · '+time(f.time||0)+' / '+time(f.duration||0);
    const sourceBytes=e?.sourceBytes?.()||f.file?.size||0;
    const used=rows.reduce((n,r)=>n+r.size,0);
    const ctrl=new AbortController();
    d.insertAdjacentHTML('beforeend','<form><div class="cv-pad"><div class="cv-summary"><i>'+icon('video')+'</i>'+
      '<div><strong>'+esc(summary)+'</strong><small>'+esc(f.detail||'')+'</small></div></div>'+
      '<label>草稿名<input type="text" id="cvName" maxlength="96" autocomplete="off" required></label>'+
      (row?'':'<div class="cv-space"><b>素材约 '+mb(sourceBytes)+'</b><span>已存 '+rows.length+' / 12 份 · '+mb(used)+'</span></div>'+
      '<p>原片和剪辑设置保存在这个浏览器里，不含撤销记录。下次用相同账号打开。</p>'+
      '<p>退出账号不会删除本机文件。共用电脑请谨慎保存。</p>')+
      '<div class="cv-note" role="status"></div></div>'+
      '<footer><button type="button" data-cv-cancel>取消</button><button type="submit" class="cv-primary">'+
      (row?'保存名字':'保存一份')+'</button></footer></form>');
    const q=s=>d.querySelector(s),input=q('input'),note=q('.cv-note'),submit=q('[type=submit]');
    let url;
    if(canvas){
      const img=canvas.cloneNode();
      img.getContext('2d').drawImage(canvas,0,0);
      q('i').replaceChildren(img);
    }else if(row?.thumb){
      const image=new Image();image.alt='';image.src=url=URL.createObjectURL(row.thumb);
      q('i').replaceChildren(image);
    }
    input.value=title;
    function dispose(){
      if(form?.d!==d)return;
      form=null;ctrl.abort();if(url)URL.revokeObjectURL(url);
      d.close();d.remove();
    }
    function close(){if(!writing)dispose();}
    function lock(value){
      writing=value;
      for(const el of d.querySelectorAll('input,button'))el.disabled=value;
      submit.textContent=value?'保存中…':row?'保存名字':'保存一份';
    }
    q('[data-cv-cancel]').onclick=close;
    q('form').onsubmit=async event=>{
      event.preventDefault();
      if(writing||!current(user,version))return;
      const name=input.value.trim();
      if(!name){input.focus();note.textContent='先给草稿起个名字。';return;}
      note.classList.remove('cv-error');lock(true);
      const alive=()=>current(user,version)&&form?.d===d&&!ctrl.signal.aborted;
      try{
        note.textContent=row?'正在修改名字…':'正在整理原片和剪辑设置，请不要刷新。';
        let result;
        if(row)result=await vault.rename(user,row.id,name);
        else{
          if(!e.snapshot||!e.valid()||e.at!==stamp)throw Error('请先重新收起剪辑。');
          if(rows.length>=12)throw Error('已存满 12 份。请到本机草稿删除不需要的版本。');
          const [{data,files},thumb]=await Promise.all([e.snapshot(ctrl.signal),thumbnail(canvas)]);
          if(!alive())return;
          if(!e.valid()||e.at!==stamp)throw Error('剪辑窗口已变化，请重新收起后保存。');
          note.textContent='正在写入 '+mb(files.reduce((n,file)=>n+file.size,0))+'，请不要刷新。';
          result=await vault.add(user,{name,tool,time:f.time||0,duration:f.duration||0,detail:f.detail||'',thumb,data,files});
          if(alive()&&e.at===stamp)e.savedId=result.id;
        }
        if(!alive())return;
        lock(false);dispose();
        publish(row?rows.map(r=>r.id===result.id?result:r):[result,...rows.filter(r=>r.id!==result.id)]);
        if(!row){
          const b=document.querySelector('#cutDockList [data-cut-restore="'+tool+'"]')?.nextElementSibling;
          b?.focus({preventScroll:true});
          const label=document.querySelector('#cutDockList footer span');
          if(label)label.textContent='已存到本机。下次从「视频剪辑 → 本机草稿」打开。';
        }else shelf?.renamed(result);
      }catch(err){
        if(alive()){note.textContent=message(err);note.classList.add('cv-error');}
      }finally{if(alive())lock(false);}
    };
    form={d,dispose,close};bind(d,form);
    input.focus({preventScroll:true});input.select();
  }
  function open(){
    const user=owner(),version=epoch;
    if(!user||shelf)return;
    const d=sheet('cutDraftShelf','本机草稿','folder');
    const opts=Object.entries(names).map(([key,value])=>'<option value="'+key+'">'+value+'</option>').join('');
    d.insertAdjacentHTML('beforeend','<div class="cv-toolbar"><div class="cv-tools">'+
      '<label>'+icon('search')+'<input id="cvQuery" type="search" placeholder="搜草稿名" aria-label="搜索本机草稿" maxlength="96"></label>'+
      '<select aria-label="筛选剪辑工具"><option value="">全部工具</option>'+opts+'</select></div>'+
      '<div class="cv-count"></div></div><div class="cv-items" aria-label="草稿列表"></div>'+
      '<div class="cv-note" role="status"></div><footer>草稿留在当前浏览器。清理站点数据会删除草稿，请另存重要工程或成片。</footer>');
    const q=s=>d.querySelector(s),search=q('input'),filter=q('select'),items=q('.cv-items'),note=q('.cv-note');
    let task=false,urls=[];
    const alive=()=>current(user,version)&&shelf?.d===d&&d.open;
    function release(){
      urls.forEach(url=>URL.revokeObjectURL(url));urls=[];
    }
    function dispose(){
      if(shelf?.d!==d)return;
      shelf=null;release();d.close();d.remove();
    }
    function error(text){
      note.textContent=text;note.classList.add('cv-error');
    }
    function status(text){
      note.textContent=text;note.classList.remove('cv-error');
    }
    function focus(id){
      const chosen=[...items.querySelectorAll('[data-cv-open]')].find(el=>el.dataset.cvOpen===id);
      (chosen||items.querySelector('button')||search).focus({preventScroll:true});
    }
    async function act(fn){
      if(!alive()||task)return;
      task=true;items.setAttribute('aria-busy','true');
      try{await fn();}
      catch(e){if(alive())error(message(e));}
      finally{task=false;items.removeAttribute('aria-busy');}
    }
    function render(){
      if(!alive())return;
      const at=items.scrollTop,focusId=document.activeElement?.dataset.cvOpen;
      const query=search.value.trim().toLowerCase();
      const shown=rows.filter(r=>(!filter.value||r.tool===filter.value)&&r.name.toLowerCase().includes(query));
      const total=rows.reduce((n,r)=>n+r.size,0);
      q('.cv-count').innerHTML='<b>'+shown.length+' 份'+(shown.length===rows.length?'':' / 共 '+rows.length+' 份')+'</b>'+
        '<progress aria-label="已用本机草稿容量" max="805306368" value="'+total+'"></progress>'+
        '<span>'+mb(total)+' / 768 MB</span>';
      release();items.replaceChildren();status('');
      if(!shown.length){
        items.innerHTML='<div class="cv-empty">'+icon('folder')+'<strong>'+(rows.length?'没找到这份草稿':'这里还没有草稿')+'</strong><span>'+
          (rows.length?'换个名字搜，或者选「全部工具」。':'剪到一半点「收起」，再点「接着剪 → 存到本机」。')+'</span></div>';
      }
      for(const r of shown){
        const el=document.createElement('div');
        el.className='cv-row';
        const date=new Date(r.at);
        const when=date.toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
        el.innerHTML='<button type="button" data-cv-open="'+esc(r.id)+'" aria-haspopup="dialog" title="'+esc(r.name)+'">'+
          '<i>'+icon('video')+'</i><span><strong>'+esc(r.name)+'</strong>'+
          '<small><b>'+names[r.tool]+'</b> · '+esc(r.detail||time(r.duration))+'</small>'+
          '<small>'+esc(when)+' · '+mb(r.size)+'</small></span>'+icon('play')+'</button>'+
          '<div class="cv-actions"><button type="button" title="改名" aria-label="改名 '+esc(r.name)+'" data-cv-rename>'+icon('edit')+'</button>'+
          '<button type="button" title="删除" aria-label="删除 '+esc(r.name)+'" data-cv-delete>'+icon('close')+'</button></div>';
        if(r.thumb){
          const img=new Image();img.alt='';img.src=URL.createObjectURL(r.thumb);urls.push(img.src);
          el.querySelector('i').replaceChildren(img);
        }
        el.firstElementChild.onclick=()=>act(async()=>{
          status('正在读取本机草稿…');
          const draft=await vault.get(user,r.id);
          if(!alive())return;
          status('');await launch(draft);
        });
        el.querySelector('[data-cv-rename]').onclick=()=>{if(!task)edit({row:r});};
        el.querySelector('[data-cv-delete]').onclick=()=>act(async()=>{
          if(!await confirmAction('删除这份本机草稿？','「'+r.name+'」的本机副本将永久删除。原文件和已打开的剪辑不受影响。','删除草稿')||!alive())return;
          await vault.drop(user,r.id);
          if(current(user,version))publish(rows.filter(item=>item.id!==r.id));
          if(alive()){status('已删除本机草稿。');focus();}
        });
        items.append(el);
      }
      items.scrollTop=at;
      if(focusId)focus(focusId);
    }
    filter.onchange=search.oninput=()=>{items.scrollTop=0;render();};
    function renamed(result){
      if(search.value&&!result.name.toLowerCase().includes(search.value.trim().toLowerCase()))search.value='';
      render();focus(result.id);status('草稿已改名。');
    }
    shelf={d,close:dispose,dispose,error,render,renamed};bind(d,shelf);
    if(count())render();else status('正在读取本机草稿…');
    void check(true);
  }
  return {init,check,reset,has,count,save,open,busy:()=>writing};
})();
