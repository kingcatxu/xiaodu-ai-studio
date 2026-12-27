// Decode only after the user opens the finder. The source video stays intact.
// Timecodes belong to sampled pictures; these are not exact edit boundaries.
window.FrameFinder=(()=>{
  'use strict';
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
  const pad=(n,width=2)=>String(n).padStart(width,'0');
  function stamp(seconds){
    const ticks=Math.max(0,Math.round((Number(seconds)||0)*100));
    return (ticks>=360000?pad(Math.floor(ticks/360000))+':':'')+
      pad(Math.floor(ticks/6000)%60)+':'+pad(Math.floor(ticks/100)%60)+'.'+pad(ticks%100);
  }
  function samples(duration,center=null){
    if(!Number.isFinite(duration)||duration<=0)throw Error('读不到视频时长。请换一段浏览器能播放的视频。');
    const span=center===null?duration:Math.min(duration,10);
    const start=center===null?0:clamp(center-span/2,0,duration-span);
    const count=clamp(Math.ceil(span*(center===null?2:5)),1,32);
    // Use the middle of each interval. Seeking to exactly duration can show
    // a blank end frame on mobile Safari.
    return Array.from({length:count},(_,i)=>start+(i+.5)*span/count);
  }
  function difference(a,b){
    if(!a||!b||a.length!==b.length||!a.length)return 0;
    let delta=0,changed=0;
    for(let i=0;i<a.length;i+=4){
      const d=(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]))/765;
      delta+=d;
      if(d>.06)changed++;
    }
    const count=a.length/4;
    return (.74*delta+.26*changed)/count;
  }
  function candidates(scores){
    // Use a robust baseline so mild camera drift does not turn every
    // sample into a cut. Rapid motion and flashes can still be marked.
    const sorted=scores.slice(1).sort((a,b)=>a-b);
    const base=sorted.length>=4?sorted[Math.floor(sorted.length*.4)]:0;
    const threshold=clamp(base*1.65+.04,.13,.48);
    return scores.map((score,i)=>i!==0&&score>=threshold&&score>=(scores[i-1]||0)&&score>(scores[i+1]||0));
  }
  function dimensions(width,height){
    if(!Number.isFinite(width)||!Number.isFinite(height)||Math.min(width,height)<1)throw Error('没有读到视频画面。');
    const scale=Math.min(1,4096/Math.max(width,height),Math.sqrt(9000000/(width*height)));
    return {w:Math.max(1,Math.floor(width*scale)),h:Math.max(1,Math.floor(height*scale)),scaled:scale<1};
  }
  function sheetSize(count,portrait){
    const cols=Math.min(count,portrait?5:4),rows=Math.ceil(count/cols);
    const w=portrait?288:360,h=portrait?408:216;
    return {cols,w,h,width:cols*w,height:rows*(h+44)};
  }
  function canvas(w,h){
    const c=document.createElement('canvas');c.width=w;c.height=h;return c;
  }
  function draw(c,source,w,h){
    const ctx=c.getContext('2d',{alpha:false});
    if(!ctx)throw Error('这台设备画面内存不足，请换低分辨率的视频。');
    const scale=Math.min(c.width/w,c.height/h),x=w*scale,y=h*scale;
    ctx.fillStyle='#101824';ctx.fillRect(0,0,c.width,c.height);
    ctx.drawImage(source,(c.width-x)/2,(c.height-y)/2,x,y);
  }
  function sheet(rows){
    if(!rows.length)throw Error('没有可导出的画面。');
    const size=sheetSize(rows.length,rows[0].thumb.height>rows[0].thumb.width);
    const c=canvas(size.width,size.height),ctx=c.getContext('2d',{alpha:false});
    if(!ctx)throw Error('这台设备可用内存不足，请先只看变化再下载。');
    ctx.fillStyle='#101824';ctx.fillRect(0,0,c.width,c.height);
    ctx.font='bold 21px monospace';ctx.textBaseline='middle';ctx.textAlign='center';
    rows.forEach(({thumb,at},i)=>{
      const x=(i%size.cols)*size.w,y=Math.floor(i/size.cols)*(size.h+44);
      ctx.drawImage(thumb,x+2,y+2,size.w-4,size.h-4);
      ctx.fillStyle='#fff';ctx.fillText(stamp(at),x+size.w/2,y+size.h+19);
    });
    return c;
  }
  function png(c){
    return new Promise((resolve,reject)=>c.toBlob(blob=>{
      if(blob)resolve(blob);else reject(Error('这台设备无法导出 PNG，请换一段分辨率更低的视频。'));
    },'image/png'));
  }
  function download(blob,name){
    const url=URL.createObjectURL(blob),link=document.createElement('a');
    link.href=url;link.download=name;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),8000);
  }
  const release=el=>{el.pause();el.removeAttribute('src');el.load();};
  const playbackError=()=>Error('浏览器读不到这段视频。请换一段能播放的 MP4 或 WebM，再试一次。');
  function ready(video,signal){
    return new Promise((resolve,reject)=>{
      const done=error=>{
        clearTimeout(timer);
        for(const key of ['loadeddata','seeked','canplay','error'])video.removeEventListener(key,check);
        signal.removeEventListener('abort',abort);
        if(error)reject(error);else resolve();
      };
      const check=()=>{
        if(video.error)return done(playbackError());
        if(!video.seeking&&video.readyState>=2&&video.videoWidth>0)done();
      };
      const abort=()=>done(Error('已停止。'));
      const timer=setTimeout(()=>done(Error('这处画面加载太久。可换个时间再试，或使用本机视频。')),12000);
      for(const key of ['loadeddata','seeked','canplay','error'])video.addEventListener(key,check);
      signal.addEventListener('abort',abort,{once:true});
      if(signal.aborted)abort();else check();
    });
  }
  async function scan(url,times,signal,progress){
    const video=document.createElement('video');
    video.muted=true;video.playsInline=true;video.preload='auto';
    const tiny=canvas(32,18),ctx=tiny.getContext('2d',{willReadFrequently:true});
    if(!ctx)throw Error('浏览器无法读取画面，可以用播放器手动选帧。');
    const begin=Date.now(),rows=[];
    let previous=null;
    try{
      video.src=url;await ready(video,signal);
      const portrait=video.videoHeight>video.videoWidth;
      for(const at of times){
        if(Date.now()-begin>45000)throw Error('这段视频读取较慢。可选择更短的本机片段，或用播放器手动选帧。');
        video.currentTime=at;
        await ready(video,signal);
        if(signal.aborted)throw Error('已停止。');
        ctx.drawImage(video,0,0,32,18);
        const pixels=ctx.getImageData(0,0,32,18).data;
        const thumb=portrait?canvas(288,408):canvas(360,216);
        draw(thumb,video,video.videoWidth,video.videoHeight);
        rows.push({at,thumb,score:difference(previous,pixels)});
        previous=pixels;progress(rows.length);
      }
      const marks=candidates(rows.map(r=>r.score));
      rows.forEach((r,i)=>{r.changed=marks[i];});
      return rows;
    }finally{release(video);}
  }
  function open({asset,file,valid,confirm,upload,use}){
    if(!valid()||document.getElementById('frameFinder'))return;
    if(file&&(!/\.(mp4|mov|webm)$/i.test(file.name)||!file.size||file.size>512*1024*1024))
      throw Error('请选一段不超过 512 MB 的 MP4、MOV 或 WebM 视频。');
    if(!file&&!/^\/media\/uploads\/[\w.-]+$/.test(asset?.url||''))throw Error('请从本空间选择视频。');
    const name=String((file||asset).name||'视频');
    const base=Array.from(name.replace(/\.[^.]+$/,'').replace(/[\\/:*?"<>|]/g,'_')).slice(0,60).join('')||'视频';
    const d=document.createElement('dialog');d.id='frameFinder';d.setAttribute('aria-labelledby','ffTitle');
    const q=s=>d.querySelector(s);
    const btn=(key,label,img='',extra='')=>'<button type="button" data-ff="'+key+'" '+extra+'>'+(img?icon(img):'')+label+'</button>';
    d.innerHTML='<header><h1 id="ffTitle">'+icon('image')+'找画面</h1><span></span>'+btn('close','','close','aria-label="返回素材库" title="返回素材库"')+'</header>'+
      '<div id="ffNotice" role="status" hidden></div>'+
      '<div class="ff-body"><section class="ff-left" aria-label="当前画面">'+
        '<div class="ff-stage"><video controls playsinline muted preload="auto" aria-label="选帧播放器"></video></div>'+
        '<div class="ff-adjust">'+btn('prev','−0.1 秒','','aria-label="往前调 0.1 秒"')+'<output>00:00.00</output>'+btn('next','+0.1 秒','','aria-label="往后调 0.1 秒"')+'</div>'+
        '<div class="ff-info"><small id="ffSize"></small></div>'+
        '<div class="ff-actions">'+btn('png','下载单帧','download')+btn('post','做图文','image','class="ff-primary" aria-haspopup="dialog"')+'</div>'+
        '<small>单帧保留原片画面。做图文时确认后才上传这张图片。</small>'+
      '</section><section class="ff-right" aria-label="抽样画面">'+
        '<div class="ff-row"><div class="ff-tabs">'+btn('all','全部')+btn('changes','只看变化')+'</div>'+
          btn('sheet','下载总览图','download','title="下载当前列表的时间码总览图"')+'</div>'+
        '<div class="ff-tools">'+btn('scan','扫全片')+btn('near','细看附近 10 秒')+btn('cancel','停止')+'</div>'+
        '<div id="ffProgress" role="status"></div><div id="ffGrid"></div>'+
        '<small>每次最多抽取 32 幅，点缩略图跳转。变化按相邻画面估算，快切可能漏掉，闪光或运动也可能被标记。</small>'+
      '</section></div>';
    q('header span').textContent=(file?'本机 · ':'素材库 · ')+name;
    const video=q('video'),button=key=>q('[data-ff="'+key+'"]');
    const url=file?URL.createObjectURL(file):asset.url;
    const holder=new AbortController();
    let frames=[],changes=false,region='',controller=null,loading=true,saving=false,disposed=false,highlight=null;
    const live=()=>!disposed&&valid()&&d.open;
    const notice=(text='',bad=false)=>{
      const n=q('#ffNotice');n.hidden=!text;n.classList.toggle('ff-error',bad);n.textContent=text;
    };
    const fail=e=>{if(live())notice(e.name==='SecurityError'?'浏览器阻止读取画面，请使用本机视频。':e.name==='TimeoutError'?'图片保存超时，请返回素材库核对后再试。':e.message,true);};
    const list=()=>changes?frames.filter(f=>f.changed):frames;
    function update(){
      const n=frames.filter(f=>f.changed).length;
      for(const key of ['scan','near','prev','next','png','post'])button(key).disabled=saving||loading;
      for(const key of ['scan','near'])button(key).hidden=!!controller;
      button('cancel').hidden=!controller;button('cancel').disabled=saving;
      for(const key of ['all','changes']){
        const selected=key==='changes';
        button(key).disabled=saving||!!controller||!frames.length||(selected&&!n);
        button(key).setAttribute('aria-pressed',String(changes===selected));
        button(key).textContent=(selected?'变化':'全部')+(frames.length?' '+(selected?n:frames.length):'');
      }
      button('near').hidden=!!controller||!Number.isFinite(video.duration)||video.duration<=10;
      button('sheet').disabled=saving||!!controller||!list().length;
      button('close').disabled=saving;
      q('#ffGrid').inert=saving||!!controller;
      video.controls=!saving;
    }
    function mark(){
      const pos=video.currentTime||0;
      q('output').textContent=stamp(pos);
      const rows=frames;
      if(!rows.length)return;
      let best=0;
      for(let i=1;i<rows.length;i++)if(Math.abs(rows[i].at-pos)<Math.abs(rows[best].at-pos))best=i;
      const index=changes?list().indexOf(rows[best]):best;
      const selected=q('#ffGrid').children[index];
      if(highlight===selected)return;
      highlight?.removeAttribute('aria-current');
      selected?.setAttribute('aria-current','true');highlight=selected;
    }
    function gallery(){
      const grid=q('#ffGrid');grid.replaceChildren();
      list().forEach(({thumb,changed,at},i)=>{
        const label=stamp(at),el=document.createElement('button');el.type='button';
        el.dataset.ff='jump';el.dataset.index=String(i);
        el.setAttribute('aria-label','跳到 '+label+(changed?'，画面变化':''));
        const time=document.createElement('span');time.textContent=label;
        thumb.setAttribute('aria-hidden','true');el.append(thumb,time);
        if(changed){const note=document.createElement('b');note.textContent='变化';el.append(note);}
        grid.append(el);
      });
      grid.scrollTop=0;update();mark();
    }
    function seek(t){
      video.pause();video.currentTime=clamp(t,0,Math.max(0,video.duration-.001));mark();
    }
    async function collect(near){
      if(controller||!live()||loading)return;
      const times=samples(video.duration,near?video.currentTime:null);
      const task=new AbortController(),status=q('#ffProgress');
      const label=near?stamp(times[0])+' – '+stamp(times.at(-1)):'全片';
      const progress=i=>{status.textContent='本机抽取中 · '+i+' / '+times.length;};
      controller=task;update();progress(0);
      try{
        const result=await scan(url,times,task.signal,progress);
        if(!live()||task.signal.aborted)return;
        frames=result;region=label;changes=false;
        gallery();
        status.textContent=label+' · '+times.length+' 幅'+(frames.some(r=>r.changed)?'':' · 未检测到明显变化');
      }catch(e){
        if(!live())return;
        status.textContent=region?'已保留上次结果 · '+region:'可以手动选帧或重新扫描。';
        if(!task.signal.aborted)fail(e);
      }finally{controller=null;if(live())update();}
    }
    async function exportFrame(action){
      video.pause();
      if(action==='post'&&document.getElementById('postStudio')?.open){
        notice('已有图文窗口。请先返回图文窗口处理原稿，再选新封面。',true);return;
      }
      let fileToUpload=null,stored=null;
      saving=true;update();
      try{
        if(action==='sheet'){
          const blob=await png(sheet(list()));
          if(live()){download(blob,base+'-画面总览.png');notice('已导出 '+list().length+' 幅带时间码的画面总览。');}
          return;
        }
        await ready(video,holder.signal);
        if(!live())return;
        const {w,h}=dimensions(video.videoWidth,video.videoHeight),c=canvas(w,h),time=stamp(video.currentTime);
        draw(c,video,video.videoWidth,video.videoHeight);
        const blob=await png(c);
        if(!live())return;
        const filename=base+'-'+time.replace(/:/g,'-')+'.png';
        if(action==='png'){
          download(blob,filename);notice('已导出 '+w+' × '+h+' 的 PNG 图片。');return;
        }
        if(!await confirm('用这一帧做图文？','会把 '+time+' 的图片上传到本空间素材库，作为新图文的封面。不会上传本机原片或调用模型。关闭图文后回到这里。','上传单帧并排版')||!live())return;
        fileToUpload=new File([blob],filename,{type:'image/png'});
        notice('正在上传选中的一帧…');
        stored=await upload(fileToUpload);
      }finally{saving=false;if(live())update();}
      if(stored&&live()){
        notice('这一帧已存入素材库。');button('post').focus({preventScroll:true});
        try{await use(stored.id);}
        catch(e){if(live())notice('图片已存入素材库。'+e.message,true);}
      }
    }
    async function act(b){
      const key=b.dataset.ff;
      if(!live())return close();
      if(saving)return;
      if(key==='close')return close();
      if(key==='cancel'){controller?.abort();return;}
      if(loading)return;
      notice();
      if(key==='scan'||key==='near')return collect(key==='near');
      if(key==='all'||key==='changes'){changes=key==='changes';return gallery();}
      if(key==='jump'){
        const frame=list()[Number(b.dataset.index)];
        if(frame)seek(frame.at);
        if(matchMedia('(max-width:680px) and (min-height:491px)').matches)q('.ff-body').scrollTop=0;
        return;
      }
      if(key==='prev'||key==='next')return seek(video.currentTime+(key==='prev'?-.1:.1));
      if(['sheet','png','post'].includes(key))return exportFrame(key);
    }
    function close(){
      if(disposed)return;
      disposed=true;watch.disconnect();controller?.abort();holder.abort();release(video);
      frames=[];if(file)URL.revokeObjectURL(url);
      d.close();d.remove();
    }
    const watch=new MutationObserver(()=>{if(!live())close();});
    d.addEventListener('cancel',e=>{e.preventDefault();if(!saving)close();});
    d.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.key==='Escape'&&!e.isComposing){
        e.preventDefault();if(!e.repeat&&!saving)close();
      }
    });
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('button[data-ff]');
      if(b&&!b.disabled)void act(b).catch(fail);
    });
    for(const type of ['dragover','drop'])d.addEventListener(type,e=>{
      e.preventDefault();e.stopPropagation();
      if(type==='drop')notice('返回素材库，在视频分类下拖入新视频。');
    });
    d.addEventListener('close',close,{once:true});
    video.addEventListener('timeupdate',mark);
    video.addEventListener('seeked',mark);
    document.body.append(d);d.showModal();
    for(const el of [document.body,document.documentElement])watch.observe(el,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    update();button('close').focus({preventScroll:true});
    q('#ffProgress').textContent='正在读取视频…';
    video.src=url;
    void ready(video,holder.signal).then(()=>{
      if(!live())return;
      if(!Number.isFinite(video.duration)||video.duration<=0)throw playbackError();
      const {w,h,scaled}=dimensions(video.videoWidth,video.videoHeight);
      q('#ffSize').textContent='时长 '+stamp(video.duration)+' · '+(scaled?'缩至 ':'单帧 ')+w+' × '+h;
      loading=false;update();return collect(false);
    }).catch(error=>{
      if(!live())return;
      q('#ffProgress').textContent='请返回素材库换一段视频。';fail(error);
    });
  }
  return {open,samples,stamp,difference,candidates,dimensions,sheetSize};
})();
