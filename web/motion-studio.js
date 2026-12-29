'use strict';
// Times refer to source seconds. Preview and MP4 export evaluate the same layers.
window.MotionStudio=(()=>{
  const groups={mix:'组合',look:'调色',camera:'运镜',effect:'特效',style:'风格',title:'文字',photo:'贴图',overlay:'叠视频'};
  const tones={look:'#54c9ad',camera:'#a592fa',effect:'#ffb869',style:'#ff8b80',title:'#f196c8',photo:'#6abaff',overlay:'#64dbc9'};
  const recipes=[
    ['线索浮现','cinema','push','vignette'],
    ['老街日记','vintage','pan','leak'],
    ['冷调追问','frost','punch','prism'],
    ['暖光日常','amber','pull','leak'],
    ['黑白特写','mono','drift','spot'],
    ['明快开场','paper','rise','vignette']
  ];
  const plus={id:'photo',group:'photo',label:'画中图',strength:35,duration:3,desc:'点画面定位，用起点和终点改变贴图大小与位置。'};
  const overlay={id:'overlay',group:'overlay',label:'叠视频',strength:40,duration:4,desc:'拖画面换位置。只叠画面，声音跟主视频走。'};
  const catalog=()=>[...window.MotionRender.catalog,plus,overlay];
  const find=id=>catalog().find(m=>m.id===id);
  const clamp=(v,a,b)=>Math.min(b,Math.max(a,v));
  const ms=t=>Math.round(t*1000)/1000;
  const stamp=t=>Math.floor(t/60)+':'+(Math.floor(t*100)%6000/100).toFixed(2).padStart(5,'0');
  const group=l=>find(l.id)?.group;
  const clean=text=>Array.from(text.replace(/[\x00-\x1f\x7f]/gu,' ')).slice(0,24).join('');
  const validNumber=x=>Number.isFinite(x)&&x>=0&&x<=100;
  function range(d,start,length){
    const n=clamp(length,.2,d);
    const a=ms(clamp(start,0,d-n));
    return {start:a,end:ms(Math.min(d,a+n))};
  }
  function layer(id,d,at){
    const m=find(id);
    if(!m)throw Error('未找到这个效果。');
    return {id,...(m.group==='look'?{start:0,end:d}:range(d,at,m.duration||2)),
      x:50,y:m.group==='title'?67:50,strength:m.strength??65,text:'',color:'#ffd478',hidden:false,
      ...(id==='overlay'?{...window.MotionBlend.defaults(),offset:0,rate:1,loop:false}:{})};
  }
  function pose(l,t){
    if(l.path)return {...l,...window.MotionTrack.at(l.path,t)};
    if(!l.to)return l;
    let k=clamp((t-l.start)/(l.end-l.start),0,1);
    k=k*k*(3-2*k);
    const next={...l};
    for(const k0 of ['x','y','strength'])next[k0]=l[k0]+(l.to[k0]-l[k0])*k;
    return next;
  }
  function pack(layers,duration,project=false){
    if(!project&&layers.some(l=>l.id==='overlay'))throw Error('方案里不能带视频。点「工程」打包素材和参数。');
    if(!project&&layers.some(l=>l.id==='photo'))throw Error('方案只存参数。请先移除贴图，再保存方案。');
    if(!layers.length)throw Error('先加一个效果。');
    const tracked=project||layers.some(l=>l.path);
    return JSON.stringify({format:tracked?'xiaodu-motion-2':'xiaodu-motion-1',duration,layers:layers.map(l=>({
      id:l.id,start:l.start,end:l.end,x:l.x,y:l.y,strength:l.strength,hidden:l.hidden,
      color:l.color,text:l.text,...(l.id==='overlay'?window.MotionOverlay.settings(l):{}),...(l.to?{to:l.to}:{}),...(l.path?{path:l.path.map(p=>[ms(p.t),ms(p.x),ms(p.y)])}:{})
    }))});
  }
  function unpack(raw,d,project=false){
    const fail=()=>{throw Error('文件不符合动效方案格式，当前编辑保留。');};
    let v;
    if(typeof raw!=='string'||raw.length>131072)fail();
    try{v=JSON.parse(raw);}catch{fail();}
    const tracked=v?.format==='xiaodu-motion-2';
    if((!tracked&&(v?.format!=='xiaodu-motion-1'||raw.length>65536))||!Number.isFinite(v.duration)||v.duration<.2||v.duration>300||
      !Array.isArray(v.layers)||!v.layers.length||v.layers.length>24)fail();
    const coords=l=>{
      if(!l||![l.x,l.y,l.strength].every(validNumber))fail();
      return {x:l.x,y:l.y,strength:l.strength};
    };
    return v.layers.map(l=>{
      if(!find(l?.id)||(!project&&['photo','overlay'].includes(l.id))||!Number.isFinite(l.start)||!Number.isFinite(l.end)||l.start<0||
        l.end>v.duration+.0001||l.end-l.start<.19999||!/^#[a-f0-9]{6}$/i.test(l.color)||typeof l.color!=='string'||
        typeof l.text!=='string'||clean(l.text)!==l.text||typeof l.hidden!=='boolean')fail();
      const scale=d/v.duration;
      const span=range(d,l.start*scale,(l.end-l.start)*scale);
      let path;
      if(l.path!==undefined){
        if(!tracked||!canFollow(l)||l.to||!Array.isArray(l.path)||l.path.length<2||l.path.length>160)fail();
        let prev=-1;
        path=l.path.map(p=>{
          if(!Array.isArray(p)||p.length!==3||!Number.isFinite(p[0])||p[0]<=prev||
            p[0]<l.start||p[0]>l.end||!validNumber(p[1])||!validNumber(p[2]))fail();
          prev=p[0];
          return {t:ms(span.start+(p[0]-l.start)/(l.end-l.start)*(span.end-span.start)),x:p[1],y:p[2]};
        });
        if(l.path[0][0]!==l.start||prev!==l.end)fail();
        path=path.filter((p,i)=>p.t===span.end?i===path.length-1:!i||p.t!==path[i-1].t);
      }
      return {id:l.id,...coords(l),...span,...(l.id==='overlay'?window.MotionOverlay.settings(l):{}),...(path?{path}:{}),
        color:l.color,text:l.text,hidden:l.hidden,...(l.to?{to:coords(l.to)}:{})};
    });
  }
  function captionRows(text,duration){
    const rows=window.TranscriptCut.parse(text);
    if(!rows.length||rows.some(r=>r.start>=duration||r.end>duration+.05))
      throw Error('台词和视频时长对不上，请选择这条视频对应的字幕。');
    return rows.map(r=>({...r,end:Math.min(duration,r.end)}));
  }
  function captionSlice(rows,start,end){
    const clipped=rows.map(r=>({
      start:Math.round(1000*(Math.max(start,r.start)-start)),
      end:Math.round(1000*(Math.min(end,r.end)-start)),text:r.text
    })).filter(r=>r.end>r.start);
    return clipped.length?window.CaptionLab.encode(clipped):'';
  }
  const canFollow=l=>['title','photo','overlay'].includes(group(l))||['spot','mosaic','bokeh','zoomtrail'].includes(l.id);
  function paint(ctx,source,t,layers,frames){
    const shown=layers.filter(l=>!l.hidden&&l.start<=t&&t<l.end).map(l=>{
      const p=pose(l,t);
      return l.id==='overlay'?{...p,frame:frames?.get(l)}:p;
    });
    if(shown.some(l=>l.path)){
      const {scale,dx,dy}=window.MotionRender.transform(shown.filter(l=>group(l)==='camera'),t);
      for(const l of shown)if(l.path){
        l.x=clamp(l.x*scale-100*dx,0,100);l.y=clamp(l.y*scale-100*dy,0,100);
      }
    }
    window.MotionRender.paint(ctx,source,t,shown.filter(l=>l.id!=='photo'&&l.id!=='overlay'));
    const {width:w,height:h}=ctx.canvas;
    for(const l of shown){
      if(l.frame){window.MotionBlend.paint(ctx,l.frame,l,t);continue;}
      if(l.id!=='photo'||!l.img||l.strength===0)continue;
      const scale=Math.min(w/l.img.width,h/l.img.height)*l.strength/100;
      const W=l.img.width*scale,H=l.img.height*scale;
      ctx.drawImage(l.img,w*l.x/100-W/2,h*l.y/100-H/2,W,H);
    }
  }
  function laneLabel(l,width){
    const name=l.id==='overlay'?window.MotionOverlay.layouts[l.layout][0]:find(l.id).label;
    const mark=l.path?'◎':l.to?'◆':'';
    if(mark&&width<56)return mark;
    const label=width<75?({push:'慢推',punch:'快推',pull:'拉远',pan:'横摇',bloom:'柔光',spot:'聚光',leak:'漏光'}[l.id]||name.slice(-2)):name;
    return (mark?mark+' ':'')+label+(width>=75&&l.text?' · '+l.text:'');
  }
  function open(opts={}){
    if(window.CutDock?.reopen('motionStudio',opts))return;
    const ov=window.MotionOverlay;
    const identity=document.documentElement.dataset.spaceId;
    const valid=()=>identity===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!opts.valid||opts.valid());
    if(!valid()||document.getElementById('motionStudio'))return;
    const origin=document.activeElement,d=document.createElement('dialog');
    d.id='motionStudio';d.setAttribute('aria-labelledby','mxTitle');
    const icon=name=>opts.icon?.(name)||'';
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)];
    const b=k=>q('[data-mx="'+k+'"]');
    const btn=(k,txt,extra='')=>'<button type="button" data-mx="'+k+'" '+extra+'>'+txt+'</button>';
    const glyph=(k,i,label)=>btn(k,icon(i),'title="'+label+'" aria-label="'+label+'"');
    const slider=(key,txt)=>'<label class="mx-slider"><span>'+txt+'</span><input type="range" id="mx'+key+'" min="0" max="100"><output></output></label>';
    const seconds=(name,txt)=>'<label>'+txt+'<input id="mx'+name+'" type="number" min="0" step=".01" inputmode="decimal"></label>';
    d.innerHTML='<header><h2 id="mxTitle">'+icon('spark')+'动效剪辑</h2><span id="mxFile"></span>'+
      '<div>'+btn('project',icon('folder')+'<span>工程</span>','aria-label="工程" title="保存或打开带素材的动效工程"')+btn('direct',icon('spark')+'智能编排')+btn('pick',icon('plus')+'选视频')+btn('output',icon('download')+'导出','class="mx-primary"')+glyph('close','close','关闭动效剪辑')+'</div></header>'+
      '<input id="mxPick" type="file" hidden accept=".mp4,.m4v,.mov,.webm"><input id="mxRecipe" type="file" hidden accept=".json">'+
      '<input hidden type="file" id="mxExtra" accept=".mp4,.m4v,.mov,.webm"><input hidden type="file" id="mxArchive" accept=".xdmotion">'+
      '<input id="mxSub" type="file" hidden accept=".srt,.vtt">'+
      '<input hidden type="file" id="mxPhoto" accept="image/png,image/jpeg,image/webp">'+
      '<main><section class="mx-bank"><div class="mx-tabs" role="group" aria-label="效果库">'+Object.entries(groups).map(([k,t])=>btn('tab',t,'data-group="'+k+'"')).join('')+'</div>'+
      '<div id="mxGrid"></div><p id="mxTip"></p><div class="mx-pair">'+btn('save','存方案')+btn('import','套用方案')+'</div></section>'+
      '<section class="mx-player"><div class="mx-glass"><canvas id="mxMonitor" aria-label="视频效果预览，点画面设置位置"></canvas>'+
      '<span id="mxDemo">示范画面</span><div id="mxEntry" hidden><strong>从哪条视频开始？</strong><span>打开成片，按镜头和台词安排效果。<br>也可以把视频和字幕一起拖进来。</span><div>'+
      btn('start',icon('plus')+'本机视频')+btn('library',icon('folder')+'站内视频')+'</div><small>最长 5 分钟 · 最大 240 MB</small></div></div>'+
      '<div class="mx-deck">'+glyph('play','play','播放')+'<time id="mxTime"></time><input id="mxSeek" type="range" min="0" step=".001" value="0" aria-label="播放位置">'+
      glyph('audio','volume','原声')+btn('compare','看原片','aria-pressed="false"')+'</div></section>'+
      '<aside><div class="mx-row"><strong id="mxLayerName">效果设置</strong>'+btn('hide','隐藏')+'</div>'+
      '<div id="mxBlank"><p>选个效果试试</p><span>播放到想加效果的位置，点左边的缩略图。调色默认覆盖整条视频。</span></div>'+
      '<div id="mxControls">'+
      '<div class="mx-range">'+seconds('From','开始 · 秒')+seconds('To','结束 · 秒')+'</div>'+
      '<div class="mx-pair">'+btn('here','从这里开始')+btn('through','到这里结束')+'</div>'+
      '<div id="mxTitleRow"><label>画面文字<input id="mxText" maxlength="48" type="text" placeholder="输入最多 24 个字"></label><label>配色<input id="mxColor" type="color"></label></div>'+
      '<div id="mxFollow" class="mx-pair">'+btn('follow','跟随目标')+btn('detach','解除跟随')+'</div>'+
      '<div class="mx-row mx-key">'+btn('origin','起点')+btn('target','终点')+btn('animate','加关键帧')+'</div>'+
      slider('Force','强度')+slider('X','水平')+slider('Y','垂直')+
      '<div id="ovDock"></div><p id="mxExplain"></p><div class="mx-pair">'+btn('playOne',icon('play')+'试播这段')+btn('delete','移除效果')+'</div></div></aside>'+
      '<div id="mxCompact">'+btn('bank','选效果')+btn('adjust','调参数')+'</div>'+
      '<section class="mx-timeline"><div class="mx-row"><strong>时间轴</strong>'+glyph('undo','chevron-left','撤销')+glyph('redo','chevron-right','重做')+
      btn('cue','按台词','title="用 SRT 或 VTT 对准台词加效果"')+btn('pack','收紧','aria-pressed="true" title="将错开时间的图层排在同一行"')+'<span id="mxN"></span><span class="mx-fill"></span>'+btn('fit','适应')+btn('minus','−','aria-label="缩小时间轴"')+btn('zoom','＋','aria-label="放大时间轴"')+'</div>'+
      '<div id="mxTracks"><div id="mxRoll"><div id="mxRule"></div><div id="mxStrip"></div><canvas id="mxWave" hidden aria-label="原声音量波形"></canvas><div id="mxLanes"></div><i id="mxHead"></i></div></div></section></main>'+
      '<footer><span id="mxStatus" role="status"></span>'+btn('shelf',icon('folder')+'站内视频')+btn('cloud','保存刚导出的视频','hidden')+'</footer>'+
      '<section id="mxSheet" hidden><div><h3 id="mxHeading"></h3><p id="mxMsg"></p>'+
      '<div id="ovSheet" hidden></div><div id="mxCueBox" hidden><label>选台词<select id="mxLines"></select></label>'+
      '<label>怎么加<select id="mxMethod"><option value="align">把当前图层对齐到这句</option><option value="push">加缓缓推近</option><option value="punch">加快速推镜</option><option value="spot">加聚光</option><option value="pop">把这句做成动效字</option></select></label>'+
      '<span id="mxWarning"></span>'+btn('replace-sub','换字幕')+'</div>'+
      '<div id="mxSettings"><div class="mx-range">'+seconds('In','片头 · 秒')+seconds('Out','片尾 · 秒')+'</div>'+
      '<div class="mx-row"><label>清晰度<select id="mxQuality"><option value="720">720p</option><option value="1080">1080p</option></select></label>'+
      '<label><input type="checkbox" id="mxSound" checked>保留原声</label></div></div><progress hidden id="mxBar" max="100" aria-label="处理进度"></progress>'+
      '<div class="mx-pair">'+btn('back','取消')+btn('ok','确定','class="mx-primary"')+'</div></div></section>';
    const canvas=q('#mxMonitor'),c=canvas.getContext('2d',{alpha:false}),seek=q('#mxSeek'),rail=q('#mxTracks'),roll=q('#mxRoll'),list=q('#mxLanes');
    q('#ovDock').innerHTML=ov.controls(btn);
    function overlayPane(n){
      d.dataset.pane=n;
      for(const el of all('[data-mx=ov-tab]'))el.setAttribute('aria-pressed',String(el.dataset.pane===String(n)));
    }
    overlayPane(0);
    const img=new Image();
    let file,video,src='',film=img,duration=6,t=0,layers=[],idx=-1,tab=groups[opts.tab]?opts.tab:'mix';
    let running=false,loop=0,stopAt=0,raw=false,editingEnd=false,zoom=1,dirty=false,busy=null,closed=false;
    let chooser,lastMovie,stopGuide,analysis,levels,packed=true,wantGuide=opts.tab==='director';
    let reading=0,dragging=0,parkedWidth;
    let lastFocus,answer=null,focusPoint,thumbs=[],generation=0,pictures=0;
    const undo=[],redo=[],media=new Set();
    let design='inset',replaceLayer=null,subAction=null;
    const clips=()=>layers.filter(l=>l.id==='overlay');
    function release(){
      const used=new Set([...layers,...undo.flatMap(x=>x.layers),...redo.flatMap(x=>x.layers)].map(l=>l.media));
      for(const m of media)if(!used.has(m)){m.dispose();media.delete(m);}
    }
    const live=()=>!closed&&valid()&&d.open;
    const current=()=>layers[idx];
    function say(s,error=false){q('#mxStatus').textContent=s;q('#mxStatus').classList.toggle('mx-error',error);}
    const snap=()=>({cues,layers:layers.map(l=>({...l,to:l.to&&{...l.to}})),idx,dirty});
    function commit(prev=snap()){
      undo.push(prev);if(undo.length>32)undo.shift();redo.length=0;dirty=true;
      raw=false;focusPoint=null;
      b('undo').disabled=false;b('redo').disabled=true;
    }
    function restore(from,to){
      if(!from.length)return;
      pause();to.push(snap());({layers,idx,dirty,cues}=from.pop());
      editingEnd=raw=false;show();say('已恢复上一步的参数。');
    }
    function dispose(video,url){
      if(video){video.pause();video.removeAttribute('src');video.load();}
      if(url)URL.revokeObjectURL(url);
    }
    function close(){
      if(closed)return;
      dock?.remove();
      closed=true;generation++;chooser?.close();chooser?.remove();lastMovie=null;cancelAnimationFrame(hoverFrame);stopGuide?.();levels?.abort();pause();observer.disconnect();resize.disconnect();busy?.abort();dispose(video,src);
      undo.length=redo.length=layers.length=0;release();img.onload=null;
      if(d.open)d.close();d.remove();if(valid()&&origin?.isConnected)origin.focus({preventScroll:true});
    }
    function prompt(title,message,action,label,output=false){
      lastFocus=document.activeElement;answer=action;
      q('#ovSheet').replaceChildren();q('#ovSheet').hidden=true;
      q('#mxCueBox').hidden=true;b('ok').disabled=false;
      pause();q('#mxSettings').hidden=!output;
      q('#mxHeading').textContent=title;q('#mxMsg').textContent=message;
      q('#mxSheet').hidden=false;q('#mxBar').hidden=true;
      q('main').inert=q('header').inert=true;
      b('ok').textContent=label;b('ok').hidden=false;b('back').textContent='取消';b('back').focus();
    }
    function hide(){
      answer=null;q('#mxSheet').hidden=true;q('main').inert=q('header').inert=false;
      if(lastFocus?.isConnected)lastFocus.focus({preventScroll:true});
    }
    function back(cancel=false){
      if(busy)return cancel?busy.abort():window.CutDock?.notice();
      if(!q('#mxSheet').hidden){hide();return;}
      if(!dirty)return close();
      prompt('退出动效剪辑？',file?'没保存的效果和贴图会丢失。想下次再改，点取消，再选「收起 → 接着剪 → 存到本机」。':'未保存的示范效果会丢失。',close,'退出');
    }
    function monitor(){
      if(!live())return;
      if(video?video.readyState>=2:img.naturalWidth){
        if(raw)c.drawImage(film,0,0,canvas.width,canvas.height);
        else if(!document.getElementById('motionGuide'))paint(c,film,t,layers,media.size?window.MotionMedia.preview(layers,t,running,monitor):null);
      }
      q('#mxTime').textContent=stamp(t)+' / '+stamp(duration);
      seek.value=t;
      const pos=t/duration;
      q('#mxHead').style.left=pos*100+'%';
      if(running&&zoom>1&&(pos*roll.clientWidth-rail.scrollLeft>rail.clientWidth-5||pos*roll.clientWidth<rail.scrollLeft))
        rail.scrollLeft=pos*roll.clientWidth-rail.clientWidth*.12;
    }
    function go(time){
      t=clamp(time,0,duration);
      if(video)video.currentTime=t;
      monitor();
    }
    function pause(){
      running=false;cancelAnimationFrame(loop);video?.pause();for(const m of media)window.MotionMedia.pause(m);
      b('play').innerHTML=icon('play');b('play').setAttribute('aria-label','播放');
    }
    async function play(one=false){
      if(running&&!one){pause();return;}
      pause();
      if(one&&current()){go(current().start);stopAt=current().end;}
      else{if(t>=duration-.04)go(0);stopAt=duration;}
      let prior=performance.now();
      running=true;
      b('play').innerHTML=icon('pause');b('play').setAttribute('aria-label','暂停');
      try{if(video)await video.play();}
      catch{pause();if(live())say('暂时无法播放，请尝试 H.264 视频。',true);return;}
      function step(now){
        if(!running||!live())return;
        t=video?video.currentTime:clamp(t+(now-prior)/1000,0,stopAt);prior=now;
        if(t>=stopAt||video?.ended){pause();go(stopAt);return;}
        monitor();loop=requestAnimationFrame(step);
      }
      if(running)loop=requestAnimationFrame(step);
    }
    function initMonitor(){
      const w=video?.videoWidth||1280,h=video?.videoHeight||720;
      const f=Math.min(1,1280/Math.max(w,h));
      canvas.width=Math.round(w*f);canvas.height=Math.round(h*f);
      seek.max=duration;seek.value=0;
      q('#mxFile').textContent=file?.name||(wantGuide?'按镜头和台词排效果':'示范画面 · 先试效果，再选视频');
      q('#mxFile').title=q('#mxFile').textContent;
      const entry=wantGuide&&!file;
      d.classList.toggle('mx-entry',entry);
      q('#mxTitle').innerHTML=icon('spark')+(entry?'智能编排':'动效剪辑');
      q('#mxEntry').hidden=!entry;q('#mxDemo').hidden=!!file||entry;
      b('library').hidden=!opts.pool;
      b('shelf').hidden=!opts.pool||entry;
      lastMovie=null;b('cloud').hidden=true;
      b('pick').innerHTML=icon('plus')+(file?'换视频':'选视频');
      b('cue').disabled=!video;b('audio').disabled=!video;zoom=1;
      roll.style.width='100%';rail.scrollLeft=0;
      q('#mxIn').value=0;q('#mxOut').value=Math.min(120,duration);
    }
    // One source sample drives all the library thumbnails; preview never seeks the main video.
    let hoverFrame=0;
    function makeGrid(){
      cancelAnimationFrame(hoverFrame);
      const blank=q('#mxBlank');
      blank.querySelector('p').textContent=tab==='overlay'?(file?'再加一段画面':'先选主视频'):'选个效果试试';
      blank.querySelector('span').textContent=tab==='overlay'?(file?'选个构图，点「叠本机视频」。也可以直接点下面的现成动效。':'主视频保留声音，第二条只加画面。也可以从「工程」打开上次的剪辑。'):'播放到想加效果的位置，点左边的缩略图。调色默认覆盖整条视频。';
      const grid=q('#mxGrid');grid.replaceChildren();
      for(const el of all('[data-mx=tab]'))el.setAttribute('aria-pressed',String(el.dataset.group===tab));
      const item=document.createElement('canvas');item.width=252;item.height=142;
      const ctx=item.getContext('2d'),w=film.videoWidth||film.naturalWidth,h=film.videoHeight||film.naturalHeight;
      if(w&&h){
        const m=Math.max(252/w,142/h);
        ctx.drawImage(film,(252-w*m)/2,(142-h*m)/2,w*m,h*m);
      }
      if(tab==='overlay'){
        const l=current()?.id==='overlay'?current():null;
        grid._layer=current();ov.grid(grid,item,l,l?.layout||design,icon,!!opts.pool,!!file);
        q('#mxTip').textContent=!file?'先选主视频，再加第二段。声音始终跟着主视频。':l?'点构图重设大小和位置。拖画面微调。':'选个构图再加一段视频，或点下方现成特效。';
        samples(grid);
        return;
      }
      const entries=tab==='mix'?recipes.map(([label,...ids],i)=>({key:i,label,ids})):
        catalog().filter(m=>m.group===tab).map(m=>({key:m.id,label:m.label,ids:[m.id]}));
      for(const {key,label,ids} of entries){
        const el=document.createElement('button'),pic=item.cloneNode(),txt=document.createElement('span');
        el.type='button';el.dataset.mx='add';el.dataset.id=key;txt.textContent=label;
        pic.setAttribute('aria-hidden','true');
        const pc=pic.getContext('2d');
        if(tab==='photo'){el.innerHTML=icon('image');txt.textContent='选取图片';}
        else{
          const parts=ids.map(id=>({...layer(id,2,0),text:'这一刻',start:0,end:2,strength:80}));
          window.MotionRender.paint(pc,item,1.18,parts);el.append(pic);
          if(!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
            const animate=()=>{
              cancelAnimationFrame(hoverFrame);
              const from=performance.now();
              const frame=now=>{
                if(!live()||!el.isConnected||running||busy||!q('#mxSheet').hidden)return;
                window.MotionRender.paint(pc,item,((now-from)%2000)/1000,parts);
                if(now-from<3800)hoverFrame=requestAnimationFrame(frame);
                else window.MotionRender.paint(pc,item,1.18,parts);
              };
              hoverFrame=requestAnimationFrame(frame);
            };
            el.onpointerenter=e=>{if(e.pointerType==='mouse'&&!running)animate();};
            el.onpointerleave=()=>{cancelAnimationFrame(hoverFrame);window.MotionRender.paint(pc,item,1.18,parts);};
          }
          if(tab==='camera'){
            const i=document.createElement('i');i.innerHTML=icon('video');el.append(i);
          }
        }
        el.append(txt);grid.append(el);
      }
      q('#mxTip').textContent=({mix:'每组含调色、运镜和特效。点一次加三层，都可以单独调。',photo:'可叠加透明 PNG、JPG 或 WebP。单张不超过 8 MB，本次最多加载 6 张。',title:'选好样式后输入自己的文字。空白文字不会出现在视频里。',look:'调色先作用于全片，可以调整起止时间。'})[tab]||'拖动播放头，选好位置再点效果。可以继续叠加。';
    }
    function strip(){
      const box=q('#mxStrip');box.replaceChildren();
      for(let i=0;i<18;i++){
        const el=document.createElement('img');el.alt='';el.src=thumbs[i]||thumbs[0]||img.src;box.append(el);
      }
    }
    // Thumbnail and waveform decoding are optional. Interrupt unfinished work
    // while parked and finish it when the same source becomes visible again.
    function timelinePreview(){
      const ctl=levels=new AbortController(),wave=q('#mxWave');
      Promise.all([
        wave.hidden&&window.MotionGuide.waveform(file,duration,ctl.signal,wave),
        thumbs.length<18&&makeStrip(file,generation,ctl.signal)
      ]).finally(()=>{if(levels===ctl&&!ctl.signal.aborted)levels=null;});
    }
    async function makeStrip(f,version,signal){
      let input;
      try{
        const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
        if(signal.aborted||!live()||version!==generation)return;
        input=new lib.Input({source:new lib.BlobSource(f),formats:lib.ALL_FORMATS});
        const track=await input.getPrimaryVideoTrack();
        if(!track||!await track.canDecode()||signal.aborted)return;
        const sink=new lib.VideoSampleSink(track),p=document.createElement('canvas');
        const times=Array.from({length:18},(_,i)=>(i+.42)/18*duration);
        p.width=108;p.height=60;
        let i=0;
        for await(const sample of sink.samplesAtTimestamps(times)){
          try{
            if(signal.aborted||!live()||version!==generation)return;
            if(sample){
              const f=Math.max(108/sample.displayWidth,60/sample.displayHeight);
              const w=sample.displayWidth*f,h=sample.displayHeight*f;
              sample.draw(p.getContext('2d'),(108-w)/2,(60-h)/2,w,h);
              thumbs[i]=p.toDataURL('image/jpeg',.77);
              const el=q('#mxStrip').children[i];if(el)el.src=thumbs[i];
            }
            i++;
          }finally{sample?.close();}
        }
      }catch{/* Unsupported decoders retain a poster strip. */}
      finally{input?.dispose();}
    }
    function geometry(el,l){
      el.style.left=l.start/duration*100+'%';el.style.width=(l.end-l.start)/duration*100+'%';
      el.title=find(l.id).label+'  '+stamp(l.start)+' – '+stamp(l.end);
    }
    function ticks(){
      const rule=q('#mxRule');
      const count=(rail.clientWidth<540?4:10)*zoom;
      if(rule.dataset.scale===duration+'/'+count)return;
      rule.dataset.scale=duration+'/'+count;rule.replaceChildren();
      for(let i=0;i<count;i++){
        const el=document.createElement('span');el.textContent=stamp(duration*i/count).slice(0,-1);rule.append(el);
      }
    }
    function labelTracks(){
      const available=roll.clientWidth;
      for(const el of list.querySelectorAll('button')){
        const width=parseFloat(el.style.width)*available/100;
        const l=layers[Number(el.dataset.index)];
        el.classList.toggle('mx-mark-only',width<56&&!!(l.path||l.to));
        el.querySelector('span').textContent=laneLabel(l,width);
      }
    }
    function tracks(){
      ticks();list.replaceChildren();
      const rows=packed?window.MotionGuide.lanes(layers):layers.map((_,i)=>i);
      const count=Math.max(-1,...rows)+1;
      for(let n=0;n<count;n++)list.append(document.createElement('div'));
      b('pack').textContent=packed?'展开':'收紧';
      b('pack').setAttribute('aria-pressed',String(packed));
      layers.forEach((l,i)=>{
        const row=list.children[rows[i]],el=document.createElement('button'),txt=document.createElement('span');
        el.type='button';el.dataset.mx='layer';el.dataset.index=i;
        el.style.setProperty('--tint',tones[group(l)]);el.setAttribute('aria-pressed',String(idx===i));
        el.classList.toggle('mx-dim',l.hidden);geometry(el,l);
        const mode=l.path?'跟随目标，':l.to?'有关键帧，':'';
        el.setAttribute('aria-label','第 '+(i+1)+' 层 '+mode+el.title+(l.text?'，'+l.text:''));
        for(const side of ['start','end']){
          const h=document.createElement('i');h.dataset.side=side;el.append(h);
          if(side==='start')el.append(txt);
        }
        row.append(el);
      });
      labelTracks();
      q('#mxN').textContent=layers.length?'共 '+layers.length+' 层'+(count<layers.length?' · '+count+' 行':''):'点缩略图加效果';
      b('minus').disabled=b('fit').disabled=zoom<=1;b('zoom').disabled=zoom>=8;
      b('undo').disabled=!undo.length;b('redo').disabled=!redo.length;
      b('compare').setAttribute('aria-pressed',String(raw));
      b('compare').textContent=raw?'看效果':'看原片';
    }
    function reveal(){
      const row=list.querySelector('[data-index="'+idx+'"]');
      if(!row)return;
      const x=t/duration*roll.clientWidth;
      if(x<rail.scrollLeft||x>rail.scrollLeft+rail.clientWidth)rail.scrollLeft=x-rail.clientWidth*.35;
      const a=row.getBoundingClientRect(),box=rail.getBoundingClientRect();
      if(a.bottom>box.bottom-7)rail.scrollTop+=a.bottom-box.bottom+8;
      else if(a.top<box.top+q('#mxRule').offsetHeight)rail.scrollTop+=a.top-box.top-q('#mxRule').offsetHeight;
    }
    function inspector(){
      const l=current();
      q('#mxLayerName').textContent=l?(idx+1)+' · '+(l.id==='overlay'?ov.layouts[l.layout][0]:find(l.id).label):'效果设置';
      q('#mxBlank').hidden=!!l;
      d.classList.toggle('ov-active',l?.id==='overlay');
      ov.update(q('#ovControls'),l);
      if(tab==='overlay')for(const el of all('[data-layout]'))el.setAttribute('aria-pressed',String(el.dataset.layout===(l?.layout||design)));
      q('#mxControls').hidden=b('hide').hidden=!l;
      if(!l)return;
      const m=find(l.id);
      b('hide').textContent=l.hidden?'显示':'隐藏';
      q('#mxFollow').hidden=!file||!canFollow(l);
      b('detach').hidden=!l.path;b('follow').textContent=l.path?'重新跟踪':'跟随目标';
      q('.mx-key').hidden=!!l.path;
      q('#mxTitleRow').hidden=m.group!=='title';
      b('animate').textContent=l.to?'移除关键帧':'加关键帧';
      b('target').disabled=!l.to;
      b('origin').setAttribute('aria-pressed',String(!editingEnd));
      b('target').setAttribute('aria-pressed',String(editingEnd));
      q('#mxText').value=l.text;q('#mxColor').value=l.color;
      q('#mxFrom').value=l.start;q('#mxTo').value=l.end;
      const target=editingEnd&&l.to?l.to:l;
      for(const [key,value] of [['Force',target.strength],['X',target.x],['Y',target.y]]){
        const el=q('#mx'+key);
        el.value=value;el.nextElementSibling.textContent=value+'%';
        el.closest('label').hidden=key!=='Force'&&(!!l.path||!(m.group==='camera'||canFollow(l)));
      }
      q('#mxForce').previousElementSibling.textContent=['photo','overlay'].includes(l.id)?'大小':'强度';
      q('#mxExplain').textContent=(l.path?'已跟随目标 · '+l.path.length+' 个位置。调整时间会解除跟随。'+(l.id==='mosaic'?'打码请逐帧核对。':''):l.id==='mosaic'?'可点「跟随目标」试跟踪，打码请逐帧核对。':m.desc||'')+(l.to?' 正在调'+(editingEnd?'终点':'起点')+'，两点间自动过渡。':'');
    }
    function show(){
      release();tracks();inspector();monitor();reveal();
      if(tab==='overlay'&&q('#mxGrid')._layer!==current())makeGrid();
    }
    function panel(p){
      d.dataset.panel=p;
      for(const k of ['adjust','bank'])b(k).setAttribute('aria-pressed',String(p===k));
    }
    function select(index){
      idx=index;editingEnd=false;panel('adjust');q('aside').scrollTop=0;
      const l=current();
      if(!l)return;
      if(l.id==='overlay')overlayPane(0);
      if(l.id==='overlay'&&tab!=='overlay'){tab='overlay';makeGrid();}
      pause();go(l.start+.44*(l.end-l.start));show();reveal();
    }
    async function load(f,subtitle){
      if(!live()||!f||busy)return;
      if(!f.size||f.size>240*1048576||!/\.(mp4|mov|m4v|webm)$/i.test(f.name))throw Error('请选择 240 MB 以内的 MP4、MOV、M4V 或 WebM。');
      if(file&&dirty){
        prompt('换一条视频？','现有图层会清空，原视频不变。可以先把素材和图层保存为工程。',()=>loadVideo(f,subtitle),'确定换片');
        return;
      }
      await loadVideo(f,subtitle);
    }
    async function loadVideo(f,subtitle,project){
      pause();const v=document.createElement('video'),url=URL.createObjectURL(f),id=++generation;
      const ctl=busy=new AbortController();
      v.playsInline=true;v.preload='auto';
      prompt('正在读视频','在本机读取画面和时长。',null,'');b('ok').hidden=true;
      try{
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(()=>end(Error('读取超时，请换一个视频。')),18000);
          function end(err){
            clearTimeout(timer);v.onloadeddata=v.onerror=null;
            if(err)reject(err);else resolve();
          }
          ctl.signal.addEventListener('abort',()=>end(ctl.signal.reason),{once:true});
          v.onloadeddata=()=>end();v.onerror=()=>end(Error('浏览器打不开这条视频，请试试 H.264 的 MP4。'));
          v.src=url;
        });
        if(!live()||ctl.signal.aborted||id!==generation)return;
        const n=ms(v.duration);
        if(!Number.isFinite(n)||n<.2||n>300)throw Error('请选择时长在 0.2 秒到 5 分钟的视频。');
        window.MotionExport.size(v.videoWidth,v.videoHeight);
        let next=[];
        if(project){
          if(Math.abs(project.duration-n)>.001)throw Error('主视频时长与工程不符。');
          next=project.layers;wantGuide=false;
        }else if(!file&&dirty&&layers.length){
          next=layers.map(l=>l.path?unpack(pack([l],duration),n)[0]:{...l,...range(n,l.start*n/duration,(l.end-l.start)*n/duration)});
        }
        const switching=!!video;
        if(video)video.onseeked=null;
        dispose(video,src);video=v;src=url;film=v;duration=n;t=0;
        cues=project?.cues||[];if(switching||project)opts={...opts,subtitleText:undefined,subtitleFile:undefined};
        file=f;layers=next;idx=layers.length-1;pictures=layers.filter(l=>l.img).length;
        dirty=!project&&!!layers.length;undo.length=redo.length=0;editingEnd=raw=false;replaceLayer=null;
        if(project){
          const active=layers.findLastIndex(l=>!l.hidden&&l.start<=project.t&&project.t<l.end);
          if(active!==-1)idx=active;
          overlayPane(0);tab=current()?.id==='overlay'?'overlay':'mix';
          for(const l of clips())media.add(l.media);
        }
        video.onseeked=monitor;video.onended=pause;video.muted=!!project?.muted;b('audio').innerHTML=icon(video.muted?'mute':'volume');b('audio').setAttribute('aria-pressed',String(!video.muted));
        analysis=null;levels?.abort();
        q('#mxWave').hidden=true;
        rail.scrollTop=0;initMonitor();show();makeGrid();
        thumbs=[canvas.toDataURL('image/jpeg',.72)];strip();timelinePreview();
        if(project){
          go(project.t);panel('bank');
          say('工程已打开 · '+layers.length+' 个图层，'+cues.length+' 句台词。');
        }else say(next.length?'已按视频时长套用示范区的效果，可以撤下或调整。':'拖动播放头，点效果加到这里。空格播放，左右键微调。');
      }catch(e){if(live())say(ctl.signal.aborted?'已取消读取。':e.message,true);}
      finally{if(src!==url)dispose(v,url);busy=null;if(live())hide();}
      if(live()&&src===url){
        if(subtitle||opts.subtitleFile)await readSub(subtitle||opts.subtitleFile,false);
        else if(opts.subtitleText){
          try{cues=captionRows(opts.subtitleText,duration);say('已有 '+cues.length+' 句字幕，点「按台词」对准其中一句加效果。');}catch(e){report(e);}
        }
        if(wantGuide&&live()&&src===url&&!busy){wantGuide=false;guide();}
      }
    }
    const kit={
      clue:['查线索','inset',40,76,26,'pop'],
      mark:['画个圈','inset',48,50,48,'none'],
      sparks:['金色微光','fill',100,50,50,'fade'],
      sweep:['流光转场','fill',100,50,50,'none']
    };
    function samples(grid){
      const head=document.createElement('div');
      head.className='ov-head';head.textContent='现成动效 · 点一下就放进画面';grid.append(head);
      for(const [key,[name]] of Object.entries(kit)){
        const el=document.createElement('button');el.type='button';el.dataset.mx='ov-kit';el.dataset.kit=key;
        const pic=document.createElement('img');pic.src='/overlays/'+key+'.jpg';pic.alt='';pic.loading='lazy';
        el.append(pic,document.createTextNode(name));grid.append(el);
      }
    }
    async function addVideo(f,sample){
      const swap=replaceLayer;replaceLayer=null;
      if(!live()||busy||!f&&!sample)return;
      if(!file)throw Error('先选主视频，再来叠第二段画面。');
      if(!swap&&layers.length>=24)throw Error('已有 24 层，请先移除一层。');
      const inUse=new Set(clips().filter(l=>l!==swap).map(l=>l.media));
      const ctl=busy=new AbortController(),{signal}=ctl;
      let m;
      prompt('加入画面','正在读取视频，主片原声保持不变。',null,'');b('ok').hidden=true;
      try{
        if(sample){
          m=[...media].find(a=>a.kit===sample);
          if(!m){
            const r=await fetch('/overlays/'+sample+'.mp4',{signal});
            if(!r.ok)throw Error('动效没有加载好，请重试。');
            f=new File([await r.blob()],kit[sample][0]+'.mp4',{type:'video/mp4'});
          }
        }else m=[...media].find(a=>a.file===f);
        if(!m&&!signal.aborted){
          m=await window.MotionMedia.open(f,signal);
          if(sample)m.kit=sample;
        }
        if(!live()||signal.aborted)return;
        inUse.add(m);
        if(inUse.size>4)throw Error('一个工程最多用 4 份叠加视频。可以重复使用或替换已有素材。');
        const bytes=[...inUse].reduce((sum,x)=>sum+x.file.size,file.size);
        if(bytes+layers.reduce((sum,l)=>sum+(l.photoFile?.size||0),0)>480*1048576)throw Error('素材放在一起超过 480 MB，换一条小些的视频。');
        if(swap){
          if(!layers.includes(swap))return;
          commit();swap.media=m;swap.offset=0;media.add(m);
          select(idx);makeGrid();say('已更换这一层的视频。其他图层没动。');return;
        }
        const length=sample?m.duration:Math.min(4,m.duration);
        const start=Math.min(t,duration-.2);
        const part={...layer('overlay',duration,t),...range(duration,start,Math.min(length,duration-start)),
          ...ov.layout(design),media:m};
        if(sample){
          const [,layout,strength,x,y,ease]=kit[sample];
          const green=layout==='inset';
          Object.assign(part,{layout,strength,x,y,ease,key:green?'green':'none',blend:green?'normal':'screen'});
        }
        ov.check([...layers,part]);media.add(m);append([part]);
        say(sample?'已加「'+kit[sample][0]+'」，拖动画面可换位置。':'已加一层视频。可以拖动、按台词穿插或设置进出动效。');
      }catch(e){
        if(live())say(signal.aborted?'已取消，原来的画面还在。':e.message||'读取失败，请换一个视频。',true);
      }finally{
        if(m&&!media.has(m))m.dispose();
        busy=null;if(live())hide();
      }
    }
    function chooseLines(l){
      if(!l||l.id!=='overlay')return;
      if(!cues.length){subAction='insert';q('#mxSub').click();return;}
      let parts;
      prompt('按台词穿插画面','勾选要放画面的句子。按顺序取素材，播完后下一句从素材起点重新取。会替换当前层，其他层和主片原声不动。',()=>{
        if(!parts)return;
        commit();layers.splice(idx,1,...parts);select(idx);
        say('已放入 '+parts.length+' 段画面。可单独微调，也能一次撤销。');
      },'放入时间轴');
      const box=q('#ovSheet');box.hidden=false;
      box.innerHTML='<div class="ov-select"><button type="button">帮我挑重点</button><button type="button">清空</button><strong aria-live="polite"></strong></div><div class="ov-lines"></div><small></small>';
      const list=box.querySelector('.ov-lines'),note=box.querySelector('small');
      const picks=cues.map(r=>{
        const row=document.createElement('label'),p=document.createElement('input'),time=document.createElement('time'),text=document.createElement('span');
        p.type='checkbox';time.textContent=stamp(r.start);text.textContent=r.text;
        row.append(p,time,text);list.append(row);return p;
      });
      function count(){
        const rows=cues.filter((_,i)=>picks[i].checked);
        box.querySelector('strong').textContent='已选 '+rows.length+' 句';
        try{
          parts=ov.inserts(l,rows);
          ov.check([...layers.filter(x=>x!==l),...parts]);
          const ends=parts.some(p=>(p.end-p.start)*p.rate+p.offset>p.media.duration+.001);
          note.textContent=parts.length+' 段 · 共 '+parts.reduce((n,p)=>n+p.end-p.start,0).toFixed(2)+' 秒'+
            (ends?' · 素材较短，末尾会'+(l.loop?'循环':'定格'):'')+(l.path?' · 原轨迹将解除':'');
        }catch(e){note.textContent=e.message;parts=null;}
        b('ok').disabled=!parts;
      }
      function set(indices){picks.forEach((p,i)=>p.checked=indices.includes(i));count();}
      list.onchange=count;
      const [smart,clear]=box.querySelectorAll('button');
      smart.onclick=()=>set(ov.suggest(cues,duration,Math.min(4,25-layers.length)));
      clear.onclick=()=>set([]);
      smart.click();
    }
    function overlayAction(k,el,l){
      pause();
      if(k==='ov-tab'){overlayPane(el.dataset.pane);q('aside').scrollTop=0;return;}
      if(k==='ov-layout'){
        design=el.dataset.layout;
        if(l?.id==='overlay'){
          commit();Object.assign(l,ov.layout(design));delete l.to;delete l.path;
          select(idx);say('已重设构图和位置。可撤销。');
        }else{makeGrid();say('已选「'+ov.layouts[design][0]+'」。再点「叠本机视频」或「站内视频」。');}
        return;
      }
      if(!file){
        if(k==='ov-shelf')return library();
        if(k==='ov-kit')return say('先点「先选主视频」，再用这个动效。',true);
        q('#mxPick').click();say('先选主视频，再加第二段。');return;
      }
      replaceLayer=k==='ov-swap'?l:null;
      if(k==='ov-add'||k==='ov-swap')return q('#mxExtra').click();
      if(k==='ov-shelf')return library(false,true);
      if(k==='ov-kit'&&Object.hasOwn(kit,el.dataset.kit))return addVideo(null,el.dataset.kit);
      if(l?.id!=='overlay')return;
      if(k==='ov-lines')return chooseLines(l);
      if(k==='ov-front'){
        if(idx===layers.length-1)return say('这层已经在最前面。');
        commit();layers.splice(idx,1);layers.push(l);idx=layers.length-1;show();say('已放到其他贴图和视频前面。');
      }
      if(k==='ov-use'){
        const copy={...l,...range(duration,t,l.end-l.start),hidden:false,to:l.to&&{...l.to}};
        delete copy.path;ov.check([...layers,copy]);append([copy]);
      }
    }
    for(const el of all('[data-ov]')){
      const key=el.dataset.ov,slider=el.type==='range';
      el[slider?'oninput':'onchange']=()=>{
        const l=current();
        if(l?.id!=='overlay'||busy||!live())return;
        let v=el.value;
        if(key==='loop')v=v==='yes';
        if(slider||key==='rate'||key==='offset')v=el.valueAsNumber??+v;
        if(key==='offset'&&(!Number.isFinite(v)||v<0||v>=l.media.duration)){
          inspector();return say('素材起点要在 0 和 '+l.media.duration.toFixed(2)+' 秒之间。',true);
        }
        if(l[key]===v)return;
        if(!slider||focusPoint!==el){commit();focusPoint=slider?el:null;}
        l[key]=v;
        if(t<l.start||t>=l.end||key==='offset'){pause();go(l.start+Math.min(.3,(l.end-l.start)*.4));}
        ov.update(q('#ovControls'),l);monitor();
        if(key==='key'&&tab==='overlay')makeGrid();
        if(key==='key')say(v==='none'?'已保留背景。':'调「去色」控制抠掉多少，边缘也要检查。');
      };
      if(slider)el.onchange=el.onblur=()=>{focusPoint=null;};
    }
    function projectMenu(){
      const count=clips().length,has=!!file;
      prompt('动效工程',has?'把主视频、叠加素材、贴图、字幕和全部图层一起存到本机，下次打开能接着剪。工程里有原始文件，请妥善保管。':'打开 .xdmotion 文件，恢复素材、字幕和时间轴。保存新工程前请先选主视频。',saveProject,'保存工程');
      const box=q('#ovSheet');box.hidden=false;
      box.innerHTML='<div class="ov-summary"></div>'+btn('ov-open',icon('folder')+'打开本机工程');
      box.firstChild.textContent=has?layers.length+' 个图层　·　'+count+' 段叠加　·　'+cues.length+' 句台词':'也可以把工程文件拖到剪辑台上';
      b('ok').hidden=!has;
    }
    async function transfer(input,cutView){
      if(busy||!live())return;
      const opening=!!input,ctl=busy=new AbortController(),signal=ctl.signal,loaded=new Map();
      prompt(opening?'打开工程':'保存工程','正在本机核对文件…',null,'');b('ok').hidden=true;
      const bar=q('#mxBar');bar.hidden=false;bar.value=0;
      const progress=n=>{if(live()&&!signal.aborted)bar.value=n;};
      const archive=window.MotionProject;
      try{
        if(!opening){
          const data=await archive.seal({file,layers,cues,duration,t,muted:video.muted},signal,progress);
          if(live()&&!signal.aborted){
            download(data,archive.safeName(file.name)+'.xdmotion');
            say('已请求下载工程。请确认文件已保存，再关闭编辑器。');
          }
          return;
        }
        const project=await archive.read(input,signal,progress);
        ov.check(project.layers);
        q('#mxMsg').textContent='正在打开视频和图片…';
        const photos=new Map();
        for(const l of project.layers){
          signal.throwIfAborted();
          if(l.id==='photo'){
            if(!photos.has(l.photoFile))photos.set(l.photoFile,await bitmapOf(l.photoFile));
            l.img=photos.get(l.photoFile);
          }else if(l.id==='overlay'){
            const f=l.media.file;
            if(!loaded.has(f))loaded.set(f,await window.MotionMedia.open(f,signal));
            l.media=loaded.get(f);
            if(l.offset>=l.media.duration)throw Error('素材起点超过视频时长。');
          }
        }
        if(!live()||signal.aborted)return;
        await loadVideo(project.file,null,project);
        if(cutView&&live()&&file===project.file){
          if(Number.isInteger(cutView.idx)&&layers[cutView.idx])idx=cutView.idx;
          if(typeof cutView.tab==='string'&&Object.hasOwn(groups,cutView.tab))tab=cutView.tab;
          panel(cutView.panel==='adjust'?'adjust':'bank');
          makeGrid();show();
        }
      }catch(e){
        if(live())say(signal.aborted?'已取消，原有编辑保留。':e.message||'工程打不开，请检查文件。',true);
      }finally{
        for(const m of loaded.values())if(!media.has(m))m.dispose();
        if(busy===ctl){busy=null;if(live())hide();}
      }
    }
    function saveProject(){return transfer();}
    async function openProject(f){
      if(!f||busy||!live())return;
      if(dirty||file)return prompt('打开另一个工程？','当前编辑和撤销记录会被替换，请确认已保存。',()=>transfer(f),'打开工程');
      return transfer(f);
    }
    function guide(follow=false){
      pause();
      if(!file&&dirty){wantGuide=true;q('#mxPick').click();return;}
      if(!file){wantGuide=true;initMonitor();b('start').focus();return;}
      const l=current();
      if(follow){
        if(!l||!canFollow(l))return;
        if(l.end-l.start>12.0001)return say('一次最多跟踪 12 秒，先缩短这一层。',true);
        if(group(l)==='title'&&!l.text.trim()){q('#mxText').focus();return say('先填上要跟随的文字。',true);}
      }
      stopGuide=window.MotionGuide.attach({owner:d,live,src,duration,file,video,icon,tones,existing:layers,
        focus:follow?l:null,paint,layer,cues,analysis,cache:result=>analysis=result,read:captionRows,
        apply:(next,index,subs)=>{
          commit();layers=next;cues=subs;select(index);
          say(follow?'已应用轨迹。点「试播这段」，检查有没有跟偏。':'已排好 '+layers.length+' 层效果，可以逐条改或撤销。');
        }
      });
    }
    function append(parts){
      const demo=!file&&!dirty;
      if(!file&&wantGuide){wantGuide=false;initMonitor();}
      if(parts.length+layers.length>24)throw Error('最多 24 层，请先移除不再使用的效果。');
      commit();if(demo)layers=[];layers.push(...parts);
      const i=layers.length-parts.length;
      select(i+(parts.length>1?1:0));
      if(group(current())==='title'){
        q('#mxText').focus();say('填写要出现的文字，最多 24 个字。');
      }else say('拖动彩条换位置，拖两端调时长。点「试播这段」看效果。');
    }
    function add(key){
      if(key==='photo')return q('#mxPhoto').click();
      const entries=tab==='mix'?recipes[Number(key)].slice(1):[key];
      const parts=entries.map(id=>layer(id,duration,t));
      if(parts.length===3){
        parts[0].strength=54;parts[1].strength=48;parts[2].strength=38;
      }
      append(parts);
    }
    async function bitmapOf(f){
      if(!f.size||f.size>8*1048576||!/^image\/(png|webp|jpeg)$/i.test(f.type))throw Error('请选择 8 MB 以内的 PNG、WebP 或 JPG。');
      const url=URL.createObjectURL(f),p=new Image();
      try{
        p.src=url;await p.decode();
        if(p.naturalWidth*p.naturalHeight>20000000)throw Error('图片过大，请使用 2000 万像素以内的图片。');
        const bitmap=document.createElement('canvas'),s=Math.min(1,1600/Math.max(p.naturalWidth,p.naturalHeight));
        bitmap.width=Math.max(1,Math.round(p.naturalWidth*s));bitmap.height=Math.max(1,Math.round(p.naturalHeight*s));
        bitmap.getContext('2d').drawImage(p,0,0,bitmap.width,bitmap.height);
        return bitmap;
      }finally{URL.revokeObjectURL(url);}
    }
    async function readAsset(promise){
      reading++;
      try{return await promise;}finally{reading--;}
    }
    async function photo(f){
      if(!f)return;
      if(pictures>=6)throw Error('本次已载入 6 张图片，另存成片再继续。');
      const id=generation,img=await readAsset(bitmapOf(f));
      if(!live()||id!==generation||busy||pictures>=6||answer)return;
      const total=[...new Set([file,...layers.map(l=>l.photoFile||l.media?.file)])].reduce((n,m)=>n+(m?.size||0),0);
      if(total+f.size>480*1048576)throw Error('素材合计已超过 480 MB，请换张小些的图片。');
      append([{...layer('photo',duration,t),img,photoFile:f}]);pictures++;
    }
    function download(blob,name){
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);link.download=name;link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),60000);
    }
    async function importPlan(f){
      if(!f)return;
      if(!f.size||f.size>131072)throw Error('请选择已保存的 JSON 动效方案，最多 128 KB。');
      const id=generation,data=await readAsset(f.text());
      if(!live()||busy||id!==generation||answer)return;
      const next=unpack(data,duration);
      const apply=()=>{
        if(!file&&wantGuide){wantGuide=false;initMonitor();}
        commit();layers=next;select(0);
        say('已按时长套用 '+next.length+' 个效果，可撤销。');
      };
      if(layers.length)prompt('套用 '+next.length+' 个效果？','会按当前片长调整时间，替换现有图层。可以撤销。',apply,'套用');
      else apply();
    }
    let cues=[];
    function cueDialog(){
      if(!cues.length){q('#mxSub').click();return;}
      const menu=q('#mxLines'),mode=q('#mxMethod');
      menu.replaceChildren();
      let index=cues.findIndex(r=>t<r.end);
      if(index<0)index=cues.length-1;
      for(const [i,r] of cues.entries()){
        const option=document.createElement('option');
        option.value=i;option.textContent=stamp(r.start)+'  '+r.text.replace(/\s+/g,' ');menu.append(option);
      }
      mode.options[0].disabled=!current();
      mode.value=current()?'align':'push';
      menu.selectedIndex=index;
      const describe=()=>{
        const r=cues[menu.selectedIndex];
        q('#mxMsg').textContent=stamp(r.start)+' – '+stamp(r.end)+'　'+r.text;
        b('ok').disabled=mode.value==='pop'&&Array.from(r.text).length>24;
        q('#mxWarning').textContent=b('ok').disabled?'动效字最多 24 个字，换一句或换个效果。':
          r.end-r.start<.2?'这句太短，效果会延长到 0.2 秒。':'只处理选中这句，不会给整条视频加字。';
      };
      const apply=()=>{
        const r=cues[menu.selectedIndex];
        const size=range(duration,r.start,r.end-r.start);
        if(mode.value==='align'){bounds(size.start,size.end);panel('adjust');return;}
        const l={...layer(mode.value,duration,r.start),...size};
        if(l.id==='pop')l.text=clean(r.text);
        append([l]);say('已跟着这句台词加上「'+find(l.id).label+'」。点「试播这段」听听。');
      };
      prompt('按台词加效果','',apply,'应用到这句');
      q('#mxCueBox').hidden=false;menu.onchange=mode.onchange=describe;describe();menu.focus();
    }
    async function readSub(f,open=true){
      if(!file)return say('请先选视频，也可以和字幕一起拖进来。',true);
      if(!f)return;
      const id=generation;
      try{
        if(f.size>1048576||!f.size)throw Error('请选择 1 MB 以内的 SRT 或 VTT 字幕。');
        const text=await readAsset(f.text());
        if(!live()||id!==generation||busy)return;
        const rows=captionRows(text,duration);
        if(open)commit();
        cues=rows;
        if(open==='insert')chooseLines(current());
        else if(open)cueDialog();
        else say('已对齐 '+cues.length+' 句字幕，点「按台词」选择要加强的那句。');
      }catch(e){if(live()&&id===generation)report(e);}
    }
    function info(){
      const {width,height}=window.MotionExport.size(video.videoWidth,video.videoHeight,+q('#mxQuality').value);
      q('#mxMsg').textContent=width+' × '+height+' · MP4 · 最多导出 120 秒。本机处理，请保持页面打开。';
    }
    function output(){
      pause();
      if(!file){q('#mxPick').click();say('先选视频，示范画面不会导出。');return;}
      if(layers.some(l=>!l.hidden&&group(l)==='title'&&!l.text.trim())){
        select(layers.findIndex(l=>!l.hidden&&group(l)==='title'&&!l.text.trim()));
        q('#mxText').focus();say('请填写画面文字，或移除空白文字层。',true);return;
      }
      q('#mxSound').checked=!video.muted;
      prompt('导出视频','',encode,'开始导出',true);
      info();
    }
    async function encode(){
      const start=q('#mxIn').valueAsNumber,end=q('#mxOut').valueAsNumber;
      try{window.MotionExport.trim(duration,start,end);}
      catch(e){q('#mxMsg').textContent=e.message;return;}
      const layersOut=layers.map(l=>({...l})),mute=!q('#mxSound').checked,quality=+q('#mxQuality').value;
      const ctl=busy=new AbortController();
      const bar=q('#mxBar');bar.value=0;bar.hidden=false;
      b('ok').hidden=q('#mxSettings').hidden=true;b('back').textContent='取消导出';
      const progress=n=>{if(live()&&!ctl.signal.aborted){bar.value=n;q('#mxMsg').textContent='正在合成画面 · '+Math.round(n)+'%';}};
      progress(0);
      try{
        const blob=await window.MotionExport.encode(file,{duration:video.duration,start,end,quality,mute,signal:ctl.signal,progress,
          overlays:layersOut,paint:(ctx,frame,time,frames)=>paint(ctx,frame,time,layersOut,frames)});
        if(!live()||ctl.signal.aborted)return;
        const name=file.name.replace(/\.[^.]*$/,'').slice(0,68)+'-动效版.mp4';
        download(blob,name);
        const subs=captionSlice(cues,start,end);
        const saved=window.CutSuite?.keep?.(blob,name,'motion-studio',subs);
        lastMovie=blob.size<=40*1048576&&opts.saveVersion?{file:new File([blob],name,{type:'video/mp4'}),name:'动效版',series:file.name.replace(/\.[^.]*$/,'')}:null;
        b('cloud').hidden=!lastMovie;b('shelf').hidden=!!lastMovie||!opts.pool;
        say('已请求下载 '+(blob.size/1048576).toFixed(1)+' MB。'+(saved?'已放入剪辑台的本页暂存。':'请在下载目录查看。'));
      }catch(e){if(live())say(ctl.signal.aborted?'导出已取消，编辑内容仍在。':e.message||'导出失败，请换桌面版 Chrome 或 Edge。',true);}
      finally{busy=null;if(live())hide();}
    }
    function bounds(from,to){
      const l=current();if(!l)return;
      if(!Number.isFinite(from+to)||from<0||ms(to-from)<.2||to>duration+.00001){
        inspector();say('请在原片内保留至少 0.2 秒。',true);return;
      }
      if(l.id==='overlay'){
        try{ov.check(layers.map(x=>x===l?{...x,start:ms(from),end:ms(to)}:x));}
        catch(e){inspector();return report(e);}
      }
      commit();delete l.path;l.start=ms(from);l.end=ms(to);pause();go(from+.42*(to-from));show();reveal();say('已更新起止时间。');
    }
    function library(save=false,extra=false){
      if(!live()||!opts.pool||busy||chooser?.open)return;
      pause();
      const pool=opts.pool().filter(item=>window.CutSuite.allowed(item.url));
      const take=async item=>{
        if(!live()||busy||!pool.includes(item))return;
        const ctl=busy=new AbortController();
        prompt('读取站内视频','从当前空间加载，原视频不会改动。',null,'');b('ok').hidden=true;
        let data;
        try{data=await window.CutSuite.readVideo(item,opts,ctl.signal);}
        catch(e){if(live())say(ctl.signal.aborted?'已取消。':e.message,true);}
        finally{busy=null;if(live())hide();}
        if(data&&live()&&!ctl.signal.aborted)(extra?addVideo:load)(data.file).catch(report);
      };
      chooser=window.CutLibrary.open({ctx:opts,pool,live,take,row:save?lastMovie:undefined,
        saved:()=>{
          if(!live())return;
          say('已存到当前空间，在「站内视频 → 剪辑版」可以找回。');
          lastMovie=null;b('cloud').hidden=true;b('shelf').hidden=false;
        }});
    }
    function handle(el){
      const k=el.dataset.mx;
      if(!live())return close();
      if(k==='back'||k==='close')return back(k==='back');
      if(busy)return;
      if(k==='ov-open'){hide();return q('#mxArchive').click();}
      if(k==='replace-sub'){hide();q('#mxSub').click();return;}
      if(k==='ok'){
        if(answer===encode)return encode();
        const run=answer;hide();return run?.();
      }
      if(!q('#mxSheet').hidden)return;
      const l=current();
      if(k==='pick'||k==='start'){pause();wantGuide=!q('#mxEntry').hidden;return q('#mxPick').click();}
      if(k==='library'||k==='shelf')return library();
      if(k==='cloud'&&lastMovie)return library(true);
      if(k==='direct')return guide();
      if(k==='project')return projectMenu();
      if(k.startsWith('ov-'))return overlayAction(k,el,l);
      if(k==='pack'){packed=!packed;tracks();reveal();return;}
      if(k==='cue'){pause();return cueDialog();}
      if(k==='output')return output();
      if(k==='tab'){tab=el.dataset.group;makeGrid();q('.mx-bank').scrollTop=0;return;}
      if(k==='add')return add(el.dataset.id);
      if(k==='bank'||k==='adjust')return panel(k);
      if(k==='layer')return select(Number(el.dataset.index));
      if(k==='play')return running?pause():play();
      if(k==='audio'&&video){dirty=true;video.muted=!video.muted;b('audio').innerHTML=icon(video.muted?'mute':'volume');b('audio').setAttribute('aria-pressed',String(!video.muted));return;}
      if(k==='compare'){raw=!raw;if(raw)for(const m of media)window.MotionMedia.pause(m);tracks();monitor();return;}
      if(k==='undo')return restore(undo,redo);
      if(k==='redo')return restore(redo,undo);
      if(k==='zoom'||k==='minus'||k==='fit'){
        zoom=clamp(k==='zoom'?zoom*2:k==='minus'?zoom/2:1,1,8);
        roll.style.width=zoom*100+'%';tracks();rail.scrollLeft=t/duration*roll.clientWidth-rail.clientWidth*.45;return;
      }
      if(k==='save'){
        const blob=new Blob([pack(layers,duration)],{type:'application/json'});
        download(blob,'动效方案.json');say('方案只含参数和输入的文字，不含视频。');return;
      }
      if(k==='import')return q('#mxRecipe').click();
      if(!l)return;
      if(k==='follow')return guide(true);
      if(k==='detach'){commit();delete l.path;show();say('已解除跟随，保留第一个位置。');return;}
      if(k==='playOne'){raw=false;tracks();return play(true);}
      if(k==='here')return bounds(t,l.end);
      if(k==='through')return bounds(l.start,t);
      if(k==='delete'){commit();layers.splice(idx,1);idx=Math.min(idx,layers.length-1);editingEnd=false;if(!layers.length)panel('bank');}
      if(k==='hide'){commit();l.hidden=!l.hidden;}
      if(k==='animate'){
        commit();editingEnd=!l.to;
        if(l.to)delete l.to;else l.to={x:l.x,y:l.y,strength:l.strength};
        say(editingEnd?'调终点数值，起点到终点会平滑变化。':'已移除终点，保留起点参数。');
      }
      if(k==='target'||k==='origin')editingEnd=k==='target'&&!!l.to;
      if(['target','origin','animate'].includes(k)){pause();go(l.start+(editingEnd ? .91 : .1)*(l.end-l.start));}
      show();
    }
    function report(e){
      if(live())say(/[\u4e00-\u9fff]/u.test(e.message||'')?e.message:'处理失败，请检查文件后重试。',true);
    }
    let suppress=false;
    function drag(el,start,move,end){
      const id=start.pointerId;
      el.setPointerCapture(id);
      dragging++;
      const progress=e=>{if(e.pointerId===id&&live())move(e);};
      const finish=e=>{
        if(e.pointerId!==id)return;
        el.removeEventListener('pointermove',progress);el.removeEventListener('lostpointercapture',finish);
        dragging--;
        if(live())end();
      };
      el.addEventListener('pointermove',progress);el.addEventListener('lostpointercapture',finish);
    }
    list.addEventListener('pointerdown',e=>{
      const el=e.target.closest('[data-mx=layer]');
      if(!el||e.button!==0||!e.isPrimary)return;
      const i=Number(el.dataset.index),side=e.target.dataset.side,init=layers[i];
      const prev=snap();pause();
      let dragged=false,rejected;
      drag(el,e,p=>{
        const dx=p.clientX-e.clientX;
        if(!dragged&&Math.abs(dx)<3)return;
        if(!dragged){dragged=true;idx=i;editingEnd=false;}
        const delta=dx*duration/roll.clientWidth;
        const next=layers[i]={...init};delete next.path;
        if(side==='start')next.start=ms(clamp(init.start+delta,0,init.end-.2));
        else if(side==='end')next.end=ms(clamp(init.end+delta,init.start+.2,duration));
        else Object.assign(next,range(duration,init.start+delta,init.end-init.start));
        if(next.id==='overlay'){
          try{ov.check(layers);}
          catch(e){rejected=e;layers[i]=init;geometry(el,init);inspector();monitor();report(e);return;}
        }
        rejected=null;geometry(el,next);go(next.start+(next.end-next.start)*.42);inspector();
      },()=>{
        if(!dragged)return;
        suppress=true;setTimeout(()=>suppress=false,0);
        if(rejected){idx=prev.idx;show();return report(rejected);}
        commit(prev);show();panel('adjust');say('已移动图层。');
      });
    });
    for(const el of [q('#mxRule'),q('#mxStrip'),q('#mxWave')])el.onpointerdown=e=>{
      if(!e.isPrimary)return;
      pause();const box=el.getBoundingClientRect();
      const scrub=p=>go((p.clientX-box.left)/box.width*duration);
      scrub(e);drag(el,e,scrub,()=>{});
    };
    canvas.onpointerdown=e=>{
      const l=current();
      if(!q('#mxEntry').hidden||!l||l.path||!e.isPrimary||q('#mxX').closest('label').hidden)return;
      const box=canvas.getBoundingClientRect();pause();commit();
      const set=p=>{
        const target=l.to&&editingEnd?l.to:l;
        target.x=Math.round(clamp((p.clientX-box.left)*100/box.width,0,100));
        target.y=Math.round(clamp((p.clientY-box.top)*100/box.height,0,100));inspector();monitor();
      };
      set(e);drag(canvas,e,set,tracks);
    };
    for(const [id,key] of [['Force','strength'],['X','x'],['Y','y'],['Color','color'],['Text','text']]){
      const el=q('#mx'+id);
      el.oninput=e=>{
        if(e.isComposing||!current())return;
        if(focusPoint!==el){commit();focusPoint=el;}
        const l=current();
        if(key==='text'){
          l.text=clean(el.value);if(l.text!==el.value)el.value=l.text;
        }else if(key==='color')l.color=el.value;
        else{
          const target=l.to&&editingEnd?l.to:l;target[key]=Number(el.value);
          el.nextElementSibling.textContent=el.value+'%';
        }
        if(t<l.start||t>=l.end){pause();go(l.start+.5*(l.end-l.start));}
        tracks();monitor();
      };
      el.onchange=el.onblur=()=>{focusPoint=null;};
      if(key==='text')el.addEventListener('compositionend',()=>el.oninput({}));
    }
    for(const el of [q('#mxFrom'),q('#mxTo')])el.onchange=()=>bounds(q('#mxFrom').valueAsNumber,q('#mxTo').valueAsNumber);
    seek.oninput=()=>{pause();go(+seek.value);};
    for(const [key,read] of [['Pick',load],['Extra',addVideo],['Archive',openProject],['Sub',f=>{const op=subAction;subAction=null;return readSub(f,op||true);}],['Recipe',importPlan],['Photo',photo]]){
      q('#mx'+key).onchange=e=>{const f=e.target.files[0];e.target.value='';read(f).catch(report);};
    }
    q('#mxQuality').onchange=info;
    const observer=new MutationObserver(()=>{if(!valid())close();});
    d.addEventListener('click',e=>{
      e.stopPropagation();const el=e.target.closest('[data-mx]');
      if(!el||suppress)return;
      try{Promise.resolve(handle(el)).catch(report);}catch(err){report(err);}
    });
    d.addEventListener('cancel',e=>{e.preventDefault();back();});
    d.addEventListener('close',()=>{if(!d.open&&!dock?.parked())close();});
    d.onkeydown=e=>{
      e.stopPropagation();
      if(!q('#mxEntry').hidden||!q('#mxSheet').hidden||e.target.closest('input,select,textarea')||busy)return;
      if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
        e.preventDefault();e.shiftKey?restore(redo,undo):restore(undo,redo);
      }else if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();running?pause():play();}
      else if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();pause();go(t+(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:.04));}
    };
    d.ondragover=e=>{e.preventDefault();e.stopPropagation();};
    d.ondrop=e=>{
      e.preventDefault();e.stopPropagation();
      if(!live()||busy||!q('#mxSheet').hidden)return;
      const files=Array.from(e.dataTransfer.files);
      if(files.length===2){
        const movie=files.find(f=>/\.(mp4|mov|webm|m4v)$/i.test(f.name)),sub=files.find(f=>/\.(srt|vtt)$/i.test(f.name));
        if(movie&&sub)return load(movie,sub).catch(report);
      }
      if(files.length!==1)return say('可以一起拖入视频和字幕，也能单独拖入贴图或方案。',true);
      const f=files[0];
      if(/\.xdmotion$/i.test(f.name))return openProject(f).catch(report);
      if(tab==='overlay'&&file&&/\.(mp4|m4v|mov|webm)$/i.test(f.name)){replaceLayer=null;return addVideo(f).catch(report);}
      (/\.(srt|vtt)$/i.test(f.name)?readSub:/\.json$/i.test(f.name)?importPlan:/^image\//.test(f.type)?photo:load)(f).catch(report);
    };
    q('#mxSub').oncancel=()=>{subAction=null;};
    q('#mxPick').oncancel=()=>{wantGuide=!q('#mxEntry').hidden;};
    const resize=new ResizeObserver(()=>{
      if(!live())return;
      ticks();labelTracks();
      if(parkedWidth!==rail.clientWidth)reveal();
      parkedWidth=undefined;
    });
    document.body.append(d);d.showModal();resize.observe(rail);
    const dock=window.CutDock?.attach({
      d,valid,before:b('close'),title:'动效剪辑',dirty:()=>dirty,dispose:close,
      canPark:()=>live()&&!busy&&!reading&&!dragging&&!chooser?.open&&q('#mxSheet').hidden&&
        q('#mxEntry').hidden&&!document.getElementById('motionGuide')&&!!(file||img.naturalWidth),
      snapshot:async signal=>{
        if(!file)throw Error('示范画面没有原片。请先选一条视频，再保存草稿。');
        const blob=await window.MotionProject.seal({file,layers,cues,duration,t,muted:video.muted},signal);
        const name=window.MotionProject.safeName(file.name)+'.xdmotion';
        return {data:{format:1,idx,tab,panel:d.dataset.panel},files:[new File([blob],name)]};
      },
      sourceBytes:()=>[...new Set([file,...layers.map(l=>l.photoFile||l.media?.file)])].reduce((n,f)=>n+(f?.size||0),0),
      info:()=>({file,name:file?.name||'示范画面',time:t,duration,detail:'共 '+layers.length+' 层动效',canvas}),
      pause:()=>{
        parkedWidth=rail.clientWidth;
        pause();cancelAnimationFrame(hoverFrame);levels?.abort();
      },
      refresh:()=>{
        if(!live())return;
        if(file&&levels?.signal.aborted)timelinePreview();
        ticks();labelTracks();monitor();
      }
    });
    for(const el of [document.documentElement,document.body])observer.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    panel('bank');initMonitor();
    img.onload=()=>{
      if(!live()||file)return;
      const colors=recipes[0].slice(1);
      if(!layers.length&&!dirty&&!opts.file&&!wantGuide&&tab==='mix'){
        layers=colors.map(id=>layer(id,duration,0));idx=1;t=1.35;
      }
      makeGrid();strip();show();
    };
    img.src='/creative/noodles.jpg';strip();show();
    say(tab==='overlay'?'第一条视频做主片。放好以后，再选第二条。':wantGuide?'本机分析，确定采用后才会改动时间轴。':'用示范画面试效果。点一个效果试试，选视频后会套用你的调整。');
    if(opts.cutDraft){
      const {data,files}=opts.cutDraft;
      if(data?.format!==1||files?.length!==1||!(files[0] instanceof File))say('这份动效草稿不完整。',true);
      else transfer(files[0],data).catch(report);
    }else if(opts.motionFile)openProject(opts.motionFile).catch(report);
    else if(opts.file)load(opts.file).then(()=>{if(opts.extraFile&&live()&&file===opts.file)return addVideo(opts.extraFile);}).catch(report);
    b(wantGuide?'start':'pick').focus({preventScroll:true});
  }
  return {open,laneLabel,captionRows,captionSlice,range,pose,layer,pack,unpack,paint};
})();
