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
  function checkFiles(items){
    if(!items.length||items.length>8)throw Error('最多拼 8 段，请减少文件数。');
    if(items.some(f=>!Number.isFinite(f?.size)||f.size<=0||f.size>240*MB))throw Error('文件要有内容，每段不超过 240 MB。');
    if(items.reduce((a,f)=>a+f.size,0)>360*MB)throw Error('原片合计不超过 360 MB，请先删减几段。');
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
              signal.throwIfAborted();paint(ctx,frame,c.fill,c.focus);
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
      const thumb=document.createElement('canvas');thumb.width=168;thumb.height=98;
      paint(thumb.getContext('2d'),v,true);
      signal.throwIfAborted();v.muted=!audio;
      return Object.assign(clip,{duration,end:duration,sound:audio,audio,thumb:thumb.toDataURL('image/jpeg',.78)});
    }catch(e){dispose(clip);throw e;}
    finally{input?.dispose();}
  }
  function open(options={}){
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
      '<input type="file" id="cjPick" multiple accept="video/*,.mp4,.mov,.webm,.m4v" hidden>'+
      '<main class="cj-empty"><section class="cj-in"><div class="cj-art" aria-hidden="true"><i></i><i>'+icon('play')+'</i><i></i></div>'+
      '<h3>把几段视频拼成一条</h3><p>按顺序选片，或直接拖进来。<br>每段都能单独剪掉开头和结尾。</p>'+
      btn('local',icon('plus')+'选择本机视频')+'<small>最多 8 段 · 每段 ≤ 240 MB，合计 ≤ 360 MB<br>单段最长 5 分钟，可导出 120 秒</small></section>'+
      '<section class="cj-files"><h3>从当前空间选</h3><input type="search" aria-label="查找空间视频" placeholder="输入片名查找" maxlength="72"><div></div></section></main>'+
      '<main class="cj-work" hidden><section class="cj-left"><div class="cj-stage"><canvas aria-label="拼接预览"></canvas></div>'+
      '<div class="cj-bar">'+btn('play','播放')+'<input id="cjSeek" type="range" aria-label="原片播放进度" min="0" step=".001">'+
      '<time></time>'+btn('all','连播')+'</div></section>'+
      '<section class="cj-panel"><h3>成片比例</h3><div class="cj-ratios">'+Object.keys(sizes).map(k=>btn('ratio','<i style="aspect-ratio:'+k.replace(':','/')+'"></i>'+k,'data-value="'+k+'"')).join('')+'</div>'+
      '<h3 class="cj-line"><span id="cjNum"></span><span id="cjName"></span></h3>'+
      '<div class="cj-tools">'+btn('prev','前移')+btn('next','后移')+btn('remove','移除')+btn('reset','选整段')+'</div>'+
      '<div class="cj-times">'+time('start','开始')+time('end','结束')+'</div>'+
      '<div id="cjRange" aria-hidden="true"><i></i></div>'+
      '<div class="cj-options">'+btn('fit','完整显示')+btn('fill','铺满取景')+'<label><input id="cjSound" type="checkbox"><span>保留原声</span></label></div>'+
      '<label class="cj-focus" hidden><span></span><input type="range" min="0" max="100" step="1" id="cjFocus"><output></output></label></section>'+
      '<section class="cj-list"><div class="cj-line"><h3>片段顺序 <small id="cjCount"></small></h3>'+
      btn('more','空间视频')+btn('add',icon('plus')+'加视频')+'</div><div id="cjStrip"></div></section></main>'+
      '<footer><div><strong id="cjTotal"></strong><p id="cjMsg" role="status"></p></div>'+
      btn('back','返回剪辑','hidden')+btn('cancel','取消','hidden')+btn('save',icon('download')+'导出 MP4','class="cj-save" hidden')+'</footer>';
    const assets=(options.assets||[]).filter(a=>a.kind==='video'&&/^\/media\/(?:uploads|outputs|seed)\/[^\\?#%]+$/.test(a.url)&&!a.url.includes('..'));
    const clips=[],work=q('.cj-work'),empty=q('.cj-empty'),canvas=q('canvas'),ctx=canvas.getContext('2d',{alpha:false});
    const start=q('#cjstart'),end=q('#cjend'),seek=q('#cjSeek'),sound=q('#cjSound');
    const msg=(t,error=false)=>{q('#cjMsg').textContent=t;q('#cjMsg').classList.toggle('cj-error',error);};
    let index=0,ratio='9:16',action=null,closed=false,playing='',raf=0,drag=-1;
    const live=()=>!closed&&d.open&&valid(),current=()=>clips[index];
    const view=()=>{
      const clip=current();
      if(!clip)return;
      const v=clip.player;
      if(v.readyState>=2)paint(ctx,v,clip.fill,clip.focus);
      seek.value=v.currentTime;
      q('time').textContent=clock(v.currentTime)+' / '+clock(clip.duration);
    };
    function stop(){
      playing='';current()?.player.pause();cancelAnimationFrame(raf);
      button('play').textContent='播放';button('all').textContent='连播';
    }
    function update(){
      const used=!!clips.length&&!work.hidden;
      empty.inert=work.inert=!!action;
      button('cancel').hidden=!action;button('save').hidden=!!action||!used;button('back').hidden=!!action||used||!clips.length;
      button('project-open').disabled=!!action;
      button('project-save').hidden=!clips.length;
      button('project-save').disabled=!!action;
      q('#cjTotal').hidden=!used;
    }
    function validate(){
      let hint='';
      const clip=current(),total=q('#cjTotal'),[w,h]=sizes[ratio];
      try{
        const plan=schedule(clips);
        total.textContent=plan.seconds+' 秒 · '+w+' × '+h;
        if(clips.length<2)hint='再加一段就能拼了。';
        msg(hint||(clips.some(c=>c.sound)?'保留勾选的原声 · 最长 120 秒':'将导出无声视频 · 最长 120 秒'));
      }catch(e){hint=e.message;total.textContent='请调整选段';msg(hint,true);}
      button('save').disabled=!!hint;
      button('all').disabled=!!hint;
      button('play').disabled=!(clip.start>=0&&clip.end<=clip.duration&&clip.end-clip.start>=.19999);
      const bar=q('#cjRange i');
      bar.hidden=button('play').disabled;
      if(!bar.hidden){
        bar.style.left=(clip.start/clip.duration*100)+'%';
        bar.style.width=((clip.end-clip.start)/clip.duration*100)+'%';
      }
      return !hint;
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
      stop();index=i;const c=current();
      c.player.currentTime=Number.isFinite(c.start)&&c.start>=0&&c.start<c.duration?c.start:0;
      sync();if(focus)all('[data-cj=select]')[i]?.focus({preventScroll:true});
    }
    function move(from,to){
      if(from===to||from<0||to<0||from>=clips.length||to>=clips.length)return;
      stop();clips.splice(to,0,clips.splice(from,1)[0]);select(to);
    }
    async function run(mode,i){
      if(!live()||action)return;
      if(mode==='all'&&!validate())return;
      if(mode==='all')select(i);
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
          if(mode==='all'&&index+1<clips.length)void run(mode,index+1);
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
          const file=await getBlob(item,signal);
          signal.throwIfAborted();
          checkFiles([...clips,...pending].map(c=>c.file).concat(file));
          const clip=await inspect(file,String(item.name||'视频'),signal);
          clip.player.onseeked=()=>{if(live()&&current()===clip)view();};
          pending.push(clip);
        }
        signal.throwIfAborted();if(!live())return;
        index=clips.length;clips.push(...pending.splice(0));
        if(!index){
          const v=current().player,aspect=v.videoWidth/v.videoHeight;
          ratio=Object.keys(sizes).sort((a,b)=>Math.abs(aspect-sizes[a][0]/sizes[a][1])-Math.abs(aspect-sizes[b][0]/sizes[b][1]))[0];
        }
        back();
      }catch(e){
        if(live())msg(signal.aborted?signal.reason==='timeout'?'读取超时，原列表不变。':'已取消添加。':
          '第 '+(pending.length+1)+' 段，'+human(e,'读不到文件，请检查格式或大小。')+' 本次没有添加。',true);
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
      const bytes=clips.reduce((n,c)=>n+c.file.size,0);
      q('#cjProjectTitle').textContent=opening?'打开另一份工程？':'保存拼视频工程';
      q('#cjProjectInfo').textContent=opening?'打开「'+port.safeName(file.name)+'」会替换正在剪的 '+clips.length+' 段。想保留现在的改动，请先返回并保存工程。':
        clips.length+' 段原片 · 约 '+(bytes/MB).toFixed(1)+' MB · '+ratio;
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
        q('header span').textContent=projectName;
        msg('已发起工程下载 · '+(data.size/MB).toFixed(1)+' MB。请检查本机下载列表。');
      }catch(e){
        if(live())msg(ctl.signal.aborted?'已取消，原片还在。':human(e,'保存失败，请检查原片文件。'),!ctl.signal.aborted);
      }finally{action=null;if(live())update();}
    }
    async function loadProject(file){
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
          clip.player.onseeked=()=>{if(live()&&current()===clip)view();};
          port.apply(clip,item);
        }
        signal.throwIfAborted();if(!live())return;
        // Commit only after *all* slices have been decoded and matched to the edit list.
        clips.forEach(dispose);clips.splice(0,clips.length,...pending.splice(0));
        index=data.index;ratio=data.ratio;
        projectName=port.safeName(file.name);q('header span').textContent=projectName;
        back();work.scrollTop=0;
        if(!q('#cjMsg').classList.contains('cj-error'))msg('已打开 '+clips.length+' 段，顺序、时间、取景和原声设置都在。');
      }catch(e){
        if(live())msg((signal.aborted?signal.reason==='timeout'?'读取超时。':'已取消。':human(e,'工程无法打开，请换一个文件。'))+(clips.length?' 原剪辑保留。':''),true);
      }finally{
        clearTimeout(timeout);pending.forEach(dispose);action=null;
        if(live())update();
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
      closed=true;dismissProject();watch.disconnect();document.removeEventListener('visibilitychange',onVisibility);action?.abort();stop();clips.forEach(dispose);
      if(d.open)d.close();d.remove();
      if(prior?.isConnected)prior.focus({preventScroll:true});
    }
    function click(el){
      const k=el.dataset.cj;
      if(k==='close'||!live())return close();
      if(k==='project-back')return dismissProject();
      if(k==='project-confirm'&&project.open){
        const file=candidate;dismissProject();return file?loadProject(file):storeProject();
      }
      if(project.open)return;
      if(k==='project-open'){stop();return q('#cjProjectFile').click();}
      if(k==='project-save'&&clips.length)return promptProject();
      if(k==='cancel')return action?.abort();
      if(action)return;
      if(k==='local'||k==='add'){stop();return q('#cjPick').click();}
      if(k==='asset')return append([assets[el.dataset.index]]);
      if(k==='back')return back();
      if(k==='more'){
        stop();work.hidden=true;empty.hidden=false;msg('选择要追加的视频。');update();
        q('.cj-files input').value='';library();q('.cj-files input').focus();return;
      }
      if(k==='save')return save();
      if(k==='play'||k==='all'){
        if(k===playing)return stop();
        stop();return run(k,0);
      }
      stop();
      const clip=current();if(!clip)return;
      if(k==='select')return select(+el.dataset.index,true);
      if(k==='prev'||k==='next')return move(index,index+(k==='prev'?-1:1));
      if(k==='remove'){
        dispose(clip);clips.splice(index,1);
        if(clips.length)return select(Math.min(index,clips.length-1));
        q('header span').textContent='本机剪辑 · 原片保留';projectName='';
        work.hidden=true;empty.hidden=false;msg('');update();button('local').focus();return;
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
      if(t.id==='cjFocus'){clip.focus=t.valueAsNumber/100;q('.cj-focus output').textContent=t.value+'%';view();return;}
      if(t===start||t===end){
        clip[t===start?'start':'end']=Number.isFinite(t.valueAsNumber)?sec(t.valueAsNumber):NaN;
        if(t.valueAsNumber>=0&&t.valueAsNumber<=clip.duration)clip.player.currentTime=t===end?Math.max(0,t.valueAsNumber-.04):t.valueAsNumber;
        strip();validate();return;
      }
      if(t===sound){clip.sound=t.checked;clip.player.muted=!t.checked;validate();}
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
      const from=drag;dragEnd();if(action||!live()||project.open)return;
      const target=tile(e.target);
      if(from>=0&&target)return move(from,Number(target.dataset.index));
      if(e.dataTransfer.files.length)void local(e.dataTransfer.files);
    });
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('cancel',e=>{e.preventDefault();if(action)action.abort();else close();});
    d.addEventListener('close',close);
    const onVisibility=()=>{if(document.hidden&&playing)stop();};
    document.addEventListener('visibilitychange',onVisibility);
    const watch=new MutationObserver(()=>{if(!valid())close();});
    for(const n of [document.body,document.documentElement])watch.observe(n,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    document.body.append(d);library();d.showModal();update();msg('本机文件不会上传。');
    if(options.projectFile)void chooseProject(options.projectFile);
    else if(options.files?.length)void local(options.files);else button('local').focus({preventScroll:true});
  }
  return {open,schedule,rect,checkFiles,clock};
})();
