// Per-project delivery planning and a separate, local-only cut of an existing film.
(() => {
  'use strict';
  const choices=[
    ['natural','自然','娓娓道来，重点说清','访谈、讲经历',[4,7,11,6,12,8,4,6,10,5]],
    ['lively','明快','开口有劲，接话利索','日常口播、对手戏',[6,14,8,19,10,6,15,9,17,7]],
    ['punchy','激情','追问紧，反转落得重','辩论、反转短剧',[10,20,9,23,14,20,8,22,16,10]]
  ];
  const rates=[1.08,1.16,1.25];
  let dispose=null;
  function close(){dispose?.();}
  function intent(message){
    const words=message.replace(/[，。！、,!.\s]/g,'');
    if(words.length>80||!/^(?:请|帮我|给我|把|整条|全片|一点儿|整个视频|整体|调成|改成|要|再|点|有|更|太|了|些|一点|一下|和|很|没|不够|说话|速度|语速|配音|说得|说|节奏|情绪|情感|激情|快|加快|提速|慢|明快|自然|带劲|有劲|精神|活力|紧凑|拖沓|平淡|生动|就|这个|整体上|太平|无力|提高|激动|提快|太拖|没劲)+$/.test(words))return '';
    if(/激情|带劲|有劲|精神|活力/.test(words))return 'punchy';
    if(/自然|慢一点|慢点|太快/.test(words))return 'natural';
    return /语速|说快|快点|快一点|提速|加快|太慢|明快|节奏|拖沓|紧凑|情绪|情感|没劲/.test(words)?'lively':'';
  }
  function snapshot(p,video,url){
    const duration=video.duration;
    if(!Number.isFinite(duration)||duration<=0||!video.videoWidth||!video.videoHeight)throw Error('请等视频加载好再导出。');
    const scale=Math.min(1,1920/Math.max(video.videoWidth,video.videoHeight));
    const dimension=n=>Math.round(n*scale/2)*2;
    return {project:{width:dimension(video.videoWidth),height:dimension(video.videoHeight),fps:p.fps||25,
      settings:{effects_style:'off',auto_caption:false,show_title:false,brand_mark:false,story_workflow_version:2},
      clips:[{id:'v',track:'video',asset_id:'final',start:0,duration,volume:1,native_audio:true,enabled:true}],scenes:[]},
      assets:[{id:'final',url,kind:'video',has_audio:true}],actors:[]};
  }
  async function open(button,suggested=''){
    const home=state.view==='home',p=home?null:state.project,space=workspaceIdentity();
    if(state.browserExport||state.homeSending)return;
    if(!home){
      if(!p||state.view!=='create'||(button&&(button.dataset.projectId!==p.id||Number(button.dataset.revision)!==Number(p.revision))))
        throw Error('这条作品刚有变化，请重新打开。');
      await saveNow();
      if(state.project?.id!==p.id||state.view!=='create'||space!==workspaceIdentity()||state.dirty||state.conflict)return;
    }
    close();
    const project=home?null:state.project,revision=project?.revision;
    const current=home?(state.homeDelivery||'lively'):project.settings?.delivery_style;
    const output=home?null:currentOutput(),result=output?.result;
    const url=result&&!result.stale&&output.project_id===project.id&&Number(result.output_revision)===revision&&safeUrl(result.video_url);
    const copy=!home&&(currentOutputs().length||project.clips?.some(c=>c.track==='audio'||c.track==='video')||
      project.scenes?.some(s=>s.audio_asset_id||s.reference_audio_asset_id||s.video_asset_id||s.generated_video||s.video_duration));
    const controller=new AbortController(),{signal}=controller;
    const tabBar=url?'<div class="tempo-tabs"><button type="button" id="tempoCut">听原片，调快慢</button><button type="button" id="tempoPlan">换个演法</button></div>':'';
    let style=suggested||current||'lively',cut=Boolean(url&&!suggested),rate=1.16,plans=null,warning='',saving=false,exporting=null;
    showDialog('节奏与情绪','<div class="tempo-room" id="tempoRoom">'+tabBar+
      '<section id="tempoStage"><div class="tempo-options">'+choices.map(([id,name,description,hint,heights])=>
        '<button type="button" data-style="'+id+'"><strong>'+name+'</strong><span aria-hidden="true">'+
        heights.map(h=>'<i style="height:'+h+'px"></i>').join('')+'</span><b>'+description+'</b><small>'+hint+'</small></button>').join('')+
      '</div><div id="tempoRows"></div><p id="tempoTip"></p></section>'+
      (url?'<section id="tempoPlayer"><video playsinline controls preload="metadata"></video><div class="tempo-rates">'+[1,...rates].map(n=>
        '<button type="button" data-rate="'+n+'">'+(n===1?'原速':n+'×')+'</button>').join('')+
        '</div><b id="tempoLength"></b><p>点播放就能对比。只调整原片快慢，保留原声和音高。导出在这台设备上完成，不扣模型费用。</p></section>':'')+
      '<div id="tempoStatus" role="status" aria-live="polite"></div></div>',
      '<button class="btn" id="tempoCancel" type="button">关闭</button><button type="button" class="btn primary" id="tempoApply"></button>',
      {view:'tempo',width:720,iconName:'clock'});
    const dlg=$('#workspaceDialog'),root=$('#tempoRoom'),video=root.querySelector('video'),apply=$('#tempoApply'),cancel=$('#tempoCancel');
    const status=$('#tempoStatus'),query=s=>root.querySelector(s);
    const alive=()=>!signal.aborted&&dlg.open&&root.isConnected&&state.dialogView==='tempo'&&space===workspaceIdentity()&&!document.body.hasAttribute('data-space-changed');
    const valid=()=>alive()&&(home?state.view==='home'&&!state.homeSending:state.view==='create'&&state.project?.id===project.id&&
      state.project.revision===revision&&!state.conflict&&!state.dirty&&!state.saving);
    const stop=()=>{
      if(signal.aborted)return;
      controller.abort();exporting?.abort();
      root.onclick=cancel.onclick=apply.onclick=null;
      if(video){video.onloadedmetadata=video.onerror=null;video.pause();video.removeAttribute('src');video.load();}
      dlg.removeEventListener('close',stop);dispose=null;
    };
    dispose=stop;dlg.addEventListener('close',stop,{once:true});
    window.addEventListener('pagehide',stop,{signal});
    if(video){
      video.setAttribute('aria-label','试听当前成片');
      video.controlsList?.add('noplaybackrate');
      document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause();},{signal});
      video.addEventListener('ratechange',()=>{
        if(!alive()||!video.videoWidth||video.playbackRate===rate)return;
        if(!exporting&&[1,...rates].includes(video.playbackRate)){
          rate=video.playbackRate;refresh();
        }else{
          video.playbackRate=rate;
          status.textContent='请用下方倍速按钮调整，试听和下载会用同一速度。';
        }
      },{signal});
    }
    function refresh(){
      if(!alive())return;
      query('#tempoStage').hidden=cut;
      if(video){
        query('#tempoPlayer').hidden=!cut;
        query('#tempoCut').setAttribute('aria-pressed',cut);
        query('#tempoPlan').setAttribute('aria-pressed',!cut);
        for(const el of root.querySelectorAll('[data-rate]'))el.setAttribute('aria-pressed',+el.dataset.rate===rate);
        if(Number.isFinite(video.duration))query('#tempoLength').textContent='原片 '+video.duration.toFixed(1)+' 秒 · 调整后约 '+(video.duration/rate).toFixed(1)+' 秒';
      }
      for(const el of root.querySelectorAll('button'))el.disabled=saving||!!exporting;
      for(const el of root.querySelectorAll('[data-style]'))el.setAttribute('aria-pressed',el.dataset.style===style);
      const busy=!home&&(activeProduction()||state.chatSending||state.projectActionBusy||state.browserExport);
      const same=!home&&current===style;
      apply.disabled=saving||!!exporting||!valid()||(cut?rate===1||!video.videoWidth:!home&&(busy||same||(!copy&&!canEditCurrent())));
      apply.textContent=cut?(exporting?'导出中…':'下载提速版 MP4'):saving?'保存中…':home?'就用这个节奏':same?'正在用这档':copy?'另存一版，保留原片':'用在这条作品';
      cancel.textContent=exporting?'取消导出':'关闭';
      if(cut)return;
      query('#tempoTip').textContent=home?'新写的台词、配音和动作都会跟着这档走。数字念清楚，难过的事放轻说。':
        busy?'制作中，等这条做完再改。':copy?'另存剧本、演员和分镜。旧配音、剪辑和视频留在原作。点生成才会计费。':'保留已有台词。下次写稿、配音和安排动作时生效。选节奏不扣费。';
      const box=query('#tempoRows');
      if(home)return;
      if(!project.scenes?.length){box.textContent='做好分镜后，这里能看每句怎么说。';return;}
      if(!plans){box.textContent=warning||'正在读取每句台词…';return;}
      const byId=new Map(plans[style].map(row=>[row.scene_id,row]));
      const scrollTop=box.querySelector('ol')?.scrollTop||0;
      box.innerHTML='<h4>逐句看怎么演 <small>倍数相对演员原速</small></h4><ol tabindex="0" aria-label="逐句演法">'+project.scenes.map(s=>{
        const row=byId.get(s.id),d=row?.delivery;
        if(!d)return '';
        const role=actorDisplayName(state.actors.find(a=>a.id===s.actor_id))||'主讲';
        return '<li><div><b>'+esc(role)+'</b><em>'+esc(d.label)+'</em><strong>'+(d.fixed_speed?'固定语速':Number(row.tts.speed).toFixed(2)+'×')+
          '</strong></div><p>'+esc(s.text||'')+'</p><small>'+esc(row.tone||'按导演要求表演')+'</small></li>';
      }).join('')+'</ol>';
      box.querySelector('ol').scrollTop=scrollTop;
    }
    const sameMovie=()=>valid()&&currentOutput()?.id===output.id&&!currentOutput().result.stale;
    async function download(){
      if(!sameMovie())throw Error('作品已有变化，请重新打开。');
      video.pause();
      const snap=snapshot(project,video,url);
      const op=exporting=new AbortController();
      refresh();
      try{
        const out=await window.CloudExport.record(snap,{engine:'frame',localCut:true,signal:op.signal,rate,
          onProgress:({message})=>{if(!sameMovie())op.abort();else status.textContent=message;}});
        if(!sameMovie()||op.signal.aborted)return;
        const link=document.createElement('a'),href=URL.createObjectURL(out.blob);
        link.download=(project.name||'作品').replace(/[\\/:*?"<>|]/g,'').slice(0,60)+'-'+rate+'倍.mp4';
        link.href=href;link.click();setTimeout(()=>URL.revokeObjectURL(href),60000);
        status.textContent='已开始下载，原片保持不变。';
      }catch(e){if(!op.signal.aborted)throw e;if(alive())status.textContent='已取消导出。';}
      finally{exporting=null;refresh();}
    }
    const requestId=uid('delivery');
    function accepted(){if(suggested)window.onTempoAccepted?.(home?null:project.id,suggested);}
    async function choose(){
      if(!valid()){status.textContent='作品已有变化，请关闭后重新打开。';refresh();return;}
      if(apply.disabled)return;
      if(cut)return download();
      if(home){state.homeDelivery=style;accepted();await closeDialog(true);refreshHomeFragments();return;}
      if(activeProduction()||state.browserExport||state.chatSending||state.projectActionBusy)return;
      saving=true;refresh();
      try{
        if(copy){
          const next=await api('/projects/'+encodeURIComponent(project.id)+'/fork',{method:'POST',
            data:{request_id:requestId+'_'+style,expected_revision:revision,name:project.name.slice(0,175)+' · '+deliveryLabels[style]+'版',delivery_style:style}});
          if(!valid())return;
          if(!state.projects.some(row=>row.id===next.id))state.projects.unshift(next);
          accepted();await closeDialog(true);state.chatResultView=null;await selectProject(next.id);
          toast('已另存一版，原作还在。');
        }else if(canEditCurrent()){
          recordEdit(p=>{p.settings.delivery_style=style;});
          await saveNow();
          if(!alive()||state.project?.id!==project.id)return;
          if(state.conflict||state.dirty)throw Error('请先处理作品的保存冲突。');
          accepted();await closeDialog(true);renderEditor();toast('已换成「'+deliveryLabels[style]+'」，保留原有台词。');
        }
      }finally{saving=false;refresh();}
    }
    cancel.onclick=()=>exporting?exporting.abort():closeDialog(true);
    apply.onclick=()=>choose().catch(e=>{if(alive())status.textContent=e.message;});
    root.onclick=e=>{
      const b=e.target.closest('button');
      if(!b||saving||exporting)return;
      if(!valid()){status.textContent='作品已有变化，请关闭后重新打开。';refresh();return;}
      status.textContent='';
      if(b.dataset.style)style=b.dataset.style;
      if(b.id==='tempoCut'||b.id==='tempoPlan'){cut=b.id==='tempoCut';video.pause();}
      if(b.dataset.rate){rate=Number(b.dataset.rate);video.preservesPitch=true;video.playbackRate=rate;}
      refresh();
    };
    if(video){
      video.onloadedmetadata=()=>{if(alive()){video.preservesPitch=true;video.playbackRate=rate;refresh();}};
      video.onerror=()=>{if(alive())status.textContent='暂时读不到原片，请重新打开这条作品。';};
      video.src=url;
    }
    refresh();
    if(project?.scenes?.length){
      try{
        const data=await api('/projects/'+encodeURIComponent(project.id)+'/delivery',{signal});
        if(!valid()||data.revision!==revision)throw Error('这条作品刚有变化，请刷新后重试。');
        plans=data.styles;
      }catch(error){warning=error.message;}
      refresh();
    }
  }
  window.XiaoduTempo={open,close,intent};
})();
