'use strict';

// Read the storyboard, not the edited timeline. No network requests other
// than loading the project's existing media, and no changes to the project.
window.XiaoduShotPreview=(()=>{
  const pad=n=>String(n).padStart(2,'0');
  const clock=t=>pad(Math.floor(t/60))+':'+pad(Math.floor(t%60));
  const ms=n=>Math.round(n*1000)/1000;
  const trim=value=>typeof value==='string'?value.trim():'';
  const positive=value=>Number.isFinite(+value)&&+value>0?+value:0;
  const own=(object,id)=>object&&Object.hasOwn(object,id)?object[id]:null;
  function local(url){
    if(url==='/creative/noodles.jpg')return url;
    if(typeof url!=='string'||!url.startsWith('/media/'))return '';
    try{
      // Some bundled actors have percent-encoded Chinese filenames.
      const decoded=decodeURIComponent(url.slice(7));
      return /[?#%\\\u0000-\u001f]/u.test(decoded)||decoded.split('/').some(s=>!s||s==='.'||s==='..')?'':url;
    }catch{return '';}
  }
  // Page long speeches into short captions, retaining the full line at right.
  function captions(line){
    const chars=Array.from(line),pages=[];
    for(let start=0;start<chars.length;){
      let end=Math.min(chars.length,start+22);
      if(end<chars.length){
        for(let i=end;i>start+8;i--){
          if(/[，。？！、…；：,.;!?\s]/u.test(chars[i-1])){end=i;break;}
        }
      }
      pages.push({text:chars.slice(start,end).join(''),until:end/chars.length});
      start=end;
    }
    return pages;
  }
  function storyboard({project,actors=[],assets=[]}){
    const catalog=new Map(assets.map(a=>[a.id,a])),cast=new Map(actors.map(a=>[a.id,a]));
    const byId=(id,kind)=>{
      const asset=id&&catalog.get(id);
      return asset?.kind===kind&&!asset.deleted_at&&local(asset.url)?asset:null;
    };
    const faces=project.settings?.actor_visual_snapshots;
    const feature=project.settings?.happywan_output_asset_id;
    let cursor=0;
    return project.scenes.map((scene,i)=>{
      const id=scene.actor_id,actor=cast.get(id),direction=scene.direction||{};
      const role=trim(own(project.script?.case_drama?.roles,id));
      const name=actor?.active_visual_version_id==='owner_noir_v8'&&actor.name==='店主'
        ?'老板':trim(actor?.name).replace(/（[^（）]+）$/u,'');
      const speaker=role||name||'旁白';
      const line=trim(scene.text)||trim(scene.caption);
      const stale=scene.media_stale===true;
      let source=stale?null:byId(scene.video_asset_id||scene.asset_id,'video');
      // An imported cut has one complete film plus a matching range for
      // each storyboard line. Do not guess positions from ordinary edits.
      let edited;
      if(!stale&&!source&&scene.id&&!scene.video_asset_id&&!scene.audio_asset_id){
        const spans=project.clips?.filter(c=>c.track==='video'&&c.scene_id===scene.id);
        const span=spans?.length===1&&spans[0],asset=span&&byId(span.asset_id,'video');
        const skip=Number(span?.in??span?.trim_start??0);
        if(asset?.origin==='local-edit'&&!asset.deleted_at&&!span.stale&&span.enabled!==false&&
          positive(span.duration)&&Math.abs(span.duration-scene.duration)<.001&&
          skip>=0&&skip+Number(span.duration)<=positive(asset.duration)+.001){
          source=asset;edited=skip;
        }
      }
      const take=source&&scene.takes?.find(t=>t.id===scene.active_take_id&&t.asset_id===source.id);
      const start=cursor;
      // A linked take can contain several lines. Older complete-story uploads
      // instead reference one shared file and have no individual take records.
      const offset=edited??(feature&&source?.id===feature?start:positive(take?.slice_start));
      const duration=Math.max(.04,ms(positive(scene.duration)||positive(take?.duration)||positive(scene.audio_duration)||Math.max(2,Array.from(line).length/4)));
      cursor=ms(start+duration);
      const image=(!stale&&byId(scene.asset_id,'image')?.url)||byId(own(faces,id)?.portrait_asset_id,'image')?.url||
        local(actor?.preview_url)||local(actor?.portrait_url)||byId(actor?.portrait_asset_id,'image')?.url||'';
      const voice=stale?null:byId(scene.audio_asset_id||scene.reference_audio_asset_id,'audio');
      const matches=voice&&(!voice.actor_id||voice.actor_id===id)&&
        (!voice.text||trim(voice.text).replace(/\s/g,'')===line.replace(/\s/g,''));
      const clip=source&&project.clips?.find(c=>c.track==='video'&&c.asset_id===source.id&&(c.scene_id===scene.id||feature===source.id));
      const native=source&&source.has_audio!==false&&(clip?.native_audio||source.pipeline_audio==='native_happywan'||scene.pipeline_audio==='native_happywan');
      const sound=!!(native&&!clip?.stale&&clip?.enabled!==false&&Number(clip?.volume??1)>0);
      return {index:i,start,end:cursor,duration,speaker,line,pages:captions(line),stale,
        direction:[trim(direction.setting),trim(direction.shot_size)||trim(direction.camera),trim(direction.action)].filter(Boolean).join(' · '),
        offset,image,video:source?.url||'',sound,volume:sound?Math.min(1,Number(clip?.volume??1)):0,voice:matches?voice.url:''};
    });
  }

  const paths={
    film:'M3 5h18v14H3z M3 10h18 M7 5l3 5 M13 5l3 5',
    close:'M6 6l12 12M6 18L18 6',
    previous:'M6 5v14M18 5L8 12l10 7z',
    next:'M18 5v14M6 5l10 7-10 7z',
    play:'M7 4l13 8-13 8z',
    pause:'M7 5h3v14H7zM14 5h3v14h-3z',
    volume:'M3 9h4l5-4v14l-5-4H3zM16 9c2 1 2 5 0 6M19 6c4 3 4 9 0 12',
    muted:'M3 9h4l5-4v14l-5-4H3zM17 10l5 5M17 15l5-5'
  };
  const icon=key=>'<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+paths[key]+'"/></svg>';
  const button=(key,label)=>'<button type="button" data-sp="'+key+'" aria-label="'+label+'" title="'+label+'">'+icon(key)+'</button>';
  let current=null;
  function close(){current?.close();}
  function open(input={}){
    if(!Array.isArray(input.project?.scenes)||!input.project.scenes.length)return null;
    close();
    const origin=document.activeElement,{project}=input,shots=storyboard(input),total=shots.at(-1).end;
    const dialog=document.createElement('dialog');
    dialog.className='xd-shot-preview';
    dialog.setAttribute('aria-labelledby','xd-shot-title');
    // Only static markup is interpolated. The title, actor, directions and
    // lines all come from the project and are written as plain text below.
    dialog.innerHTML=`
      <header><h2 id="xd-shot-title">${icon('film')}分镜试映</h2><span class="sp-title"></span><button type="button" class="sp-repeat" aria-pressed="false" title="循环播放当前镜头">单镜循环</button>${button('close','关闭试映')}</header>
      <div class="sp-body">
        <div class="sp-player">
          <div class="sp-stage">
            <div class="sp-frame">
              <div class="sp-initial" aria-hidden="true"></div>
              <div class="sp-visual"></div>
              <div class="sp-shade"></div>
              <div class="sp-stamp"><b></b><span></span></div>
              <div class="sp-subtitles"><b></b><p></p></div>
            </div>
          </div>
          <div class="sp-controls">
            <div class="sp-track"><div class="sp-timeline" aria-hidden="true"><div class="sp-progress"></div></div><input type="range" min="0" step="0.01" aria-label="试映进度"></div>
            <div class="sp-transport">
              <span class="sp-time"><b></b> / <span></span></span>
              ${button('previous','上一镜')}${button('play','播放')}${button('next','下一镜')}
              ${button('volume','静音')}
            </div>
          </div>
        </div>
        <div class="sp-script">
          <div class="sp-meta"><strong></strong><span></span></div>
          <nav class="sp-list" aria-label="选择镜头"></nav>
          <div class="sp-help">空格播放或暂停　← → 切镜　Esc 退出</div>
        </div>
      </div>`;
    const $=sel=>dialog.querySelector(sel),control=name=>$('[data-sp="'+name+'"]');
    const visual=$('.sp-visual'),list=$('.sp-list'),seek=$('input'),play=control('play'),volume=control('volume');
    const time=$('.sp-time b'),caption=$('.sp-subtitles p'),stamp=$('.sp-stamp span');
    const controller=new AbortController(),options={signal:controller.signal};
    const listen=(element,type,handler)=>element.addEventListener(type,handler,options);
    const loop=$('.sp-repeat');
    const totalLabel=clock(Math.ceil(total));
    const ratio=positive(project.width)/positive(project.height);
    if(Number.isFinite(ratio)&&ratio>0){
      const frame=$('.sp-frame');
      frame.style.aspectRatio=String(ratio);
      frame.style.width='min(100%, '+ratio*100+'cqh)';
      frame.style.height='auto';
      frame.classList.toggle('sp-wide',ratio>1);
    }
    $('.sp-title').textContent=trim(project.script?.title)||trim(project.name)||'我的短视频';
    $('.sp-time span').textContent=totalLabel;
    $('.sp-meta strong').textContent=shots.length+' 个镜头';
    const clips=shots.filter(s=>s.video).length;
    $('.sp-meta span').textContent=clips?'已有 '+clips+' 镜视频':'静态预演';
    volume.disabled=!shots.some(s=>s.video?s.sound:s.voice);
    seek.max=String(total);
    const timeline=$('.sp-timeline'),progress=$('.sp-progress');
    const rows=shots.map(shot=>{
      if(shot.index){
        const divider=document.createElement('span');
        divider.style.left=(shot.start/total*100)+'%';
        timeline.append(divider);
      }
      const row=document.createElement('button');
      row.type='button';
      row.innerHTML='<span class="sp-index"></span><b></b><small></small><span class="sp-line"></span><span class="sp-direction"></span>';
      row.querySelector('.sp-index').textContent=pad(shot.index+1);
      row.querySelector('b').textContent=shot.speaker;
      row.querySelector('small').textContent=Number(shot.duration.toFixed(2))+' 秒';
      row.querySelector('.sp-line').textContent=shot.line||'无对白';
      row.querySelector('.sp-direction').textContent=shot.direction;
      listen(row,'click',()=>jump(shot.start));
      list.append(row);
      return row;
    });

    let loopShot=false,shot,media,position=0,frame=0,playing=false,muted=false,lastTick=0,waiting=0,playID=0;
    function release(){
      playID++;
      if(!media)return;
      const old=media;
      media=null;
      old.pause();
      old.removeAttribute('src');
      old.load();
      old.remove();
    }
    function fallback(failed){
      if(failed!==media)return;
      release();
      stamp.textContent='素材未能播放 · 静态预演';
    }
    function checkSeek(source){
      // Some responses can decode but do not support seeking. Never play
      // the start of the episode in place of the selected take.
      if(source!==media||source.seeking||source.readyState<2)return;
      if(source.currentTime+.25<shot.offset+position-shot.start)fallback(source);
    }
    function startMedia(){
      if(!media||!playing)return;
      const id=++playID,source=media;
      waiting=0;
      source.play().catch(()=>{if(id===playID)fallback(source);});
    }
    function showShot(next){
      const previous=shot;
      shot=next;
      if(previous)rows[previous.index].removeAttribute('aria-current');
      const active=rows[shot.index];
      active.setAttribute('aria-current','true');
      active.scrollIntoView({block:'nearest'});
      control('previous').disabled=shot.index===0;
      control('next').disabled=shot.index===shots.length-1;
      $('.sp-stamp b').textContent='镜 '+pad(shot.index+1);
      stamp.textContent=shot.stale?'画面待更新 · 静态预演':shot.video?(shot.sound?'视频原声':'无声视频'):
        shot.voice?'静态预演 · 已有配音':'静态预演 · 无声';
      $('.sp-subtitles b').textContent=shot.speaker;
      $('.sp-initial').textContent=Array.from(shot.speaker)[0];
      const reuse=media&&shot.video&&previous.video===shot.video;
      if(!reuse){
        release();
        visual.replaceChildren();
        if(shot.image){
          const image=document.createElement('img');
          image.alt='';
          image.addEventListener('error',()=>image.remove(),{once:true});
          image.src=shot.image;
          visual.append(image);
        }
        if(shot.video||shot.voice){
          const source=document.createElement(shot.video?'video':'audio');
          media=source;
          source.playsInline=true;
          source.preload='auto';
          source.addEventListener('error',()=>fallback(source),{once:true});
          source.addEventListener('loadeddata',()=>checkSeek(source),{once:true});
          source.src=shot.video||shot.voice;
          visual.append(source);
        }
      }
      if(media){
        media.muted=muted||!!shot.video&&!shot.sound;
        if(shot.video)media.volume=shot.volume;
      }
      return reuse;
    }
    function render(){
      const fraction=(position-shot.start)/shot.duration;
      const line=(shot.pages.find(p=>p.until>fraction)||shot.pages.at(-1))?.text||'';
      if(caption.textContent!==line)caption.textContent=line;
      const label=position>=total?totalLabel:clock(position);
      if(time.textContent!==label){
        time.textContent=label;
        seek.setAttribute('aria-valuetext',label+'，共 '+totalLabel);
      }
      seek.value=String(position);
      progress.style.width=(position/total*100)+'%';
    }
    function jump(seconds,continuous=false){
      const ended=position===total;
      position=Math.max(0,Math.min(total,seconds));
      if(!playing&&ended!==(position===total))label(play,'play',position===total?'从头播放':'播放');
      const next=shots.find(item=>item.end>position)||shots.at(-1);
      const changed=shot!==next;
      const reuse=changed&&showShot(next);
      if(media){
        const desired=shot.offset+position-shot.start;
        if(!continuous||!reuse||Math.abs(media.currentTime-desired)>.08)media.currentTime=desired;
        checkSeek(media);
        if(media?.paused)startMedia();
      }
      lastTick=performance.now();
      waiting=0;
      render();
    }
    function tick(now){
      if(!playing)return;
      const delta=Math.max(0,now-lastTick)/1000;
      lastTick=now;
      // Use actual media time during playback. On a failed load or after
      // a short voice sample, the remaining storyboard still runs silently.
      if(media&&!media.ended){
        const next=Math.min(shot.end,shot.start+media.currentTime-shot.offset);
        if(media.seeking||media.readyState<2||next<=position){
          waiting+=delta;
          if(waiting>8)fallback(media);
        }else{position=next;waiting=0;}
      }else position+=delta;
      if(position>=shot.end&&loopShot)jump(shot.start);
      else if(position>=total&&shot===shots.at(-1)){position=total;render();pause();return;}
      else if(position>=shot.end)jump(shot.end,true);
      else render();
      frame=requestAnimationFrame(tick);
    }
    function label(button,key,text){
      button.innerHTML=icon(key);
      button.setAttribute('aria-label',text);
      button.title=text;
    }
    function pause(){
      playing=false;
      playID++;
      cancelAnimationFrame(frame);
      media?.pause();
      label(play,'play',position===total?'从头播放':'播放');
    }
    function toggle(){
      if(playing){pause();return;}
      if(position>=total)jump(loopShot?shot.start:0);
      playing=true;
      label(play,'pause','暂停');
      lastTick=performance.now();
      startMedia();
      frame=requestAnimationFrame(tick);
    }
    function dispose(){
      if(controller.signal.aborted)return;
      controller.abort();
      pause();
      release();
      if(dialog.open)dialog.close();
      dialog.remove();
      current=null;
      if(origin?.isConnected)origin.focus({preventScroll:true});
    }
    const move=step=>{const next=shots[shot.index+step];if(next)jump(next.start);};
    listen(control('close'),'click',dispose);
    listen(control('previous'),'click',()=>move(-1));
    listen(control('next'),'click',()=>move(1));
    listen(play,'click',toggle);
    listen(loop,'click',()=>{
      loopShot=!loopShot;
      loop.setAttribute('aria-pressed',String(loopShot));
      loop.textContent=loopShot?'循环中':'单镜循环';
      loop.title=loopShot?'关闭循环，继续播放后面的镜头':'循环播放当前镜头';
    });
    listen(volume,'click',()=>{
      muted=!muted;
      if(media)media.muted=muted||!!shot.video&&!shot.sound;
      label(volume,muted?'muted':'volume',muted?'打开声音':'静音');
    });
    listen(seek,'input',()=>{jump(Number(seek.value));if(position===total)pause();});
    listen(dialog,'keydown',event=>{
      event.stopPropagation();
      if(event.altKey||event.metaKey||event.ctrlKey||event.isComposing)return;
      if(event.key==='Escape'){event.preventDefault();dispose();}
      if(event.key===' '&&(!event.target.closest('button')||event.target===play)){event.preventDefault();if(!event.repeat)toggle();}
      if(['ArrowLeft','ArrowRight'].includes(event.key)&&event.target!==seek){
        event.preventDefault();move(event.key==='ArrowLeft'?-1:1);
      }
    });
    listen(dialog,'cancel',dispose);
    listen(dialog,'click',event=>{
      if(event.target!==dialog)return;
      const rect=dialog.getBoundingClientRect();
      if(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom)dispose();
    });
    listen(dialog,'close',dispose);
    listen(document,'visibilitychange',()=>{if(document.hidden)pause();});
    listen(window,'pagehide',dispose);
    document.body.append(dialog);
    current={close:dispose};
    try{
      dialog.showModal();
      jump(shots[input.startIndex]?.start||0);
      play.focus();
    }catch(error){dispose();throw error;}
    return current;
  }
  return {open,close};
})();
