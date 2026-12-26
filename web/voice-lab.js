// All signal processing is local. Audio and video inputs yield a separate PCM
// audio file. No device capture, speech service, or storage is needed.
window.VoiceLab=(()=>{
  'use strict';
  const limit=160*1024*1024,rate=44100,seconds=300;
  const bounded=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const db=x=>20*Math.log10(Math.max(x,1e-6));
  const gain=d=>Math.pow(10,d/20);
  const dbText=x=>x<1e-5?'静音':db(x).toFixed(1)+' dBFS';
  const time=s=>{const t=Math.round(s*100);return String(Math.floor(t/6000)).padStart(2,'0')+':'+(t%6000/100).toFixed(2).padStart(5,'0');};
  function nameFor(title,start,end,edited){
    const text=String(title||'').replace(/\.[a-z0-9]{2,5}$/i,'').replace(/[\\/:*?"<>|\x00-\x1f]/gu,'_').trim();
    return Array.from(text||'本机音频').slice(0,48).join('')+'-'+(edited?'精修':'原声')+'-'+start.toFixed(2)+'-'+end.toFixed(2)+'.wav';
  }
  function dimensions(channels,sr){
    if(!Number.isInteger(sr)||sr<8000||sr>96000||!Array.isArray(channels)||![1,2].includes(channels.length)||
      !channels[0]?.length||channels[0].length>sr*(seconds+1)||channels.some(a=>a?.length!==channels[0].length))
      throw Error('请选择五分钟内的单声道或双声道音频。');
    return channels[0].length;
  }
  // Average energy per sample, and the highest sample peak in each visual
  // column across both channels. These are amplitude levels, not LUFS.
  function measure(channels,sr){
    const len=dimensions(channels,sr),bars=new Float32Array(Math.min(1500,len));
    let total=0,peak=0;
    for(const a of channels){
      for(let j=0;j<bars.length;j++){
        const end=Math.floor((j+1)*len/bars.length);
        let p=0;
        for(let i=Math.floor(j*len/bars.length);i<end;i++){
          const x=a[i];
          total+=x*x;p=Math.max(p,Math.abs(x));
        }
        bars[j]=Math.max(p,bars[j]);peak=Math.max(peak,p);
      }
    }
    if(!Number.isFinite(total))throw Error('音轨数据异常，换个文件再试。');
    return {bars,peak,rms:Math.sqrt(total/(len*channels.length))};
  }
  // Second order Butterworth high-pass at 75 Hz to reduce low-end rumble.
  function highPass(a,sr){
    const k=Math.tan(Math.PI*75/sr),q=Math.SQRT2*k,b=1/(1+q+k*k),c=2*(k*k-1)*b,d=(1-q+k*k)*b;
    let x1=a[0],x2=x1,y1=0,y2=0;
    for(let i=0;i<a.length;i++){
      const x=a[i],y=b*(x-2*x1+x2)-c*y1-d*y2;
      a[i]=y;x2=x1;x1=x;y2=y1;y1=y;
    }
  }
  // One gain curve for both channels preserves the stereo image. Estimate
  // speech level from stronger frames, keeping breaths out of the gain target.
  function polish(channels,sr,{level=true,rumble=true,quiet=true}={}){
    const len=dimensions(channels,sr),out=channels.map(a=>new Float32Array(a));
    if(!level&&!rumble&&!quiet)return out;
    if(rumble)out.forEach(a=>highPass(a,sr));
    const hop=Math.round(sr*.02),n=Math.ceil(len/hop);
    const envelope=new Float32Array(n),peak=new Float32Array(n);
    for(let j=0;j<n;j++){
      const start=j*hop,end=Math.min(start+hop,len);
      let sum=0,max=0;
      for(const a of out)for(let i=start;i<end;i++){sum+=a[i]*a[i];max=Math.max(max,Math.abs(a[i]));}
      envelope[j]=Math.sqrt(sum/((end-start)*out.length));peak[j]=max;
    }
    const sorted=envelope.slice().sort();
    const active=Math.max(sorted[Math.floor(n*.85)],sorted[n-1]*.1);
    if(active<.001)return out;
    const typical=db(active),floor=db(sorted[Math.floor(n*.12)]);
    const threshold=Math.min(typical-24,Math.max(typical-38,floor+6));
    const ceiling=gain(-1),curve=new Float32Array(n);
    let smoothed=db(envelope[0])>threshold+4?db(envelope[0]):typical;
    for(let i=0;i<n;i++){
      const prev=envelope[Math.max(0,i-1)],next=envelope[Math.min(n-1,i+1)];
      const here=db(Math.max(prev,envelope[i],next));
      if(here>threshold+4)smoothed+=(here-smoothed)*(here>smoothed ? .32 : .065);
      const lift=level?bounded(-18-typical+.56*(typical-smoothed),-16,12):0;
      const down=quiet?14*bounded((threshold+4-here)/9,0,1):0;
      curve[i]=gain(lift-down);
    }
    // Look ahead and limit all adjacent ramp endpoints. No per-sample clipping
    // and no independent volume changes between left and right.
    for(let i=1;i<n;i++)curve[i]=curve[i-1]+(curve[i]-curve[i-1])*(curve[i]>curve[i-1] ? .57 : .25);
    for(let i=n-1;i>=0;i--){
      const cap=Math.max(peak[i],i?peak[i-1]:0);
      if(cap>0)curve[i]=Math.min(curve[i],ceiling/cap);
      if(i<n-1)curve[i]=Math.min(curve[i],curve[i+1]*1.5);
    }
    for(let i=1;i<n;i++)curve[i]=Math.min(curve[i],curve[i-1]*1.22);
    for(const a of out)for(let j=0;j<n;j++){
      const start=j*hop,end=Math.min(start+hop,len),g=curve[j],delta=((curve[j+1]??g)-g)/hop;
      for(let i=start;i<end;i++)a[i]*=g+delta*(i-start);
    }
    return out;
  }
  function wave(channels,sr,start=0,end=channels[0].length){
    const len=dimensions(channels,sr);
    if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>len||end<=start)
      throw Error('结束时间要晚于起点，且不能超过音轨长度。');
    const count=channels.length,bytes=(end-start)*2*count;
    const buffer=new ArrayBuffer(44+bytes),v=new DataView(buffer);
    const ascii=(i,s)=>{for(const ch of s)v.setUint8(i++,ch.charCodeAt(0));};
    const word=(i,x)=>v.setUint16(i,x,true),long=(i,x)=>v.setUint32(i,x,true);
    ascii(0,'RIFF');long(4,bytes+36);ascii(8,'WAVEfmt ');long(16,16);word(20,1);word(22,count);
    long(24,sr);long(28,sr*count*2);word(32,count*2);word(34,16);ascii(36,'data');long(40,bytes);
    let ptr=44;
    for(let i=start;i<end;i++)for(let j=0;j<count;j++){
      const x=bounded(channels[j][i],-1,1);
      v.setInt16(ptr,Math.round(x*(x<0?32768:32767)),true);ptr+=2;
    }
    return buffer;
  }
  function checkFile(blob){
    if(!blob?.size||blob.size>limit)throw Error('文件为空或超过 160 MB，请换一段短些的素材。');
    if(blob.name&&!/\.(mp[34]|m4a|mov|webm|wav|ogg|aac|flac)$/i.test(blob.name))throw Error('请选 WAV、MP3、M4A、MP4、MOV 或 WebM 等录音或视频。');
  }
  function inspect(blob,signal){
    // Check the duration of compressed files before allocating the decoded PCM.
    return new Promise((resolve,reject)=>{
      const media=document.createElement('audio'),url=URL.createObjectURL(blob);
      let done=false,seek=false;
      const timeout=setTimeout(()=>finish('未读到音轨时长。请换用 WAV、MP3 或带声音的 MP4。'),8000);
      const cancel=()=>finish('已取消。');
      function finish(msg){
        if(done)return;
        done=true;clearTimeout(timeout);signal.removeEventListener('abort',cancel);
        media.onerror=media.onloadedmetadata=media.ondurationchange=null;
        media.removeAttribute('src');media.load();URL.revokeObjectURL(url);
        if(msg)reject(Error(msg));else resolve();
      }
      signal.addEventListener('abort',cancel,{once:true});
      media.onerror=()=>finish('当前浏览器读不了这个文件。请换用常见音频或带声音的 MP4。');
      media.ondurationchange=media.onloadedmetadata=()=>{
        if(Number.isFinite(media.duration)&&media.duration>0){
          finish(media.duration>seconds+.02?'这段素材超过五分钟，请先截取需要的部分。':'');
        }else if(media.duration===Infinity&&media.readyState>=1&&!seek){
          seek=true;media.currentTime=1e7;
        }
      };
      media.preload='metadata';media.src=url;
    });
  }
  const features=[
    ['level','均衡音量','让轻声和重音更接近'],
    ['rumble','去低频','减轻低沉的嗡鸣声'],
    ['quiet','压低底噪','停顿时把背景声调小']
  ];
  function open({valid=()=>true,blob,name,read}={}){
    if(!valid()||document.getElementById('voiceLab'))return;
    const origin=document.activeElement,space=document.documentElement.dataset.spaceId;
    const d=document.createElement('dialog');
    d.id='voiceLab';d.setAttribute('aria-labelledby','vlHeading');
    const $=s=>d.querySelector(s),btn=k=>$('[data-vl="'+k+'"]');
    const button=(k,text,attrs='')=>'<button type="button" data-vl="'+k+'" '+attrs+'>'+text+'</button>';
    const bars=[12,19,30,17,42,35,62,29,49,38,26,18,9].map(h=>'<i style="height:'+h+'px"></i>').join('');
    d.innerHTML='<header><h2 id="vlHeading">人声精修</h2><small>本机处理</small>'+
      button('change','换文件','hidden')+button('close','×','aria-label="关闭人声精修"')+
      '<input type="file" hidden aria-label="本机音频或视频" accept=".wav,.mp3,.mp4,.m4a,.mov,.aac,.flac,.ogg,.webm"></header>'+
      '<div class="vl-scroll"><div class="vl-note" hidden role="status"></div>'+
      '<div class="vl-empty"><div class="vl-icon" aria-hidden="true">'+bars+'</div>'+
      '<h3>把忽大忽小的说话声调匀</h3><p>选一段录音或视频，也可以拖进来。<br>对比原声和精修，再截取想留的部分。</p>'+
      button('pick','选择本机文件','class="vl-main"')+'<small>5 分钟内 · 最大 160 MB · 不上传原片</small></div>'+
      '<section class="vl-work" hidden><div class="vl-meta"><strong></strong><small></small></div>'+
      '<div class="vl-monitor"><div class="vl-top"><div class="vl-switch" role="group" aria-label="试听和导出版本">'+button('raw','原声')+button('edit','精修')+'</div>'+
      '<div class="vl-clock"><b></b><span></span></div></div>'+
      '<div class="vl-wave"><canvas aria-hidden="true"></canvas><span class="vl-area"></span><i></i>'+
      '<input class="vl-position" type="range" aria-label="波形定位，单位为秒" min="0" step="0.01"></div>'+
      '<div class="vl-controls">'+button('play','试听选段')+button('start','标为起点')+button('end','标为终点')+button('full','选全段')+'</div>'+
      '<p>点波形定位，再标起点和终点。播放中可以切换版本对比。</p></div>'+
      '<div class="vl-range"><label>起点 <input type="number" inputmode="decimal" min="0" step="0.01" aria-label="起点秒数">秒</label>'+
      '<label>终点 <input type="number" inputmode="decimal" min="0" step="0.01" aria-label="终点秒数">秒</label><b></b></div>'+
      '<div class="vl-options">'+features.map(([key,title,detail])=>'<label><input type="checkbox" checked data-fx="'+key+'"><b>'+title+'</b><small>'+detail+'</small></label>').join('')+'</div>'+
      '<p class="vl-levels"></p></section></div>'+
      '<footer hidden><span>下载当前版本的选段，原文件保留。</span>'+button('download','下载精修 WAV','class="vl-main"')+'</footer>';
    const work=$('.vl-work'),empty=$('.vl-empty'),msg=$('.vl-note'),position=$('.vl-position'),canvas=$('canvas');
    const [left,right]=d.querySelectorAll('input[type=number]'),toggles=[...d.querySelectorAll('[data-fx]')];
    const controller=new AbortController(),signal=controller.signal;
    const preferred=()=>toggles.some(el=>el.checked);
    let raw,edited,original,cleaned,title='',choice=true,duration=0,start=0,end=0,cursor=0;
    let busy=false,closed=false,engine,playing,started=0,offset=0,frame=0;
    const live=()=>!closed&&d.open&&valid()&&space===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed');
    const selected=()=>choice?edited:raw;
    const note=(text='',warn=false)=>{msg.textContent=text;msg.hidden=!text;msg.classList.toggle('vl-warn',warn);};
    function lock(active,text=''){
      busy=active;work.inert=empty.inert=active;btn('change').disabled=active;
      d.setAttribute('aria-busy',String(active));note(text);
    }
    function draw(){
      if(!raw||work.hidden)return;
      const {bars}=choice?cleaned:original;
      const w=canvas.width=Math.max(1,Math.round(canvas.clientWidth*2));
      const h=canvas.height=Math.max(1,Math.round(canvas.clientHeight*2)),ctx=canvas.getContext('2d');
      const count=Math.min(bars.length,Math.ceil(w/6)),step=w/count;
      ctx.fillStyle=choice?'#7aefd0':'#96bffa';
      for(let j=0;j<count;j++){
        const last=Math.floor((j+1)*bars.length/count);
        let p=0;
        for(let i=Math.floor(j*bars.length/count);i<last;i++)p=Math.max(p,bars[i]);
        const height=Math.max(2,Math.min(1,p)*h*.98);
        ctx.fillRect(j*step,(h-height)/2,Math.max(1,step-2),height);
      }
    }
    function seek(value){
      cursor=bounded(value,0,duration);
      $('.vl-clock b').textContent=time(cursor);
      $('.vl-wave i').style.left=cursor/duration*100+'%';
      position.value=cursor;position.setAttribute('aria-valuetext',cursor.toFixed(2)+' 秒');
    }
    function range(){
      left.value=start.toFixed(2);right.value=end.toFixed(2);
      $('.vl-range b').textContent='保留 '+(end-start).toFixed(2)+' 秒';
      const area=$('.vl-area');
      area.style.left=start/duration*100+'%';area.style.width=(end-start)/duration*100+'%';
    }
    function paint(){
      const on=preferred();
      choice=on&&choice;
      btn('raw').setAttribute('aria-pressed',String(!choice));btn('edit').setAttribute('aria-pressed',String(choice));
      btn('edit').disabled=!on;
      btn('download').textContent='下载'+(choice?'精修':'原声')+' WAV';
      const stats=choice?cleaned:original;
      $('.vl-levels').textContent=(choice?'精修':'原声')+'最高音量 '+dbText(stats.peak)+' · 平均音量 '+dbText(stats.rms)+
        (original.peak<.001?'。声音很小，请检查原片音轨。':original.peak>=.999?'。原声音量很高，已有的破音无法还原。':'。');
      draw();
    }
    function stop(reset=false){
      if(!playing)return;
      cancelAnimationFrame(frame);
      const node=playing;playing=null;node.onended=null;
      const value=offset+Math.max(0,engine.currentTime-started);
      try{node.stop();}catch{}
      node.disconnect();btn('play').textContent='试听选段';
      if(raw)seek(reset?start:Math.min(end,value));
    }
    function play(){
      if(!live()||playing||busy)return;
      if(cursor<start||cursor>=end-.005)seek(start);
      const ac=window.AudioContext||window.webkitAudioContext;
      if(!ac)throw Error('浏览器不支持试听，可以先下载 WAV。');
      engine??=new ac();
      const node=engine.createBufferSource();
      node.buffer=selected();node.connect(engine.destination);
      offset=cursor;started=engine.currentTime;
      node.onended=()=>{if(playing===node)stop(true);};
      node.start(0,offset,end-offset);playing=node;
      btn('play').textContent='暂停试听';
      engine.resume().catch(()=>{if(playing===node){stop();note('试听未启动，请下载音频核对。',true);}});
      const tick=()=>{
        if(playing!==node)return;
        if(!live())return close();
        seek(Math.min(end,offset+Math.max(0,engine.currentTime-started)));
        frame=requestAnimationFrame(tick);
      };
      tick();
    }
    function setRange(a,b){
      stop();
      if(!Number.isFinite(a)||!Number.isFinite(b)||a<0||b>Math.ceil(duration*100)/100||Math.min(b,duration)<=a||b-a<Math.min(.009,duration)){
        range();return note('起点要在终点前面，两个时间都要在音轨里。',true);
      }
      note();start=a;end=Math.min(b,duration);
      range();seek(start);
    }
    const channels=a=>Array.from({length:a.numberOfChannels},(_,i)=>a.getChannelData(i));
    function prepare(source,options){
      const result=polish(channels(source),rate,options);
      const buffer=new AudioBuffer({numberOfChannels:result.length,length:source.length,sampleRate:rate});
      result.forEach((arr,i)=>buffer.copyToChannel(arr,i));
      return {buffer,stats:measure(result,rate)};
    }
    const yieldPage=()=>new Promise(resolve=>setTimeout(resolve,25));
    const fail=e=>{
      lock(false);
      note(e.name==='Error'?e.message:'没能处理这段声音，请换一个短些的文件或换浏览器重试。',true);
      $('.vl-scroll').scrollTop=0;
    };
    async function load(file,first=false){
      if(!live()||busy)return;
      stop();lock(true,'正在本机读取音轨…');
      $('.vl-scroll').scrollTop=0;
      try{
        if(first&&read)file=await read(signal);
        if(!live())return;
        checkFile(file);
        const Offline=window.OfflineAudioContext||window.webkitOfflineAudioContext;
        if(!Offline||!window.AudioBuffer)throw Error('浏览器不支持本地音频处理，请换用新版浏览器。');
        if(!(first&&blob))await inspect(file,signal);
        if(!live())return;
        const decoder=new Offline(1,1,rate);
        const data=await file.arrayBuffer();
        if(!live())return;
        let source;
        try{source=await decoder.decodeAudioData(data);}
        catch{throw Error('没读到可用的声音。请确认文件有音轨，或改用 WAV、MP3。');}
        if(!live())return;
        if(source.duration<.05)throw Error('声音太短，请换一个文件。');
        if(source.duration>seconds+(first&&blob?1:.02))throw Error('请选不超过五分钟的声音。');
        if(source.numberOfChannels>2)throw Error('请换成单声道或双声道音轨。');
        lock(true,'正在分析音量和停顿…');await yieldPage();
        if(!live())return;
        const before=measure(channels(source),rate),after=prepare(source);
        raw=source;original=before;edited=after.buffer;cleaned=after.stats;choice=true;
        title=(first&&name)||file.name||'本机录音';
        $('.vl-meta strong').textContent=title;$('.vl-meta strong').title=title;
        $('.vl-meta small').textContent=(source.numberOfChannels===2?'双声道':'单声道')+' · 44.1 kHz';
        work.hidden=$('footer').hidden=btn('change').hidden=false;empty.hidden=true;
        for(const t of toggles)t.checked=true;
        duration=end=source.duration;start=0;
        position.max=left.max=right.max=String(Math.ceil(duration*100)/100);
        $('.vl-clock span').textContent='/ '+time(duration);
        lock(false);range();seek(start);paint();
        btn('play').focus({preventScroll:true});
      }catch(e){if(live())fail(e);}
    }
    async function adjust(el){
      if(!live()||busy||!raw)return;
      stop();lock(true,'正在更新音轨…');
      try{
        const opts=Object.fromEntries(toggles.map(t=>[t.dataset.fx,t.checked]));
        await yieldPage();if(!live())return;
        if(preferred()){
          const after=prepare(raw,opts);
          edited=after.buffer;cleaned=after.stats;choice=true;
        }
        lock(false);paint();el.focus({preventScroll:true});
      }catch(e){el.checked=!el.checked;if(live())fail(e);}
    }
    async function save(){
      stop();lock(true,'正在整理选段…');
      await yieldPage();if(!live())return;
      const bytes=wave(channels(selected()),rate,Math.round(start*rate),Math.round(end*rate));
      const link=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:'audio/wav'}));
      try{
        link.download=nameFor(title,start,end,choice);
        link.href=url;d.append(link);link.click();
      }finally{
        link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
      }
      lock(false,'已发起下载，请到浏览器下载列表查看。');btn('download').focus({preventScroll:true});
    }
    function close(){
      if(closed)return;
      closed=true;stop();controller.abort();observer.disconnect();resize?.disconnect();
      engine?.close().catch(()=>{});engine=raw=edited=original=cleaned=blob=read=null;
      if(d.open)d.close();
      d.remove();if(origin?.isConnected)origin.focus({preventScroll:true});
    }
    async function act(key){
      if(!live()||key==='close')return close();
      if(busy)return;
      note();
      if(key==='change'||key==='pick'){stop();$('input[type=file]').click();return;}
      if(!raw)return;
      if(key==='start')return setRange(cursor,end);
      if(key==='end')return setRange(start,cursor);
      if(key==='full')return setRange(0,duration);
      if(key==='download')return save();
      if(key==='play')return playing?stop():play();
      if(key==='raw'||key==='edit'){
        const resume=!!playing;
        stop();choice=key==='edit';paint();if(resume)play();
      }
    }
    const run=key=>act(key).catch(e=>{if(live())fail(e);});
    const observer=new MutationObserver(()=>{if(!live())close();});
    const resize=window.ResizeObserver?new ResizeObserver(draw):null;
    d.addEventListener('click',e=>{
      e.stopPropagation();
      const b=e.target.closest('button[data-vl]');if(b&&!b.disabled)run(b.dataset.vl);
    });
    d.addEventListener('input',e=>{
      e.stopPropagation();
      if(e.target===position&&raw&&!busy){const value=position.valueAsNumber;stop();seek(value);}
    });
    d.addEventListener('change',e=>{
      e.stopPropagation();
      if(!live()||busy)return;
      const t=e.target;
      if(t.type==='file'){const file=t.files[0];t.value='';if(file)void load(file);return;}
      if(!raw)return;
      if(t===left)setRange(t.valueAsNumber,end);
      if(t===right)setRange(start,t.valueAsNumber);
      if(t.dataset.fx)void adjust(t);
    });
    d.addEventListener('dragover',e=>{e.preventDefault();e.stopPropagation();d.classList.add('vl-drop');});
    d.addEventListener('dragleave',e=>{if(!d.contains(e.relatedTarget))d.classList.remove('vl-drop');});
    d.addEventListener('drop',e=>{
      e.stopPropagation();e.preventDefault();d.classList.remove('vl-drop');
      if(busy)return;
      if(e.dataTransfer.files.length===1)void load(e.dataTransfer.files[0]);
      else note('一次只能打开一个音频或视频。',true);
    });
    d.addEventListener('keydown',e=>{
      e.stopPropagation();if(e.isComposing)return;
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)close();}
      if(e.code==='Space'&&!e.target.closest('button,input')){e.preventDefault();if(!e.repeat)run('play');}
    });
    d.addEventListener('cancel',e=>{e.preventDefault();close();});
    d.addEventListener('close',close);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();},{signal});
    window.addEventListener('pagehide',close,{signal});
    document.body.append(d);d.showModal();
    observer.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
    observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
    resize?.observe(canvas);
    if(blob||read)void load(blob,true);else btn('pick').focus();
  }
  return {open,polish,measure,wave,nameFor,checkFile};
})();
