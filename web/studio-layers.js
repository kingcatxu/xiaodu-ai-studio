'use strict';
// Only one copy of the running editor owns jobs, saves and workspace identity.
// Keep the original page nodes (and their listeners) until the child is dismissed.
window.StudioLayers=(()=>{
  const pages=[],panels=[];
  const names={home:'新的创作',create:'创作工作台',actors:'演员与试音',settings:'模型设置',works:'作品管理'};
  const fields=['view','step','advancedEditor','pageDirty','actorSearch','serviceActors','actorsFromCreate',
    'settingsFromCreate','worksFromCreate','worksFilter','worksSearch','jobsScope','workList','previewJobId',
    'chatShowHistory','chatResultView','chatCanvasExpanded','chatSelectionQuote','readMode','timelineClipId',
    'locateScene','selectedScenes','draftSceneRows','actorEditor','editingKnowledge','seriesTarget'];
  const homeFields=['homeDraft','homeReferences','homeError','homeCreateRequest','homePresenter','homeSeriesId','homeDirectorMode',
    'homeIdeaKind','shootPlan','homeDelivery','homeInspiration','inspirationIndustryId','inspirationSeriesId','creativeInspirationFilter'];
  const projectFields=['project','reviews','versions','bForkRequest','lastBrowserExport','productionReview','productionIssueContext','dirty','conflict'];
  const pick=keys=>Object.fromEntries(keys.map(k=>[k,state[k]]));
  const page=()=>pages.at(-1);
  const front=()=>document.activeElement?.closest?.('dialog[open]');
  const live=space=>!document.body.hasAttribute('data-space-changed')&&workspaceIdentity()===space;
  const safeParent=()=>!state.dialogView||['studio-library','jump'].includes(state.dialogView);
  let template,opening=false,serial=0;
  function capture(root){
    const origin=document.activeElement,screen=[window.scrollX,window.scrollY];
    const elements=[root,...root.querySelectorAll('*')].filter(el=>el.scrollTop||el.scrollLeft||el===root);
    const scroll=elements.map(el=>[el,el.scrollLeft,el.scrollTop]);
    const {action,id,view}=origin?.dataset||{};
    return ()=>{
      let target=origin;
      if(!target?.isConnected&&(action||view)){
        target=[...document.querySelectorAll('button')].find(el=>el.dataset.action===action&&el.dataset.id===id&&el.dataset.view===view);
      }
      if(target?.isConnected&&!target.disabled)target.focus({preventScroll:true});
      for(const [el,x,y] of scroll)if(el.isConnected){el.scrollLeft=x;el.scrollTop=y;}
      if(window.scrollY!==screen[1]||window.scrollX!==screen[0])window.scrollTo(...screen);
    };
  }
  // A child using the legacy shared dialog gets its own shell. The parent stays
  // open and inert below it. Prefix its internal ids so global form lookup stays local.
  function parkPanel(owner){
    const d=$('#workspaceDialog');
    if(!d?.open||!state.dialogView)return;
    const item={d,owner,space:workspaceIdentity(),restore:capture(d),page:page(),
      local:pick(['dialogView','dialogDirty','actorEditor','editingKnowledge','seriesTarget','productionIssueContext'])};
    const next=template.cloneNode(true);
    const prefix='held-'+(++serial)+'-';
    item.ids=[d,...d.querySelectorAll('[id]')].map(el=>[el,el.id]);
    for(const [el,id] of item.ids)el.id=prefix+id;
    d.classList.add('studio-held');d.setAttribute('aria-labelledby',prefix+'dialogTitle');
    d.after(next);bindWorkspaceDialog(next);item.next=next;panels.push(item);
    state.dialogView=null;state.dialogDirty=false;
    return item;
  }
  function resumePanel(item){
    if(!item||item!==panels.at(-1)||!live(item.space))return;
    panels.pop();item.next.remove();
    for(const [el,id] of item.ids)el.id=id;
    item.d.classList.remove('studio-held');item.d.setAttribute('aria-labelledby','dialogTitle');
    Object.assign(state,item.local);
    item.d.dispatchEvent(new Event('studio-resume'));item.restore();
  }
  function prepare(view){
    if(!state.dialogView||state.dialogView===view||view==='login'||state.dialogView==='login')return;
    if(['studio-library','jump','shoot-library','project-history','creative-versions','versions','screenplay','actors','knowledge'].includes(state.dialogView))
      parkPanel('panel');
  }
  function panelClosed(){
    const item=panels.at(-1);
    if(item?.owner==='panel'&&item.page===page())resumePanel(item);
  }
  function title(){
    const frame=page();if(!frame)return;
    const kind=state.view;
    frame.d.dataset.kind=kind;
    const places=frame.d.querySelector('[data-places]');
    places.hidden=kind!=='create'||state.advancedEditor||!window.PlaceHistory?.space();
    frame.d.querySelector('.sl-title').textContent=kind==='create'&&state.project?conversationTitle(state.project):names[kind]||'创作空间';
    frame.d.querySelector('.sl-icon').innerHTML=icon(({home:'plus',create:'slate',actors:'users',settings:'settings',works:'layout'})[kind]||'layout');
    document.querySelector('.app').dataset.studio=kind;
  }
  function pop(frame){
    if(page()!==frame||!live(frame.space))return false;
    pause();stopChatStream();
    window.WorkPlaces?.flush();
    const lastView=state.view;
    if(frame.composer&&state.homeInspiration!==frame.local.homeInspiration)discardHomeInspiration();
    // A -> B -> A may leave a freshly saved revision in the innermost editor.
    // Carry it back before a parked frame restores the older object.
    if(state.project?.id&&!state.conflict&&!state.dirty){
      for(const prior of pages){
        if(prior.project?.project?.id===state.project.id)
          Object.assign(prior.project,pick(projectFields));
      }
    }
    if(frame.project&&!state.deletedProjectIds.has(frame.project.project?.id)&&state.project?.id!==frame.project.project?.id){
      ++state.dataEpoch;clearTimeout(saveTimer);
      Object.assign(state,frame.project);
      rememberCurrentProject(state.project?.id);
    }
    Object.assign(state,frame.local);
    restoreQuoteTools(pages.at(-2)?.d||document.body);
    const banner=frame.d.querySelector('#errorStrip');
    if(banner){banner.hidden=true;document.body.append(banner);}
    frame.d.close();frame.d.remove();pages.pop();
    frame.anchor.replaceWith(frame.prior);
    if(frame.local.view==='create'&&(!state.project||state.deletedProjectIds.has(state.project.id)||state.deletedProjectIds.has(frame.project?.project?.id))){
      state.view='home';renderEditor();
    }else{
      document.body.dataset.view=state.view;
      renderHeader();renderStatus();
      if(state.view==='home'){
        const input=$('#simpleChatInput');
        if(input&&input.value!==(state.homeDraft||''))input.value=state.homeDraft||'';
        refreshHomeFragments();
      }
      if(state.view==='create'){
        if(state.advancedEditor){
          if(frame.revision!==state.project?.revision)renderEditor();
        }else{
          const input=$('#simpleChatInput'),draft=state.chatDrafts[state.project.id]||'';
          if(input&&input.value!==draft)input.value=draft;
          if(frame.revision!==state.project?.revision||lastView==='actors'||lastView==='settings')refreshChatFragments();
          else refreshChatControls();
          syncChatStream();
        }
      }
      window.RescuePanel?.sync();
    }
    resumePanel(frame.held);
    frame.restore();
    return true;
  }
  async function dismiss(frame=page()){
    if(!frame||frame!==page()||frame.busy||opening||!live(frame.space))return false;
    if(state.browserExport||state.restoringVersion||state.projectActionBusy||state.homeSending||state.chatSending||state.chatUploadBusy||state.simpleBusy||settingsSaving){
      toast('正在处理，完成后再返回。');return false;
    }
    frame.busy=true;
    try{
      if(state.pageDirty&&!(await confirmAction('放弃未保存的设置？','返回后，这次没保存的修改会丢失。','放弃并返回')))return false;
      if(frame.composer&&state.view==='home'&&state.homeDraft!==frame.initial&&state.homeDraft?.trim()&&
        !(await confirmAction('关闭这份新稿？',window.DraftRescue?.peek('local:composer')?.text===state.homeDraft?'文字暂存在当前标签页，关闭后可从首页「找回输入」查看。附件不会保留。':'新输入的文字还没发送，关闭后会丢失。','关闭新稿')))return false;
      await saveNow();
      if(state.dirty||state.conflict)throw Error('请先处理作品的保存问题。');
      return pop(frame);
    }catch(e){if(state.conflict)presentError();else toast(e.message,'error');return false;}
    finally{frame.busy=false;}
  }
  // Body-level selection actions would be inert underneath a native modal.
  function restoreQuoteTools(host){
    closeChatQuoteMenu();
    for(const el of document.querySelectorAll('#chatQuoteMenu,#chatSelectionAction')){
      el.hidden=true;host.append(el);
    }
  }
  function makeFrame(kind,composer){
    window.WorkPlaces?.flush();
    const prior=$('#pageScroll'),d=document.createElement('dialog'),anchor=document.createComment('studio parent');
    const origin=front(),returnName=origin?.querySelector('h1,h2')?.textContent?.trim()||names[state.view]||'上一层';
    const frame={d,prior,anchor,space:workspaceIdentity(),restore:capture(prior),composer,
      revision:state.project?.revision,local:pick(composer?[...fields,...homeFields]:fields),
      project:composer||kind==='create'?pick(projectFields):null};
    const key='sl-title-'+(++serial);
    d.className='studio-page-layer';d.dataset.kind=kind;d.setAttribute('aria-labelledby',key);
    d.innerHTML='<div class="sl-bar"><button type="button" data-layer-back aria-label="返回上一层">'+icon('chevron-left')+'<span></span></button>'+
      '<span class="sl-icon"></span><h2 class="sl-title" id="'+key+'"></h2>'+
      '<button type="button" data-places hidden title="记住当前位置，查看书签" aria-label="查看和添加位置书签" aria-haspopup="dialog"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4z"/></svg><span>书签</span></button>'+
      '<button type="button" data-layer-expand title="放大窗口" aria-label="放大窗口" aria-pressed="false">'+icon('expand')+'</button>'+
      '<button type="button" data-layer-close aria-label="关闭并返回上一层" title="关闭并返回上一层">'+icon('close')+'</button></div>'+
      '<div class="page-scroll" id="pageScroll" tabindex="-1"><div class="page" id="pageContent"></div></div>';
    const backButton=d.querySelector('[data-layer-back]');
    const shortName=({'作品与复盘':'作品库','快速查找':'查找','新的创作':'首页','作品管理':'作品','演员与试音':'演员','模型设置':'设置'})[returnName];
    backButton.dataset.short='返回'+(shortName||(returnName.length>3?'上层':returnName));
    backButton.setAttribute('aria-label','返回'+returnName);
    backButton.querySelector('span').textContent='返回'+(returnName.length>9?'上一层':returnName);
    d.querySelector('[data-places]').onclick=()=>window.WorkPlaces?.open();
    const back=()=>void dismiss(frame);
    d.querySelector('[data-layer-back]').onclick=d.querySelector('[data-layer-close]').onclick=back;
    d.querySelector('[data-layer-expand]').onclick=e=>{
      const expanded=d.classList.toggle('sl-full'),b=e.currentTarget;
      b.setAttribute('aria-pressed',String(expanded));b.title=expanded?'还原窗口':'放大窗口';b.setAttribute('aria-label',b.title);
      window.dispatchEvent(new Event('resize'));
    };
    d.addEventListener('cancel',e=>{e.preventDefault();back();});
    d.addEventListener('keydown',e=>{
      if(e.key!=='Escape'||e.isComposing||e.defaultPrevented||state.chatQuoteMenu)return;
      e.preventDefault();e.stopPropagation();if(!e.repeat)back();
    });
    frame.held=parkPanel('page');
    prior.replaceWith(anchor);pages.push(frame);
    document.querySelector('.app').appendChild(d);
    restoreQuoteTools(d);
    d.showModal();return frame;
  }
  async function open(kind,{id,composer=false,message='',assetIds=[]}={}){
    if(opening||page()?.busy||!names[kind])return false;
    if(state.browserExport||state.homeSending||state.chatUploadBusy||state.projectActionBusy){
      toast('正在处理当前内容，请稍后再打开。');return false;
    }
    const space=workspaceIdentity();
    opening=true;let frame;
    try{
      await saveNow();if(state.conflict)throw Error('请先处理保存冲突。');
      if(!live(space))return false;
      if(state.historyOpen)toggleHistory(false);
      pause();stopChatStream();
      frame=makeFrame(kind,composer);
      state.pageDirty=false;
      if(composer){
        frame.initial=message;
        Object.assign(state,{homeDraft:message,homeReferences:[...assetIds],homeInspiration:emptyHomeInspiration(),
          homeCreateRequest:null,homeError:'',homeSeriesId:'',homeIdeaKind:'',homeDirectorMode:'',homePresenter:'',shootPlan:null});
      }
      if(kind==='settings')state.settingsFromCreate=frame.local.view==='create';
      if(kind==='actors')state.actorsFromCreate=frame.local.view==='create';
      if(kind==='works')state.worksFromCreate=frame.local.view==='create';
      state.view=kind;title();
      if(kind==='create'){
        state.advancedEditor=false;
        if(id&&id!==state.project?.id){
          state.chatResultView=null;state.chatShowHistory=false;state.chatCanvasExpanded=false;
          const data=await boot(id,{preserveTheme:true});
          if(!live(space))return false;
          if(!data||state.project?.id!==id)throw Error('作品没有打开，已保留之前的页面。');
        }else renderEditor();
      }else renderEditor();
      if(kind==='settings')void discoverConfiguredProviders();
      title();
      return true;
    }catch(e){if(frame&&page()===frame)pop(frame);throw e;}
    finally{opening=false;}
  }
  const returns=new WeakMap();
  function returning(dialog,callback){
    if(!dialog?.open||!dialog.isConnected)return ()=>{};
    returns.get(dialog)?.();
    let childSeen=false,done=false;
    const was=new Set(document.querySelectorAll('dialog[open]'));
    const obs=new MutationObserver(check);
    const cancel=()=>{
      if(done)return;
      done=true;obs.disconnect();document.removeEventListener('focusin',check,true);
      if(returns.get(dialog)===cancel)returns.delete(dialog);
    };
    returns.set(dialog,cancel);
    function check(){
      if(done)return;
      if(!dialog?.isConnected||!dialog.open||document.body.hasAttribute('data-space-changed'))return cancel();
      if([...document.querySelectorAll('dialog[open]')].some(d=>!was.has(d)))childSeen=true;
      else if(childSeen){
        cancel();
        queueMicrotask(()=>{if(dialog.isConnected&&dialog.open&&!document.body.hasAttribute('data-space-changed'))callback();});
      }
    }
    obs.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['open','data-space-changed']});
    document.addEventListener('focusin',check,true);return cancel;
  }
  // Read the native stack in opening order, including tools mounted before their parents.
  // Traversal uses the same close handlers as a single Back, stopping on any veto.
  function windowTrail(stack){
    const blocked=d=>!d||d.matches('#confirmDialog,.space-changed,.sl-trail')||state.dialogView==='login';
    let moving=false;
    const buttons=new WeakMap();
    const name=d=>{
      if(!d)return '创作中心';
      const label=document.getElementById(d.getAttribute('aria-labelledby')||'');
      const title=label&&d.contains(label)?label.textContent:d.getAttribute('aria-label')||d.querySelector('h1,h2,h3')?.textContent;
      return title?.trim()||'工具窗口';
    };
    const describe=d=>{
      if(!d)return [ 'layout', '回到开始的页面' ];
      const local=pages.find(f=>f.anchor.parentElement===d)?.local;
      const dirty=d.classList.contains('studio-page-layer')?(local||state).pageDirty:
        (panels.find(p=>p.d===d)?.local.dialogDirty??(d.id==='workspaceDialog'&&state.dialogDirty));
      const query=d.querySelector('[id$="studioSearch"],[id$="jumpText"],#actorSearch')?.value.trim();
      const kind=d.dataset.kind;
      const type=({create:'slate',home:'edit',actors:'users',settings:'settings',works:'list'})[kind]||
        (d.querySelector('[id$="studioShelf"]')?'book':query?'search':'panel');
      const hint=dirty?'有修改还没保存':query?'搜索了「'+query+'」':kind==='works'?
        ({tasks:'制作任务',deleted:'已删除'})[(local||state).worksFilter]:'';
      return [type,hint||''];
    };
    async function go(rows,target,space){
      if(moving)return;
      moving=true;
      try{
        for(let i=rows.length-1;i>target;i--){
          const d=rows[i];
          if(!live(space)||stack().at(-1)!==d||blocked(d))break;
          if(d===page()?.d){
            if(!await dismiss(page()))break;
          }else if(d.id==='workspaceDialog'){
            await closeDialog();
          }else{
            // A tool may need its own confirmation, a save or a return to its list first.
            if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close();
          }
          if(d.open&&d.isConnected)break;
          await Promise.resolve();
        }
      }finally{moving=false;}
    }
    function open(){
      const list=stack(),top=list.at(-1);
      if(moving||list.length<2||blocked(top)||document.body.hasAttribute('data-space-changed'))return;
      const space=workspaceIdentity(),rows=[null,...list];
      const menu=document.createElement('dialog');
      menu.className='sl-sheet sl-trail';menu.setAttribute('aria-labelledby','slTrailHeading');
      menu.innerHTML='<header><h2 id="slTrailHeading">'+icon('layers19')+'回到哪一层？</h2>'+
        '<button type="button" data-sl-exit aria-label="关闭窗口列表">'+icon('close')+'</button></header>'+
        '<div class="sl-stops"></div><footer>点上面的一层，关闭沿途的窗口。</footer>';
      const stops=menu.querySelector('.sl-stops');
      const clear=()=>{menu.close();menu.remove();};
      menu.querySelector('[data-sl-exit]').onclick=clear;
      for(const [i,d] of rows.entries()){
        const [symbol,hint]=describe(d),current=d===top;
        const row=document.createElement(current?'div':'button');
        if(current)row.setAttribute('aria-current','location');
        else{
          row.type='button';row.dataset.slStop=String(i);
          row.onclick=()=>{clear();void go(rows,i,space).catch(e=>toast(e.message,'error'));};
        }
        row.className='sl-stop';
        row.innerHTML='<i>'+icon(symbol)+'</i><span><strong>'+esc(name(d))+'</strong>'+
          (hint?'<small>'+esc(hint)+'</small>':'')+'</span>'+
          (current?'<b>当前</b>':'<b>返回'+icon('undo')+'</b>');
        stops.append(row);
      }
      menu.addEventListener('close',()=>menu.remove(),{once:true});
      menu.addEventListener('keydown',e=>{
        if(e.isComposing)return;
        if(e.key==='Escape'){e.preventDefault();e.stopPropagation();clear();return;}
        if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
        const all=[...stops.querySelectorAll('button')],index=all.indexOf(document.activeElement);
        e.preventDefault();e.stopPropagation();
        all[e.key==='Home'?0:e.key==='End'?all.length-1:(index+(e.key==='ArrowUp'?-1:1)+all.length)%all.length].focus();
      });
      menu.addEventListener('click',e=>{if(e.target===menu){
        const r=menu.getBoundingClientRect();
        if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)clear();
      }});
      document.body.append(menu);menu.showModal();
      stops.querySelector('button:last-of-type')?.focus();stops.scrollTop=stops.scrollHeight;
    }
    document.addEventListener('keydown',e=>{
      if(!e.isComposing&&!e.repeat&&e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&e.code==='KeyJ'&&stack().length>1){
        e.preventDefault();e.stopPropagation();open();
      }
    },true);
    return list=>{
      const top=list.at(-1);
      if(blocked(top))return;
      const head=top.querySelector(':scope > .sl-bar,:scope > .dialog-head,:scope.space-editor > header');
      if(!head)return;
      let button=buttons.get(top);
      if(list.length<2){button?.remove();return;}
      if(!button){
        button=document.createElement('button');button.type='button';button.className='sl-route';
        buttons.set(top,button);button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-keyshortcuts','Alt+J');
        button.title='查看打开的窗口（Alt + J）';
        button.onclick=e=>{e.stopPropagation();open();};
      }
      const count=String(list.length);
      if(button.dataset.count!==count){
        button.dataset.count=count;
        button.innerHTML=icon('layers19')+'<span>窗口</span>'+count;
        button.setAttribute('aria-label','查看打开的 '+count+' 层窗口');
      }
      if(!head.contains(button))head.insertBefore(button,head.querySelector('[data-layer-expand]')||head.lastElementChild);
    };
  }
  // One history entry for a whole chain. A Back request follows the foreground
  // dialog's normal cancel path, including unsaved-change and export prompts.
  function backNavigation(){
    const key='xiaoduModal',token=crypto.randomUUID?.()||String(Date.now());
    let chain=[],leaving=false,enabled=true;
    const stack=()=>chain.filter(available);
    const trail=windowTrail(stack);
    const marker=()=>history.state?.[key]===token;
    const available=d=>d.open&&d.isConnected&&d.matches(':modal');
    function sync(opened=[]){
      chain=stack();
      for(const d of opened)if(available(d)&&!chain.includes(d))chain.push(d);
      for(const d of document.querySelectorAll('dialog[open]'))if(available(d)&&!chain.includes(d))chain.push(d);
      if(!document.body.hasAttribute('data-space-changed')){
        trail(chain);window.CutDock?.sync(chain.at(-1)||null);
      }
      if(!enabled||leaving||document.body.hasAttribute('data-space-changed'))return;
      try{
        if(chain.length&&!marker())history.pushState({...history.state,[key]:token},'');
        else if(!chain.length&&marker()){leaving=true;history.back();}
      }catch{enabled=false;}
    }
    new MutationObserver(records=>{
      if(records.some(r=>r.type==='attributes'||r.target===document.body||Array.from(r.removedNodes).some(n=>chain.includes(n))))
        sync(records.filter(r=>r.attributeName==='open'&&r.target.tagName==='DIALOG').map(r=>r.target));
    }).observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['open']});
    window.addEventListener('popstate',()=>{
      if(!enabled||document.body.hasAttribute('data-space-changed'))return;
      if(leaving){leaving=false;sync();return;}
      const top=chain.filter(available).at(-1);
      if(top&&!marker()){
        if(typeof top.requestClose==='function')top.requestClose();
        else if(top.dispatchEvent(new Event('cancel',{cancelable:true})))top.close();
      }
      sync();
    });
  }
  function sent(){
    if(page()||state.view!=='home')return null;
    const frame=makeFrame('create',false);
    frame.project=null;
    return ()=>{if(page()===frame)pop(frame);};
  }
  function presentError(){
    const banner=$('#errorStrip');
    if(!banner)return;
    if(page()&&!page().d.contains(banner))page().d.querySelector('.sl-bar').after(banner);
    banner.hidden=false;
  }
  function init(){
    backNavigation();
    template=$('#workspaceDialog').cloneNode(true);
    new MutationObserver(()=>{
      if((pages.length||panels.length)&&!live(page()?.space??panels.at(-1).space)){
        for(const f of pages.splice(0).reverse()){f.d.close();f.d.remove();}
        for(const item of panels.splice(0)){item.d.close();item.d.remove();}
      }
    }).observe(document.body,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
  }
  return {init,open,dismiss,sent,presentError,composer:()=>!!page()?.composer,prepare,panelClosed,returning,title,safeParent,
    active:()=>!!page(),parent:()=>page()?.local.view,
    overLibrary:()=>page()?.held?.local.dialogView==='studio-library',
    unsaved:()=>pages.some(f=>f.local.pageDirty||f.local.homeDraft?.trim())||panels.some(p=>p.local.dialogDirty),
    hasOther:()=>!!document.querySelector('dialog[open]')&&(!page()||front()!==page()?.d)};
})();
