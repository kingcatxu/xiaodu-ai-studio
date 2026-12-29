'use strict';
window.ClipJoin=(()=>{
  const MB=1048576,fps=25,sampleRate=48000;
  const sizes={'9:16':[720,1280],'16:9':[1280,720],'1:1':[960,960],'3:4':[816,1088]};
  const rect=(w,h,x,y,fill,focus=.5)=>{
    const scale=fill?Math.max(w/x,h/y):Math.min(w/x,h/y);
    const offset=fill?Math.min(1,Math.max(0,focus)):.5;
    return [(w-x*scale)*offset,(h-y*scale)*offset,x*scale,y*scale];
  };
  const sec=t=>Math.round(t*1000)/1000;
  const clock=t=>{
    const n=Math.max(0,Math.round(t*10));
    return Math.floor(n/600)+':'+(n%600/10).toFixed(1).padStart(4,'0');
  };
  const fileBytes=files=>[...new Set(files)].reduce((n,file)=>n+file.size,0);
  function checkFiles(items){
    if(!items.length||items.length>8)throw Error('最多拼 8 段，请减少文件数。');
    if(items.some(f=>!Number.isFinite(f?.size)||f.size<=0||f.size>240*MB))throw Error('文件要有内容，每段不超过 240 MB。');
    if(fileBytes(items)>360*MB)throw Error('原片合计不超过 360 MB，请先删减几段。');
  }
  function rangesFor(file,ranges){
    if(!Array.isArray(ranges)||ranges.length<1||ranges.length>8)throw Error('请选择 1 至 8 段，再送到拼视频。');
    checkFiles([file]);
    return ranges.map((r,i)=>{
      if(!Number.isFinite(r?.start)||!Number.isFinite(r?.end)||r.start<0||sec(r.end)-sec(r.start)<.19999)
        throw Error('第 '+(i+1)+' 段至少保留 0.2 秒。');
      const name=typeof r.name==='string'&&r.name.trim()?r.name.trim().slice(0,140):'片段 '+(i+1);
      return {file,name,start:sec(r.start),end:sec(r.end)};
    });
  }
  function divide(clip,point){
    const {start,end,duration}=clip,at=sec(point);
    if(!Number.isFinite(start+end+at)||start<0||end>duration||at-start<.19999||end-at<.19999)
      throw Error('拖动播放进度到要拆的位置，两边各留至少 0.2 秒。');
    return [{start,end:at},{start:at,end}];
  }
  // Every boundary is absolute. Rounding frames within a clip must not shift later audio.
  function schedule(items){
    if(items.length<1||items.length>8)throw Error('请选择 1 至 8 段视频。');
    let seconds=0;
    const clips=items.map(({start,end,duration,sound,fill,file,focus},i)=>{
      if(!Number.isFinite(start+end+duration)||start<0||end>duration||duration>300||end-start<.19999)
        throw Error('第 '+(i+1)+' 段请在原片范围内选至少 0.2 秒。');
      const offset=seconds;
      seconds=sec(seconds+end-start);
      return {file,start,end,offset,sound,fill,focus,length:sec(seconds-offset),frames:Math.ceil((seconds-offset)*fps-1e-6)};
    });
    for(let i=1;i<clips.length;i++)clips[i].transition=effective(clips[i-1],clips[i],items[i].transition);
    if(seconds>120)throw Error('总长 '+seconds+' 秒，拼好后最多 120 秒，请缩短选段。');
    return {clips,seconds};
  }
  const loadLib=()=>window.Mediabunny||import('/vendor/mediabunny.min.mjs');
  const openFile=(lib,blob)=>new lib.Input({source:new lib.BlobSource(blob),formats:lib.ALL_FORMATS});
  async function writeSound(lib,clip,mix,signal){
    const input=openFile(lib,clip.file);
    const stop=()=>input.dispose();
    signal.addEventListener('abort',stop,{once:true});
    try{
      const track=await input.getPrimaryAudioTrack();
      if(!track||!await track.canDecode())throw Error('不能解码，请取消这段的原声后再试。');
      const rate=await track.getSampleRate(),nc=await track.getNumberOfChannels();
      if(rate>96000||nc>2)throw Error('只支持双声道或单声道、96 kHz 以内的原声。');
      const len=Math.round(clip.length*sampleRate);
      let data=new AudioBuffer({numberOfChannels:nc,length:Math.round(rate*clip.length),sampleRate:rate});
      let got=false;
      for await(const {timestamp,buffer} of new lib.AudioBufferSink(track).buffers(Math.max(0,clip.start-.25),clip.end)){
        signal.throwIfAborted();
        if(buffer.sampleRate!==rate||buffer.numberOfChannels!==nc)throw Error('中途音轨参数有变化，请取消这段的原声。');
        const pos=Math.round((timestamp-clip.start)*rate),dest=Math.max(pos,0),src=Math.max(-pos,0);
        const n=Math.min(buffer.length-src,data.length-dest);
        if(n<=0)continue;
        for(let i=0;i<nc;i++)data.copyToChannel(buffer.getChannelData(i).subarray(src,src+n),i,dest);
        got=true;
      }
      if(!got)throw Error('这段时间内没有可用的原声，请调整范围或取消这段的原声。');
      if(rate!==sampleRate){
        const ctx=new OfflineAudioContext(nc,len,sampleRate);
        const node=ctx.createBufferSource();
        node.buffer=data;node.connect(ctx.destination);node.start();
        data=await ctx.startRendering();
      }
      signal.throwIfAborted();
      for(let c=0;c<2;c++)mix.copyToChannel(data.getChannelData(c%nc),c,Math.round(clip.offset*sampleRate));
    }finally{
      signal.removeEventListener('abort',stop);input.dispose();
    }
  }
  function paint(ctx,frame,fill,focus){
    const {width,height}=ctx.canvas;
    const box=rect(width,height,frame.videoWidth||frame.displayWidth,frame.videoHeight||frame.displayHeight,fill,focus);
    ctx.fillStyle='#090c15';ctx.fillRect(0,0,width,height);
    if(frame.draw)frame.draw(ctx,...box);else ctx.drawImage(frame,...box);
  }
  // A transition straddles the cut. The far side holds its nearest selected
  // frame, never footage outside a trim. Two adjacent effects cannot overlap.
  function effective(before,after,transition){
    if(!before||!after||!transition)return null;
    return {kind:transition.kind,duration:sec(Math.min(before.length,after.length,transition.duration))};
  }
  function phase(clips,i,elapsed){
    const clip=clips[i],next=clips[i+1]?.transition,previous=clip.transition;
    if(previous&&elapsed<previous.duration/2)
      return {incoming:true,kind:previous.kind,p:.5+Math.max(0,elapsed)/previous.duration};
    if(next&&clip.length-elapsed<next.duration/2)
      return {incoming:false,kind:next.kind,p:.5-Math.max(0,clip.length-elapsed)/next.duration};
    return null;
  }
  function blend(ctx,a,b,kind,t){
    const w=ctx.canvas.width,h=ctx.canvas.height,p=t*t*(3-2*t);
    ctx.save();
    if(kind==='dip'){
      ctx.fillStyle='#06070c';ctx.fillRect(0,0,w,h);
      ctx.globalAlpha=Math.abs(2*p-1);
      ctx.drawImage(p<.5?a:b,0,0,w,h);
    }else if(kind==='slide'){
      const x=Math.round(p*w);
      ctx.drawImage(a,-x,0,w,h);
      ctx.drawImage(b,w-x,0,w,h);
    }else if(kind==='zoom'){
      const z=(img,scale)=>ctx.drawImage(img,(1-scale)*w/2,(1-scale)*h/2,scale*w,scale*h);
      z(a,1+.36*p);ctx.globalAlpha=p;z(b,1+.22*(1-p));
    }else{
      ctx.drawImage(a,0,0,w,h);
      if(kind==='wipe'){
        ctx.beginPath();ctx.rect(0,0,Math.round(w*p),h);ctx.clip();
      }else ctx.globalAlpha=p;
      ctx.drawImage(b,0,0,w,h);
    }
    ctx.restore();
  }
  const screen=(w,h)=>{
    const c=document.createElement('canvas');c.width=w;c.height=h;
    return c.getContext('2d',{alpha:false});
  };
  // Decode either the two edge frames for full playback/export, or the short
  // strips around a single cut for the seekable transition inspector.
  async function framesAt(lib,c,indices,width,height,signal){
    const input=openFile(lib,c.file);
    const cancel=()=>input.dispose();
    signal.addEventListener('abort',cancel,{once:true});
    try{
      signal.throwIfAborted();
      const track=await input.getPrimaryVideoTrack();
      if(!track||!await track.canDecode())throw Error('无法读取转场画面。');
      const first=await track.getFirstTimestamp(),last=await track.computeDuration();
      const times=indices.map(j=>Math.max(first,Math.min(c.start+j/fps,last-.000001)));
      const images=[];
      for await(const frame of new lib.VideoSampleSink(track).samplesAtTimestamps(times)){
        if(!frame)throw Error('转场处没有可用画面，请调整片段起止点。');
        try{
          signal.throwIfAborted();
          const ctx=screen(width,height);paint(ctx,frame,c.fill,c.focus);images.push(ctx.canvas);
        }finally{frame.close();}
      }
      if(images.length!==indices.length)throw Error('未读到完整转场，请重试。');
      return images;
    }finally{
      signal.removeEventListener('abort',cancel);input.dispose();
    }
  }
  async function prepareEdges(lib,clips,width,height,signal){
    if(!clips.some(c=>c.transition))return null;
    const edges={live:screen(width,height),left:[],right:[]};
    for(const [i,c] of clips.entries()){
      const first=!!c.transition,last=!!clips[i+1]?.transition;
      if(!first&&!last)continue;
      const frames=await framesAt(lib,c,[...(first?[0]:[]),...(last?[c.frames-1]:[])],width,height,signal);
      if(first)edges.right[i]=frames[0];
      if(last)edges.left[i+1]=frames.at(-1);
    }
    return edges;
  }
  function drawFrame(ctx,frame,clips,i,elapsed,edges){
    const c=clips[i],effect=edges&&phase(clips,i,elapsed);
    if(!effect){paint(ctx,frame,c.fill,c.focus);return;}
    paint(edges.live,frame,c.fill,c.focus);
    const image=edges.live.canvas;
    blend(ctx,effect.incoming?edges.left[i]:image,effect.incoming?image:edges.right[i+1],effect.kind,effect.p);
  }
  async function encode(plan,size,signal,progress){
    const lib=await loadLib(),[width,height]=sizes[size],bitrate=4200000;
    const {clips,seconds}=plan;
    const out=new lib.Output({target:new lib.BufferTarget(),format:new lib.Mp4OutputFormat({fastStart:'in-memory'})});
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    const ctx=canvas.getContext('2d',{alpha:false});
    let complete=false,vi=0,ai=0,reader;
    const abort=()=>{reader?.dispose();void out.cancel().catch(()=>{});};
    signal.throwIfAborted();signal.addEventListener('abort',abort,{once:true});
    try{
      if(!await lib.canEncodeVideo('avc',{width,height,frameRate:fps,bitrate}))
        throw Error('本机不能导出 H.264 视频，请换新版桌面 Chrome 或 Edge。');
      const source=new lib.CanvasSource(canvas,{codec:'avc',bitrate,keyFrameInterval:2,onEncodedPacket:()=>vi++});
      out.addVideoTrack(source);
      let audio,mix;
      if(clips.some(c=>c.sound)){
        if(!await lib.canEncodeAudio('aac',{sampleRate,numberOfChannels:2,bitrate:128000}))
          throw Error('浏览器不支持 AAC，请换新版桌面 Chrome，或逐段关闭原声。');
        audio=new lib.AudioBufferSource({codec:'aac',bitrate:128000,onEncodedPacket:()=>ai++});
        out.addAudioTrack(audio);
        mix=new AudioBuffer({sampleRate,numberOfChannels:2,length:Math.round(sampleRate*seconds)});
        for(const [i,c] of clips.entries())if(c.sound){
          signal.throwIfAborted();progress('处理原声 · 第 '+(i+1)+' 段');
          try{await writeSound(lib,c,mix,signal);}
          catch(e){throw Error('第 '+(i+1)+' 段原声'+(/[\u4e00-\u9fff]/u.test(e.message)?'，'+e.message:'无法读取，请取消这段原声后再试。'));}
        }
      }
      if(clips.some(c=>c.transition))progress('读取转场画面…');
      const edges=await prepareEdges(lib,clips,width,height,signal);
      signal.throwIfAborted();await out.start();
      if(audio){await audio.add(mix);audio.close();mix=null;}
      for(const [i,c] of clips.entries()){
        signal.throwIfAborted();
        reader=openFile(lib,c.file);
        const track=await reader.getPrimaryVideoTrack();
        if(!track||!await track.canDecode())throw Error('第 '+(i+1)+' 段不能解码，请换用 H.264 视频。');
        const first=await track.getFirstTimestamp(),last=await track.computeDuration();
        if(!Number.isFinite(first+last)||last<=first||first>=c.end||c.end>last+.12)
          throw Error('第 '+(i+1)+' 段超出画面范围，请缩短。');
        const times=Array.from({length:c.frames},(_,j)=>Math.max(first,Math.min(c.start+j/fps,last-.000001)));
        const itr=new lib.VideoSampleSink(track).samplesAtTimestamps(times);
        try{
          for(let j=0;j<c.frames;j++){
            signal.throwIfAborted();
            const {value:frame}=await itr.next();
            if(!frame)throw Error('第 '+(i+1)+' 段出现空帧，请调整截取范围。');
            try{
              signal.throwIfAborted();drawFrame(ctx,frame,clips,i,j/fps,edges);
              const t=c.offset+j/fps;
              await source.add(t,Math.min(1/fps,c.length-j/fps));
              if(j%5===0){progress('拼第 '+(i+1)+' 段 · '+Math.floor(100*t/seconds)+'%');await new Promise(r=>setTimeout(r,0));}
            }finally{frame.close();}
          }
        }finally{try{await itr.return();}catch{}}
        reader.dispose();reader=null;
      }
      signal.throwIfAborted();source.close();await out.finalize();complete=true;signal.throwIfAborted();
      if(vi!==clips.reduce((a,c)=>a+c.frames,0)||audio&&!ai||!out.target.buffer?.byteLength)
        throw Error('视频或声音导出不完整，请缩短片段重试。');
      return new Blob([out.target.buffer],{type:'video/mp4'});
    }finally{
      signal.removeEventListener('abort',abort);reader?.dispose();
      if(!complete)try{await out.cancel();}catch{}
    }
  }
  function dispose(item){
    const v=item.player;
    item.preview?.abort();clearTimeout(item.posterTimer);
    v.pause();v.onseeked=null;v.removeAttribute('src');v.load();URL.revokeObjectURL(item.url);
  }
  async function getBlob(asset,signal){
    if(asset.file instanceof Blob)return asset.file;
    const space=document.documentElement.dataset.spaceId;
    const res=await fetch(asset.url,{credentials:'same-origin',signal,cache:'no-store',redirect:'error',headers:space?{'X-Xiaodu-Space':space}:{}});
    const max=240*MB;
    if(!res.ok||!res.body||Number(res.headers.get('Content-Length'))>max){
      await res.body?.cancel();throw Error('无法读取这段视频，请检查权限或文件大小。');
    }
    const chunks=[],reader=res.body.getReader();
    let bytes=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      if((bytes+=value.byteLength)>max){await reader.cancel();throw Error('单段最多 240 MB。');}
      chunks.push(value);
    }
    return new Blob(chunks,{type:res.headers.get('Content-Type')||'video/mp4'});
  }
  function thumbnail(clip,frame=clip.player){
    const thumbnail=document.createElement('canvas');
    thumbnail.width=168;thumbnail.height=98;
    paint(thumbnail.getContext('2d'),frame,true);
    clip.thumb=thumbnail.toDataURL('image/jpeg',.8);
    clip.thumbAt=clip.start;
  }
  async function inspect(file,name,signal){
    const v=document.createElement('video'),url=URL.createObjectURL(file);
    const clip={player:v,name,file,url,start:0,fill:false,focus:.5};
    v.playsInline=true;v.preload='auto';v.muted=true;
    let input;
    try{
      signal.throwIfAborted();
      await new Promise((ok,no)=>{
        v.onloadeddata=ok;v.onerror=()=>no(Error('无法播放，请选择浏览器能打开的视频。'));
        signal.addEventListener('abort',()=>no(signal.reason),{once:true});v.src=url;
      });
      v.onloadeddata=v.onerror=null;
      if(!(v.videoWidth&&v.videoHeight&&v.duration>=.2&&v.duration<=300&&v.videoWidth*v.videoHeight<=9216000))
        throw Error('原片时长限 0.2 秒至 5 分钟，分辨率不超过 4K。');
      const lib=await loadLib();
      input=openFile(lib,file);
      const audio=!!await input.getPrimaryAudioTrack();
      const duration=sec(v.duration);
      signal.throwIfAborted();v.muted=!audio;
      thumbnail(clip);
      return Object.assign(clip,{duration,end:duration,sound:audio,audio});
    }catch(e){dispose(clip);throw e;}
    finally{input?.dispose();}
  }
  function open(options={}){
    if(window.CutDock?.reopen('clipJoin',options))return;
    const sourceSpace=document.documentElement.dataset.spaceId;
    const valid=()=>sourceSpace===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!options.valid||options.valid());
    if(!valid()||document.querySelector('#clipJoin'))return;
    const prior=document.activeElement;
    const d=document.createElement('dialog');d.id='clipJoin';d.setAttribute('aria-labelledby','cjTitle');
    const q=s=>d.querySelector(s),all=s=>Array.from(d.querySelectorAll(s));
    const icon=k=>options.icon?.(k)||'';
    const btn=(k,text,attrs='')=>'<button type="button" data-cj="'+k+'" '+attrs+'>'+text+'</button>';
    const button=k=>q('[data-cj="'+k+'"]');
    const time=(k,label)=>'<div><label for="cj'+k+'">'+label+' · 秒</label><input type="number" min="0" step=".001" id="cj'+k+'" inputmode="decimal">'+btn(k,'用当前点','aria-label="用当前播放位置设为'+label+'"')+'</div>';
    d.innerHTML='<header><h2 id="cjTitle">'+icon('video')+'拼视频</h2><span>本机剪辑 · 原片保留</span>'+
      btn('project-open',icon('folder')+'打开工程')+btn('project-save',icon('download')+'保存工程','hidden')+btn('close','×','aria-label="关闭拼视频"')+'</header>'+
      '<input type="file" id="cjProjectFile" accept=".xdcut" hidden>'+
      '<dialog id="cjProject" aria-labelledby="cjProjectTitle" aria-describedby="cjProjectHelp">'+
        '<h3 id="cjProjectTitle"></h3><p id="cjProjectInfo"></p>'+
        '<label class="cj-project-name">工程名称<span><input id="cjProjectName" maxlength="72" autocomplete="off" spellcheck="false">.xdcut</span></label>'+
        '<p id="cjProjectHelp"></p><div class="cj-project-buttons">'+btn('project-back','返回剪辑')+btn('project-confirm','下载 .xdcut')+'</div></dialog>'+
      '<dialog id="cjLibrary" aria-labelledby="cjLibraryTitle"><div class="cj-line"><h3 id="cjLibraryTitle">追加空间视频</h3>'+btn('back','返回剪辑')+'</div></dialog>'+
      '<input type="file" id="cjPick" multiple accept="video/*,.mp4,.mov,.webm,.m4v" hidden>'+
      '<main class="cj-empty"><section class="cj-in"><div class="cj-art" aria-hidden="true"><i></i><i>'+icon('play')+'</i><i></i></div>'+
      '<h3>把几段视频拼成一条</h3><p>按顺序选片，或直接拖进来。<br>每段都能单独剪掉开头和结尾。</p>'+
      btn('local',icon('plus')+'选择本机视频')+'<small>最多 8 段 · 每段 ≤ 240 MB，合计 ≤ 360 MB<br>单段最长 5 分钟，可导出 120 秒</small></section>'+
      '<section class="cj-files"><h3>从当前空间选</h3><input type="search" aria-label="查找空间视频" placeholder="输入片名查找" maxlength="72"><div></div></section></main>'+
      '<main class="cj-work" hidden><section class="cj-left"><div class="cj-stage"><canvas aria-label="拼接预览"></canvas></div>'+
      '<div class="cj-bar">'+btn('play','播放')+'<input id="cjSeek" type="range" aria-label="原片播放进度" min="0" step=".001">'+
      '<time></time>'+btn('all','连播')+'</div>'+
      '<div class="cj-splice">'+btn('split','<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8 8l13 13M8 16L21 3"/></svg>在这里拆开')+
      btn('duplicate','复制本段')+btn('transition','转场','aria-haspopup="dialog"')+'</div></section>'+
      '<section class="cj-panel"><h3>成片比例</h3><div class="cj-ratios">'+Object.keys(sizes).map(k=>btn('ratio','<i style="aspect-ratio:'+k.replace(':','/')+'"></i>'+k,'data-value="'+k+'"')).join('')+'</div>'+
      '<h3 class="cj-line"><span id="cjNum"></span><span id="cjName"></span></h3>'+
      '<div class="cj-tools">'+btn('prev','前移')+btn('next','后移')+btn('remove','移除')+btn('reset','选整段')+'</div>'+
      '<div class="cj-times">'+time('start','开始')+time('end','结束')+'</div>'+
      '<div id="cjRange" aria-hidden="true"><i></i></div>'+
      '<div class="cj-options">'+btn('fit','完整显示')+btn('fill','铺满取景')+'<label><input id="cjSound" type="checkbox"><span>保留原声</span></label></div>'+
      '<label class="cj-focus" hidden><span></span><input type="range" min="0" max="100" step="1" id="cjFocus"><output></output></label></section>'+
      '<section class="cj-list"><div class="cj-line"><h3>片段顺序 <small id="cjCount"></small></h3>'+
      btn('more','空间视频','aria-haspopup="dialog" aria-controls="cjLibrary"')+btn('add',icon('plus')+'加视频')+'</div><div id="cjStrip"></div></section></main>'+
      '<footer><div><strong id="cjTotal"></strong><p id="cjMsg" role="status"></p></div>'+
      btn('undo','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10l6-6M4 10l6 6M4 10h9a7 7 0 0 1 7 7v2"/></svg>撤销','title="撤销上一步 (Ctrl / ⌘ + Z)" aria-keyshortcuts="Control+z Meta+z" hidden')+btn('cancel','取消','hidden')+btn('save',icon('download')+'导出 MP4','class="cj-save" hidden')+'</footer>';
    const assets=(options.assets||[]).filter(a=>a.kind==='video'&&/^\/media\/(?:uploads|outputs|seed)\/[^\\?#%]+$/.test(a.url)&&!a.url.includes('..'));
    const clips=[],work=q('.cj-work'),empty=q('.cj-empty'),canvas=q('canvas'),ctx=canvas.getContext('2d',{alpha:false});
    const start=q('#cjstart'),end=q('#cjend'),seek=q('#cjSeek'),sound=q('#cjSound');
    const msg=(t,error=false)=>{q('#cjMsg').textContent=t;q('#cjMsg').classList.toggle('cj-error',error);};
    let index=0,ratio='9:16',action=null,closed=false,playing='',raf=0,drag=-1;
    const live=()=>!closed&&d.open&&valid(),current=()=>clips[index];
    const transitions=window.JoinProject.transitions;
    const panel=document.createElement('dialog');
    panel.id='cjTransition';panel.setAttribute('aria-labelledby','cjTTitle');
    panel.innerHTML='<div class="cj-t-head"><h3 id="cjTTitle">片段转场</h3>'+
      '<select id="cjTSeam" aria-label="选择片段之间的切口"></select>'+btn('transition-back','×','aria-label="关闭转场"')+'</div>'+
      '<div class="cj-t-layout"><section class="cj-t-screen"><div><canvas id="cjTCanvas" aria-label="静音转场预览"></canvas></div>'+
      '<div class="cj-t-bar">'+btn('transition-play','试看')+'<input type="range" id="cjTSeek" min="0" step="1" aria-label="拖动试看转场"><small>静音</small></div></section>'+
      '<section class="cj-t-options"><div class="cj-t-grid">'+Object.entries(transitions).map(([kind,label])=>
      btn('transition-style','<canvas width="128" height="76" aria-hidden="true"></canvas>'+label,'data-effect="'+kind+'"')).join('')+'</div>'+
      '<label for="cjTLength">转场时长 <output id="cjTValue"></output></label><input id="cjTLength" type="range" min="0.2" max="1.2" step="0.1">'+
      '<p role="status" id="cjTHelp"></p></section></div>'+
      '<div class="cj-t-bottom">'+btn('transition-cancel','取消')+btn('transition-every','全部切口')+btn('transition-apply','只用这里','class="cj-save"')+'</div>';
    d.append(panel);
    const monitor=q('#cjTCanvas'),slider=q('#cjTSeek'),length=q('#cjTLength'),seam=q('#cjTSeam'),help=q('#cjTHelp');
    const monitorCtx=monitor.getContext('2d',{alpha:false});
    let draft=null,loop=0;
    function endLoop(){
      cancelAnimationFrame(loop);loop=0;button('transition-play').textContent='试看';
    }
    function dismissTransition(){
      endLoop();
      draft?.ctl.abort();draft=null;
      if(panel.open)panel.close();
    }
    function drawPreview(j){
      if(!draft?.frames)return;
      const {frames,cut,clips}=draft;
      slider.value=j;
      const i=j<cut?0:1,p=clips[i];
      const time=i===0?(j-cut+p.frames)/fps:(j-cut)/fps;
      const fx=phase(clips,i,time);
      if(fx)blend(monitorCtx,i?frames[cut-1]:frames[j],i?frames[j]:frames[cut],fx.kind,fx.p);
      else monitorCtx.drawImage(frames[j],0,0);
    }
    function loopPreview(){
      endLoop();
      if(!draft?.frames)return;
      const start=performance.now();
      button('transition-play').textContent='暂停';
      const tick=now=>{
        if(!draft?.frames||!live()||!panel.open)return endLoop();
        drawPreview(Math.floor(Math.max(0,now-start)*fps/1000)%draft.frames.length);
        loop=requestAnimationFrame(tick);
      };
      tick(start);
    }
    function showSelection(){
      const {kind,clips,pair}=draft;
      const value=kind==='cut'?null:{kind,duration:length.valueAsNumber};
      const actual=effective(clips[0],clips[1],value);
      clips[1].transition=actual;
      q('#cjTValue').textContent=actual?value.duration.toFixed(1)+' 秒':'无';
      length.disabled=!value;
      for(const el of all('[data-effect]'))el.setAttribute('aria-pressed',String(el.dataset.effect===kind));
      help.textContent=actual&&actual.duration<value.duration?'段落较短，这里按 '+actual.duration+' 秒过渡。':kind==='cut'?'直接切换画面，保留原时长和声音。':'切口前后各用一半时间。总时长和原声不变。';
      button('transition-apply').textContent='用于 '+pair+' → '+(pair+1);
      if(draft.frames)drawPreview(Number(slider.value));
    }
    async function inspectCut(pair){
      endLoop();draft?.ctl.abort();
      const plan=schedule(clips);
      const a=plan.clips[pair-1],b=plan.clips[pair];
      const choice=clips[pair].transition;
      a.transition=null;
      const ctl=new AbortController();
      const next=draft={pair,ctl,kind:choice?.kind||'cut',clips:[a,b]};
      seam.value=String(pair);length.value=choice?.duration||.6;
      const [w,h]=sizes[ratio];monitor.width=w/2;monitor.height=h/2;
      slider.value=0;slider.disabled=button('transition-play').disabled=true;
      for(const el of all('[data-effect] canvas'))el.width=el.width;
      showSelection();help.textContent='正在读取切口前后的画面…';
      try{
        const lib=await loadLib();
        const countL=Math.min(a.frames,24),countR=Math.min(b.frames,24);
        const take=(c,n,from)=>framesAt(lib,c,Array.from({length:n},(_,i)=>i+from),w/2,h/2,ctl.signal);
        const left=await take(a,countL,a.frames-countL),right=await take(b,countR,0);
        if(!live()||draft!==next||ctl.signal.aborted)return;
        next.frames=left.concat(right);next.cut=countL;
        slider.max=next.frames.length-1;slider.value=countL;
        slider.disabled=button('transition-play').disabled=false;
        // Crop two real stills to fill each thumbnail, without stretching faces.
        const still=img=>{
          const p=screen(128,76);p.drawImage(img,...rect(128,76,img.width,img.height,true));return p.canvas;
        };
        const before=still(left.at(-1)),after=still(right[0]);
        for(const el of all('[data-effect]')){
          const ctx=el.querySelector('canvas').getContext('2d');
          const k=el.dataset.effect;
          if(k==='cut'){
            ctx.drawImage(before,0,0);ctx.drawImage(after,65,0,63,76,65,0,63,76);
            ctx.fillStyle='white';ctx.fillRect(63,0,2,76);
          }else blend(ctx,before,after,k,k==='dip'?.32:k==='zoom'?.68:.5);
        }
        showSelection();
        if(!matchMedia('(prefers-reduced-motion: reduce)').matches)loopPreview();
      }catch(e){
        if(live()&&draft===next)help.textContent=human(e,'无法读取试看画面，请检查视频。');
      }
    }
    function openTransition(pair){
      if(!live()||action||clips.length<2||!validate())return;
      stop();seam.replaceChildren();
      for(let i=1;i<clips.length;i++)seam.add(new Option('第 '+i+' 段 → 第 '+(i+1)+' 段',String(i)));
      panel.showModal();void inspectCut(pair);
    }
    function editTransition(el){
      if(!draft)return;
      const k=el.dataset.cj;
      if(k==='transition-back'||k==='transition-cancel')return dismissTransition();
      if(k==='transition-style'){draft.kind=el.dataset.effect;showSelection();return;}
      if(k==='transition-play')return loop?endLoop():loopPreview();
      if(k!=='transition-every'&&k!=='transition-apply')return;
      const {pair,kind}=draft,allCuts=k==='transition-every';
      const value=kind==='cut'?null:{kind,duration:length.valueAsNumber};
      remember();
      for(let i=1;i<clips.length;i++)if(allCuts||pair===i)clips[i].transition=value;
      dismissTransition();sync();
      msg((allCuts?'所有切口':'第 '+pair+' 段之后')+'已改为'+transitions[kind]+'，点「连播」看效果。');
    }
    panel.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();dismissTransition();});
    panel.addEventListener('keydown',e=>e.stopPropagation());
    panel.addEventListener('input',e=>{
      e.stopPropagation();if(!live()||!draft)return;
      if(e.target===seam)void inspectCut(Number(seam.value));
      if(e.target===length)showSelection();
      if(e.target===slider){endLoop();drawPreview(Number(slider.value));}
    });
    // Compare edit decisions, including source identity, so Undo can return
    // to the downloaded project without keeping old File objects alive.
    const sourceIds=new WeakMap();
    let nextId=0,saved='',dock,guard;
    function decisions(){
      return JSON.stringify([ratio,clips.map(c=>{
        if(!sourceIds.has(c.file))sourceIds.set(c.file,++nextId);
        return [sourceIds.get(c.file),c.name,c.start,c.end,c.fill,c.focus,c.sound,c.transition];
      })]);
    }
    const dirty=()=>!!(clips.length||history.length)&&saved!==decisions();
    const history=[];
    let editing=null;
    function remember(field){
      if(!clips.length||field&&field===editing)return;
      editing=field||null;
      // Keep edit data and shared source references, never live video decoders.
      const items=clips.map(({file,name,duration,start,end,fill,focus,sound,transition})=>({file,name,duration,start,end,fill,focus,sound,transition}));
      history.push({items,index,ratio,projectName});
      trimHistory();
      button('undo').hidden=false;
    }
    function trimHistory(){
      const files=clips.map(c=>c.file);
      for(let i=history.length-1;i>=0;i--){
        files.push(...history[i].items.map(c=>c.file));
        if(history.length-i>20||fileBytes(files)>360*MB){history.splice(0,i+1);break;}
      }
    }
    // Chromium may still paint the previous video frame during the seeked event.
    // Ask for the actual sample at the edit point, independent of subsequent scrubbing.
    async function poster(clip){
      const at=clip.start;
      if(clip.thumbAt===at||!(at>=0&&at<clip.duration))return;
      clip.preview?.abort();
      const ctrl=clip.preview=new AbortController();
      const validFrame=()=>live()&&!ctrl.signal.aborted&&clip.start===at;
      let input,frame;
      try{
        const lib=await loadLib();
        if(!validFrame())return;
        input=openFile(lib,clip.file);
        ctrl.signal.addEventListener('abort',()=>input.dispose(),{once:true});
        const track=await input.getPrimaryVideoTrack();
        frame=await new lib.VideoSampleSink(track).getSample(at);
        if(!frame||!validFrame())return;
        thumbnail(clip,frame);
      }catch{
        if(!validFrame()||Math.abs(clip.player.currentTime-at)>.001||clip.player.readyState<2)return;
        thumbnail(clip);
      }finally{
        frame?.close();input?.dispose();if(clip.preview===ctrl)clip.preview=null;
      }
      const img=q('[data-cj=select][data-index="'+clips.indexOf(clip)+'"] img');
      if(img)img.src=clip.thumb;
    }
    function watchClip(clip){
      clip.player.onseeked=()=>{
        if(!live())return;
        if(clip.thumbAt!==clip.start){
          clearTimeout(clip.posterTimer);
          clip.posterTimer=setTimeout(()=>void poster(clip),90);
        }
        if(current()===clip){
          view();
          clip.player.requestVideoFrameCallback?.(()=>{if(live()&&current()===clip)view();});
        }
      };
    }
    let playback=null;
    const view=()=>{
      const clip=current();
      if(!clip)return;
      const v=clip.player;
      if(v.readyState>=2){
        if(playback)drawFrame(ctx,v,playback.clips,index,v.currentTime-clip.start,playback.edges);
        else paint(ctx,v,clip.fill,clip.focus);
      }
      seek.value=v.currentTime;
      q('time').textContent=clock(v.currentTime)+' / '+clock(clip.duration);
    };
    function stop(){
      playback=null;playing='';current()?.player.pause();cancelAnimationFrame(raf);
      button('play').textContent='播放';button('all').textContent='连播';
    }
    function update(){
      const used=!!clips.length&&!work.hidden;
      empty.inert=work.inert=!!action;
      button('cancel').hidden=!action;button('save').hidden=!!action||!used;
      button('project-open').disabled=!!action;
      button('project-save').hidden=!clips.length;
      const park=d.querySelector('[data-cut-park]');
      if(park)park.hidden=!clips.length;
      button('project-save').disabled=!!action;
      button('undo').hidden=!!action||!history.length;
      q('#cjTotal').hidden=!used;
    }
    function validate(){
      let hint='',invalid=false;
      const clip=current(),total=q('#cjTotal'),[w,h]=sizes[ratio];
      try{
        const plan=schedule(clips);
        total.textContent=plan.seconds+' 秒 · '+w+' × '+h;
        if(clips.length===1&&!clip.start&&clip.end===clip.duration)hint='拖动播放进度就能拆开，或再加一段。';
        msg(hint||(clips.some(c=>c.sound)?'保留勾选的原声 · 最长 120 秒':'将导出无声视频 · 最长 120 秒'));
      }catch(e){invalid=true;hint=e.message;total.textContent='请调整选段';msg(hint,true);}
      button('save').disabled=invalid;
      button('all').disabled=button('save').disabled||clips.length<2;
      button('transition').hidden=clips.length<2;
      button('transition').disabled=invalid;
      button('play').disabled=!(clip.start>=0&&clip.end<=clip.duration&&clip.end-clip.start>=.19999);
      button('split').disabled=button('duplicate').disabled=clips.length>=8||button('play').disabled;
      const bar=q('#cjRange i');
      bar.hidden=button('play').disabled;
      if(!bar.hidden){
        bar.style.left=(clip.start/clip.duration*100)+'%';
        bar.style.width=((clip.end-clip.start)/clip.duration*100)+'%';
      }
      return !button('save').disabled;
    }
    function strip(){
      const list=q('#cjStrip');list.replaceChildren();
      clips.forEach((clip,i)=>{
        const el=document.createElement('button');
        el.type='button';el.dataset.cj='select';el.draggable=true;el.dataset.index=i;el.title=clip.name;
        el.setAttribute('aria-label','第 '+(i+1)+' 段，'+clip.name);
        el.setAttribute('aria-pressed',String(i===index));
        const img=new Image();img.alt='';img.draggable=false;img.src=clip.thumb;
        const n=document.createElement('b');n.textContent=String(i+1).padStart(2,'0');
        const t=document.createElement('span');
        t.textContent=(clip.start>=0&&clip.end<=clip.duration&&clip.end>clip.start)?clock(clip.end-clip.start):'待调整';
        el.append(img,n,t);list.append(el);
        if(i&&clip.transition){
          const tag=document.createElement('em');
          tag.textContent=transitions[clip.transition.kind];
          el.append(tag);el.setAttribute('aria-label',el.getAttribute('aria-label')+'，开头'+tag.textContent);
        }
      });
    }
    function sync(){
      update();
      if(work.hidden)return;
      const clip=current(),[w,h]=sizes[ratio];
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      q('#cjNum').textContent='第 '+(index+1)+' 段';q('#cjName').textContent=q('#cjName').title=clip.name;
      q('#cjCount').textContent=clips.length+' / 8 · 拖动换顺序';
      button('prev').disabled=!index;button('next').disabled=index===clips.length-1;
      button('more').hidden=clips.length===8||!assets.length;button('add').hidden=clips.length===8;
      start.max=end.max=seek.max=clip.duration;start.value=Number.isFinite(clip.start)?clip.start:'';end.value=Number.isFinite(clip.end)?clip.end:'';
      sound.checked=clip.sound;sound.disabled=!clip.audio;
      const delta=clip.player.videoWidth*h-clip.player.videoHeight*w;
      q('.cj-focus').hidden=!clip.fill||!delta;
      q('.cj-focus span').textContent=delta>0?'左右取景':'上下取景';
      q('#cjFocus').value=Math.round(clip.focus*100);
      q('.cj-focus output').textContent=q('#cjFocus').value+'%';
      sound.nextElementSibling.textContent=clip.audio?'保留原声':'无原声';
      for(const el of all('[data-value]'))el.setAttribute('aria-pressed',String(el.dataset.value===ratio));
      button('fit').setAttribute('aria-pressed',String(!clip.fill));button('fill').setAttribute('aria-pressed',String(clip.fill));
      strip();validate();view();
    }
    function select(i,focus=false){
      stop();editing=null;index=i;const c=current();
      c.player.currentTime=Number.isFinite(c.start)&&c.start>=0&&c.start<c.duration?c.start:0;
      sync();if(focus)all('[data-cj=select]')[i]?.focus({preventScroll:true});
    }
    function move(from,to){
      if(from===to||from<0||to<0||from>=clips.length||to>=clips.length)return;
      stop();remember();
      const choices=clips.map(c=>c.transition);
      clips.splice(to,0,clips.splice(from,1)[0]);
      clips.forEach((c,i)=>c.transition=choices[i]);select(to);
    }
    async function run(mode,i,ready=null){
      if(!live()||action)return;
      if(mode==='all'&&!validate())return;
      if(mode==='all'&&!ready&&clips.some(c=>c.transition)){
        const plan=schedule(clips),ctl=action=new AbortController();
        update();msg('准备转场画面…');
        try{
          const lib=await loadLib();
          const edges=await prepareEdges(lib,plan.clips,canvas.width,canvas.height,ctl.signal);
          if(!live()||ctl.signal.aborted)return;
          ready={clips:plan.clips,edges};
        }catch(e){
          if(live())msg(ctl.signal.aborted?'已取消连播。':human(e,'无法读取转场，请调整片段。'),true);
          return;
        }finally{action=null;if(live())update();}
      }
      if(mode==='all'){select(i);playback=ready;}
      const c=current(),v=c.player;
      if(v.currentTime<c.start||v.currentTime>=c.end-.02)v.currentTime=c.start;
      button(mode).textContent='暂停';playing=mode;
      try{await v.play();}catch{
        if(live()&&playing===mode&&c===current()){stop();msg('播放被中断。请选择片段再播放。',true);}
        return;
      }
      if(!playing||current()!==c)return;
      const tick=()=>{
        if(!live()||!playing||c!==current()){stop();return;}
        view();
        if(v.ended||v.currentTime>=c.end){
          stop();
          if(mode==='all'&&index+1<clips.length)void run(mode,index+1,ready);
          else{v.currentTime=Math.max(c.start,c.end-.04);view();}
          return;
        }
        raf=requestAnimationFrame(tick);
      };
      tick();
    }
    function library(){
      const key=q('.cj-files input').value.trim().toLowerCase(),grid=q('.cj-files div');
      grid.replaceChildren();
      assets.forEach((a,i)=>{
        if(!String(a.name||'').toLowerCase().includes(key))return;
        const el=document.createElement('button');el.type='button';el.dataset.cj='asset';el.dataset.index=i;
        el.textContent=a.name||'空间视频 '+(i+1);grid.append(el);
      });
      if(!grid.children.length)grid.textContent='没有匹配的视频，试试本机文件。';
    }
    const picker=q('#cjLibrary'),filesPanel=q('.cj-files');
    let libraryPosition=0;
    function showLibrary(){
      if(picker.open)return;
      stop();picker.append(filesPanel);picker.showModal();
      q('.cj-files input').focus({preventScroll:true});q('.cj-files div').scrollTop=libraryPosition;
    }
    function dismissLibrary(){
      if(!picker.open)return;
      libraryPosition=q('.cj-files div').scrollTop;
      picker.close();empty.append(filesPanel);
      if(live())button('more').focus({preventScroll:true});
    }
    picker.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();dismissLibrary();});
    function back(){
      empty.hidden=true;work.hidden=false;sync();
    }
    const human=(e,s)=>/[\u4e00-\u9fff]/u.test(e?.message)?e.message:s;
    async function append(items){
      if(action||!live()||!items.length)return;
      stop();
      const ctl=action=new AbortController(),signal=ctl.signal,pending=[];
      const timeout=setTimeout(()=>ctl.abort('timeout'),90000);
      update();
      try{
        if(items.length+clips.length>8)throw Error('最多拼 8 段，请减少文件数。');
        for(const item of items){
          msg('读取第 '+(pending.length+1)+' / '+items.length+' 段…');
          signal.throwIfAborted();
          const source=await getBlob(item,signal);
          const file=await port.intern(source,[...clips,...pending].map(c=>c.file),signal);
          signal.throwIfAborted();
          checkFiles([...clips,...pending].map(c=>c.file).concat(file));
          const clip=await inspect(file,String(item.name||'视频'),signal);
          pending.push(clip);watchClip(clip);
          if(item.start!==undefined){
            if(item.end>clip.duration)throw Error('结束点不能超过视频时长。');
            clip.start=item.start;clip.end=item.end;clip.player.currentTime=item.start;
          }
        }
        signal.throwIfAborted();if(!live())return;
        remember();
        index=clips.length;clips.push(...pending.splice(0));trimHistory();
        if(!index){
          const v=current().player,aspect=v.videoWidth/v.videoHeight;
          ratio=Object.keys(sizes).sort((a,b)=>Math.abs(aspect-sizes[a][0]/sizes[a][1])-Math.abs(aspect-sizes[b][0]/sizes[b][1]))[0];
        }
        if(!index&&!history.length&&clips.length===1&&!items[0].start&&items[0].end===undefined)saved=decisions();
        back();
      }catch(e){
        if(live())msg(signal.aborted?signal.reason==='timeout'?'读取超时，原列表不变。':'已取消添加。':
          '第 '+Math.min(pending.length+1,items.length)+' 段，'+human(e,'读不到文件，请检查格式或大小。')+' 本次没有添加。',true);
      }finally{
        clearTimeout(timeout);pending.forEach(dispose);action=null;
        if(live()){update();if(!work.hidden)button('play').focus({preventScroll:true});}
      }
    }
    const project=q('#cjProject'),field=q('#cjProjectName'),port=window.JoinProject;
    let projectName='',candidate=null;
    function dismissProject(){
      if(project.open)project.close();
      candidate=null;
    }
    function promptProject(file){
      if(!live()||action||project.open)return;
      stop();candidate=file||null;
      const opening=!!file;
      const originals=[...new Set(clips.map(c=>c.file))],bytes=fileBytes(originals);
      q('#cjProjectTitle').textContent=opening?'打开另一份工程？':'保存拼视频工程';
      q('#cjProjectInfo').textContent=opening?'打开「'+port.safeName(file.name)+'」会替换正在剪的 '+clips.length+' 段。想保留现在的改动，请先返回并保存工程。':
        clips.length+' 段剪辑 · '+originals.length+' 份原片 · 约 '+(bytes/MB).toFixed(1)+' MB · '+ratio;
      q('#cjProjectHelp').textContent=opening?'只会替换当前页面的剪辑，不会改动已下载的文件。':
        '文件含完整原片，包括剪掉的画面和关闭的原声。请妥善保管。下次点「打开工程」就能继续剪。';
      q('.cj-project-name').hidden=opening;
      field.value=projectName||port.safeName(clips[0].name.replace(/\.[^.]+$/,''))+'-剪辑';
      button('project-confirm').textContent=opening?'替换并打开':'下载 .xdcut';
      project.showModal();
      if(opening)button('project-back').focus();
      else{field.focus();field.select();}
    }
    project.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();dismissProject();});
    project.addEventListener('keydown',e=>{
      if(e.key==='Enter'&&e.target===field){e.preventDefault();button('project-confirm').click();}
    });
    async function storeProject(){
      if(!live()||action||!clips.length)return;
      stop();
      const ctl=action=new AbortController();
      update();msg('正在打包原片与剪辑信息…');
      try{
        const data=await port.pack(clips,ratio,index,ctl.signal);
        if(!live()||ctl.signal.aborted)return;
        const link=document.createElement('a'),url=URL.createObjectURL(data);
        projectName=port.safeName(field.value);
        link.href=url;link.download=projectName+'.xdcut';document.body.append(link);
        try{link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
        saved=decisions();editing=null;
        q('header span').textContent=projectName;
        msg('已发起工程下载 · '+(data.size/MB).toFixed(1)+' MB。请检查本机下载列表。');
      }catch(e){
        if(live())msg(ctl.signal.aborted?'已取消，原片还在。':human(e,'保存失败，请检查原片文件。'),!ctl.signal.aborted);
      }finally{action=null;if(live())update();}
    }
    async function loadProject(file,cutView){
      if(!live()||action||!file)return;
      stop();
      const ctl=action=new AbortController(),signal=ctl.signal,pending=[];
      const timeout=setTimeout(()=>ctl.abort('timeout'),90000);
      update();msg('正在读取工程…');
      try{
        const data=await port.read(file,signal);
        for(const item of data.clips){
          if(!live())return;
          msg('核对原片 '+(pending.length+1)+' / '+data.clips.length+'…');
          const clip=await inspect(item.file,item.name,signal);
          pending.push(clip);
          watchClip(clip);port.apply(clip,item);
        }
        signal.throwIfAborted();if(!live())return;
        // Commit only after *all* slices have been decoded and matched to the edit list.
        clips.forEach(dispose);clips.splice(0,clips.length,...pending.splice(0));
        history.length=0;editing=null;
        index=data.index;ratio=data.ratio;saved=decisions();
        projectName=port.safeName(file.name);q('header span').textContent=projectName;
        if(Number.isFinite(cutView?.time)&&cutView.time>=0&&cutView.time<=current().duration)
          current().player.currentTime=cutView.time;
        back();work.scrollTop=0;
        if(!q('#cjMsg').classList.contains('cj-error'))msg('已打开 '+clips.length+' 段，顺序、时间、取景和原声设置都在。');
      }catch(e){
        if(live())msg((signal.aborted?signal.reason==='timeout'?'读取超时。':'已取消。':human(e,'工程无法打开，请换一个文件。'))+(clips.length?' 原剪辑保留。':''),true);
      }finally{
        clearTimeout(timeout);pending.forEach(dispose);action=null;
        if(live())update();
      }
    }
    async function duplicate(split){
      const source=current();
      if(!source||clips.length>=8)return;
      const point=source.player.currentTime;
      const ctrl=action=new AbortController(),pending=[];
      const timer=setTimeout(()=>ctrl.abort('timeout'),30000);
      update();
      try{
        const halves=split?divide(source,point):null;
        const copy=await inspect(source.file,source.name,ctrl.signal);
        pending.push(copy);
        if(!live()||ctrl.signal.aborted)return;
        watchClip(copy);port.apply(copy,halves?{...source,...halves[1]}:source);
        remember();
        if(halves)source.end=halves[0].end;
        copy.transition=null;
        clips.splice(index+1,0,pending.pop());select(index+1);
        if(!q('#cjMsg').classList.contains('cj-error'))msg(split?'已在 '+sec(point)+' 秒拆开，选中了后半段。':'已在原片段后面插入副本。');
      }catch(e){
        if(live())msg(ctrl.signal.aborted?'操作已取消。':human(e,'无法复制，请检查原片。'),!ctrl.signal.aborted);
      }finally{
        clearTimeout(timer);pending.forEach(dispose);action=null;
        if(live()){update();button('play').focus({preventScroll:true});}
      }
    }
    async function undo(){
      const previous=history.at(-1);
      if(!previous||action||!live())return;
      stop();editing=null;
      const ctrl=action=new AbortController(),pending=[];
      const timer=setTimeout(()=>ctrl.abort('timeout'),90000);
      update();msg('正在撤销…');
      try{
        for(const item of previous.items){
          if(!live())return;
          const clip=await inspect(item.file,item.name,ctrl.signal);
          pending.push(clip);watchClip(clip);
          // The previous state can be a draft with partially entered time fields.
          Object.assign(clip,item);clip.player.muted=!clip.sound;
          if(clip.start>=0&&clip.start<clip.duration)clip.player.currentTime=clip.start;
        }
        if(!live()||ctrl.signal.aborted)return;
        clips.forEach(dispose);clips.splice(0,clips.length,...pending.splice(0));
        history.pop();index=previous.index;ratio=previous.ratio;projectName=previous.projectName;
        q('header span').textContent=projectName||'本机剪辑 · 原片保留';
        back();
        if(!q('#cjMsg').classList.contains('cj-error'))msg('已撤销上一步。');
      }catch(e){
        if(live())msg(ctrl.signal.aborted?'已取消撤销。':human(e,'无法撤销，原剪辑保留。'),!ctrl.signal.aborted);
      }finally{
        clearTimeout(timer);pending.forEach(dispose);action=null;
        if(live()){update();button('play').focus({preventScroll:true});}
      }
    }
    function chooseProject(file){
      if(!file||!live()||action||project.open)return;
      if(!/\.xdcut$/i.test(file.name)||file.size<12||file.size>port.limit)return msg('请选择拼视频保存的完整 .xdcut 工程文件。',true);
      return clips.length?promptProject(file):loadProject(file);
    }
    const local=files=>{
      const items=Array.from(files);
      if(items.some(f=>/\.xdcut$/i.test(f.name)))return items.length===1?chooseProject(items[0]):msg('工程请一次单独打开一份。',true);
      return append(items.map(file=>({name:file.name,file})));
    };
    async function save(){
      stop();if(!validate())return;
      const ctl=action=new AbortController();
      update();msg('正在准备导出…');
      try{
        const data=await encode(schedule(clips),ratio,ctl.signal,t=>{if(live())msg(t);});
        if(!live()||ctl.signal.aborted)return;
        const link=document.createElement('a'),url=URL.createObjectURL(data),filename='拼视频-'+clips.length+'段-'+ratio.replace(':','x')+'.mp4';
        link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
        msg('已发起下载 · '+(data.size/MB).toFixed(1)+' MB');
        if(live())try{window.CutSuite?.keep?.(data,filename,'clip-join');}catch{msg('已发起下载，本页暂存失败。');}
      }catch(e){if(live())msg(ctl.signal.aborted?'已取消，视频片段还在。':human(e,'导出失败，请缩短时长或改用新版桌面 Chrome。'),!ctl.signal.aborted);}
      finally{action=null;if(live())update();}
    }
    function close(){
      if(closed)return;
      dock?.remove();guard?.remove();
      closed=true;dismissLibrary();dismissTransition();dismissProject();watch.disconnect();document.removeEventListener('visibilitychange',onVisibility);action?.abort();stop();clips.forEach(dispose);
      if(d.open)d.close();d.remove();
      if(prior?.isConnected)prior.focus({preventScroll:true});
    }
    function click(el){
      const k=el.dataset.cj;
      if(!live())return close();
      if(k==='close')return leave();
      if(panel.open)return editTransition(el);
      if(k==='transition')return openTransition(Math.max(1,index));
      if(k==='project-back')return dismissProject();
      if(k==='project-confirm'&&project.open){
        const file=candidate;dismissProject();return file?loadProject(file):storeProject();
      }
      if(project.open)return;
      if(k==='project-open'){stop();return q('#cjProjectFile').click();}
      if(k==='project-save'&&clips.length)return promptProject();
      if(k==='cancel')return action?.abort();
      if(action)return;
      if(k==='undo')return undo();
      if(k==='local'||k==='add'){stop();return q('#cjPick').click();}
      if(k==='asset'){
        dismissLibrary();return append([assets[el.dataset.index]]);
      }
      if(k==='back')return dismissLibrary();
      if(k==='more')return showLibrary();
      if(k==='save')return save();
      if(k==='play'||k==='all'){
        if(k===playing)return stop();
        stop();return run(k,0);
      }
      stop();
      const clip=current();if(!clip)return;
      if(k==='select')return select(+el.dataset.index,true);
      if(k==='prev'||k==='next')return move(index,index+(k==='prev'?-1:1));
      if(k==='duplicate'||k==='split')return duplicate(k==='split');
      if(['ratio','fit','fill','remove','reset','start','end'].includes(k))remember();
      if(k==='remove'){
        dispose(clip);clips.splice(index,1);
        if(clips.length)clips[0].transition=null;
        if(clips.length)return select(Math.min(index,clips.length-1));
        q('header span').textContent='本机剪辑 · 原片保留';projectName='';
        strip();work.hidden=true;empty.hidden=false;msg('片段已移除，点撤销可找回。');update();button('local').focus();return;
      }
      if(k==='reset'){clip.start=0;clip.end=clip.duration;clip.player.currentTime=0;}
      if(k==='start'||k==='end')clip[k]=sec(clip.player.currentTime);
      if(k==='ratio')ratio=el.dataset.value;
      if(k==='fit'||k==='fill')clip.fill=k==='fill';
      sync();
    }
    d.addEventListener('click',e=>{
      e.stopPropagation();
      const b=e.target.closest('[data-cj]');
      if(b&&!b.disabled)void click(b);
    });
    d.addEventListener('input',e=>{
      e.stopPropagation();if(!live()||action)return;
      const t=e.target;
      if(project.open)return;
      if(t.id==='cjProjectFile'){const file=t.files[0];t.value='';return chooseProject(file);}
      if(t.type==='file'){const files=[...t.files];t.value='';return local(files);}
      if(t.type==='search')return library();
      const clip=current();
      if(!clip)return;
      stop();
      if(t===seek){clip.player.currentTime=seek.valueAsNumber;view();return;}
      if(t.id==='cjFocus'){remember(t);clip.focus=t.valueAsNumber/100;q('.cj-focus output').textContent=t.value+'%';view();return;}
      if(t===start||t===end){
        remember(t);
        clip[t===start?'start':'end']=Number.isFinite(t.valueAsNumber)?sec(t.valueAsNumber):NaN;
        if(t.valueAsNumber>=0&&t.valueAsNumber<=clip.duration)clip.player.currentTime=t===end?Math.max(0,t.valueAsNumber-.04):t.valueAsNumber;
        strip();validate();return;
      }
      if(t===sound){remember();clip.sound=t.checked;clip.player.muted=!t.checked;validate();}
    });
    const tile=t=>t.closest?.('[data-cj=select]');
    d.addEventListener('dragstart',e=>{
      const target=tile(e.target);if(!target||action)return;
      drag=Number(target.dataset.index);e.dataTransfer.setData('application/x-clip-join',String(drag));e.dataTransfer.effectAllowed='move';
    });
    function dragEnd(){drag=-1;d.removeAttribute('data-drop');all('.cj-over').forEach(el=>el.classList.remove('cj-over'));}
    d.addEventListener('dragover',e=>{
      e.preventDefault();e.stopPropagation();if(action)return;
      if(drag<0){d.dataset.drop='true';return;}
      all('.cj-over').forEach(el=>el.classList.remove('cj-over'));tile(e.target)?.classList.add('cj-over');
    });
    d.addEventListener('dragleave',e=>{if(!d.contains(e.relatedTarget))d.removeAttribute('data-drop');});
    d.addEventListener('dragend',dragEnd);
    d.addEventListener('drop',e=>{
      e.preventDefault();e.stopPropagation();
      const from=drag;dragEnd();if(action||!live()||project.open||panel.open||picker.open)return;
      const target=tile(e.target);
      if(from>=0&&target)return move(from,Number(target.dataset.index));
      if(e.dataTransfer.files.length)void local(e.dataTransfer.files);
    });
    d.addEventListener('focusout',()=>{editing=null;});
    d.addEventListener('keydown',e=>{
      e.stopPropagation();
      if(e.key.toLowerCase()==='z'&&(e.metaKey||e.ctrlKey)&&!e.shiftKey&&!project.open&&!picker.open&&!action&&
          !e.target.matches('input:not([type=range])')){
        e.preventDefault();void undo();
      }
    });
    function leave(){return guard?guard.back():close();}
    d.addEventListener('cancel',e=>{e.preventDefault();void leave();});
    d.addEventListener('close',()=>{if(!d.open&&!dock?.parked())close();});
    const onVisibility=()=>{if(document.hidden){if(playing)stop();endLoop();}};
    document.addEventListener('visibilitychange',onVisibility);
    const watch=new MutationObserver(()=>{if(!valid())close();});
    for(const n of [document.body,document.documentElement])watch.observe(n,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    document.body.append(d);library();d.showModal();
    guard=window.CutDock?.guard({d,title:'拼视频',dirty,busy:()=>!!action,close,pause:stop});
    dock=window.CutDock?.attach({
      d,valid,before:button('close'),title:'拼视频',pause:stop,dispose:close,dirty,
      canPark:()=>live()&&!!current()&&!action&&!panel.open&&!project.open&&!picker.open&&drag<0,
      snapshot:async signal=>{
        const time=current().player.currentTime;
        const blob=await port.pack(clips,ratio,index,signal);
        const name=port.safeName(projectName||clips[0].name.replace(/\.[^.]+$/,''))+'.xdcut';
        return {data:{format:1,time},files:[new File([blob],name)]};
      },
      sourceBytes:()=>fileBytes(clips.map(c=>c.file)),
      info:()=>({name:projectName||current().name,canvas:current().player,
        time:current().player.currentTime,duration:current().duration,
        detail:'第 '+(index+1)+' 段 / '+clips.length+' 段 · '+ratio}),
      refresh:()=>{if(live()&&current())view();}
    });
    update();msg('本机文件不会上传。');
    if(options.cutDraft){
      const {data,files}=options.cutDraft;
      if(data?.format!==1||files?.length!==1||!(files[0] instanceof File))msg('这份拼视频草稿不完整。',true);
      else void loadProject(files[0],data);
    }else if(options.projectFile)void chooseProject(options.projectFile);
    else if(options.ranges!==undefined){
      try{void append(rangesFor(options.file,options.ranges));}catch(e){msg(e.message,true);}
    }
    else if(options.files?.length)void local(options.files);
    else if(options.file)void local([options.file]);
    else button('local').focus({preventScroll:true});
  }
  return {open,schedule,rect,checkFiles,clock,rangesFor,divide,effective,phase,blend};
})();
