// Groups only store asset ids. Source files never move or get deleted.
// Keep the working selection separate from the four creative references.
window.MediaSets=(()=>{
  'use strict';
  const normalize=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/gu,' ');
  const key=(space,user)=>'xiaodu-media-sets:'+JSON.stringify([space||'',user||'']);
  const blank=()=>({layout:'grid',groups:[]});
  const validId=id=>typeof id==='string'&&/^asset_[a-f0-9]{16}$/.test(id);
  const validGroup=id=>typeof id==='string'&&/^set_[a-f0-9]{12,40}$/.test(id);
  const validName=s=>typeof s==='string'&&!!normalize(s)&&s.length<=32&&!/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(s);
  function decode(raw){
    if(raw===null)return blank();
    const invalid=()=>{throw Error('本机分组读取失败，原文件仍可使用。');};
    let data;try{data=JSON.parse(raw);}catch{invalid();}
    if(!Array.isArray(data?.groups)||data.groups.length>80||!['grid','list'].includes(data.layout))invalid();
    const seen=new Set();
    const groups=data.groups.map(g=>{
      if(!g||!validGroup(g.id)||seen.has(g.id)||!validName(g.name)||!Array.isArray(g.ids)||!g.ids.every(validId))invalid();
      seen.add(g.id);
      return {id:g.id,name:g.name,ids:[...new Set(g.ids)]};
    });
    return {layout:data.layout,groups};
  }
  function change(state,op,{id,name,ids=[],layout}={}){
    const groups=state.groups.slice();
    if(op==='layout'){
      if(!['grid','list'].includes(layout))throw Error('请选择网格或列表。');
      return {groups,layout};
    }
    const idx=groups.findIndex(g=>g.id===id);
    if(op!=='create'&&idx<0)throw Error('这个分组已变化，请重新选择。');
    if(op==='create'||op==='rename'){
      if(!validName(name))throw Error('请填写 1 至 32 字的分组名。');
      name=name.trim();
      if(groups.some(g=>g.id!==id&&normalize(name)===normalize(g.name)))throw Error('分组名重复了，换个名字吧。');
    }
    if(!Array.isArray(ids)||!ids.every(validId))throw Error('素材已变化，请重新选择。');
    if(op==='create'){
      if(!validGroup(id)||idx!==-1)throw Error('分组编号有误，请重新打开分组。');
      if(groups.length>=80)throw Error('本机已有 80 个分组，请先整理已有分组。');
      groups.unshift({id,name,ids:[...new Set(ids)]});
    }else if(op==='delete')groups.splice(idx,1);
    else if(op==='rename')groups[idx]={...groups[idx],name};
    else if((op==='add'||op==='remove')&&ids.length){
      const included=new Set(groups[idx].ids);
      for(const item of ids)if(op==='add')included.add(item);else included.delete(item);
      groups[idx]={...groups[idx],ids:[...included]};
    }else throw Error('请选择需要整理的素材。');
    return {...state,groups};
  }
  function groupsFor(data,assets){
    const names=new Map(),available=new Set(assets.map(a=>a.id)),groups=[];
    for(const g of data.groups){
      const ids=new Set(g.ids.filter(id=>available.has(id)));
      groups.push({id:g.id,name:g.name,ids});
      for(const id of ids){
        if(!names.has(id))names.set(id,[]);
        names.get(id).push(g.name);
      }
    }
    return {names,groups,unassigned:available.size-names.size};
  }
  // Asset metadata and group names are searchable together with filenames.
  function terms(a,names){
    const when=(a.created_at||'').slice(0,10);
    const shape=a.width&&a.height?
      [a.width+'×'+a.height,a.width+'x'+a.height,a.width>a.height?'横屏':a.width===a.height?'方形':'竖屏']:[];
    return [when,...shape,...(names?.get(a.id)||[])].join(' ');
  }
  const listIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 6H21M8 12H21M8 18H21M3 6h1M3 12h1M3 18h1"/></svg>';
  const button=(k,text,attrs='')=>'<button type="button" data-ms="'+k+'" '+attrs+'>'+text+'</button>';
  function create({q,all,esc,icon,space,user,picked,live,eligible,rows,render,note}){
    const name=key(space,user);
    let data=blank(),source=null,canRead=false,group='',organizing=false,modal=null,current=[],cache=[],map=groupsFor(data,[]);
    const marked=new Set();
    const selected=id=>map.groups.find(g=>g.id===id);
    const currentGroup=()=>selected(group);
    const selection=()=>organizing?marked:picked;
    const layout=()=>data.layout;
    const mark=()=>organizing;
    const title=()=>currentGroup()?.name||(!group?'全部素材':'未分组');
    const exists=id=>rows().some(a=>eligible(a)&&a.id===id);
    function read(){
      try{
        const raw=localStorage.getItem(name);
        data=decode(raw);source=raw;canRead=true;
        if(group&&group!=='loose'&&!data.groups.some(g=>g.id===group))group='';
      }catch(error){
        canRead=false;
        note(error.name==='Error'?error.message:'此浏览器不允许读取本机分组。',true);
      }
    }
    function commit(action,options){
      if(!live())throw Error('空间已切换。');
      const next=change(data,action,options);
      if(!canRead)throw Error('本机分组不可用。请检查浏览器存储权限后重试。');
      try{
        if(localStorage.getItem(name)!==source){
          read();render();throw Error('分组刚在其他页面改过。已刷新，请重试。');
        }
        const raw=JSON.stringify(next);
        localStorage.setItem(name,raw);
        data=next;source=raw;
      }catch(error){
        if(error.name==='Error')throw error;
        throw Error('分组未保存，请检查本机存储空间和权限。');
      }
    }
    function tree(){
      const row=(id,label,n,glyph)=>'<div class="ms-group-row">'+button('group',icon(glyph)+'<span>'+esc(label)+'</span><small>'+n+'</small>',
        'data-id="'+id+'" title="'+esc(label)+'" aria-pressed="'+(group===id)+'"')+
        (validGroup(id)?button('manage',icon('edit'),'data-id="'+id+'" title="管理分组" aria-label="管理分组 '+esc(label)+'"'):'')+'</div>';
      return row('','全部素材',cache.length,'layout')+row('loose','未分组',map.unassigned,'folder')+
        '<div class="ms-sub"><strong>我的分组</strong>'+button('create',icon('plus'),'title="新建分组" aria-label="新建分组"')+'</div>'+
        map.groups.map(g=>row(g.id,g.name,g.ids.size,'folder')).join('')+
        (!map.groups.length?button('create','新建分组','class="ms-new"'):'')+
        '<p class="ms-local-note">分组只在当前浏览器保存。</p>';
    }
    function catalog(){
      q('#msCatalog').innerHTML=tree();
      const tabs=q('[data-ms=folders]');
      tabs.innerHTML=icon('folder')+'<span>'+esc(group?title():'分组')+'</span>'+icon('chevron-right');
      tabs.title='切换分组 · '+title();
      q('#msGrid').dataset.layout=data.layout;
      const view=q('[data-ms=view]'),next=data.layout==='list'?'切换到网格':'切换到列表';
      view.innerHTML=data.layout==='list'?icon('layout'):listIcon;
      view.title=next;view.setAttribute('aria-label',next);
      q('[data-ms=organize]').setAttribute('aria-pressed',String(organizing));
      q('[data-ms=organize]').textContent=organizing?'完成':'整理';
    }
    function narrow(assets){
      cache=assets;
      const available=new Set(cache.map(a=>a.id));
      for(const id of marked)if(!available.has(id))marked.delete(id);
      map=groupsFor(data,cache);catalog();
      const selected=currentGroup();
      return group==='loose'?cache.filter(a=>!map.names.has(a.id)):
        selected?cache.filter(a=>selected.ids.has(a.id)):cache;
    }
    const metadata=a=>terms(a,map.names);
    const groupsOf=a=>map.names.get(a.id)||[];
    function update(visible){
      if(visible)current=visible;
      const back=q('#msOrganize'),n=marked.size;
      back.hidden=!organizing;
      q('#msPick').hidden=organizing;
      if(!organizing)return;
      const on=current.length&&current.every(a=>marked.has(a.id));
      q('[data-ms=page]').disabled=!current.length;
      q('[data-ms=page]').textContent=on?'取消本页':'全选本页';
      q('[data-ms=clear]').disabled=!n;
      q('#msMarked').textContent='已选 '+n+' 份';
      q('[data-ms=assign]').disabled=!n;
      const remove=q('[data-ms=remove]');
      remove.hidden=!currentGroup();
      remove.disabled=!currentGroup()||![...marked].some(id=>currentGroup().ids.has(id));
    }
    function closePanel(){
      if(!modal)return;
      const d=modal;modal=null;d.close();d.remove();
    }
    const reset=()=>{q('#msSearch').value='';};
    function move(id){
      closePanel();group=id;reset();render(true,true);
      const b=all('#msCatalog [data-ms=group]').find(b=>b.dataset.id===group);
      if(b?.offsetWidth)b.focus();else q('[data-ms=folders]').focus();
    }
    function panel(mode,id='',ids=[]){
      if(!live())return;
      if(!modal){
        modal=document.createElement('dialog');
        modal.id='msManager';modal.setAttribute('aria-labelledby','msOpName');
        document.body.append(modal);
        modal.addEventListener('click',e=>{
          e.stopPropagation();
          const b=e.target.closest('[data-ms]');
          if(!b||b.disabled||!modal||!live())return;
          try{perform(b);}
          catch(e){const n=modal?.querySelector('#msProblem');if(n){n.textContent=e.message;n.hidden=false;}else note(e.message,true);}
        });
        modal.addEventListener('cancel',e=>{e.preventDefault();closePanel();});
        modal.addEventListener('keydown',e=>{
          e.stopPropagation();
          if(e.isComposing||e.keyCode===229)return;
          if(e.key==='Escape'){e.preventDefault();if(!e.repeat)closePanel();}
          if(e.key==='Enter'&&e.target.id==='msName'){e.preventDefault();modal.querySelector('[data-ms=save]').click();}
        });
      }
      const g=selected(id);
      let body='',header='',actions='';
      const ok=(k,label,extra='')=>button(k,label,'class="ms-confirm" '+extra);
      if(mode==='catalog'){header='选择分组';body=tree();}
      if(mode==='create'||mode==='manage'){
        header=mode==='create'?'新建分组':'管理分组';
        body='<label for="msName">分组名</label><input id="msName" placeholder="比如，门店实拍" maxlength="32" value="'+esc(g?.name||'')+'">'+
          '<p>只在当前浏览器保存。'+(ids.length?'这 '+ids.length+' 份素材会一起加入新分组。':'一份素材可以放到多个分组。')+'</p>';
        actions=(g?button('delete','删除分组','class="ms-danger"'):'')+ok('save',g?'保存修改':ids.length?'新建并加入':'确认新建');
      }
      if(mode==='delete'){
        header='删除分组？';
        body='<p>只删除「'+esc(g.name)+'」这个分组。原文件、收藏和其他分组都会保留。</p>';
        actions=button('do-delete','确认删除','class="ms-danger"');
      }
      if(mode==='assign'){
        header='加入分组';
        body='<p>所选 '+ids.length+' 份素材会加入你选的分组，原来的分组仍会保留。</p>'+
          '<div class="ms-options">'+map.groups.map(group=>{
            const included=ids.every(x=>group.ids.has(x));
            return button('include',icon('folder')+'<span>'+esc(group.name)+'</span><small>'+(included?'已加入':group.ids.size+' 份')+'</small>',
              'data-id="'+group.id+'" '+(included?'disabled':''));
          }).join('')+button('create-with',icon('plus')+'新建并加入','class="ms-new"')+'</div>';
      }
      if(mode==='remove'){
        header='移出分组？';
        body='<p>将 '+ids.length+' 份素材从「'+esc(g.name)+'」移出，原文件和其他分组都会保留。</p>';
        actions=ok('exclude','确认移出');
      }
      modal.innerHTML='<div class="ms-heading"><h2 tabindex="-1" id="msOpName">'+header+'</h2>'+button('cancel',icon('close'),'aria-label="关闭分组窗口"')+
        '</div><div id="msProblem" role="alert" hidden></div><div class="ms-content">'+body+'</div>'+
        (actions?'<div class="ms-decide">'+button('cancel','取消')+actions+'</div>':'');
      modal.action={mode,id,ids};
      if(!modal.open)modal.showModal();
      (modal.querySelector('#msName')||modal.querySelector('#msOpName')).focus({preventScroll:true});
      modal.querySelector('#msName')?.select();
    }
    function perform(b){
      const {ms:k,id}=b.dataset;
      const target=modal?.action;
      if(k==='view'){
        const next=layout()==='grid'?'list':'grid';
        try{commit('layout',{layout:next});}
        catch(e){
          data={...data,layout:next};
          note('本机无法保存布局，本次仍可切换。',true);
        }
        return render();
      }
      if(k==='folders')return panel('catalog');
      if(k==='group')return move(id);
      if(k==='manage'||k==='create')return panel(k,id);
      if(k==='cancel')return closePanel();
      if(k==='delete')return panel('delete',target.id);
      if(k==='do-delete'){
        commit('delete',{id:target.id});
        closePanel();if(group===target.id)group='';
        render();note('已删除分组。原文件仍然保留。');return;
      }
      if(k==='save'){
        const creating=target.mode==='create';
        const name=modal.querySelector('#msName').value;
        const id=creating?'set_'+crypto.randomUUID().replaceAll('-',''):target.id;
        if(!target.ids.every(exists))throw Error('部分素材已不可用，请重新选择。');
        commit(creating?'create':'rename',{id,name,ids:target.ids});
        closePanel();
        if(target.ids.length){
          if(organizing){group=id;reset();marked.clear();organizing=false;render(true,true);}
          else render();
          note('已新建「'+name.trim()+'」并加入 '+target.ids.length+' 份素材。');
        }else{
          render();note(creating?'已新建「'+name.trim()+'」。点整理后可批量选入素材。':'已修改分组名。');
        }
        return;
      }
      if(k==='organize'){
        if(organizing){organizing=false;marked.clear();}
        else{for(const id of picked)marked.add(id);organizing=true;}
        return render();
      }
      if(k==='clear'){marked.clear();return render();}
      if(k==='page'){
        const remove=current.every(a=>marked.has(a.id));
        for(const item of current)if(remove)marked.delete(item.id);else marked.add(item.id);
        return render();
      }
      if(k==='assign')return panel('assign','',id?[id]:[...marked]);
      if(k==='create-with')return panel('create','',target.ids);
      if(k==='remove'){
        const g=currentGroup();if(!g)return;
        return panel('remove',group,[...marked].filter(id=>g.ids.has(id)));
      }
      if(k==='include'||k==='exclude'){
        if(!target.ids.every(exists))throw Error('部分素材已不可用，请重新选择。');
        const adding=k==='include',gid=adding?id:target.id;
        const label=selected(gid)?.name;
        commit(adding?'add':'remove',{id:gid,ids:target.ids});
        if(adding&&organizing){group=gid;reset();marked.clear();organizing=false;closePanel();render(true,true);}
        else if(adding){closePanel();render();}
        else{closePanel();target.ids.forEach(id=>marked.delete(id));render();}
        note(adding?'所选素材已加入「'+label+'」。':'已移出 '+target.ids.length+' 份，原文件仍然保留。');
      }
    }
    function watch(e){
      if(!live()||e.key!==name&&e.key!==null)return;
      closePanel();read();render();note('本机分组刚在其他页面改过，已刷新。');
    }
    function close(){closePanel();window.removeEventListener('storage',watch);}
    read();
    window.addEventListener('storage',watch);
    return {selection,mark,currentGroup,groupsOf,perform,layout,metadata,narrow,update,close,
      scoped:()=>!!group,reset:()=>{group='';},begin:()=>{organizing=true;}};
  }
  return {key,decode,change,groupsFor,terms,button,create};
})();
