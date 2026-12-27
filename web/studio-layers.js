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
    frame.d.querySelector('.sl-title').textContent=kind==='create'&&state.project?conversationTitle(state.project):names[kind]||'创作空间';
    frame.d.querySelector('.sl-icon').innerHTML=icon(({home:'plus',create:'slate',actors:'users',settings:'settings',works:'layout'})[kind]||'layout');
    document.querySelector('.app').dataset.studio=kind;
  }
  function pop(frame){
    if(page()!==frame||!live(frame.space))return false;
    pause();stopChatStream();
    const lastView=state.view;
    if(frame.composer&&state.homeInspiration!==frame.local.homeInspiration)discardHomeInspiration();
    if(frame.project&&state.project?.id!==frame.project.project?.id){
      ++state.dataEpoch;clearTimeout(saveTimer);
      Object.assign(state,frame.project);
      rememberCurrentProject(state.project?.id);
    }
    Object.assign(state,frame.local);
    frame.d.close();frame.d.remove();pages.pop();
    frame.anchor.replaceWith(frame.prior);
    if(frame.local.view==='create'&&(!state.project||state.deletedProjectIds.has(state.project.id))){
      state.view='home';renderEditor();
    }else{
      document.body.dataset.view=state.view;
      renderHeader();renderStatus();
      if(state.view==='home'){
        refreshHomeFragments();
        if(frame.draft!==state.homeDraft&&$('#simpleChatInput'))$('#simpleChatInput').value=state.homeDraft||'';
      }
      if(state.view==='create'&&!state.advancedEditor){
        if(frame.revision!==state.project?.revision||lastView==='actors'||lastView==='settings')refreshChatFragments();
        syncChatStream();
      }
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
        !(await confirmAction('关闭这份新稿？','新输入的文字还没发送，关闭后会丢失。','关闭新稿')))return false;
      await saveNow();
      if(state.dirty||state.conflict)throw Error('请先处理作品的保存问题。');
      return pop(frame);
    }catch(e){toast(e.message,'error');return false;}
    finally{frame.busy=false;}
  }
  function makeFrame(kind,composer){
    const prior=$('#pageScroll'),d=document.createElement('dialog'),anchor=document.createComment('studio parent');
    const origin=front(),returnName=origin?.querySelector('h1,h2')?.textContent?.trim()||names[state.view]||'上一层';
    const frame={d,prior,anchor,space:workspaceIdentity(),restore:capture(prior),composer,
      draft:state.homeDraft,revision:state.project?.revision,local:pick(composer?[...fields,...homeFields]:fields),
      project:composer||kind==='create'?pick(projectFields):null};
    const key='sl-title-'+(++serial);
    d.className='studio-page-layer';d.dataset.kind=kind;d.setAttribute('aria-labelledby',key);
    d.innerHTML='<div class="sl-bar"><button type="button" data-layer-back aria-label="返回上一层">'+icon('chevron-left')+'<span></span></button>'+
      '<span class="sl-icon"></span><h2 class="sl-title" id="'+key+'"></h2>'+
      '<button type="button" data-layer-expand title="放大窗口" aria-label="放大窗口" aria-pressed="false">'+icon('expand')+'</button>'+
      '<button type="button" data-layer-close aria-label="关闭并返回上一层" title="关闭并返回上一层">'+icon('close')+'</button></div>'+
      '<div class="page-scroll" id="pageScroll" tabindex="-1"><div class="page" id="pageContent"></div></div>';
    d.querySelector('[data-layer-back] span').textContent='返回'+(returnName.length>9?'上一层':returnName);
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
  // One history entry for a whole chain. A Back request follows the foreground
  // dialog's normal cancel path, including unsaved-change and export prompts.
  function backNavigation(){
    const key='xiaoduModal',token=crypto.randomUUID?.()||String(Date.now());
    let chain=[],leaving=false,enabled=true;
    const marker=()=>history.state?.[key]===token;
    const available=d=>d.open&&d.isConnected&&d.matches(':modal');
    function sync(){
      chain=chain.filter(available);
      for(const d of document.querySelectorAll('dialog[open]'))if(available(d)&&!chain.includes(d))chain.push(d);
      if(!enabled||leaving||document.body.hasAttribute('data-space-changed'))return;
      try{
        if(chain.length&&!marker())history.pushState({...history.state,[key]:token},'');
        else if(!chain.length&&marker()){leaving=true;history.back();}
      }catch{enabled=false;}
    }
    new MutationObserver(records=>{
      if(records.some(r=>r.type==='attributes'||r.target===document.body||Array.from(r.removedNodes).some(n=>chain.includes(n))))sync();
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
  return {init,open,dismiss,sent,prepare,panelClosed,returning,title,safeParent,
    active:()=>!!page(),parent:()=>page()?.local.view,
    overLibrary:()=>page()?.held?.local.dialogView==='studio-library',
    unsaved:()=>pages.some(f=>f.local.pageDirty||f.local.homeDraft?.trim())||panels.some(p=>p.local.dialogDirty),
    hasOther:()=>!!document.querySelector('dialog[open]')&&(!page()||front()!==page()?.d)};
})();
