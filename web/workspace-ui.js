// Keep transient UI state out of projects and undo history.
(() => {
  'use strict';
  const q=s=>document.querySelector(s),narrow=matchMedia('(max-width:760px)'),drawer=matchMedia('(max-width:980px)');
  let boardOwner=null,openTools=false,lastResult='',lastPanel='',lastJob='';
  function mount(hasWork){
    const room=q('.creative-workspace.has-session');
    if(!room)return;
    if(boardOwner!==room.dataset.projectId){
      if(state.chatCanvasExpanded)expand(false);
      boardOwner=room.dataset.projectId;openTools=false;lastPanel=hasWork?'canvas':'chat';lastJob='';lastResult='';
    }
    panel(lastPanel||'canvas');sync();
  }
  function panel(name,focus=false){
    const room=q('.creative-workspace.has-session');
    if(!room)return;
    const chat=name==='chat';
    if(chat&&state.chatCanvasExpanded)expand(false);
    if(chat&&narrow.matches)for(const el of room.querySelectorAll('.creative-canvas video,.creative-canvas audio'))el.pause();
    const previous=room.dataset.panel;
    if(chat&&previous==='canvas'&&narrow.matches)remember();
    room.dataset.panel=lastPanel=name;
    if(!chat&&previous!=='canvas')restore();
    for(const b of room.querySelectorAll('[data-pane]'))b.setAttribute('aria-pressed',String(b.dataset.pane===name));
    if(chat){
      delete room.dataset.reply;
      const list=q('#simpleChatMessages');
      if(list&&!list.dataset.read){list.scrollTop=list.scrollHeight;list.dataset.read='true';}
    }
    if(focus&&narrow.matches){
      if(chat)q('#simpleChatInput')?.focus({preventScroll:true});
      else q('.chat-result-tabs [aria-pressed=true]')?.focus({preventScroll:true});
    }
  }
  // Per-stage reading position. Keep anchors as IDs, never store draft text
  // in browser storage or let a redraw of a hidden panel erase the position.
  const positions=new Map();
  // Scrolling by hand releases the selected row. Otherwise keep its own
  // position across changes in column count, orientation or canvas size.
  let anchor=null;
  function releaseRow(){
    anchorObserver?.disconnect();
    anchor?.view.removeEventListener('scroll',releaseIfMoved);
    anchor=null;
  }
  function releaseIfMoved(){
    if(!anchor)return;
    const {view,w,h,y}=anchor;
    if(view.clientWidth===w&&view.clientHeight===h&&Math.abs(view.scrollTop-y)>1)releaseRow();
  }
  function refocusRow(){
    if(!anchor)return;
    const {view,node,w,h}=anchor;
    if(!node.isConnected||!view.contains(node))return releaseRow();
    if(!view.clientHeight||!view.clientWidth||w===view.clientWidth&&h===view.clientHeight)return;
    const rect=node.getBoundingClientRect(),box=view.getBoundingClientRect();
    view.scrollTop+=rect.top-box.top-Math.max(8,(box.height-rect.height)/2);
    Object.assign(anchor,{w:view.clientWidth,h:view.clientHeight,y:view.scrollTop});
  }
  const anchorObserver=typeof ResizeObserver==='function'?new ResizeObserver(refocusRow):null;
  function trackRow(view,node,previous){
    releaseRow();
    anchor={view,node,w:previous?.w||view.clientWidth,h:previous?.h||view.clientHeight,y:view.scrollTop};
    if(previous)refocusRow();
    view.addEventListener('scroll',releaseIfMoved,{passive:true});
    anchorObserver?.observe(view);
  }
  function current(view){
    const room=view.closest('[data-project-id]');
    const key=room?.querySelector('.chat-result-tabs [aria-pressed=true]')?.dataset.id;
    return key&&room.dataset.projectId?room.dataset.projectId+'/'+key:'';
  }
  function remember(){
    const view=q('.creative-canvas-content');
    if(!view||!view.clientHeight)return;
    const key=current(view);if(!key)return;
    const strip=view.querySelector('.scene-strip nav'),located=view.querySelector('.is-located');
    positions.delete(key);
    releaseIfMoved();
    const tracked=anchor&&anchor.node===located?{w:anchor.w,h:anchor.h}:null;
    positions.set(key,{y:view.scrollTop,x:strip?.scrollLeft||0,shot:located?.dataset.creativeScene,line:located?.dataset.readingRow,tracked});
    if(positions.size>16)positions.delete(positions.keys().next().value);
  }
  function restore(){
    const view=q('.creative-canvas-content');
    if(!view||!view.clientHeight)return;
    const saved=positions.get(current(view));if(!saved)return;
    if(anchor&&anchor.view!==view)releaseRow();
    view.scrollTop=saved.y;
    const strip=view.querySelector('.scene-strip nav');if(strip)strip.scrollLeft=saved.x;
    if(saved.shot||saved.line){
      const row=[...view.querySelectorAll('[data-creative-scene],[data-reading-row]')].find(el=>
        (saved.shot&&el.dataset.creativeScene===saved.shot)||(saved.line&&el.dataset.readingRow===saved.line));
      row?.classList.add('is-located');
      if(row&&saved.tracked)trackRow(view,row,saved.tracked);
    }
  }
  // On phones which resize only the visual viewport, leave the composer above
  // the keyboard. Ignore pinch zoom, scroll gestures and desktop text fields.
  function viewport(){
    const vv=window.visualViewport;
    const editing=document.activeElement?.matches('textarea,input:not([type=checkbox],[type=radio],[type=file])');
    const root=document.documentElement;
    // Keep the post editor still while a tap leaves the keyboard and hits a button.
    const leavingField=root.hasAttribute('data-typing')&&q('#postStudio[open]');
    const small=(editing||leavingField)&&narrow.matches&&vv&&vv.scale===1&&innerHeight-vv.height>100;
    if(small){
      root.style.setProperty('--typing-height',Math.floor(vv.height)+'px');
      root.style.setProperty('--typing-top',Math.floor(vv.offsetTop)+'px');
    }else{
      root.style.removeProperty('--typing-height');
      root.style.removeProperty('--typing-top');
    }
    root.toggleAttribute('data-typing',Boolean(small));
  }
  window.visualViewport?.addEventListener('resize',viewport);
  window.visualViewport?.addEventListener('scroll',viewport);
  document.addEventListener('focusin',viewport);
  document.addEventListener('focusout',()=>requestAnimationFrame(viewport));
  function focusStage(name){
    const el=q('.chat-result-tabs button[data-id="'+name+'"]');
    if(!el)return;
    el.focus({preventScroll:true});
    restore();
  }
  function strip(){
    const nav=q('.strip-rail nav');
    if(!nav||!nav.clientWidth)return;
    const edge=Math.max(0,nav.scrollWidth-nav.clientWidth);
    const root=nav.parentElement;
    root.classList.toggle('has-pages',edge>2);
    root.querySelector('[data-move=prev]').disabled=nav.scrollLeft<2;
    root.querySelector('[data-move=next]').disabled=nav.scrollLeft>=edge-2;
  }
  function step(dir){
    const nav=q('.strip-rail nav');
    if(!nav)return;
    const first=nav.querySelector('button'),unit=(first?.offsetWidth||90)+6;
    const n=Math.max(1,Math.floor(nav.clientWidth/unit));
    nav.scrollLeft+=(dir==='next'?1:-1)*n*unit;strip();
  }
  let track;
  const watcher=typeof ResizeObserver==='function'?new ResizeObserver(strip):null;
  function observeStrip(){
    const nav=q('.strip-rail nav');
    if(track!==nav){
      watcher?.disconnect();
      track=nav;
      if(track){
        watcher?.observe(track);
        track.addEventListener('scroll',strip,{passive:true});
      }
    }
    strip();
  }
  document.addEventListener('keydown',e=>{
    const target=e.target.closest?.('.strip-rail nav button');
    if(!target||e.defaultPrevented||e.isComposing||e.ctrlKey||e.altKey||e.metaKey||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
    const items=[...target.parentElement.querySelectorAll('button')];
    const i=e.key==='Home'?0:e.key==='End'?items.length-1:Math.min(items.length-1,Math.max(0,items.indexOf(target)+(e.key==='ArrowLeft'?-1:1)));
    e.preventDefault();items[i].focus({preventScroll:true});
    items[i].scrollIntoView({block:'nearest',inline:'nearest'});
  });
  function toolState(){
    const b=q('.has-session .more-tools');
    if(!b)return;
    b.setAttribute('aria-expanded',String(openTools));
    b.closest('.board-tools').classList.toggle('show-tools',openTools);
    b.firstChild.nodeValue=openTools?'收起工具':'更多工具';
  }
  function tools(){openTools=!openTools;toolState();}
  function closeTools(){
    if(!openTools)return;
    openTools=false;toolState();
  }
  function expand(value=!state.chatCanvasExpanded,focus=false){
    const room=q('.creative-workspace.has-session');
    const button=room?.querySelector('.creative-canvas-toggle');
    const enabled=Boolean(value&&button&&!drawer.matches);
    state.chatCanvasExpanded=enabled;
    room?.classList.toggle('canvas-expanded',enabled);
    if(!button)return;
    button.setAttribute('aria-pressed',String(enabled));
    button.title=enabled?'收起画布':'展开画布';
    button.setAttribute('aria-label',button.title);
    button.innerHTML=icon(enabled?'panel':'expand');
    if(focus)button.focus({preventScroll:true});
  }
  function sync(){
    const room=q('.creative-workspace.has-session');
    if(!room)return;
    const sel=q('.chat-result-tabs [aria-pressed=true]')?.dataset.id;
    if(sel&&lastResult&&sel!==lastResult){closeTools();panel('canvas');}
    toolState();observeStrip();
    lastResult=sel;
    const last=q('#simpleChatMessages')?.lastElementChild?.dataset?.chatMessageKey;
    if(last&&lastJob&&last!==lastJob&&lastPanel==='canvas')room.dataset.reply='true';
    lastJob=last||'';
    const button=q('.work-switch [data-pane="chat"] span');
    if(button){
      const text=activeProduction()?'查看进度':room.dataset.reply?'查看新消息':companySpace()?'和助手聊':'和小都聊';
      if(button.textContent!==text)button.textContent=text;
    }
  }
  // Native <dialog> handles modal containment and return to the opener.
  // Replacing the contents of an already-open dialog needs a new focus target.
  function dialog(view){
    const d=q('#workspaceDialog');
    if(!d)return;
    d.dataset.view=view;
    requestAnimationFrame(()=>{
      if(!d.open||d.dataset.view!==view)return;
      const current=document.activeElement;
      if(d.contains(current)&&current!==d&&current.dataset.action!=='close-dialog')return;
      const field=d.querySelector('#studioSearch,#jumpText,#shootPanel [name=kind],#outlineWho,#actorManageSearch');
      const title=q('#dialogTitle');title.tabIndex=-1;
      (field&&!narrow.matches?field:title).focus({preventScroll:true});
    });
  }
  function history(open){
    for(const el of document.querySelectorAll('.app>.topbar,.app>#pageScroll'))el.inert=Boolean(open&&drawer.matches);
  }
  drawer.addEventListener('change',()=>{
    if(drawer.matches&&state.chatCanvasExpanded)expand(false);
    if(!drawer.matches&&state.historyOpen)toggleHistory(false);
    history(state.historyOpen);
  });
  narrow.addEventListener('change',()=>{
    if(narrow.matches&&document.activeElement?.id==='simpleChatInput')panel('chat');
  });
  function meter(){
    const input=q('#simpleChatInput'),count=q('#draftMeter');
    if(!input||!count)return;
    const n=input.value.length;
    count.textContent=n+' / '+input.maxLength;
    count.hidden=!n;
    count.classList.toggle('near-limit',n>input.maxLength-150);
  }
  document.addEventListener('input',e=>{if(e.target.id==='simpleChatInput')meter();});
  document.addEventListener('paste',e=>{
    if(e.target.id!=='simpleChatInput'||!e.clipboardData)return;
    const input=e.target,raw=e.clipboardData.getData('text/plain').replace(/\r\n?/g,'\n');
    if(input.value.length+raw.length-(input.selectionEnd-input.selectionStart)>input.maxLength){
      e.preventDefault();
      toast('粘贴后会超过 '+input.maxLength+' 字，原文已保留。请分段粘贴。');
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||e.keyCode===229||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||(window.StudioLayers?window.StudioLayers.hasOther():q('dialog[open]'))||state.historyOpen)return;
    const key=e.key,tab=e.target.closest?.('.chat-result-tabs button');
    if(tab&&['ArrowRight','ArrowLeft','Home','End'].includes(key)){
      const buttons=[...tab.parentElement.querySelectorAll('button')],i=buttons.indexOf(tab);
      e.preventDefault();
      const next=key==='Home'?0:key==='End'?buttons.length-1:(i+(key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length;
      buttons[next].click();
    }
    if(key==='Escape'&&state.chatCanvasExpanded&&q('.has-session')&&!state.chatQuoteMenu){
      expand(false,true);e.preventDefault();
    }else if(key==='Escape'&&narrow.matches&&q('.has-session')&&!state.chatQuoteMenu){
      if(lastPanel==='chat'){panel('canvas',true);e.preventDefault();}
      else if(openTools){tools();q('.more-tools')?.focus();e.preventDefault();}
    }
  });
  window.StudioLayout={mount,panel,tools,step,history,focusStage,dialog,sync,meter,remember,restore,trackRow,closeTools,expand};
})();
