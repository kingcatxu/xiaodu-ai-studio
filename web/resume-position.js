'use strict';

// Project-local reading positions only. The caller owns persistence, account
// isolation, opening the project and rendering the requested stage.
window.ResumePosition=(()=>{
  const stages=['script','scenes','desk','video'];
  const identifier=s=>typeof s==='string'&&/^[\w.-]{1,128}$/.test(s);
  const inRange=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max;
  const index=n=>Number.isInteger(n)&&inRange(n,1,100000);
  const extent=el=>Math.max(0,el.scrollHeight-el.clientHeight);
  const visible=el=>el?.clientHeight>0&&el.clientWidth>0;
  const tab=room=>room.querySelector('.chat-result-tabs [aria-pressed=true]')?.dataset.id;
  function roomFor(id){
    if(state.view!=='create'||state.advancedEditor||state.project?.id!==id||
      document.body.hasAttribute('data-space-changed'))return null;
    const room=document.querySelector('.creative-workspace.has-session');
    return room?.dataset.projectId===id?room:null;
  }

  // Treat data from browser storage as untrusted. Never accept paths, selectors,
  // script text or a serialized conversation as a position.
  function clean(raw){
    if(!raw||!identifier(raw.id)||!Number.isSafeInteger(raw.revision)||raw.revision<1||
      !stages.includes(raw.stage)||!['chat','canvas'].includes(raw.panel))return null;
    const {id,revision,stage,panel}=raw;
    const r={id,revision,stage,panel,history:raw.history===true};
    for(const k of ['y','extent','chatY','chatExtent'])
      if(inRange(raw[k],0,1e7))r[k]=Math.round(raw[k]);
    if(raw.chatBottom===true)r.chatBottom=true;
    else if(identifier(raw.chatKey)&&/^(user|assistant)-/.test(raw.chatKey)){
      r.chatKey=raw.chatKey;
      if(inRange(raw.chatOffset,-1e7,1e5))r.chatOffset=Math.round(raw.chatOffset);
    }
    if(stage==='script'&&index(raw.line))r.line=raw.line;
    if(stage==='scenes'){
      if(inRange(raw.stripX,0,1e7))r.stripX=Math.round(raw.stripX);
      if(identifier(raw.sceneId)){
        r.sceneId=raw.sceneId;
        if(index(raw.sceneIndex))r.sceneIndex=raw.sceneIndex;
      }
    }
    if((r.line||r.sceneId)&&inRange(raw.offset,-1e7,1e5))r.offset=Math.round(raw.offset);
    if(stage==='video'&&identifier(raw.outputId)){
      r.outputId=raw.outputId;
      if(inRange(raw.seconds,0,86400))r.seconds=Math.round(raw.seconds*1000)/1000;
    }
    return r;
  }

  function anchor(view,selector){
    const box=view.getBoundingClientRect(),aim=box.top+box.height*.33;
    let best,distance=Infinity;
    for(const node of view.querySelectorAll(selector)){
      const rect=node.getBoundingClientRect();
      if(!rect.height||rect.bottom<=box.top)continue;
      if(rect.top>=box.bottom)break;
      const delta=Math.max(0,rect.top-aim,aim-rect.bottom);
      const candidate={node,offset:rect.top-box.top};
      if(node.matches('.is-located,.ed-selected')||node.contains(document.activeElement))return candidate;
      if(delta<distance){best=candidate;distance=delta;}
    }
    return best;
  }

  function capture({panel,previous}={}){
    const p=state.project,room=roomFor(p?.id);
    if(!room)return null;
    const view=room.querySelector('.creative-canvas-content'),chat=room.querySelector('#simpleChatMessages');
    if(!visible(view)&&!visible(chat))return null;
    const stage=tab(room);
    const focus=room.contains(document.activeElement)&&document.activeElement.closest('#workChat,#workCanvas');
    const active=panel||(focus?focus.id==='workChat'?'chat':'canvas':room.dataset.panel);
    const r={id:p.id,revision:p.revision,stage,history:state.chatShowHistory,
      panel:!visible(view)||visible(chat)&&active==='chat'?'chat':'canvas'};
    const old=clean(previous);
    const same=old?.id===p.id&&old.revision===p.revision;
    if(visible(view)){
      r.y=Math.max(0,view.scrollTop);r.extent=extent(view);
      if(stage==='scenes'){
        const row=anchor(view,'[data-creative-scene]');
        r.stripX=view.querySelector('.scene-strip nav')?.scrollLeft;
        if(row){
          r.sceneId=row.node.dataset.creativeScene;
          r.sceneIndex=p.scenes.findIndex(s=>s.id===r.sceneId)+1;
          r.offset=row.offset;
        }
      }else if(stage==='script'){
        const row=anchor(view,'[data-reading-row]');
        if(row){r.line=Number(row.node.dataset.readingRow);r.offset=row.offset;}
      }
    }else if(same&&old.stage===stage){
      for(const k of ['y','extent','line','sceneId','sceneIndex','offset','stripX'])r[k]=old[k];
    }
    if(visible(chat)){
      r.chatY=Math.max(0,chat.scrollTop);r.chatExtent=extent(chat);
      r.chatBottom=r.chatY>=r.chatExtent-2;
      if(!r.chatBottom){
        const row=anchor(chat,'[data-chat-source-job][data-chat-message-key]');
        if(row){r.chatKey=row.node.dataset.chatMessageKey;r.chatOffset=row.offset;}
      }
    }else if(same&&old.history===!!r.history){
      for(const k of ['chatY','chatExtent','chatKey','chatOffset','chatBottom'])r[k]=old[k];
    }
    if(stage==='video'){
      const video=view?.querySelector('[data-player-key="final"]'),out=currentOutput();
      if(video&&out?.project_id===p.id){
        r.outputId=out.id;
        if(video.readyState)r.seconds=video.currentTime;
        else if(same&&old.outputId===out.id)r.seconds=old.seconds;
      }
    }
    return clean(r);
  }

  // A delayed metadata event must not rewind a player after the viewer took
  // control, or seek into another cut when an output changed in the background.
  let cancelSeek;
  function seek(room,view,r){
    const player=view.querySelector('[data-player-key="final"]');
    if(!player||!r.outputId||r.seconds===undefined)return;
    const current=()=>{
      const out=currentOutput();
      return roomFor(r.id)===room&&state.project.revision===r.revision&&tab(room)==='video'&&
        player.isConnected&&out?.id===r.outputId&&out.project_id===r.id;
    };
    if(!current())return;
    player.pause();
    const apply=()=>{
      if(!current()||!player.paused||!Number.isFinite(player.duration)||player.duration<=0)return;
      try{player.currentTime=Math.min(r.seconds,player.duration);}catch{/* Unsupported seek. */}
    };
    if(player.readyState){apply();return;}
    const controller=new AbortController(),options={once:true,signal:controller.signal};
    const timer=setTimeout(stop,15000);
    function stop(){
      clearTimeout(timer);controller.abort();
      if(cancelSeek===stop)cancelSeek=null;
    }
    cancelSeek=stop;
    for(const event of ['pointerdown','keydown','seeking','play','error','abort'])player.addEventListener(event,stop,options);
    player.addEventListener('loadedmetadata',()=>{stop();apply();},options);
  }

  function place(view,y,total,node,offset){
    if(node){
      const box=view.getBoundingClientRect(),rect=node.getBoundingClientRect();
      // Keep the row visible on a shorter screen, even for a very tall chat bubble.
      const margin=Math.min(rect.height,box.height,32);
      const target=Math.min(box.height-margin,Math.max(margin-rect.height,offset??8));
      view.scrollTop+=rect.top-box.top-target;
    }else if(y!==undefined){
      view.scrollTop=total?extent(view)*Math.min(1,y/total):y;
    }
  }

  function restore(raw){
    const r=clean(raw),room=r&&roomFor(r.id);
    if(!room||tab(room)!==r.stage)return false;
    cancelSeek?.();
    const layout=window.StudioLayout,view=room.querySelector('.creative-canvas-content');
    const chat=room.querySelector('#simpleChatMessages');
    if(!view||!chat)return false;
    const same=r.revision===state.project.revision;
    // Only one pane is laid out on a phone. Prime both before returning to the
    // requested pane in the same task. The layout manager remembers the canvas.
    if(same&&r.chatY!==undefined&&r.history===!!state.chatShowHistory){
      if(!visible(chat))layout?.panel('chat');
      if(visible(chat)){
        const row=r.chatKey&&[...chat.querySelectorAll('[data-chat-source-job][data-chat-message-key]')]
          .find(el=>el.dataset.chatMessageKey===r.chatKey);
        if(r.chatBottom)chat.scrollTop=chat.scrollHeight;
        else place(chat,r.chatY,r.chatExtent,row,r.chatOffset);
        chat.dataset.read='true';
      }
    }
    layout?.panel('canvas');
    const strip=view.querySelector('.scene-strip nav');
    for(const el of view.querySelectorAll('.is-located'))el.classList.remove('is-located');
    if(strip)strip.scrollLeft=same?r.stripX||0:0;
    if(same){
      const row=r.sceneId?[...view.querySelectorAll('[data-creative-scene]')].find(el=>el.dataset.creativeScene===r.sceneId):
        r.line?view.querySelector('[data-reading-row="'+r.line+'"]'):null;
      if(row)row.classList.add('is-located');
      if((r.sceneId||r.line)&&!row)view.scrollTop=0;
      else place(view,r.y,r.extent,row,r.offset);
      if(row)layout?.trackRow?.(view,row);
      if(r.stage==='video')seek(room,view,r);
    }else view.scrollTop=0;
    layout?.remember();
    if(r.panel==='chat')layout?.panel('chat');
    return same;
  }
  return {capture,clean,restore};
})();
