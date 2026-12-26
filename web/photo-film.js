'use strict';
window.PhotoFilm=(()=>{
  const mb=1024*1024;
  const sec=n=>Number(n.toFixed(2))+' 秒';
  const number=n=>String(n).padStart(2,'0');
  const clock=t=>number(Math.floor(t/60))+':'+number(Math.floor(t%60))+'.'+number(Math.round(t*100)%100);
  const formats=['image/jpeg','image/png','image/webp'];
  function validate(files,count){
    if(!files.length||files.length+count>12)throw Error('每次最多 12 张，请减少照片后再试。');
    if(files.some(f=>!formats.includes(f.type)||!f.size||f.size>12*mb))throw Error('请选择单张不超过 12 MB 的 JPG、PNG 或 WebP。');
  }
  async function photo(file){
    let img;
    try{
      img=await createImageBitmap(file);
      const c=document.createElement('canvas');
      const ratio=Math.min(1,2160/Math.max(img.width,img.height));
      c.width=Math.max(1,Math.round(img.width*ratio));c.height=Math.max(1,Math.round(img.height*ratio));
      const ctx=c.getContext('2d');ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,c.width,c.height);
      return c;
    }catch{throw Error('有照片打不开，请换一张。');}
    finally{img?.close();}
  }
  async function voiceBuffer(file){
    if(!file?.size||file.size>25*mb)throw Error('旁白请用 25 MB 以内的音频。');
    const decoder=new OfflineAudioContext(2,1,48000);
    let value;
    try{value=await decoder.decodeAudioData(await file.arrayBuffer());}
    catch{throw Error('无法读取这段旁白，请换成 MP3 或 WAV。');}
    if(value.duration>120||value.duration<.5||value.numberOfChannels>2)throw Error('旁白请用 0.5 至 120 秒的单声道或双声道音频。');
    return value;
  }
  function open(ctx){
    if(document.getElementById('photoFilm')||!ctx.valid())return;
    const enc=window.PhotoEncoder,{fps}=enc,icon=ctx.icon;
    const pane=document.createElement('dialog');pane.id='photoFilm';pane.setAttribute('aria-labelledby','pfName');
    const q=s=>pane.querySelector(s),all=s=>[...pane.querySelectorAll(s)];
    const btn=(a,text,attr='')=>'<button type="button" data-pf="'+a+'" '+attr+'>'+text+'</button>';
    const pic=(a,label,id)=>btn(a,icon(id),'aria-label="'+label+'" title="'+label+'"');
    const groups=(a,values)=>'<div class="pf-switch">'+values.map(([key,label])=>btn(a,label,'data-key="'+key+'"')).join('')+'</div>';
    const control=a=>q('[data-pf="'+a+'"]');
    const post=ctx.post||null;
    let index=0,ratio=post?.ratio||'9:16',fade=true,rows=[],plan=enc.timing([]),audio=null,source,voice=null;
    let ratioChosen=!!post,busy='',exporting,frame=0,playing=false,raf=0,dirty=false,closed=false,asking=false,run=0;
    const sourceSpace=document.documentElement.dataset.spaceId;
    const currentSpace=()=>ctx.valid()&&sourceSpace===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed');
    const live=()=>!closed&&pane.open&&currentSpace();
    pane.innerHTML='<header><span>'+icon('video')+'</span><h2 id="pfName">照片成片</h2><small>本机制作 · 不上传</small>'+
      pic('close','关闭照片成片','close')+'</header>'+
      '<p role="status" id="pfNote" hidden></p>'+
      '<main><article><section class="pf-stage"><canvas id="pfView" aria-label="视频画面预览" hidden></canvas>'+
        '<div class="pf-empty"><div>'+icon('image')+'</div><strong>照片排好，配上你的声音</strong><p>一次最多 12 张 · 单张 12 MB 以内</p>'+
        btn('pick','选择本机照片','class="pf-go"')+'</div></section>'+
        '<div class="pf-controls">'+btn('play',icon('play'),'aria-label="播放预览"')+
        '<input type="range" id="pfSeek" min="0" value="0" step="1" aria-label="预览播放进度"><time></time></div>'+
        '<div class="pf-title"><h3>画面顺序 <small id="pfCount"></small></h3>'+btn('add',icon('plus')+'添加照片')+'</div>'+
        '<div class="pf-rail" aria-label="画面顺序"></div></article>'+
        '<aside><section><div class="pf-title"><h3>画幅</h3><small id="pfSize"></small></div>'+
        groups('ratio',Object.keys(enc.ratios).map(k=>[k,k]))+
        '<div class="pf-title"><h3>切换画面</h3>'+groups('fade',[['off','直切'],['on','叠化']])+'</div></section>'+
        '<section class="pf-slide"><div class="pf-title"><h3 id="pfAt">当前照片</h3><div class="pf-actions">'+
        pic('left','前移一张','undo')+pic('right','后移一张','redo')+pic('delete','移除当前画面','trash')+'</div></div>'+
        '<div class="pf-title"><label for="pfTime">停留秒数</label><input type="number" id="pfTime" min="0.5" step=".05" max="120" inputmode="decimal">'+
        btn('all','应用到全部')+'</div>'+
        '<div class="pf-title"><h3>画面适配</h3>'+groups('fit',[['in','完整'],['out','铺满']])+'</div>'+
        '<label id="pfFocusRow">取景位置<input id="pfFocus" type="range" min="0" max="100" aria-label="画面取景位置"></label></section>'+
        '<section><div class="pf-title"><h3>旁白</h3>'+btn('audio','选本机音频')+'</div>'+
        '<small id="pfSound">可选 · 最长 120 秒，25 MB 以内</small>'+
        '<div class="pf-title" id="pfSoundButtons">'+btn('fit-voice','按旁白均分时长')+btn('mute','移除旁白')+'</div></section></aside></main>'+
      '<footer><div><strong id="pfTotal"></strong><small id="pfInfo">本页临时编辑 · 最长 120 秒</small></div>'+
        btn('export',icon('download')+'导出 MP4','class="pf-go"')+btn('stop','取消导出','hidden')+'</footer>'+
      '<input hidden type="file" multiple accept="image/png,image/webp,image/jpeg" id="pfPhotos">'+
      '<input hidden type="file" accept="audio/*" id="pfAudio">';
    document.body.append(pane);pane.showModal();
    const canvas=q('#pfView'),surface=canvas.getContext('2d',{alpha:false}),seek=q('#pfSeek');
    const note=(text='',bad=false)=>{const el=q('#pfNote');el.hidden=!text;el.textContent=text;el.classList.toggle('pf-alert',bad);};
    function freeze(state=''){
      busy=state;q('main').inert=!!state;control('export').hidden=state==='export';
      control('stop').hidden=state!=='export';control('export').disabled=!!state||!rows.length;
      control('close').disabled=state==='export';
    }
    function renderFrame(n,follow=false){
      frame=n;const active=enc.draw(surface,plan,n,fade&&follow);
      seek.value=n;
      q('time').textContent=clock(n/fps)+' / '+clock(plan.seconds);
      if(follow&&active!==index&&active>=0){index=active;sync();}
    }
    function sync(){
      const item=rows[index];
      if(!item)return;
      for(const b of all('.pf-rail button')){
        const active=Number(b.dataset.key)===index;
        b.setAttribute('aria-pressed',String(active));
        if(active){
          const rail=b.parentNode;
          const y=b.offsetTop;
          if(y<rail.scrollTop||y+b.offsetHeight>rail.scrollTop+rail.clientHeight)rail.scrollTop=y;
          const x=b.offsetLeft;
          if(x<rail.scrollLeft||x+b.offsetWidth>rail.scrollLeft+rail.clientWidth)
            rail.scrollLeft=x-(rail.clientWidth-b.offsetWidth)/2;
        }
      }
      q('#pfAt').textContent='第 '+(index+1)+' 张';q('#pfTime').value=item.frames/fps;
      q('#pfFocusRow').hidden=item.fit;q('#pfFocus').value=item.focus;
      control('left').disabled=index===0;control('right').disabled=index===rows.length-1;
      all('[data-pf=fit]').forEach(b=>b.setAttribute('aria-pressed',String(item.fit===(b.dataset.key==='in'))));
    }
    function paint(){
      const size=enc.ratios[ratio],empty=!rows.length;
      q('#pfSize').textContent=size.join(' × ');
      canvas.width=size[0]/2;canvas.height=size[1]/2;canvas.hidden=!rows.length;
      q('.pf-empty').hidden=!empty;q('.pf-slide').hidden=empty;
      seek.disabled=empty;seek.max=plan.count;control('play').disabled=empty;
      control('export').disabled=empty;control('add').disabled=rows.length===12;
      q('#pfCount').textContent=rows.length+' / 12';
      q('#pfTotal').textContent=empty?'等待照片':rows.length+' 张 · '+sec(plan.seconds);
      q('#pfInfo').textContent='临时编辑 · 最长 120 秒';
      for(const [key,v] of Object.entries({ratio,fade:fade?'on':'off'}))
        all('[data-pf="'+key+'"]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.key===v)));
      const rail=q('.pf-rail');rail.replaceChildren();
      rows.forEach((r,i)=>{
        const b=document.createElement('button'),thumb=document.createElement('canvas');
        b.type='button';b.dataset.pf='select';b.dataset.key=i;
        b.setAttribute('aria-label','第 '+(i+1)+' 张，'+r.title+'，'+sec(r.frames/fps));
        thumb.width=160;thumb.height=102;
        const t=thumb.getContext('2d');t.drawImage(r.canvas,...enc.placement(r.canvas.width,r.canvas.height,160,102,false,r.focus));
        const label=document.createElement('span');label.textContent=number(i+1)+' · '+sec(r.frames/fps);
        b.append(thumb,label);rail.append(b);
      });
      q('#pfSoundButtons').hidden=!voice;
      q('#pfSound').textContent=voice?voice.name+' · '+sec(voice.data.duration)+
        (voice.data.duration>plan.seconds+.001?' · 只保留前 '+sec(plan.seconds):
          voice.data.duration<plan.seconds-.05?' · 末尾留静音':' · 已对齐'):'可选 · 最长 120 秒，25 MB 以内';
      control('fit-voice').disabled=empty;control('audio').textContent=voice?'换旁白':'选本机音频';
      sync();renderFrame(plan.shots[index]?.start||0);
    }
    function replace(next,at=index,custom=true){
      const updated=enc.timing(next);
      plan=updated;rows=next;index=Math.max(0,Math.min(at,rows.length-1));
      dirty||=custom;paint();
    }
    function pause(){
      run++;playing=false;cancelAnimationFrame(raf);
      if(source){source.stop();source.disconnect();source=null;}
      control('play').innerHTML=icon('play');control('play').setAttribute('aria-label','播放预览');
    }
    async function play(){
      if(playing)return pause();
      const id=++run;
      if(frame>=plan.count)renderFrame(0,true);
      q('article').scrollTop=0;q('main').scrollTop=0;
      const start=frame,from=start/fps;
      if(voice){
        audio||=new AudioContext();await audio.resume();
        if(!live()||id!==run)return;
        if(from<voice.data.duration){
          source=audio.createBufferSource();source.buffer=voice.data;source.connect(audio.destination);
          source.start(0,from,plan.seconds-from);
        }
      }
      const now=voice?()=>audio.currentTime:()=>performance.now()/1000;
      const begin=now();
      control('play').innerHTML=icon('pause');control('play').setAttribute('aria-label','暂停预览');playing=true;
      function step(){
        if(!live())return close();
        const tick=Math.min(plan.count,start+Math.floor((now()-begin)*fps));
        if(tick!==frame)renderFrame(tick,true);
        if(tick>=plan.count){pause();return;}
        raf=requestAnimationFrame(step);
      }
      step();
    }
    async function add(files,fromPost=false){
      const added=[];
      if(!fromPost)validate(files,rows.length);
      const count=fromPost?post.count:files.length;
      const frames=Math.min(3*fps,Math.floor((enc.limit-plan.count)/count));
      if(frames<fps/2)throw Error('剩余时长不够，请先调短其他照片。');
      freeze('read');note('正在准备画面…');
      try{
        if(fromPost)await document.fonts.ready;
        for(let i=0;i<count;i++){
          const {canvas,title}=fromPost?await post.read(i):{canvas:await photo(files[i]),title:files[i].name};
          added.push({canvas,title,focus:50,fit:true,frames});
          if(!live())return;
        }
        if(!rows.length&&!ratioChosen){
          const shape=added[0].canvas.width/added[0].canvas.height;
          ratio=shape>1.23?'16:9':shape>.86?'1:1':shape>.66?'3:4':'9:16';
        }
        replace(rows.concat(added),rows.length,!fromPost);note();
      }finally{
        for(const r of added)if(!rows.includes(r))r.canvas.width=r.canvas.height=1;
        freeze();
      }
    }
    async function attach(file){
      freeze('read');note('正在读取旁白…');
      try{
        const data=await voiceBuffer(file);
        if(live()){voice={data,name:file.name};dirty=true;paint();note();}
      }finally{freeze();}
    }
    async function download(){
      const controller=new AbortController();exporting=controller;
      freeze('export');note('正在准备 MP4，请保持页面开启。');
      try{
        const file=await enc.encode({plan,size:enc.ratios[ratio],fade,voice:voice?.data,valid:live,signal:controller.signal,
          progress:(n,total)=>{if(live()&&!controller.signal.aborted)note('正在生成 MP4 · '+Math.floor(n/total*100)+'%　'+n+' / '+total+' 帧');}});
        if(!live()||controller.signal.aborted)return;
        const url=URL.createObjectURL(file.blob),a=document.createElement('a');
        a.href=url;a.download=(post?.title||'照片成片').replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,76)+'-'+ratio.replace(':','x')+'.mp4';
        try{a.click();}finally{setTimeout(()=>URL.revokeObjectURL(url),60000);}
        if(live())window.CutSuite?.keep?.(file.blob,a.download,'photo-film');
        dirty=false;note('已请求下载 MP4 · '+file.codec+' · '+(file.blob.size/mb).toFixed(1)+' MB');
      }catch(e){
        if(e.name==='AbortError')note('已取消导出，调整仍在。');
        else throw e;
      }finally{exporting=null;freeze();}
    }
    function close(){
      if(closed)return;
      closed=true;observer.disconnect();pause();exporting?.abort();
      if(audio)void audio.close().catch(()=>{});
      voice=null;audio=null;
      for(const r of rows)r.canvas.width=r.canvas.height=1;
      rows=[];plan=enc.timing([]);canvas.width=canvas.height=1;
      pane.close();pane.remove();
    }
    const observer=new MutationObserver(()=>{if(!currentSpace())close();});
    for(const el of [document.body,document.documentElement])observer.observe(el,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    async function leave(){
      if(asking)return;
      pause();
      if(exporting){exporting.abort();return;}
      if(!dirty||!live())return close();
      asking=true;
      try{
        if(await ctx.ask('关闭照片成片？','当前照片顺序、时长和旁白不会保存。原文件不受影响。','放弃并关闭'))close();
      }finally{asking=false;}
    }
    function timeChange(){
      const box=q('#pfTime'),n=box.valueAsNumber,frames=Math.round(n*fps);
      box.value=rows[index].frames/fps;
      if(!Number.isFinite(n)||n<.5||n>120)throw Error('每张停留时间为 0.5 至 120 秒。');
      replace(rows.map((r,i)=>i===index?{...r,frames}:r));
    }
    async function act(b){
      if(!live())return close();
      const {pf:a,key}=b.dataset;
      if(a==='close')return leave();
      if(a==='stop'){exporting?.abort();return;}
      if(busy)return;
      if(a==='play')return play();
      pause();note();
      if(a==='pick'||a==='add')return q('#pfPhotos').click();
      if(a==='audio')return q('#pfAudio').click();
      if(a==='export')return download();
      if(a==='ratio'){if(!Object.hasOwn(enc.ratios,key))return;ratio=key;ratioChosen=true;}
      else if(a==='fade')fade=key==='on';
      else if(a==='mute')voice=null;
      else if(!rows[index])return;
      else if(a==='select'){index=Number(key);renderFrame(plan.shots[index].start);sync();return;}
      else if(a==='left'||a==='right'){
        const dest=index+(a==='left'?-1:1),next=rows.slice();
        if(!next[dest])return;
        [next[dest],next[index]]=[next[index],next[dest]];
        replace(next,dest);return;
      }else if(a==='delete'){
        const removed=rows[index];
        replace(rows.filter(r=>r!==removed));
        removed.canvas.width=removed.canvas.height=1;return;
      }else if(a==='fit')return replace(rows.map((r,i)=>i===index?{...r,fit:key==='in'}:r));
      else if(a==='all')return replace(rows.map(r=>({...r,frames:rows[index].frames})));
      else if(a==='fit-voice'){
        const durations=enc.spread(rows.length,voice.data.duration);
        replace(rows.map((r,i)=>({...r,frames:durations[i]})));return;
      }else return;
      dirty||=!!(rows.length||voice);paint();
    }
    const fail=e=>{
      if(!live())return close();
      note(e.message||'没能完成，请重新尝试。',true);
    };
    pane.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-pf]');
      if(b&&!b.disabled)void act(b).catch(fail);
    });
    pane.addEventListener('change',e=>{
      e.stopPropagation();if(busy||!live())return;
      const el=e.target;
      if(el===q('#pfTime')){
        try{pause();note();timeChange();}catch(err){fail(err);}
        return;
      }
      if(!el.files?.length)return;
      const files=Array.from(el.files);el.value='';pause();
      void (el===q('#pfAudio')?attach(files[0]):add(files)).catch(fail);
    });
    pane.addEventListener('input',e=>{
      e.stopPropagation();
      if(busy||!live()||!rows.length)return;
      pause();
      if(e.target===seek)renderFrame(Number(seek.value),true);
      if(e.target===q('#pfFocus')){
        const x=Number(e.target.value);
        rows[index].focus=plan.shots[index].focus=x;
        dirty=true;renderFrame(plan.shots[index].end-1);
        const c=q('[data-pf=select][aria-pressed=true] canvas'),bitmap=rows[index].canvas;
        c.getContext('2d').drawImage(bitmap,...enc.placement(bitmap.width,bitmap.height,160,102,false,x));
      }
    });
    pane.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)void leave().catch(fail);}
    });
    pane.addEventListener('cancel',e=>{e.preventDefault();void leave().catch(fail);});
    pane.addEventListener('close',close);
    paint();
    if(post||ctx.files?.length)void add(Array.from(ctx.files||[]),!!post).catch(fail);
  }
  return {open,validate};
})();
