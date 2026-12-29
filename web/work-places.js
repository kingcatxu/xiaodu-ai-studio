'use strict';

// A place points into a project. Only the normal project loader can open it.
// Recents and explicit bookmarks are separate: moving on never erases a bookmark.
window.WorkPlaces=(()=>{
  const journal=window.PlaceHistory,position=window.ResumePosition;
  const q=s=>document.querySelector(s),room=()=>q('.creative-workspace.has-session');
  const memory=new WeakMap();
  const current=id=>state.projects?.find(p=>p.id===id&&!p.deleted_at&&!state.deletedProjectIds?.has(id));
  const live=owner=>!!owner&&owner===journal.space();
  const mark='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg>';
  let jumping=false,leaving=false,delay,desk;
  function records(){
    const data=journal.read();
    for(const k of ['recent','pins'])data[k]=data[k].filter(r=>current(r.position.id));
    return data;
  }
  function sample(){
    const local=memory.get(room());
    if(!local||!live(local.owner)||state.advancedEditor||!current(state.project?.id))return null;
    const record=position.capture(local);
    if(record)local.previous=record;
    return record;
  }
  function flush(){
    clearTimeout(delay);delay=null;
    const info=memory.get(room());
    if(!info?.dirty||jumping||leaving||state.conflict)return;
    const value=sample();
    if(value){journal.add(value);info.dirty=false;}
  }
  function changed(panel){
    const info=memory.get(room());
    if(!info||jumping||leaving||state.view!=='create'||state.advancedEditor)return;
    if(panel)info.panel=panel;
    info.dirty=true;
    if(!delay)delay=setTimeout(flush,350);
  }
  function mount(){
    const el=room(),owner=journal.space();
    if(!el||!owner||memory.has(el)||leaving)return;
    const info={owner};
    memory.set(el,info);
    // Override the desktop default only after explicit interaction with a pane.
    const activity=e=>{
      if(el!==room())return;
      if(e.type!=='focusin'){
        info.interacted=true;
        info.restoring=false;
      }
      const pane=e.target.closest?.('[data-pane]')?.dataset.pane;
      if(pane||e.target.closest?.('#workCanvas,#workChat'))
        changed(pane||(e.target.closest('#workChat')?'chat':'canvas'));
    };
    for(const type of ['focusin','pointerdown','click','wheel','keydown'])el.addEventListener(type,activity,{passive:true});
    el.addEventListener('scroll',e=>{
      if(info.restoring||el!==room()||!e.target.matches?.('.creative-canvas-content,#simpleChatMessages,.scene-strip nav'))return;
      // A transcript may auto-scroll while a model is writing. Do not let that
      // change which pane was last used.
      changed(e.target.id==='simpleChatMessages'?undefined:'canvas');
    },{capture:true,passive:true});
    for(const type of ['timeupdate','seeked','pause'])el.addEventListener(type,e=>{
      if(el===room()&&e.target.matches?.('[data-player-key="final"]'))changed();
    },true);
    changed();
  }
  function reset(){
    leaving=true;clearTimeout(delay);delay=null;
    journal.reset();window.LibraryResume?.reset();
    while(desk)desk.close();
    q('#resumeRail')?.replaceChildren();
  }
  function label(record,p){
    const r=record.position;
    const name={script:'剧本',scenes:'分镜',desk:'制作检查',video:'成片'}[r.stage];
    if(p.revision!==r.revision)return name+' · 作品已更新';
    if(r.panel==='chat')return '对话记录 · '+name;
    if(r.stage==='scenes'&&r.sceneIndex)return '第 '+r.sceneIndex+' 镜'+(p.scenes?.length?' / '+p.scenes.length+' 镜':'');
    if(r.stage==='script'&&r.line)return '剧本 · 第 '+r.line+' 行';
    if(r.stage==='video'&&r.seconds!==undefined){
      const two=n=>String(Math.floor(n)).padStart(2,'0');
      return '成片 · '+two(r.seconds/60)+':'+two(r.seconds%60);
    }
    return name;
  }
  function when(t){
    const s=Math.max(0,Math.floor((Date.now()-t)/1000));
    return s<60?'刚刚':s<3600?Math.floor(s/60)+' 分钟前':Math.floor(s/3600)+' 小时前';
  }
  function thumb(p,record){
    const r=record.position;
    const scene=r.sceneId&&p.revision===r.revision&&p.scenes?.find(s=>s.id===r.sceneId);
    const img=scene&&asset(scene.asset_id);
    const url=(img?.kind==='image'&&safeUrl(img.url))||projectArtwork(p).url;
    const glyph={script:'script',scenes:'slate',video:'play',desk:'check'}[r.stage];
    return '<i class="wp-thumb">'+(url?'<img alt="" loading="lazy" src="'+esc(url)+'">':icon(glyph))+'</i>';
  }
  function teaser(p,r){
    if(p.revision!==r.revision||r.panel==='chat')return '';
    const line=r.sceneId&&p.scenes?.find(s=>s.id===r.sceneId)?.text;
    return line?'<small>'+esc(Array.from(line).slice(0,72).join(''))+'</small>':'';
  }
  function sync(){
    const rail=q('#resumeRail');
    if(!rail||state.view!=='home'||leaving)return;
    const data=records(),row=data.recent[0]||data.pins[0];
    const library=window.LibraryResume?.available();
    if(!row&&!library&&!data.paused){rail.replaceChildren();rail.hidden=true;return;}
    const project=row&&current(row.position.id);
    const caption=row?(data.recent.length?'上次看到':'我的书签'):library?'上次的作品列表':'位置记录';
    const title=project?conversationTitle(project):library?'恢复筛选和翻页位置':'已暂停自动记录';
    const hint=project?label(row,project):library?'回到作品库':'管理记录';
    const html='<button type="button" id="resumeLast" aria-haspopup="dialog" title="'+esc(title)+'">'+
      (row?thumb(project,row):'<i class="wp-thumb">'+icon(library?'book':'history')+'</i>')+
      '<span><strong>'+esc(title)+'</strong><small><b>'+caption+'</b>'+esc(hint)+'</small></span>'+icon('forward')+'</button>'+
      '<button type="button" id="resumeList" aria-label="最近位置和书签" title="最近位置和书签" aria-haspopup="dialog">'+mark+'<span>位置</span></button>';
    rail.hidden=false;
    if(rail._html!==html||!rail.childElementCount){rail.innerHTML=html;rail._html=html;}
    rail.querySelector('#resumeLast').onclick=()=>row?void resume(row):library?void libraryOpen():open();
    rail.querySelector('#resumeList').onclick=open;
  }
  async function libraryOpen(){
    try{await openStudioLibrary({resume:true});}catch(e){toast(e.message,'error');}
  }
  async function resume(row,from){
    const owner=journal.space(),r=position.clean(row.position);
    if(jumping||leaving||!owner||!r)return;
    if(!current(r.id)||Date.now()-row.at>=86400000){
      toast('这个位置已失效。请从作品库重新打开。');sync();from?.render();return;
    }
    if(state.homeSending||state.chatSending||state.browserExport||state.chatUploadBusy||state.simpleBusy){
      toast('当前操作还没完成，稍后再试。');return;
    }
    flush();
    jumping=true;
    let cancel;
    try{
      const sameRoom=state.view==='create'&&!state.advancedEditor&&state.project?.id===r.id;
      if(sameRoom){
        await saveNow();
        if(!live(owner)||state.conflict||state.project?.id!==r.id)return;
        from?.close();
      }else{
        if(from)cancel=window.StudioLayers.returning(from.d,from.render);
        if(!await window.StudioLayers.open('create',{id:r.id})){cancel?.();return;}
      }
      if(!live(owner)||state.project?.id!==r.id||state.view!=='create')return;
      const same=r.revision===state.project.revision;
      window.StudioLayout?.remember();
      state.chatResultView=r.stage;
      state.chatShowHistory=same&&r.history;
      if(r.stage==='video')state.previewJobId=same&&currentOutputs().some(j=>j.id===r.outputId)?r.outputId:null;
      refreshChatFragments();
      const el=room(),info=memory.get(el);
      if(info)info.interacted=false;
      if(r.stage==='desk'&&isDirectorProject()&&(currentOutput()||currentTimelineReady()))await loadProductionReview();
      if(!live(owner)||room()!==el||state.chatResultView!==r.stage||state.project?.id!==r.id)return;
      if(info?.interacted){info.dirty=true;return;}
      if(info){
        info.restoring=true;
        requestAnimationFrame(()=>requestAnimationFrame(()=>{info.restoring=false;}));
      }
      const restored=position.restore(r);
      if(info){info.panel=r.panel;info.previous=r;info.dirty=true;}
      if(!restored)toast('作品有更新，已打开最新版本。');
      else if(r.outputId&&currentOutput()?.id!==r.outputId)toast('成片已更换，已从头打开。');
    }catch(e){cancel?.();toast(e.message,'error');}
    finally{jumping=false;flush();}
  }

  // Offer the real displayed rows, including merged dialogue. Previews never
  // enter sessionStorage and a manually chosen row leaves the recent place alone.
  function choices(initial){
    if(initial?.panel!=='canvas'||state.project?.id!==initial.id||state.project.revision!==initial.revision)return [];
    if(initial.stage==='scenes'&&initial.sceneIndex){
      return state.project.scenes.map((s,i)=>({
        n:i+1,text:s.text,position:{...initial,sceneIndex:i+1,sceneId:s.id,offset:12}
      }));
    }
    if(initial.stage==='script'&&initial.line){
      return [...room().querySelectorAll('[data-reading-row]')].map(node=>{
        const line=Number(node.dataset.readingRow);
        return {n:line,text:node.querySelector('p')?.textContent,position:{...initial,line,offset:12}};
      });
    }
    return [];
  }
  let seq=0;
  function open(){
    const owner=journal.space();if(!owner||leaving||jumping)return;
    const previous=desk;
    if(previous&&previous.d===document.activeElement?.closest('dialog'))return;
    const d=document.createElement('dialog'),heading='placesTitle'+(++seq);
    d.id=previous?'resumeDesk'+seq:'resumeDesk';
    d.className='sl-sheet wp-desk';
    d.setAttribute('aria-labelledby',heading);
    const initial=sample(),options=choices(initial);
    let here=initial;
    if(here)q('[data-player-key="final"]')?.pause();
    flush();
    if(previous)for(const b of previous.d.querySelectorAll('#resumePin,#resumeForget,#resumeChoice')){b.dataset.wasId=b.id;b.removeAttribute('id');}
    const self={d,render,close};
    desk=self;
    let pins=!!here||!records().recent.length&&!!records().pins.length;
    d.innerHTML='<header><h2 id="'+heading+'">'+mark+'最近位置与书签</h2>'+
      '<button type="button" data-sl-exit aria-label="关闭位置列表">'+icon('close')+'</button></header>'+
      '<div class="wp-body"><div class="wp-here"></div><div class="wp-switch" role="group" aria-label="位置类型"></div>'+
      '<div class="wp-list"></div><div class="wp-library"></div><p role="status" class="wp-note"></p></div>'+
      '<footer><button type="button" data-pause></button><button type="button" id="resumeForget">清空位置</button></footer>';
    const find=s=>d.querySelector(s),note=find('.wp-note');
    const valid=()=>d.isConnected&&live(owner)&&desk===self;
    function close(){
      if(d.open)d.close();
      d.remove();if(desk===self)desk=previous;
      if(previous)for(const b of previous.d.querySelectorAll('[data-was-id]')){b.id=b.dataset.wasId;delete b.dataset.wasId;}
      if(!leaving&&live(owner))sync();
    }
    function render(){
      if(!valid())return;
      const {recent,pins:marks,paused}=records(),rows=pins?marks:recent;
      const list=find('.wp-list'),tabs=find('.wp-switch');
      const focus=document.activeElement,prior=focus?.closest('.wp-row');
      const index=prior?[...list.children].indexOf(prior):-1;
      const activeTab=focus?.closest('[data-recent],[data-marks]');
      const offset=find('.wp-body').scrollTop;
      note.textContent='只在当前标签页保留 24 小时。'+(paused?'已暂停自动记录，仍可手动加书签。':'最多记住 8 部作品和 12 个书签。');
      if(here&&current(here.id)){
        const pinned=marks.some(m=>journal.same(here,m.position));
        find('.wp-here').innerHTML='<div><small>正在看</small><strong>'+esc(label({position:here},current(here.id)))+
          '</strong></div><button type="button" id="resumePin"'+(pinned?' disabled':'')+'>'+icon(pinned?'check':'plus')+(pinned?'已记住':'加书签')+'</button>';
        if(options.length>1){
          const scene=here.stage==='scenes',select=document.createElement('select');
          select.id='resumeChoice';
          const prompt=scene?'选择要记住的镜头':'选择要记住的台词';
          select.setAttribute('aria-label',prompt);
          const caption=find('.wp-here small');
          caption.textContent=prompt;
          for(const o of options){
            const text=Array.from((o.text||'').trim()).slice(0,34).join('');
            const opt=new Option('第 '+o.n+(scene?' 镜':' 行')+(text?' · '+text:''),String(o.n));
            opt.selected=journal.same(o.position,here);
            select.add(opt);
          }
          find('.wp-here strong').replaceWith(select);
          select.onchange=()=>{
            const selected=options[select.selectedIndex]?.position;
            if(!selected||!valid())return;
            here=journal.same(initial,selected)?initial:selected;
            render();find('#resumeChoice')?.focus({preventScroll:true});
          };
        }
        find('#resumePin').onclick=()=>{
          if(!valid())return;
          const saved=journal.add(here,true);
          if(saved!==true){note.textContent=saved==='full'?'书签已满，请先删掉一个旧书签。':'浏览器没有保存这条书签。';return;}
          pins=true;render();find('[data-marks]').focus({preventScroll:true});
          note.textContent='已加书签，可在首页点「位置」找回。';
        };
      }
      tabs.innerHTML='<button type="button" data-recent aria-pressed="'+(!pins)+'">最近打开 <b>'+recent.length+'</b></button>'+
        '<button type="button" data-marks aria-pressed="'+pins+'">我的书签 <b>'+marks.length+'</b></button>';
      const switchTo=show=>{pins=show;render();find(show?'[data-marks]':'[data-recent]').focus({preventScroll:true});};
      find('[data-recent]').onclick=()=>switchTo(false);
      find('[data-marks]').onclick=()=>switchTo(true);
      list.innerHTML=rows.length?rows.map((row,i)=>{
        const p=current(row.position.id),name=conversationTitle(p),hint=label(row,p);
        return '<div class="wp-row"><button type="button" data-book-open="'+i+'" title="'+esc(name)+'">'+thumb(p,row)+
          '<span><strong>'+esc(name)+'</strong><span class="wp-meta"><b>'+esc(hint)+'</b> · '+when(row.at)+'</span>'+
          teaser(p,row.position)+'</span>'+icon('forward')+'</button>'+
          '<button type="button" data-book-drop="'+i+'" aria-label="移除'+esc(name+' '+hint)+'" title="'+(pins?'移除书签':'忘记位置')+'">'+icon('close')+'</button></div>';
      }).join(''):'<div class="wp-empty">'+(pins?mark:icon('history'))+'<span>'+(pins?'看到想留的地方，点作品顶部的「书签」。':'还没有最近位置。')+'</span></div>';
      for(const b of list.querySelectorAll('[data-book-open]'))b.onclick=()=>{if(valid())void resume(rows[Number(b.dataset.bookOpen)],self);};
      for(const b of list.querySelectorAll('[data-book-drop]'))b.onclick=()=>{
        if(!valid())return;
        if(journal.drop(rows[Number(b.dataset.bookDrop)],pins)){render();sync();}
      };
      const lib=find('.wp-library');
      lib.replaceChildren();
      if(!here&&window.LibraryResume?.available()){
        lib.innerHTML='<button type="button">'+icon('search')+'恢复上次的作品列表'+icon('forward')+'</button>';
        lib.firstElementChild.onclick=()=>{window.StudioLayers.returning(d,render);void libraryOpen();};
      }
      const toggle=find('[data-pause]');
      toggle.innerHTML=icon(paused?'play':'clock')+(paused?'恢复自动记录':'暂停自动记录');
      toggle.onclick=()=>{
        if(!valid())return;
        if(journal.pause(!paused)){render();sync();}
        else note.textContent='当前浏览器不支持暂存。';
      };
      const forget=find('#resumeForget');
      forget.disabled=!recent.length&&!marks.length;
      forget.onclick=async()=>{
        if(!valid()||!await confirmAction('清空最近位置和书签？','作品、草稿和作品库的筛选会保留。','清空位置')||!valid())return;
        const info=memory.get(room());if(info)info.dirty=false;
        journal.clear();close();
      };
      if(activeTab)find(pins?'[data-marks]':'[data-recent]').focus({preventScroll:true});
      if(index>=0)(list.children[Math.min(index,rows.length-1)]?.querySelector(focus?.hasAttribute('data-book-drop')?'[data-book-drop]':'[data-book-open]')||find('[aria-pressed=true]')).focus({preventScroll:true});
      find('.wp-body').scrollTop=offset;
    }
    d.querySelector('[data-sl-exit]').onclick=close;
    d.addEventListener('close',()=>{if(d.isConnected)close();},{once:true});
    d.addEventListener('keydown',e=>{
      if(e.key==='Escape'&&!e.isComposing){e.preventDefault();e.stopPropagation();if(!e.repeat)close();}
    });
    document.body.append(d);render();d.showModal();
  }
  function forget(id){journal.forget(id);sync();}
  function init(){
    window.addEventListener('pagehide',flush);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)flush();else sync();});
    window.addEventListener('studio-library-change',sync);
    new MutationObserver(()=>{
      if(document.body.hasAttribute('data-space-changed'))reset();
    }).observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
  }
  return {init,mount,sync,open,reset,forget,flush,changed,paused:()=>journal.read().paused};
})();
