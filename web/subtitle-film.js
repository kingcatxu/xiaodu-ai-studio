'use strict';
// Caption timestamps stay in integer milliseconds. Layout is shared by preview and MP4 output.
window.SubtitleFilm=(()=>{
  const maxBytes=240*1024*1024;
  const limit=120;
  const styles={
    classic:['白字描边','#fff','#0b0b16'],
    gold:['醒目黄','#ffda47','#12121c'],
    dark:['黑底白字','#fff','','#10121edf'],
    paper:['浅底黑字','#0c1427','','#fffcf0f5']
  };
  function dimensions(w,h){
    if(![w,h].every(x=>Number.isFinite(x)&&x>=96&&x<=8192)||w*h>33554432)throw Error('请换用常规尺寸的视频。');
    const scale=Math.min(1,1920/Math.max(w,h));
    return [w,h].map(x=>Math.round(x*scale/2)*2);
  }
  function validate(cues,seconds){
    if(!Array.isArray(cues)||!cues.length||cues.length>500)throw Error('需要 1 至 500 条字幕。');
    const checks=window.CaptionLab.inspect(cues);
    return cues.map((r,i)=>{
      const err=checks[i].invalid||
        (r.end-r.start<40?'少于一帧，至少需要 0.04 秒':'')||
        (seconds&&r.end>Math.round(seconds*1000)?'超过视频结尾':'');
      if(err)throw Error('第 '+(i+1)+' 条'+err+'，请在字幕精修里调整。');
      return {text:r.text.trim(),start:r.start,end:r.end};
    });
  }
  function active(rows,t){
    let lo=0,hi=rows.length;
    while(lo<hi){
      const m=(lo+hi)>>1;
      if(rows[m].end<=t)lo=m+1;else hi=m;
    }
    return lo<rows.length&&rows[lo].start<=t?lo:-1;
  }
  // Prefer whole words and paired punctuation, then split exceptionally long tokens.
  const clusters=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
  function wrap(text,measure,width){
    const lines=[];
    for(const line of text.split('\n')){
      let rest=clusters?Array.from(clusters.segment(line.trim()),x=>x.segment):Array.from(line.trim());
      while(rest.length){
        let n=0,best=0,used=0;
        for(const x of rest){
          used+=measure(x);if(used>width)break;
          n++;
          if(!/^[，。、。！？，,.;:：；!?”’》）)]/u.test(rest[n]||'')&&!/[“‘《（(]/u.test(x)&&
             !(/[0-9A-Za-z]/u.test(x)&&/[0-9A-Za-z.%％万元年月日]/u.test(rest[n]||'')))best=n;
        }
        if(n<rest.length){
          if(best>=n/2)n=best;
          // When only a short tail would remain, break at a natural pause.
          const threshold=Math.max(3,Math.floor(n*.33));
          for(let i=n-1;i>=threshold;i--){
            if(/[，。！？；：、,.!?]/u.test(rest[i-1])&&measure(rest.slice(i).join(''))<=width){n=i;break;}
          }
        }
        while(n&&measure(rest.slice(0,n).join(''))>width)n--;
        if(!n)return null;
        const row=rest.splice(0,n).join('').trim();
        if(row)lines.push(row);
        if(lines.length>4)return null;
      }
    }
    return lines.length?lines:null;
  }
  const font=px=>'bold '+px+'px "Microsoft YaHei","PingFang SC",sans-serif';
  function layout(ctx,w,h,rows,options){
    const base=Math.min(w,h),max=base*options.size/100;
    let reduced=0;
    const blocks=rows.map(({text},index)=>{
      const min=Math.round(base*.036);
      for(let px=Math.round(max);px>=min;px-=1){
        ctx.font=font(px);
        const measure=t=>ctx.measureText(t).width;
        const lines=wrap(text,measure,w*.86);
        if(!lines||lines.length*px*1.36>h*.37)continue;
        if(px<Math.round(max))reduced++;
        const step=px*1.36,height=step*lines.length;
        const top=Math.min(h*.94-height,Math.max(h*.06,h*options.position/100-height/2));
        return {px,step,top,lines:lines.map(t=>[t,measure(t)])};
      }
      throw Error('第 '+(index+1)+' 条太长，拆成短句再试。');
    });
    return {blocks,reduced};
  }
  function paint(ctx,w,block,kind){
    const [,ink,edge,bg]=styles[kind];
    const {px,step,top,lines}=block;
    ctx.save();ctx.font=font(px);ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineJoin='round';ctx.lineWidth=Math.max(1,px*.13);
    lines.forEach(([line,width],i)=>{
      const y=top+step*(i+.5);
      if(bg){
        ctx.fillStyle=bg;ctx.beginPath();
        ctx.roundRect((w-width)/2-px*.32,y-step*.49,width+px*.64,step*.98,px*.18);ctx.fill();
      }
      if(edge){ctx.strokeStyle=edge;ctx.strokeText(line,w/2,y);}
      ctx.fillStyle=ink;ctx.fillText(line,w/2,y);
    });
    ctx.restore();
  }
  const btn=(id,title,attrs='')=>'<button type="button" data-sf="'+id+'" '+attrs+'>'+title+'</button>';
  const slider=(id,label,min,max,initial)=>'<label class="sf-slider">'+label+'<input id="sf'+id+'" type="range" min="'+min+'" max="'+max+'" value="'+initial+'" aria-label="'+label+'"><output>'+initial+'%</output></label>';
  const markup=()=>'<header><h2 id="sfTitle">字幕压片</h2><small>本机制作 · 原片保留</small>'+btn('close','×','aria-label="关闭字幕压片"')+'</header>'+
    '<input id="sfSrt" type="file" accept=".srt" hidden><input id="sfFilm" type="file" accept="video/*,.mov,.webm,.mp4" hidden>'+
    '<main><section class="sf-screen">'+
      '<div class="sf-stage"><canvas hidden aria-label="带字幕的效果预览"></canvas>'+
      '<div class="sf-empty"><b>字</b><h3>把字幕放进画面里</h3><p>字幕会跟着视频走，下载后直接播放。</p>'+
        btn('pick','选择本机视频')+'<small>最长 120 秒 · 240 MB 以内</small></div></div>'+
      '<div class="sf-bar" hidden>'+btn('play','播放')+'<input id="sfTime" type="range" aria-label="播放位置" min="0" max="1" value="0" step="0.01"><time></time></div>'+
    '</section><aside><div class="sf-files">'+btn('video','选择视频')+btn('import','导入 SRT')+'</div>'+
      '<p id="sfMeta"></p><section><div class="sf-row"><h3>看这一句</h3><span id="sfIndex"></span>'+btn('prev','上一句')+btn('next','下一句')+'</div>'+
      '<p id="sfText"></p></section>'+
      '<section><h3>字幕样式</h3><div class="sf-styles">'+
        Object.entries(styles).map(([key,[name]])=>btn('style','<strong aria-hidden="true">好看</strong>'+name,'data-style="'+key+'"')).join('')+
      '</div>'+slider('Size','字号',4,9,6)+slider('Position','高低',10,90,81)+
      '<div class="sf-row"><label><input type="checkbox" checked id="sfAudio">保留原声</label>'+btn('reset','恢复默认')+'</div></section>'+
      '<small>导出后字幕不能单独关掉。原片已有字幕时请避开重叠。需要改字或调时间，先用「字幕精修」。</small></aside></main>'+
    '<footer><span role="status" id="sfMessage"></span>'+btn('cancel','取消导出','hidden')+btn('save','导出 MP4','disabled')+'</footer>';
  function open(ctx={}){
    const space=document.documentElement.dataset.spaceId;
    const valid=()=>space===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!ctx.valid||ctx.valid());
    if(!valid()||document.getElementById('subtitleFilm'))return;
    const d=document.createElement('dialog');
    d.id='subtitleFilm';d.setAttribute('aria-labelledby','sfTitle');d.innerHTML=markup();
    const q=s=>d.querySelector(s),b=k=>q('[data-sf="'+k+'"]'),live=()=>d.open&&valid();
    const canvas=q('canvas'),p=canvas.getContext('2d',{alpha:false}),time=q('#sfTime');
    const msg=(t,error=false)=>{q('#sfMessage').textContent=t;q('#sfMessage').classList.toggle('sf-error',error);};
    let rows=[],video,blob,job,raf,settings,kind='classic',pos=0,blocks,name=ctx.title||'视频',ready=false;
    const sayError=e=>msg(e?.message||'处理失败，请换一个视频。',true);
    const stop=()=>{cancelAnimationFrame(raf);video?.pause();b('play').textContent='播放';};
    const release=v=>{if(v){v.pause();URL.revokeObjectURL(v.src);v.removeAttribute('src');v.load();}};
    const watch=new MutationObserver(()=>{if(!live())close();});
    function close(){
      if(!d.isConnected)return;
      stop();watch.disconnect();job?.abort();
      window.removeEventListener('pagehide',close);
      release(video);video=blob=null;if(d.open)d.close();d.remove();
    }
    function cursor(){
      q('#sfIndex').textContent=rows.length?pos+1+' / '+rows.length:'';
      q('#sfText').textContent=rows[pos]?.text||'请选择 UTF-8 的 SRT 字幕文件，最多 500 条、1 MB。';
      b('prev').disabled=!!job||!pos;b('next').disabled=!!job||pos>=rows.length-1;
    }
    function render(){
      if(!video||!live())return;
      const t=video.currentTime,ms=Math.round(t*1000);
      const n=active(rows,ms);
      if(n!==-1&&pos!==n){pos=n;cursor();}
      time.value=t;q('time').textContent=t.toFixed(1)+' / '+video.duration.toFixed(1)+' 秒';
      if(video.readyState<2)return;
      p.drawImage(video,0,0,canvas.width,canvas.height);
      if(blocks?.[n])paint(p,canvas.width,blocks[n],kind);
    }
    function sync(){
      const {width:w,height:h}=canvas;
      ready=false;blocks=null;
      q('.sf-empty').hidden=!!video;
      q('.sf-bar').hidden=canvas.hidden=!video;
      b('video').textContent=video?'换视频':'选择视频';
      b('import').textContent=rows.length?'换字幕':'导入 SRT';
      q('#sfMeta').textContent=(video?w+' × '+h+' · '+video.duration.toFixed(1)+' 秒':'最长 120 秒 · 240 MB 以内')+(rows.length?' · '+rows.length+' 条字幕':'');
      for(const el of d.querySelectorAll('[data-style]'))el.setAttribute('aria-pressed',String(el.dataset.style===kind));
      for(const el of d.querySelectorAll('.sf-slider input'))el.nextElementSibling.textContent=el.value+'%';
      settings={position:+q('#sfPosition').value,size:+q('#sfSize').value};
      cursor();
      if(!video||!rows.length)msg(!video?'选视频后看实际效果':'再导入一份 SRT 字幕。');
      else try{
        validate(rows,video.duration);
        const plan=layout(p,w,h,rows,settings);
        blocks=plan.blocks;ready=true;
        const audio=q('#sfAudio').checked?'原声随片导出（如有）':'无声版';
        msg((ctx.estimated?'估时字幕，请核对时间。':'')+(plan.reduced?plan.reduced+' 条长句已缩小字号。':'')+audio);
      }catch(e){sayError(e);}
      b('save').disabled=!!job||!ready;
      render();
    }
    function locate(i){
      stop();pos=i;cursor();
      if(video&&rows[i])video.currentTime=Math.min(video.duration,rows[i].start/1000);
    }
    function busy(mode){
      for(const el of d.querySelectorAll('input,button:not([data-sf=close],[data-sf=cancel])'))el.disabled=!!mode;
      b('cancel').hidden=mode!=='export';b('save').hidden=!b('cancel').hidden;
      if(!mode){cursor();b('save').disabled=!ready;}
    }
    async function run(mode,fn){
      if(job||!live())return;
      stop();job=new AbortController();busy(mode);
      try{await fn(job.signal);}
      catch(e){if(live())job.signal.aborted?msg(job.signal.reason==='timeout'?'读取超时，请检查视频。':'已取消，原片不变。'):sayError(e);}
      finally{job=null;if(live())busy('');}
    }
    async function load(file,url){
      return run('load',async signal=>{
        msg('正在读取视频…');
        const v=document.createElement('video');v.playsInline=true;v.preload='auto';
        const timer=setTimeout(()=>job?.abort('timeout'),60000);
        try{
          const data=file||await window.Reframe.readVideo(url,signal);
          if(!(data instanceof Blob)||!data.size||data.size>maxBytes)throw Error('请选 240 MB 以内的视频。');
          signal.throwIfAborted();
          await new Promise((resolve,reject)=>{
            v.onloadeddata=resolve;v.onerror=()=>reject(Error('读不到画面，请换用 H.264 的 MP4。'));
            signal.addEventListener('abort',()=>reject(signal.reason),{once:true});v.src=URL.createObjectURL(data);
          });
          if(!live()||signal.aborted)return;
          if(!(v.duration>=.2&&v.duration<=limit))throw Error('请选择 0.2 至 120 秒的视频。');
          const [w,h]=dimensions(v.videoWidth,v.videoHeight);
          release(video);video=v;blob=data;name=file?.name||ctx.title||'视频';
          canvas.width=w;canvas.height=h;time.max=v.duration;
          v.muted=!q('#sfAudio').checked;
          v.onseeked=render;v.onended=()=>{stop();render();};
          locate(0);sync();
        }finally{
          clearTimeout(timer);v.onloadeddata=v.onerror=null;
          if(v!==video)release(v);
        }
      });
    }
    function save(){
      if(!ready)return;
      return run('export',async signal=>{
        const burn={dimensions:[canvas.width,canvas.height],paint(ctx,t){
          const block=blocks[active(rows,t)];
          if(block)paint(ctx,canvas.width,block,kind);
        }};
        msg('正在准备画面和音轨…');
        const data=await window.Reframe.encode(blob,{start:0,end:video.duration,duration:video.duration,include:q('#sfAudio').checked,burn},
          signal,n=>{if(live())msg('压入字幕 · '+n+'%');});
        if(!live()||signal.aborted)return;
        const link=document.createElement('a');
        link.download=String(name).replace(/\.[a-z0-9]{2,4}$/i,'').replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/gu,'_').slice(0,72)+'-带字幕.mp4';
        link.href=URL.createObjectURL(data);d.append(link);link.click();link.remove();
        setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        if(live())window.CutSuite?.keep?.(data,link.download,'subtitle-film');
        msg('已发起下载 · '+(data.size/1048576).toFixed(1)+' MB');
      });
    }
    function tick(){
      if(!live()||video.paused)return;
      render();raf=requestAnimationFrame(tick);
    }
    function update(){
      if(video)video.muted=!q('#sfAudio').checked;
      sync();
    }
    d.addEventListener('click',e=>{
      e.stopPropagation();
      const el=e.target.closest('button[data-sf]');if(!el||el.disabled)return;
      const key=el.dataset.sf;
      if(key==='close'||!live())return close();
      if(key==='cancel')return job?.abort();
      if(job)return;
      if(key==='play'){
        if(!video.paused)return stop();
        b('play').textContent='暂停';
        video.play().then(tick).catch(()=>{if(live()&&!job){stop();msg('播放已中断，请再试。');}});
        return;
      }
      if(key==='prev'||key==='next')return locate(pos+(key==='prev'?-1:1));
      if(key==='save')return save();
      if(key==='video'||key==='pick'){stop();return q('#sfFilm').click();}
      if(key==='import'){stop();return q('#sfSrt').click();}
      if(key==='style')kind=el.dataset.style;
      if(key==='reset'){kind='classic';q('#sfSize').value=6;q('#sfPosition').value=81;}
      update();
    });
    q('#sfTime').oninput=()=>{stop();video.currentTime=time.valueAsNumber;};
    for(const el of d.querySelectorAll('.sf-slider input,#sfAudio'))el.oninput=update;
    q('#sfFilm').onchange=e=>{
      const file=e.target.files[0];e.target.value='';
      if(file)void load(file);
    };
    q('#sfSrt').onchange=e=>{
      const file=e.target.files[0];e.target.value='';
      if(!file)return;
      void run('load',async signal=>{
        if(file.size>1048576)throw Error('请选择 1 MB 以内的 SRT。');
        const cues=validate(window.CaptionLab.parse(await file.text()));
        if(!live()||signal.aborted)return;
        rows=cues;locate(0);sync();
      });
    };
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('cancel',e=>{e.preventDefault();if(job)job.abort();else close();});
    d.addEventListener('close',close);
    window.addEventListener('pagehide',close);
    document.body.append(d);d.showModal();
    for(const el of [document.body,document.documentElement])watch.observe(el,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    sync();
    try{
      if(ctx.cues?.length){rows=validate(ctx.cues);sync();}
      if(ctx.file||ctx.url)void load(ctx.file,ctx.url);
      else b('pick').focus({preventScroll:true});
    }catch(e){sayError(e);}
    return {close};
  }
  return {open,active,validate,dimensions,wrap,layout,paint};
})();
