// Keep transient UI state out of projects and undo history.
(() => {
  'use strict';
  const q=s=>document.querySelector(s),narrow=matchMedia('(max-width:760px)'),drawer=matchMedia('(max-width:980px)');
  let boardOwner=null,openTools=false,lastResult='',lastPanel='',lastJob='';
  function mount(hasWork){
    const room=q('.creative-workspace.has-session');
    if(!room)return;
    if(boardOwner!==room.dataset.projectId){
      boardOwner=room.dataset.projectId;openTools=false;lastPanel=hasWork?'canvas':'chat';lastJob='';lastResult='';
    }
    panel(lastPanel||'canvas');sync();
  }
  function panel(name,focus=false){
    const room=q('.creative-workspace.has-session');
    if(!room)return;
    const chat=name==='chat';
    if(chat&&narrow.matches)for(const el of room.querySelectorAll('.creative-canvas video,.creative-canvas audio'))el.pause();
    room.dataset.panel=lastPanel=name;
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
  function focusStage(name){
    const el=q('.chat-result-tabs button[data-id="'+name+'"]');
    if(!el)return;
    el.focus({preventScroll:true});
    const view=q('.creative-canvas-content');
    if(view)view.scrollTop=0;
  }
  function toolState(){
    const b=q('.has-session .more-tools');
    if(!b)return;
    b.setAttribute('aria-expanded',String(openTools));
    b.closest('.board-tools').classList.toggle('show-tools',openTools);
    b.firstChild.nodeValue=openTools?'收起工具':'更多工具';
  }
  function tools(){openTools=!openTools;toolState();}
  function sync(){
    const room=q('.creative-workspace.has-session');
    if(!room)return;
    toolState();
    const sel=q('.chat-result-tabs [aria-pressed=true]')?.dataset.id;
    if(sel&&lastResult&&sel!==lastResult)panel('canvas');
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
    if(e.defaultPrevented||e.isComposing||q('dialog[open]')||state.historyOpen)return;
    const key=e.key,tab=e.target.closest?.('.chat-result-tabs button');
    if(tab&&['ArrowRight','ArrowLeft','Home','End'].includes(key)){
      const buttons=[...tab.parentElement.querySelectorAll('button')],i=buttons.indexOf(tab);
      e.preventDefault();
      const next=key==='Home'?0:key==='End'?buttons.length-1:(i+(key==='ArrowLeft'?-1:1)+buttons.length)%buttons.length;
      buttons[next].click();
    }
    if(key==='Escape'&&narrow.matches&&q('.has-session')&&!state.chatQuoteMenu){
      if(lastPanel==='chat'){panel('canvas',true);e.preventDefault();}
      else if(openTools){tools();q('.more-tools')?.focus();e.preventDefault();}
    }
  });
  window.StudioLayout={mount,panel,tools,history,focusStage,dialog,sync,meter};
})();
