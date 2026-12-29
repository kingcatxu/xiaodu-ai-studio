// Private, manual snapshot of one revision and (when available) one rendered film.
// This module has no automatic read or background upload.
window.NoteBackup=(()=>{
  'use strict';
  const narrow=({id,text,done,start,end,row})=>({id,text,done,start,end,row});
  const equal=(a,b)=>a.text===b.text&&a.done===b.done&&a.start===b.start&&a.end===b.end&&a.row===b.row;
  function compare(local,remote){
    const byId=new Map(local.map(n=>[n.id,n]));
    const extra=[],clashes=[];
    for(const n of remote){
      const original=byId.get(n.id);
      if(!original)extra.push(n);
      else if(!equal(original,n)&&!local.some(x=>equal(x,n)))clashes.push(n);
    }
    const identical=local.length===remote.length&&remote.every(n=>byId.has(n.id)&&equal(byId.get(n.id),n));
    return {extra,clashes,count:extra.length+clashes.length,identical};
  }
  function combine(local,remote,newId){
    const {extra,clashes,count}=compare(local,remote);
    if(count+local.length>250)throw Error('合并后会超过 250 条。请先导出并整理本机笔记。');
    const ids=new Set([...local,...remote].map(n=>n.id));
    return [...local,...extra,...clashes.map(n=>{
      const id=newId();
      if(!id||ids.has(id))throw Error('生成笔记编号失败，请重试。');
      ids.add(id);return {...n,id};
    })];
  }
  function open({input,data,film,live,read,local,restore,label,download}){
    const {api,project,output}=input,origin=document.activeElement;
    if(!live()||!api||document.querySelector('#rnBackup'))return;
    const endpoint='/projects/'+encodeURIComponent(project.id)+'/note-snapshot?revision='+project.revision+'&output='+encodeURIComponent(film?output.id:'');
    const d=document.createElement('dialog');
    d.id='rnBackup';d.setAttribute('aria-labelledby','nbTitle');
    d.innerHTML='<header><div><h2 id="nbTitle">本版笔记备份</h2><p></p></div><button type="button" data-nb="close">关闭</button></header>'+
      '<section><div class="nb-diff"></div><div class="nb-old"></div><div class="nb-local"><div class="nb-counts"></div><details><summary>看空间里的笔记</summary><ol></ol></details>'+
      '<p class="nb-info">只备份本版已记下的意见、位置和处理状态，保存在当前账号空间，未另行加密。不会上传原片或写进发布包。旧版可单独查看和下载。</p><button type="button" data-nb="history">查看其他版本</button></div></section>'+
      '<div class="nb-status" role="status"></div><footer></footer>';
    const q=s=>d.querySelector(s);
    q('header p').textContent=(data.title||'未命名作品')+' · '+(film?'成片':'稿件')+' v'+project.revision;
    let remote,base,stage='',controller;
    const active=()=>d.open&&live();
    const watcher=new MutationObserver(()=>{if(!active())close();});
    function close(){
      watcher.disconnect();controller?.abort();
      if(d.open)d.close();d.remove();
      if(live()&&origin?.isConnected)origin.focus({preventScroll:true});
    }
    const text=(s,t)=>{q(s).textContent=t;};
    const status=t=>text('.nb-status',t);
    function options(rows){
      q('footer').replaceChildren(...rows.map(([id,title,style])=>{
        const b=document.createElement('button');b.type='button';b.dataset.nb=id;b.textContent=title;
        if(style)b.className=style;
        return b;
      }));
    }
    function render(msg=''){
      if(!active())return;
      base=local().map(narrow);
      const saved=remote.notes;
      const {count,clashes,identical}=compare(base,saved);
      stage='ready';
      const pair=(label,arr)=>{
        const item=document.createElement('div'),name=document.createElement('span'),num=document.createElement('strong');
        name.textContent=label;num.textContent=arr.length+' 条 · '+arr.filter(n=>!n.done).length+' 待改';
        item.append(name,num);return item;
      };
      q('.nb-counts').replaceChildren(pair('这台设备',base),pair('账号空间',saved));
      q('details').hidden=!saved.length;
      text('summary','查看空间备份 · '+(remote.updated_at?new Date(remote.updated_at).toLocaleString('zh-CN',{hour12:false}):''));
      q('ol').replaceChildren(...saved.map(n=>{
        const li=document.createElement('li'),b=document.createElement('b');
        b.textContent=label(n)+' · '+(n.done?'已处理':'待改');li.append(b,document.createTextNode(n.text));return li;
      }));
      text('.nb-diff',identical?(saved.length?'两边笔记一致。':'本版还没有笔记。先写一条，再备份。'):
        !saved.length?'账号空间还没有本版的备份。':count?'可以合并 '+count+' 条到本机。'+(clashes.length?'其中 '+clashes.length+' 条两边都改过，会保留两份。':'原有笔记都会保留。'):'本机已有空间里的全部内容。');
      const actions=[['reload','重新读取']];
      if(saved.length)actions.push(['delete','删除备份','nb-danger']);
      if(!identical&&base.length)actions.push(['put',saved.length?'更新备份':'存到空间',count?'':'nb-primary']);
      if(count)actions.push(['pull','合并到本机','nb-primary']);
      options(actions);status(msg);
    }
    function fail(error){
      stage='error';
      options([['reload','重新读取','nb-primary']]);
      status(error?.name==='TimeoutError'||error instanceof TypeError?'没收到服务器确认，请重新读取后核对。':error.message||'这次没成功，请重新读取。');
    }
    async function request(method='GET'){
      if(!active()||stage==='pending')return;
      stage='pending';options([]);controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),15000);
      q('.nb-local').hidden=false;q('.nb-old').replaceChildren();text('#nbTitle','本版笔记备份');
      q('details').hidden=true;q('details').open=false;
      text('.nb-diff','');status(method==='GET'?'正在读取本版备份…':'正在保存，请稍候…');
      try{
        const data=method==='GET'?undefined:method==='DELETE'?{version:remote.version}:{version:remote.version,notes:base};
        const reply=await api(endpoint,{method,data,signal:controller.signal});
        if(!active())return;
        if(!Number.isSafeInteger(reply.version)||reply.version<0)throw Error('备份版本有误，请重新读取。');
        remote={...reply,notes:read(JSON.stringify(reply.notes)).map(narrow)};
        render(method==='GET'?'':method==='PUT'?'已存到账号空间。':'空间备份已删除，本机笔记还在。');
      }catch(e){if(active())fail(controller.signal.aborted?Error('请求超时，请重新读取后核对。'):e);}
      finally{clearTimeout(timeout);}
    }
    let historic,archiveRows=[];
    const archive='/projects/'+encodeURIComponent(project.id)+'/note-archive';
    const stamp=v=>new Date(v.updated_at).toLocaleString('zh-CN',{hour12:false});
    const titleFor=v=>(v.output?'成片':'稿件')+' v'+v.revision+(v.output?' · '+v.output.slice(-6):'');
    const scope=v=>'?revision='+v.revision+'&output='+encodeURIComponent(v.output);
    function showHistory(message=''){
      stage='history';historic=null;
      text('#nbTitle','其他版本的笔记');
      text('.nb-diff',archiveRows.length?'按备份时间排列，最多显示最近 100 份。':'还没有其他版本的备份。');
      q('.nb-old').replaceChildren(...archiveRows.map((v,i)=>{
        const b=document.createElement('button'),name=document.createElement('strong'),count=document.createElement('span');
        b.type='button';b.dataset.nb='item';b.dataset.index=String(i);name.textContent=titleFor(v);
        count.textContent=v.count+' 条 · '+stamp(v);b.append(name,count);return b;
      }));
      options([['reload','回到本版']]);status(message);
    }
    function seeOld(){
      stage='item';
      text('#nbTitle','查看历史笔记');
      text('.nb-diff',titleFor(historic)+' · '+stamp(historic));
      const list=document.createElement('ol');
      for(const n of historic.notes){
        const li=document.createElement('li'),b=document.createElement('b');
        b.textContent=label(n)+' · '+(n.done?'已处理':'待改');li.append(b,document.createTextNode(n.text));list.append(li);
      }
      q('.nb-old').replaceChildren(list);
      status('旧版位置只供参考，不会改动当前稿。');
      options([['history','返回列表'],['remove-old','删除这份','nb-danger'],['export-old','下载清单','nb-primary']]);
    }
    function downloadOld(){
      const rows=[data.title,titleFor(historic),stamp(historic)];
      for(const n of historic.notes)rows.push('',label(n)+'　'+(n.done?'已处理':'待改'),n.text);
      download(data.filename+'_审片笔记_v'+historic.revision+'.txt',new Blob(['\ufeff'+rows.join('\r\n')],{type:'text/plain;charset=utf-8'}));
    }
    async function historyRequest(row,remove=false){
      if(!active()||stage==='pending')return;
      stage='pending';q('.nb-local').hidden=true;q('.nb-old').replaceChildren();
      text('.nb-diff','');options([]);status(remove?'正在删除…':'正在读取其他版本…');
      controller=new AbortController();const timeout=setTimeout(()=>controller.abort(),15000);
      try{
        const reply=await api(archive+(row?'/item'+scope(row):scope({revision:project.revision,output:film?output.id:''})),
          {method:remove?'DELETE':'GET',signal:controller.signal,data:remove?{version:row.version}:undefined});
        if(!active())return;
        if(!row){archiveRows=reply.items;showHistory();}
        else if(remove){
          archiveRows=archiveRows.filter(v=>v.revision!==row.revision||v.output!==row.output);
          showHistory('旧备份已删除。本机笔记没变。');
        }else{
          historic={...row,...reply,notes:read(JSON.stringify(reply.notes)).map(narrow)};seeOld();
        }
        q('section').scrollTop=0;
      }catch(error){
        if(!active())return;
        stage='history-error';status(error.status?error.message:'没有收到确认，请重新读取列表。');
        options([['reload','回到本版'],['history','重新读取列表']]);
      }finally{clearTimeout(timeout);}
    }
    function confirm(action){
      stage=action;
      const remove=action==='delete',pull=action==='pull';
      status(remove?'将删除账号空间里的 '+remote.notes.length+' 条备份。本机笔记不会删除。':pull?
        '把空间里的新笔记加到这台设备，内容不同的同一条会保留两份。':
        '将本机 '+base.length+' 条笔记上传到当前空间。'+(remote.notes.length?'这会替换原来的 '+remote.notes.length+' 条备份。需要保留两边内容，请先合并到本机。':''));
      options([['back','取消'],['confirm',remove?'确认删除':pull?'确认合并':'确认备份',remove?'nb-danger':'nb-primary']]);
      q('[data-nb=back]').focus();
    }
    d.addEventListener('click',e=>{
      const k=e.target.closest('button')?.dataset.nb;
      if(!k)return;
      if(k==='close'||!active())return close();
      if(stage==='pending')return;
      if(k==='reload')return void request();
      if(k==='history')return void historyRequest();
      if(k==='item'&&stage==='history')return void historyRequest(archiveRows[Number(e.target.closest('button').dataset.index)]);
      if(k==='export-old'&&historic)return downloadOld();
      if(k==='remove-old'&&historic){
        stage='remove-old';status('确认删除这份历史备份？删除后不能从空间取回。');
        options([['keep','取消'],['erase','确认删除','nb-danger']]);q('[data-nb=keep]').focus();return;
      }
      if(k==='keep'&&historic)return seeOld();
      if(k==='erase'&&stage==='remove-old')return void historyRequest(historic,true);
      try{
        if(k==='back'){render();return;}
        if(JSON.stringify(local().map(narrow))!==JSON.stringify(base))return render('本机笔记有变化，请核对后再操作。');
        if(k==='confirm'){
          if(stage==='pull'){
            const next=combine(base,remote.notes,()=>crypto.randomUUID()),added=next.length-base.length;
            restore(base,next);render('已合并 '+added+' 条到本机，空间备份没变。');
          }else if(stage==='delete'||stage==='put')void request(stage==='delete'?'DELETE':'PUT');
        }else if(stage==='ready')confirm(k);
      }catch(error){fail(error);}
    });
    d.addEventListener('cancel',e=>{e.preventDefault();close();});
    d.addEventListener('close',close,{once:true});
    d.addEventListener('keydown',e=>e.stopPropagation());
    document.body.append(d);d.showModal();q('button').focus();
    watcher.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['data-space-changed']});
    void request();
    return {close};
  }
  return {open,combine,compare};
})();
