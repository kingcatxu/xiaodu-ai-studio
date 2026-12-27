'use strict';
// A draft never changes the active edit until the user accepts it.
window.MotionGuide=(()=>{
  const clamp=(v,min=0,max=100)=>Math.min(max,Math.max(min,v));
  const rounded=t=>Math.round(t*1000)/1000;
  const stamp=t=>Math.floor(t/60)+':'+(t%60).toFixed(2).padStart(5,'0');
  const catalog=id=>window.MotionRender.catalog.find(r=>r.id===id);
  function lanes(layers){
    // Interval partitioning. Keep the render order independent from the rows.
    const stops=[],result=[];
    const entries=layers.map((layer,i)=>({...layer,i})).sort((a,b)=>a.start-b.start||b.end-a.end||a.i-b.i);
    for(const {start,end,i} of entries){
      let row=stops.findIndex(stop=>stop<=start);
      if(row<0)row=stops.length;
      stops[row]=end;result[i]=row;
    }
    return result;
  }
  function peaks(data,width){
    const bins=new Float32Array(width);
    for(let i=0;i<data.length;i++){
      const col=Math.floor(i*width/data.length);
      bins[col]=Math.max(bins[col],data[i]);
    }
    return bins;
  }
  async function waveform(file,duration,signal,canvas){
    if(!window.PauseCut?.levels)return;
    try{
      const samples=await window.PauseCut.levels(file,duration,signal,()=>{});
      if(signal.aborted)return;
      const width=canvas.width=2400,h=canvas.height=42;
      const data=peaks(samples,Math.min(width/3,samples.length));
      const ctx=canvas.getContext('2d'),max=Math.max(.001,...data);
      ctx.fillStyle='#61e1c0';
      for(const [i,value] of data.entries()){
        const y=Math.max(1,Math.sqrt(value/max)*20);
        ctx.fillRect(Math.floor(i*width/data.length),h/2-y,Math.ceil(width/data.length)-1,y*2);
      }
      canvas.hidden=false;
    }catch{/* Some files have no audio stream. Keep the storyboard usable. */}
  }
  function pathFor(result,l){
    const end=rounded(Math.min(l.end,result.points.at(-1).t));
    if(end-l.start<.19999)throw Error('跟到的时间太短，换个有明显纹理的位置再试。');
    const path=result.points.map(p=>({t:rounded(p.t),x:rounded(p.x),y:rounded(p.y)}));
    const {to,...next}=l;
    return {...next,x:path[0].x,y:path[0].y,end,path};
  }
  function attach(opts){
    const {owner,live,src,duration,file,focus,icon,existing,paint,layer,apply,read,analysis,cache}=opts;
    let cues=opts.cues,selected=focus,playing=false,loop=0,closed=false,pending;
    const panel=document.createElement('dialog'),track=!!selected;
    panel.id='motionGuide';panel.setAttribute('aria-labelledby','mgTitle');
    const q=s=>panel.querySelector(s),all=s=>[...panel.querySelectorAll(s)];
    const btn=(k,text,cls='')=>'<button type="button" data-mg="'+k+'" class="'+cls+'">'+text+'</button>';
    const b=k=>q('[data-mg="'+k+'"]');
    const toggle=(key,items,label,current)=>'<div class="mg-toggle" role="group" aria-label="'+label+'">'+
      items.map(([k,value])=>'<button type="button" data-mg="'+key+'" data-id="'+k+'" aria-pressed="'+(k===current)+'">'+value+'</button>').join('')+'</div>';
    const title=track?'跟随目标':'智能编排';
    panel.dataset.mode=track?'track':'arrange';
    panel.innerHTML='<header><h2 id="mgTitle">'+icon(track?'video':'spark')+title+'</h2><span></span>'+btn('exit','关闭')+'</header>'+
      '<div class="mg-layout"><div class="mg-left"><div class="mg-screen"><canvas id="mgCanvas" aria-label="方案预览"></canvas></div>'+
      '<div class="mg-transport">'+btn('play',icon('play')+'试看')+'<input type="range" id="mgSeek" min="0" step=".01" aria-label="预览位置"><time></time></div></div>'+
      '<div class="mg-side">'+(track?
        '<strong>点画面，选要跟随的位置</strong><p>从这层的第一帧开始，选清楚的边角或图案。遇到切镜或跟丢会提前收住。</p>'+
        '<div class="mg-point"><label>水平<input id="mgX" type="range" min="0" max="100" step=".1"></label><label>垂直<input id="mgY" type="range" min="0" max="100" step=".1"></label></div>'+
        '<p id="mgPointInfo"></p>'+btn('scan','开始跟踪','mg-accent')+
        '<p>使用原片坐标。跟踪会代替这一层的起点和终点设置。打码请逐帧检查，防止漏挡。</p>':
        '<strong>选一种节奏</strong>'+toggle('genre',[['story','剧情'],['talk','口播'],['vlog','生活']],'视频风格','story')+
        '<p id="mgGenre"></p>'+toggle('density',[['low','舒缓'],['mid','适中'],['high','紧凑']],'效果密度','mid')+
        '<div class="mg-import"><input id="mgFile" type="file" accept=".srt,.vtt" hidden>'+btn('sub','配字幕')+'<span id="mgCount"></span></div>'+
        btn('scan','分析镜头','mg-accent')+'<div id="mgDraft" hidden><div class="mg-import"><strong id="mgSummary"></strong>'+btn('pick','全不选')+'</div><div id="mgStrip"></div><div id="mgList"></div></div>'+
        '<label id="mgKeep"><input type="checkbox">保留已有图层</label>')+
      '<progress hidden max="100" aria-label="分析进度"></progress><p role="status" id="mgStatus"></p></div></div>'+
      '<footer><span></span>'+btn('cancel','取消')+btn('apply',track?'使用轨迹':'放入时间轴','mg-accent')+'</footer>';
    const c=q('#mgCanvas'),ctx=c.getContext('2d',{alpha:false}),video=document.createElement('video');
    const seek=q('#mgSeek'),status=q('#mgStatus'),bar=q('progress'),footer=q('footer span');
    const keep=q('#mgKeep input');
    let draft=[],active=[],scan=analysis,time=track?selected.start:0,style='story',density='mid',hasPlan=false;
    const from=time,to=track?selected.end:duration;
    const alive=()=>live()&&owner.open&&panel.open&&!closed;
    seek.min=from;seek.max=to;seek.value=from;
    let x=selected?.x??50,y=selected?.y??50;
    const tip=(s,error=false)=>{status.textContent=s;status.classList.toggle('mg-alert',error);if(error||pending||track&&hasPlan)q('.mg-side').scrollTop=q('.mg-side').scrollHeight;};
    function pause(){
      playing=false;video.pause();if(existing.some(l=>l.media))window.MotionMedia.preview([],time,false);cancelAnimationFrame(loop);b('play').innerHTML=icon('play')+'试看';
    }
    function shutdown(){
      if(closed)return;
      closed=true;pending?.abort();pause();video.removeAttribute('src');video.load();
      owner.removeEventListener('close',shutdown);if(panel.open)panel.close();panel.remove();
    }
    function close(){
      if(pending)return pending.abort();
      shutdown();
    }
    function draw(){
      if(!alive()||video.readyState<2)return;
      if(track&&!hasPlan){
        ctx.drawImage(video,0,0,c.width,c.height);
        ctx.save();
        const px=c.width*x/100,py=c.height*y/100,size=Math.min(c.width,c.height)*.052;
        ctx.strokeStyle='#98ffcf';ctx.fillStyle='#98ffcf';ctx.lineWidth=Math.max(2,size/12);
        ctx.shadowColor='#031108';ctx.shadowBlur=6;
        ctx.strokeRect(px-size,py-size,size*2,size*2);
        ctx.beginPath();ctx.arc(px,py,size/7,0,Math.PI*2);ctx.fill();ctx.restore();
      }else paint(ctx,video,time,active,existing.some(l=>l.media)?window.MotionMedia.preview(active,time,playing,draw):null);
      seek.value=time;q('time').textContent=stamp(time);
    }
    function go(t){
      time=clamp(t,from,to);video.currentTime=time;draw();
    }
    function showAt(t){pause();go(t);}
    async function play(){
      if(playing){pause();return;}
      if(time>=(track?selected.end:to)-.07)go(from);
      playing=true;b('play').textContent='暂停';
      try{await video.play();}
      catch{if(alive()){pause();tip('暂时无法播放，请拖动试看。',true);}return;}
      const step=()=>{
        if(!alive()||!playing)return;
        time=video.currentTime;
        if(video.ended||time>=(track?selected.end:to)){pause();go(from);return;}
        draw();loop=requestAnimationFrame(step);
      };
      step();
    }
    function refresh(){
      if(track){
        active=hasPlan?existing.map(l=>l===focus?selected:l):[];
        seek.max=selected.end;b('play').disabled=seek.disabled=!hasPlan;
        b('apply').disabled=!hasPlan;
        footer.textContent=hasPlan?'确认后可撤销':'原片 · '+stamp(from)+' – '+stamp(to);
      }else{
        const chosen=draft.filter(x=>x.on).map(x=>x.l);
        active=keep.checked?[...existing,...chosen]:chosen;
        b('apply').disabled=!chosen.length||active.length>24;
        b('pick').textContent=chosen.length===draft.length?'全不选':'全选';
        b('pick').disabled=!draft.length;
        footer.textContent=!hasPlan?'本机分析，不上传视频':active.length>24?'超过 24 层，少选几条':
          '选中 '+chosen.length+' 项'+(!keep.checked&&existing.length?' · 替换已有 '+existing.length+' 层，可撤销':' · 可撤销');
        for(const item of all('[data-pos]'))item.classList.toggle('off',!draft[Number(item.dataset.pos)]?.on);
        for(const input of all('[data-beat]'))input.checked=draft[Number(input.dataset.beat)].on;
      }
      draw();
    }
    function describe(){
      q('#mgCount').textContent=cues.length?cues.length+' 句 · 已读时间码':'可选，帮你找台词重点';
      b('sub').textContent=cues.length?'换字幕':'配字幕';
      q('#mgGenre').textContent=({story:'跟着对白走，关键处推近，转折处留白。',talk:'对准问题、数字和重点句，让观众跟得上。',vlog:'用色调和光影串起场景，让画面多一点变化。'})[style];
      for(const el of all('[data-id]'))el.setAttribute('aria-pressed',String([density,style].includes(el.dataset.id)));
    }
    function arrange(){
      const {beats}=window.MotionDirector.plan({analysis:scan,duration,cues,style,density});
      const list=q('#mgList'),strip=q('#mgStrip');
      list.replaceChildren();strip.replaceChildren();
      draft=beats.map(({id,start,end,x,y,strength,reason},i)=>{
        const l={...layer(id,duration,start),start:rounded(start),end:rounded(end),x,y,strength};
        const row=document.createElement('div'),check=document.createElement('input');
        const button=document.createElement('button'),name=document.createElement('b'),why=document.createElement('small');
        const color=opts.tones[catalog(id).group];
        row.dataset.pos=i;row.style.setProperty('--tone',color);
        check.type='checkbox';check.checked=true;check.dataset.beat=i;
        check.setAttribute('aria-label','选用 '+stamp(l.start)+' '+catalog(id).label);
        check.onchange=()=>{draft[i].on=check.checked;refresh();};
        button.type='button';button.dataset.mg='inspect';button.dataset.index=i;
        name.textContent=stamp(l.start)+'　'+catalog(id).label;
        why.textContent=reason;button.append(name,why);row.append(check,button);list.append(row);
        const mark=document.createElement('i');
        mark.dataset.pos=i;mark.style.left=l.start/duration*100+'%';mark.style.width=(l.end-l.start)/duration*100+'%';
        mark.style.background=color;mark.style.top=({look:0,camera:1}[catalog(id).group]??2)*6+'px';strip.append(mark);
        return {l,on:true};
      });
      hasPlan=true;q('#mgDraft').hidden=false;b('scan').hidden=true;
      q('#mgSummary').textContent=(scan.cuts.length+1)+' 个镜头 · '+beats.length+' 项建议';
      list.scrollTop=0;
      tip('点时间看效果，去掉不想用的。切换节奏会重新选择。');
      q('.mg-side').scrollTop=0;refresh();inspect(Math.max(0,draft.findIndex(x=>catalog(x.l.id).group==='camera')));
    }
    function inspect(i){
      if(!draft[i])return;
      const l=draft[i].l;showAt(l.start+(l.end-l.start)*.6);
      for(const el of all('[data-mg=inspect]'))el.setAttribute('aria-pressed',String(Number(el.dataset.index)===i));
    }
    function pickPoint(a,b0){
      if(pending)return;
      x=clamp(a);y=clamp(b0);hasPlan=false;
      q('#mgX').value=x;q('#mgY').value=y;
      q('#mgPointInfo').textContent='水平 '+Math.round(x)+'% · 垂直 '+Math.round(y)+'%';
      b('scan').textContent='开始跟踪';tip('框内的图案要和周围有区别。');
      refresh();showAt(from);
    }
    async function run(){
      const ctl=pending=new AbortController();
      pause();bar.hidden=false;bar.value=0;b('cancel').textContent='停止';
      const lock=[...all('button:not([data-mg=cancel]):not([data-mg=exit]),input,select')].filter(el=>!el.disabled);
      for(const el of lock)el.disabled=true;
      const progress=p=>{if(alive())bar.value=clamp(p);};
      tip(track?'正在跟踪这个目标…':'正在找镜头切换的位置…');
      try{
        if(track){
          const result=await window.MotionTrack.follow(file,{start:from,end:to,x,y,signal:ctl.signal,progress});
          if(!alive()||ctl.signal.aborted)return;
          selected={...pathFor(result,focus),hidden:false};hasPlan=true;
          b('scan').textContent='重新跟踪';
          tip((result.stopped?'在 '+stamp(selected.end)+' 跟丢了，已缩短这一层。':'已找到 '+selected.path.length+' 个位置。')+'请试看，确认是否跟准。');
          showAt(from+.55*(selected.end-from));
        }else{
          if(!scan)scan=await window.MotionDirector.analyze(file,{duration,signal:ctl.signal,progress});
          if(!alive()||ctl.signal.aborted)return;
          cache(scan);arrange();
        }
      }catch(e){
        if(alive())tip(ctl.signal.aborted?'已停止，原编辑保留。':/[\u4e00-\u9fff]/u.test(e.message||'')?e.message:'分析失败，请换一条 H.264 视频。',true);
      }finally{
        pending=null;
        if(alive()){
          bar.hidden=true;b('cancel').textContent='取消';for(const el of lock)el.disabled=false;refresh();
        }
      }
    }
    function handle(el){
      const k=el.dataset.mg;
      if(k==='exit'||k==='cancel')return close();
      if(pending||!alive())return;
      if(k==='play')return play();
      if(k==='scan')return run();
      if(k==='apply'){
        if(!hasPlan||b('apply').disabled)return;
        shutdown();if(live())apply(active,track?active.indexOf(selected):Math.max(0,active.findIndex(l=>!existing.includes(l)&&catalog(l.id)?.group==='camera')),cues);
        return;
      }
      if(k==='pick'){const on=draft.some(x=>!x.on);draft.forEach(x=>x.on=on);refresh();}
      if(k==='inspect')inspect(Number(el.dataset.index));
      if(k==='sub')q('#mgFile').click();
      if(k==='genre'||k==='density'){
        if(k==='genre')style=el.dataset.id;else density=el.dataset.id;
        describe();if(hasPlan)arrange();
      }
    }
    panel.addEventListener('click',e=>{
      e.stopPropagation();const button=e.target.closest('[data-mg]');
      if(button)handle(button);
    });
    panel.onkeydown=e=>e.stopPropagation();
    panel.oncancel=e=>{e.preventDefault();close();};
    panel.ondragover=panel.ondrop=e=>{e.preventDefault();e.stopPropagation();};
    panel.onclose=shutdown;owner.addEventListener('close',shutdown,{once:true});
    const {videoWidth:w,videoHeight:h}=opts.video;
    const size=Math.min(1,960/Math.max(w,h));
    c.width=Math.round(w*size);c.height=Math.round(h*size);
    video.playsInline=true;video.preload='auto';video.muted=opts.video.muted;
    video.onloadeddata=()=>{if(alive())go(time);};
    video.onseeked=draw;video.onerror=()=>{if(alive())tip('预览打不开，请换一条视频。',true);};
    seek.oninput=()=>showAt(+seek.value);
    if(track){
      const crop=window.MotionRender.transform(existing.filter(l=>!l.hidden&&catalog(l.id)?.group==='camera').map(l=>window.MotionStudio.pose(l,from)),from);
      if(!selected.path){x=(x+crop.dx*100)/crop.scale;y=(y+crop.dy*100)/crop.scale;}
      c.onpointerdown=e=>{
        if(e.button!==0||pending)return;
        const rect=c.getBoundingClientRect();
        pickPoint(100*(e.clientX-rect.left)/rect.width,100*(e.clientY-rect.top)/rect.height);
      };
      q('#mgX').oninput=q('#mgY').oninput=()=>pickPoint(+q('#mgX').value,+q('#mgY').value);
    }else{
      q('#mgDraft').before(q('#mgKeep'));q('#mgKeep').hidden=!existing.length;keep.checked=existing.length>0;keep.onchange=refresh;
      q('#mgFile').onchange=async e=>{
        const f=e.target.files[0];e.target.value='';if(!f)return;
        try{
          if(!f.size||f.size>1048576)throw Error('请选择 1 MB 以内的字幕。');
          const data=await f.text();if(!alive()||pending)return;
          cues=read(data,duration);describe();if(hasPlan)arrange();else tip('已载入字幕，点击分析镜头。');
        }catch(err){if(alive())tip(err.message,true);}
      };
    }
    q('header span').textContent=file.name;
    document.body.append(panel);panel.showModal();
    if(track)pickPoint(x,y);
    else{describe();refresh();tip('分析镜头和字幕，选好建议再应用。不会自动加字。');}
    video.src=src;b('scan').focus({preventScroll:true});
    return shutdown;
  }
  return {attach,lanes,peaks,waveform,pathFor};
})();
