// Only explicit "确认保存" writes one rendered video to the authenticated workspace.
window.CutLibrary=(()=>{
  'use strict';
  const mb=1024*1024;
  // Each editor creates its own live() closure. A search is scoped to that
  // one editor session and holds no reference to a video or its file data.
  const positions=new WeakMap();
  const safe=s=>String(s||'').replace(/[<>:"/\\|?*\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/gu,' ').trim();
  const text=(tag,value)=>{const e=document.createElement(tag);e.textContent=value;return e;};
  function entry(a){
    const version=a.cut_version;
    return {name:String(a.name||'视频素材'),url:a.url,kind:version?'剪辑版':'素材',series:version?.series,
      label:version?.label,date:a.created_at,duration:a.duration,size:a.size_bytes};
  }
  function matches(items,kind,query){
    const words=query.trim().toLowerCase().split(/\s+/);
    return items.filter(o=>!kind||o.kind===kind).filter(o=>{
      const value=[o.series,o.label,o.name,o.kind].join(' ').toLowerCase();
      return words.every(w=>value.includes(w));
    });
  }
  function prepare(file,name,version){
    const series=safe(name),label=safe(version),ext=file.name.split('.').pop().toLowerCase();
    if(!series||!label||series.length>60||label.length>30)throw Error('请填写片名和版本名，片名最多 60 字，版本名最多 30 字。');
    if(!file.size||file.size>40*mb)throw Error('空间素材每条最多 40 MB，请先缩短视频，或下载到本机。');
    if(!['mp4','mov','webm','m4v'].includes(ext))throw Error('请先导出 MP4 再存入空间。');
    return {filename:series+' · '+label+'.'+ext,version:{series,label}};
  }
  function open({row,ctx,pool,live,saved,take,compare}){
    if(!live())return;
    const saving=!!row,{esc,icon}=ctx;
    const d=document.createElement('dialog');d.id=saving?'ctSave':'ctLibrary';d.className='cv-dialog';
    const heading=saving?'存到空间':'站内视频';
    d.setAttribute('aria-label',heading);
    const q=s=>d.querySelector(s), all=s=>[...d.querySelectorAll(s)];
    const btn=(k,v,attr='')=>'<button type="button" data-ct="'+k+'" '+attr+'>'+v+'</button>';
    d.innerHTML='<header><h2>'+heading+'</h2>'+btn('back',icon('close'),'aria-label="返回上一级"')+'</header>';
    const abort=new AbortController();
    let pending=false,kind='',limit=30,selected=[],remember;
    const current=()=>live()&&d.open&&!abort.signal.aborted;
    function close(){
      if(current())remember?.();
      abort.abort();if(d.open)d.close();d.remove();
    }
    const note=(value,bad=false)=>{const el=q('.cv-status');el.textContent=value;el.classList.toggle('cv-error',bad);};
    const stop=()=>{if(!pending)close();};
    function start(){
      d.onkeydown=e=>e.stopPropagation();
      d.onclose=close;d.oncancel=e=>{e.preventDefault();stop();};
      d.addEventListener('click',e=>{e.stopPropagation();if(e.target.closest('[data-ct=back]'))stop();});
      document.body.append(d);d.showModal();
    }
    if(saving){
      const name=(row.series||safe(row.file.name.replace(/\.[^.]+$/,''))).slice(0,60);
      d.insertAdjacentHTML('beforeend','<form class="cv-form">'+
        '<div class="cv-summary">'+icon('video')+'<div><strong>'+esc(row.file.name)+'</strong><small>'+(row.file.size/mb).toFixed(1)+' MB　·　'+esc(ctx.workspace)+'</small></div></div>'+
        '<label>片名<input id="cvSeries" required maxlength="60" autocomplete="off" placeholder="这条片子叫什么？"></label>'+
        '<label>版本名<input id="cvLabel" required maxlength="30" autocomplete="off" placeholder="比如去掉片头、配音第二版"></label>'+
        '<p class="cv-status" role="status"></p><p>只上传这条视频到当前空间的素材库。原片和剪辑参数请另外保存。</p>'+
        '<button class="cv-primary" type="submit" data-ct="upload">'+icon('upload')+'确认保存</button></form>');
      const series=q('#cvSeries'),label=q('#cvLabel'),submit=q('[type=submit]');
      series.value=name;
      const hint=()=>{
        const siblings=pool.filter(t=>t.series===safe(series.value));
        const duplicate=siblings.some(t=>t.label===safe(label.value));
        note(duplicate?'已有同名版本，会另存一份。':siblings.length?'同片名已有 '+siblings.length+' 版，会新增一版。':'保存后可在「站内视频 → 剪辑版」找回。');
      };
      label.value=row.name==='本机'?'初剪':row.name;
      series.oninput=label.oninput=hint;hint();
      try{prepare(row.file,series.value,label.value);}
      catch(e){note(e.message,true);submit.disabled=row.file.size>40*mb;}
      q('form').onsubmit=async e=>{
        e.preventDefault();e.stopPropagation();
        if(pending||!current())return;
        try{
          const {version,filename}=prepare(row.file,series.value,label.value);
          pending=true;
          for(const b of all('input,button'))b.disabled=true;
          note('正在检查视频…');
          const metadata=await window.CloudExport.inspectMedia(row.file);
          if(!current())return;
          if(!metadata.width||!metadata.height)throw Error('读不到视频画面，请先导出 MP4。');
          const form=new FormData();
          form.append('file',row.file,filename);
          form.append('metadata',JSON.stringify({...metadata,cut_version:version}));
          note('正在存到当前空间，请保持页面打开…');
          const item=await ctx.saveVersion(form,abort.signal);
          if(current()){close();saved(item);}
        }catch(e){
          if(current())note(/[\u4e00-\u9fff]/.test(e.message)?e.message:'未确认保存结果，请检查网络并刷新素材库。',true);
        }finally{
          pending=false;
          for(const b of all('input,button'))b.disabled=false;
        }
      };
      start();label.focus();label.select();return d;
    }
    const items=[...pool].sort((a,b)=>(Date.parse(b.date)||0)-(Date.parse(a.date)||0));
    d.insertAdjacentHTML('beforeend','<div class="cv-tools"><input type="search" aria-label="查找视频" placeholder="搜索片名、版本名或素材">'+
      '<div class="cv-kinds">'+['全部','剪辑版','成片','素材'].map((name,i)=>btn('kind',name,'data-kind="'+(i?name:'')+'"')).join('')+'</div></div>'+
      '<div class="ct-choices"></div><div class="cv-tail"><span class="cv-status" role="status"></span>'+btn('compare-pair',icon('layout')+'对比两条','disabled')+'</div>');
    if(!compare)q('[data-ct=compare-pair]').remove();
    const field=q('[type=search]'),box=q('.ct-choices');
    const prior=positions.get(live);
    if(prior){
      field.value=prior.query;kind=prior.kind;limit=prior.limit;
      if(compare)selected=prior.urls.map(url=>items.find(item=>item.url===url)).filter(Boolean);
    }
    remember=()=>positions.set(live,{query:field.value,kind,limit,top:box.scrollTop,urls:selected.map(item=>item.url)});
    const render=()=>{
      const filtered=matches(items,kind,field.value);
      for(const tab of all('[data-kind]'))tab.setAttribute('aria-pressed',String(tab.dataset.kind===kind));
      box.replaceChildren();
      if(!filtered.length)box.append(text('p',field.value?'没找到匹配的视频。':kind==='剪辑版'?'选一条视频，点「存到空间」，就能在这里找回。':'这里还没有视频。先从本机添加吧。'));
      for(const o of filtered.slice(0,limit)){
        const idx=items.indexOf(o),card=document.createElement('div');card.className='cv-item';
        const pos=selected.indexOf(o),check=pos<0?'':pos?'B':'A';
        const info=[o.kind,o.date&&String(o.date).slice(0,10),o.duration>0&&Number(o.duration).toFixed(1)+' 秒',o.size>0&&(o.size/mb).toFixed(1)+' MB'].filter(Boolean);
        const name=o.series?o.series+' · '+o.label:o.name;
        card.innerHTML=btn('take',icon('video')+'<span><strong>'+esc(name)+'</strong><small>'+esc(info.join(' · '))+'</small></span>','data-index="'+idx+'" title="'+esc(name)+'"')+
          btn('select-version',check||icon('plus'),'data-index="'+idx+'" aria-pressed="'+(pos>=0)+'" aria-label="'+(check?'取消选择 ':'加入对比 ')+esc(name)+'"');
        if(!compare){card.lastElementChild.remove();card.style.gridTemplateColumns='minmax(0,1fr)';}
        box.append(card);
      }
      if(filtered.length>limit)box.insertAdjacentHTML('beforeend',btn('more','再看一些'));
      if(!compare){note('共 '+filtered.length+' 条 · 点片名开始编辑');return;}
      note(selected.length?'选了 '+selected.length+' / 2 条，按 A、B 顺序对比。':'共 '+filtered.length+' 条 · 点右边的加号选两条');
      q('[data-ct=compare-pair]').disabled=selected.length!==2;
    };
    field.oninput=()=>{limit=30;box.scrollTop=0;render();};
    d.onclick=e=>{
      const b=e.target.closest('button');if(!b||!current())return;
      const k=b.dataset.ct,o=items[Number(b.dataset.index)];
      if(k==='kind'){kind=b.dataset.kind;field.oninput();}
      else if(k==='more'){
        const count=limit;limit+=30;render();
        box.children[count]?.querySelector('[data-ct=take]')?.focus({preventScroll:true});
      }
      else if(k==='select-version'&&o){
        if(selected.includes(o))selected=selected.filter(v=>v!==o);
        else if(selected.length<2)selected.push(o);
        else return note('已选两条，先点 A 或 B 取消一条。',true);
        render();q('[data-ct=select-version][data-index="'+items.indexOf(o)+'"]')?.focus({preventScroll:true});
      }else if(k==='take'&&o){close();take(o);}
      else if(k==='compare-pair'&&selected.length===2){close();compare(selected);}
    };
    render();start();field.focus({preventScroll:true});box.scrollTop=prior?.top||0;return d;
  }
  return {entry,matches,prepare,open};
})();
