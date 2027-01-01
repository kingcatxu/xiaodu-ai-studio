'use strict';
// Deliberately separate the playback controls from the export surface.
window.Reframe=(()=>{
  const formats={'9:16':[720,1280],'1:1':[960,960],'16:9':[1280,720],'3:4':[816,1088]};
  const cap=240*1024*1024,clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
  const fixed=n=>Math.round(n*1000)/1000;
  const neutral=()=>({x:.5,y:.5,z:1});
  const clock=t=>{const tenths=Math.round(t*10);return Math.floor(tenths/600)+':'+((tenths%600)/10).toFixed(1).padStart(4,'0');};
  const allowed=u=>typeof u==='string'&&/^\/media\/(?:uploads|outputs|seed)\/[^\\?#]+$/u.test(u)&&!/(?:\.\.|%(?:2e|5c|2f))/i.test(u);
  function range(start,end,duration,max=60){
    if(![start,end,duration].every(Number.isFinite)||start<0||end>duration+.001||end-start<.19999)
      throw Error('请在原片范围内选至少 0.2 秒，结束时间要晚于开始。');
    if(end-start>max+.00001)throw Error('单次导出最多 '+max+' 秒，请缩短这段。');
    return fixed(end-start);
  }
  // The review tools use milliseconds, the cropper uses seconds. Clamp against
  // decoded media, not the nominal project duration. Never extend an export
  // beyond the local encoder's 60-second limit.
  function startingRange(duration,{initialMs,reviewRange}={}){
    const total=Math.round(duration*1000);
    const at=Number.isFinite(initialMs)&&initialMs>=0?Math.min(Math.round(initialMs),total-1):0;
    const {start,end}=reviewRange||{};
    if(Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=0&&end<=total+1&&
       Math.min(total,end)-start>=200&&end-start<=60000){
      return {start:start/1000,end:Math.min(total,end)/1000,at:(at>=start&&at<end?at:start)/1000};
    }
    const anchor=at<60000?0:Math.min(at,Math.max(0,total-60000));
    return {start:anchor/1000,end:Math.min(total,anchor+60000)/1000,at:at/1000};
  }
  function tween(a,b,t){
    const u=clamp(t),v=u*u*(3-2*u);
    return {x:a.x+(b.x-a.x)*v,y:a.y+(b.y-a.y)*v,z:a.z+(b.z-a.z)*v};
  }
  function bounds(w,h,sw,sh,p,fit=false){
    const scale=fit?Math.min(w/sw,h/sh):Math.max(w/sw,h/sh)*clamp(p.z,1,2.25);
    const width=sw*scale,height=sh*scale;
    return [(w-width)*(fit ? .5 : clamp(p.x)),(h-height)*(fit ? .5 : clamp(p.y)),width,height];
  }
  function painter(canvas){
    const c=canvas.getContext('2d',{alpha:false});
    const tile=document.createElement('canvas');tile.width=tile.height=80;
    const small=tile.getContext('2d',{alpha:false});
    return (frame,p,fit)=>{
      const w=canvas.width,h=canvas.height,sw=frame.videoWidth||frame.displayWidth,sh=frame.videoHeight||frame.displayHeight;
      const draw=(ctx,box)=>frame.draw?frame.draw(ctx,...box):ctx.drawImage(frame,...box);
      if(fit){
        const box=bounds(w,h,sw,sh,neutral());
        draw(small,box.map((x,i)=>x*80/(i%2?h:w)));
        c.save();c.filter='blur('+Math.round(w/36)+'px)';
        c.drawImage(tile,-w*.15,-h*.15,w*1.3,h*1.3);c.restore();
        c.fillStyle='#0b102644';c.fillRect(0,0,w,h);
      }
      draw(c,bounds(w,h,sw,sh,p,fit));
    };
  }
  const library=()=>window.Mediabunny||import('/vendor/mediabunny.min.mjs');
  async function sound(lib,track,begin,length,check){
    if(!await track.canDecode())throw Error('本机无法读取原声，可取消勾选原声后另存无声版。');
    const rate=await track.getSampleRate(),channels=await track.getNumberOfChannels();
    if(channels>2||rate>96000)throw Error('支持单声道或双声道，采样率不超过 96 kHz。可选择无声导出。');
    const result=new AudioBuffer({length:Math.round(length*rate),sampleRate:rate,numberOfChannels:channels});
    let written=0;
    for await(const {timestamp,buffer} of new lib.AudioBufferSink(track).buffers(Math.max(0,begin-.2),begin+length)){
      check();
      if(rate!==buffer.sampleRate||channels!==buffer.numberOfChannels)throw Error('音轨参数在中途变化，可改用无声导出。');
      const offset=Math.round((timestamp-begin)*rate),cut=Math.max(0,-offset),dest=Math.max(0,offset);
      const count=Math.min(result.length-dest,buffer.length-cut);
      if(count<=0)continue;
      for(let c=0;c<channels;c++)result.copyToChannel(buffer.getChannelData(c).subarray(cut,cut+count),c,dest);
      written+=count;
    }
    if(!written)throw Error('这一段没读到原声。请重新取一段，或改为无声导出。');
    if(rate===48000)return result;
    const audio=new OfflineAudioContext(channels,Math.round(length*48000),48000);
    const node=audio.createBufferSource();node.buffer=result;node.connect(audio.destination);node.start();
    return audio.startRendering();
  }
  async function encode(blob,opts,signal,progress){
    const {start,end,duration,ratio,fit,a,b,include}=opts;
    const burn=opts.burn;
    const length=range(start,end,duration,burn?120:60),fps=25,n=Math.ceil(length*fps-1e-7);
    const [width,height]=burn?burn.dimensions:formats[ratio];
    const check=()=>signal.throwIfAborted();
    const lib=await library();
    check();
    let input,output,iterator,finished=false;
    const abort=()=>{try{input?.dispose();}catch{}if(output)void output.cancel().catch(()=>{});};
    signal.addEventListener('abort',abort,{once:true});
    try{
      const bitrate=burn?Math.min(8000000,Math.max(3000000,width*height*4)):4200000;
      if(!await lib.canEncodeVideo('avc',{width,height,bitrate,frameRate:fps}))
        throw Error('当前浏览器不支持 H.264 编码，请试试新版桌面 Chrome 或 Edge。');
      check();
      input=new lib.Input({source:new lib.BlobSource(blob),formats:lib.ALL_FORMATS});
      const track=await input.getPrimaryVideoTrack();
      if(!track||!await track.canDecode())throw Error('本机不能逐帧解码，请换用 H.264 编码的 MP4 视频。');
      const first=await track.getFirstTimestamp(),last=await track.computeDuration();
      if(!Number.isFinite(first+last)||last<=first||end>last+.12||first>=end)throw Error('所选时间超出视频画面范围，请缩短片段。');
      const audio=include&&await input.getPrimaryAudioTrack();
      let pcm;
      if(audio)pcm=await sound(lib,audio,start,length,check);
      check();
      const target=new lib.BufferTarget(),canvas=document.createElement('canvas');
      canvas.width=width;canvas.height=height;
      const paint=burn?null:painter(canvas),ctx=burn&&canvas.getContext('2d',{alpha:false});
      let count=0,packets=0;
      output=new lib.Output({format:new lib.Mp4OutputFormat({fastStart:'in-memory'}),target});
      const video=new lib.CanvasSource(canvas,{codec:'avc',bitrate,keyFrameInterval:2,onEncodedPacket:()=>count++});
      output.addVideoTrack(video,{frameRate:fps});
      let source;
      if(pcm){
        const settings={sampleRate:48000,numberOfChannels:pcm.numberOfChannels,bitrate:128000};
        if(!await lib.canEncodeAudio('aac',settings))throw Error('本机不支持 AAC 音频导出，请换浏览器或选择无声导出。');
        source=new lib.AudioBufferSource({codec:'aac',bitrate:128000,onEncodedPacket:()=>packets++});
        output.addAudioTrack(source);
      }
      check();await output.start();check();
      const times=Array.from({length:n},(_,i)=>clamp(start+i/fps,first,last-.000001));
      iterator=new lib.VideoSampleSink(track).samplesAtTimestamps(times);
      if(source){await source.add(pcm);source.close();}
      for(let i=0;i<n;i++){
        check();
        const {value:sample}=await iterator.next();
        if(!sample)throw Error('有一帧无法读取，试试缩短范围或换一个视频。');
        try{
          check();
          if(burn){
            sample.draw(ctx,0,0,width,height);
            // An overlay may need another decoded frame. Do not advance the
            // base sample or encoder until compositing has completed.
            await burn.paint(ctx,Math.round(i*1000/fps),i,fps,n);
          }else paint(sample,tween(a,b,i/(n-1)),fit);
          await video.add(i/fps,Math.min(1/fps,length-i/fps));
        }finally{sample.close();}
        if(i%5===0){progress(Math.floor((i+1)/n*99));await new Promise(r=>setTimeout(r,0));}
      }
      check();video.close();await output.finalize();finished=true;check();
      if(count!==n||source&&!packets||target.buffer?.byteLength<1000)throw Error('画面或音频编码不完整，请用更短的片段重试。');
      return new Blob([target.buffer],{type:'video/mp4'});
    }finally{
      signal.removeEventListener('abort',abort);
      try{await iterator?.return();}catch{}
      try{input?.dispose();}catch{}
      if(output&&!finished)try{await output.cancel();}catch{}
    }
  }
  async function readVideo(url,signal){
    if(!allowed(url))throw Error('请从当前空间选择视频。');
    const response=await fetch(url,{signal,credentials:'same-origin',redirect:'error'});
    if(!response.ok||!response.body)throw Error('没有读到视频，请重新选择。');
    if(Number(response.headers.get('Content-Length'))>cap){await response.body.cancel();throw Error('请选 240 MB 以内的视频。');}
    const reader=response.body.getReader(),chunks=[];
    let size=0;
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      size+=value.byteLength;
      if(size>cap){await reader.cancel();throw Error('请选 240 MB 以内的视频。');}
      chunks.push(value);
    }
    return new Blob(chunks,{type:response.headers.get('Content-Type')||'video/mp4'});
  }
  function open(ctx={}){
    const sourceSpace=document.documentElement.dataset.spaceId;
    const valid=()=>sourceSpace===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!ctx.valid||ctx.valid());
    if(!valid()||document.querySelector('#reframeLab'))return;
    const d=document.createElement('dialog');d.id='reframeLab';d.setAttribute('aria-labelledby','rfTitle');
    const btn=(key,name,props='')=>'<button type="button" data-rf="'+key+'" '+props+'>'+name+'</button>';
    const ico=k=>ctx.icon?.(k)||'';
    const slider=(name,label,min,max,step)=>'<label>'+label+'<input id="rf'+name+'" type="range" min="'+min+'" max="'+max+'" step="'+step+'"><output></output></label>';
    const time=(k,name)=>'<label>'+name+'<input type="number" min="0" step=".001" id="rf'+k+'" inputmode="decimal">'+btn(k,'用当前点','aria-label="将当前播放点设为'+name+'"')+'</label>';
    d.innerHTML='<header><h2 id="rfTitle">'+ico('video')+'视频改画幅</h2><span id="rfFile"></span>'+btn('choose','换视频','hidden aria-haspopup="dialog" aria-controls="rfSwap"')+
      btn('close','×','aria-label="关闭视频改画幅"')+'</header><input type="file" id="rfPicker" accept="video/*,.mp4,.mov,.webm" hidden>'+
      '<main class="rf-in"><div class="rf-upload"><div class="rf-logo">'+ico('video')+'</div><h3>横着拍，也能竖着发</h3>'+
      '<p>拖入视频，自己选主角。原片保留，处理在本机完成。</p>'+btn('local','选择本机视频','class="rf-main"')+
      '<small>最多 240 MB · 原片不超过 5 分钟 · 每次截取最多 60 秒</small></div>'+
      '<section id="rfLibrary"><h3>从这个空间选</h3><input type="search" aria-label="查找空间视频" placeholder="按片名找视频" maxlength="70"><div></div></section></main>'+
      '<main class="rf-work" hidden><section class="rf-player"><div class="rf-stage"><canvas aria-label="取景预览，拖动或用下方滑杆调整"></canvas></div>'+
      '<div class="rf-transport">'+btn('play','播放')+'<input id="rfPlayhead" type="range" min="0" step=".01" value="0" aria-label="播放位置"><time></time></div></section>'+
      '<section class="rf-panel"><h3>成片画幅</h3><div class="rf-ratios">'+Object.keys(formats).map(k=>btn('ratio','<i style="aspect-ratio:'+k.replace(':','/')+'"></i>'+k,'data-value="'+k+'"')).join('')+'</div>'+
      '<div class="rf-mode">'+btn('crop','铺满裁剪')+btn('fit','完整画面 · 虚化背景')+'</div>'+
      '<section class="rf-crop"><div class="rf-line"><h3>拖动画面取景</h3>'+btn('reset','回到居中')+'</div>'+
      '<div class="rf-line"><label><input type="checkbox" id="rfPan">从开头移到结尾</label><div id="rfEnds">'+btn('first','开头')+btn('last','结尾')+'</div></div>'+
      '<div class="rf-sliders">'+slider('X','左右',0,100,1)+slider('Y','上下',0,100,1)+slider('Z','放大',100,225,1)+'</div></section>'+
      '<div class="rf-line"><h3>截取范围 · 秒</h3>'+btn('restart','前 60 秒')+'</div><div class="rf-times">'+time('Start','开始')+time('End','结束')+'</div>'+
      '<div class="rf-line"><label><input id="rfAudio" type="checkbox" checked>保留原声</label><small id="rfInfo"></small></div></section></main>'+
      '<footer><p role="status" id="rfMsg"></p>'+btn('cancel','取消','hidden')+btn('save','下载 MP4','class="rf-main" hidden')+'</footer>'+
      '<dialog id="rfSwap" aria-labelledby="rfSwapTitle"><div class="rf-line"><h3 id="rfSwapTitle">换一条视频</h3>'+btn('back','返回编辑')+'</div>'+
      '<p id="rfSwapMsg" role="status"></p>'+btn('replace-local','选择本机视频','class="rf-main"')+'</dialog>';
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)],button=k=>q('[data-rf="'+k+'"]');
    const swap=q('#rfSwap'),message=s=>q(swap.open?'#rfSwapMsg':'#rfMsg').textContent=s;
    const input=q('.rf-in'),work=q('.rf-work'),canvas=q('canvas'),paint=painter(canvas);
    let video=document.createElement('video');
    const initial=document.activeElement,assets=(ctx.assets||[]).filter(r=>r.kind==='video'&&allowed(r.url)).map(r=>({name:String(r.name||'未命名视频'),id:r.id,url:r.url}));
    const current=ctx.output?.result?.video_url;
    if(allowed(current)){
      const index=assets.findIndex(v=>v.url===current);
      const selected=index===-1?null:assets.splice(index,1)[0];
      assets.unshift({id:selected?.id,name:ctx.outputName||ctx.output.result.name||selected?.name||'作品成片',url:current});
    }
    let action,blob,url,name,ratio='9:16',fit=false,a=neutral(),b=neutral(),last=false,frame=0,drag=null,playing=false,closed=false;
    const live=()=>!closed&&d.isConnected&&valid();
    const duration=()=>fixed(video.duration);
    const start=()=>q('#rfStart').valueAsNumber,end=()=>q('#rfEnd').valueAsNumber;
    const pan=()=>q('#rfPan').checked;
    const currentPose=()=>pan()&&last?b:a;
    function render(){
      if(video.readyState<2||!url)return;
      q('#rfPlayhead').value=video.currentTime;
      q('time').textContent=clock(video.currentTime)+' / '+clock(video.duration);
      const progress=(video.currentTime-start())/Math.max(.16,end()-start()-.04);
      const pose=pan()&&!fit?tween(a,b,Number.isFinite(progress)?progress:0):a;
      paint(video,pose,fit);
    }
    function stop(){
      playing=false;video.pause();cancelAnimationFrame(frame);button('play').textContent='播放';
    }
    function tick(){
      if(!live()||!playing||video.currentTime>=end()||video.ended){stop();if(video.currentTime>end())video.currentTime=Math.max(start(),end()-.04);render();return;}
      render();frame=requestAnimationFrame(tick);
    }
    function seek(t){stop();if(Number.isFinite(t))video.currentTime=clamp(t,0,video.duration);render();}
    function focusEnd(){if(pan()&&!fit)seek(last?Math.max(start(),end()-.04):start());else stop();}
    function validate(){
      const [w,h]=formats[ratio];let error='';
      try{const len=range(start(),end(),duration());q('#rfInfo').textContent=w+' × '+h+' · '+len+' 秒';}
      catch(e){error=e.message;q('#rfInfo').textContent='请调整时间';}
      button('save').disabled=!!error;
      message(error||(!q('#rfAudio').disabled&&q('#rfAudio').checked?'在本机导出，不修改原片。':'将导出无声视频。'));
      return !error;
    }
    function sync(){
      const [w,h]=formats[ratio],pose=currentPose();
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
      for(const el of all('[data-value]'))el.setAttribute('aria-pressed',String(el.dataset.value===ratio));
      for(const [k,v] of [['fit',fit],['crop',!fit],['first',!last],['last',last]])button(k).setAttribute('aria-pressed',String(v));
      q('.rf-crop').hidden=fit;q('#rfEnds').hidden=!pan();
      const box=bounds(w,h,video.videoWidth,video.videoHeight,pose);
      for(const [i,key] of ['x','y','z'].entries()){
        const el=q('#rf'+key.toUpperCase());
        el.value=Math.round(pose[key]*100);el.nextElementSibling.textContent=el.value+'%';
        el.disabled=i<2&&Math.abs(box[i+2]-(i?h:w))<1;
      }
      validate();render();
    }
    function resetRange(entry){
      const initial=startingRange(duration(),entry);
      q('#rfStart').value=initial.start;q('#rfEnd').value=initial.end;
      button('restart').textContent=duration()>60?'前 60 秒':'整段';
      return initial.at;
    }
    function libraryList(){
      const k=q('#rfLibrary input').value.toLowerCase().trim();
      const list=q('#rfLibrary div');list.replaceChildren();
      assets.forEach((r,i)=>{
        if(!r.name.toLowerCase().includes(k))return;
        const el=document.createElement('button');el.type='button';el.dataset.rf='asset';el.dataset.index=i;
        el.textContent=r.name;el.title=r.name;list.append(el);
      });
      if(!list.children.length)list.textContent='没有找到视频，可选择本机文件。';
    }
    function dispose(v,u){
      v.removeEventListener('seeked',render);v.pause();v.removeAttribute('src');v.load();
      if(u)URL.revokeObjectURL(u);
    }
    function release(){
      stop();dispose(video,url);url=blob=null;drag=null;
    }
    function back(){
      if(action){action.abort();return;}
      swap.close();button('choose').focus({preventScroll:true});
    }
    function close(){
      if(closed)return;
      closed=true;observer.disconnect();action?.abort();release();if(swap.open)swap.close();d.close();d.remove();
      if(initial?.isConnected)initial.focus({preventScroll:true});
    }
    function busy(v){
      input.inert=work.inert=v;button('choose').disabled=v;button('cancel').hidden=!v;
      button('save').hidden=v||work.hidden;
      q('#rfLibrary').inert=button('replace-local').disabled=v;
      button('back').textContent=v?'取消读取':'返回编辑';
    }
    async function load(item,entry){
      if(action||!item)return;
      const controller=action=new AbortController(),{signal}=controller;
      busy(true);message('正在本机读取视频…');
      const candidate=document.createElement('video');
      candidate.playsInline=true;candidate.preload='auto';
      let candidateUrl;
      const timer=setTimeout(()=>controller.abort('timeout'),60000);
      try{
        const file=item instanceof Blob?item:await readVideo(item.url,signal);
        if(!file.size||file.size>cap)throw Error('请选一个 240 MB 以内的视频。');
        signal.throwIfAborted();
        candidateUrl=URL.createObjectURL(file);
        await new Promise((resolve,reject)=>{
          candidate.onloadeddata=resolve;candidate.onerror=()=>reject(Error('无法播放这个文件，试试 H.264 编码的 MP4。'));
          signal.addEventListener('abort',()=>reject(signal.reason),{once:true});candidate.src=candidateUrl;
        });
        const len=fixed(candidate.duration);
        if(!(candidate.videoWidth&&candidate.videoHeight&&len>=.2&&len<=300))throw Error('请选择 0.2 秒至 5 分钟的视频。');
        let hasAudio=true,checkInput;
        try{
          const lib=await library();
          checkInput=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
          hasAudio=!!await checkInput.getPrimaryAudioTrack();
        }finally{checkInput?.dispose();}
        signal.throwIfAborted();if(!live())return;
        // Keep the current clip and crop settings until both the decoder and container checks succeed.
        release();video=candidate;url=candidateUrl;blob=file;name=String(item.name||'视频');
        video.addEventListener('seeked',render);
        if(swap.open)swap.close();
        q('#rfAudio').checked=hasAudio;q('#rfAudio').disabled=!hasAudio;video.muted=!hasAudio;
        q('#rfFile').textContent=name+' · '+video.videoWidth+' × '+video.videoHeight;
        q('#rfFile').title=name;
        q('#rfPlayhead').max=duration();const at=resetRange(entry);q('#rfInfo').textContent='';
        a=neutral();b=neutral();last=fit=q('#rfPan').checked=false;ratio='9:16';
        input.hidden=true;work.hidden=false;button('choose').hidden=false;sync();q('.rf-panel').scrollTop=0;
        if(at)seek(at);
      }catch(e){
        if(live()){message(signal.aborted?signal.reason==='timeout'?'读取超时，请重新选择。':'已取消。':e.message||'读不到这个文件，请换一个视频。');}
      }finally{
        clearTimeout(timer);candidate.onloadeddata=candidate.onerror=null;action=null;
        if(candidate!==video)dispose(candidate,candidateUrl);
        if(live()){busy(false);button(swap.open?'replace-local':work.hidden?'local':'play').focus({preventScroll:true});}
      }
    }
    async function save(){
      if(action||!validate())return;
      stop();busy(true);message('检查视频和原声…');
      const ctl=action=new AbortController();
      try{
        const data=await encode(blob,{start:start(),end:end(),duration:duration(),ratio,fit,a,b:pan()?b:a,include:q('#rfAudio').checked},
          ctl.signal,n=>message('正在导出 · '+n+'%'));
        if(!live()||ctl.signal.aborted)return;
        const link=document.createElement('a');
        link.href=URL.createObjectURL(data);link.download=name.replace(/\.[^.]+$/,'').replace(/[<>:"/\\|?*\x00-\x1f]/gu,'_').slice(0,72)+'-'+ratio.replace(':','x')+'.mp4';
        document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
        if(live())window.CutSuite?.keep?.(data,link.download,'reframe');
        message('已生成 '+(data.size/1048576).toFixed(1)+' MB，已发起下载。');
      }catch(e){if(live())message(ctl.signal.aborted?'已取消，原片不变。':/[\u4e00-\u9fff]/u.test(e.message)?e.message:'浏览器未能编码，请换一个片段或改用新版桌面 Chrome。');}
      finally{action=null;if(live())busy(false);}
    }
    async function click(key,target){
      if(!live()||key==='close'){close();return;}
      if(key==='cancel'){action?.abort();return;}
      if(key==='back')return back();
      if(action)return;
      if(key==='local'||key==='replace-local')return q('#rfPicker').click();
      if(key==='asset')return load(assets[target.dataset.index]);
      if(key==='choose'){
        stop();
        if(!swap.contains(q('#rfLibrary')))swap.append(q('#rfLibrary'),q('#rfPicker'));
        swap.showModal();message('选好新视频才会替换。返回编辑会保留原来的画幅和时间。');
        button('replace-local').focus({preventScroll:true});return;
      }
      if(key==='play'){
        if(playing){stop();return;}
        if(!validate())return;
        if(video.currentTime<start()||video.currentTime>=end()-.02)video.currentTime=start();
        button('play').textContent='暂停';playing=true;
        try{await video.play();if(playing)tick();}catch{if(playing){stop();message('本机无法继续播放，请重新选片。');}}
        return;
      }
      if(key==='save')return save();
      stop();
      if(key==='ratio')ratio=target.dataset.value;
      if(key==='crop'||key==='fit')fit=key==='fit';
      if(key==='first'||key==='last'){last=key==='last';focusEnd();}
      if(key==='reset'){Object.assign(currentPose(),neutral());focusEnd();}
      if(key==='Start'||key==='End')q('#rf'+key).value=fixed(video.currentTime);
      if(key==='restart'){resetRange();seek(0);}
      sync();
    }
    d.addEventListener('click',e=>{
      e.stopPropagation();const el=e.target.closest('[data-rf]');if(el&&!el.disabled)void click(el.dataset.rf,el);
    });
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('cancel',e=>{e.preventDefault();if(action)action.abort();else close();});
    d.addEventListener('close',close);
    d.addEventListener('input',e=>{
      e.stopPropagation();if(action||!live())return;
      const el=e.target;
      if(el.type==='search')return libraryList();
      if(el.type==='file'){const f=el.files[0];el.value='';void load(f);return;}
      if(el.id==='rfPlayhead'){seek(el.valueAsNumber);return;}
      if(el.id==='rfAudio')video.muted=!el.checked;
      if(el.id==='rfPan'){if(el.checked)b={...a};last=false;focusEnd();}
      if(/^rf[XYZ]$/.test(el.id)){focusEnd();currentPose()[el.id.at(-1).toLowerCase()]=el.valueAsNumber/100;}
      if(el.type==='number'){stop();if(pan()&&!fit&&el.value&&validate())focusEnd();}
      sync();
    });
    swap.addEventListener('cancel',e=>{e.preventDefault();e.stopPropagation();back();});
    swap.addEventListener('dragover',e=>e.preventDefault());
    swap.addEventListener('drop',e=>{e.preventDefault();if(swap.open)void load(e.dataTransfer.files[0]);});
    input.addEventListener('dragover',e=>e.preventDefault());
    input.addEventListener('drop',e=>{e.preventDefault();if(!input.hidden)void load(e.dataTransfer.files[0]);});
    canvas.addEventListener('pointerdown',e=>{
      if(fit||action||!e.isPrimary)return;
      e.preventDefault();focusEnd();canvas.setPointerCapture(e.pointerId);
      drag={x:e.clientX,y:e.clientY,pose:{...currentPose()}};
    });
    canvas.addEventListener('pointermove',e=>{
      if(!drag||!canvas.hasPointerCapture(e.pointerId)||fit||action)return;
      const w=canvas.width,h=canvas.height,[,,sw,sh]=bounds(w,h,video.videoWidth,video.videoHeight,drag.pose);
      if(sw-w>1)currentPose().x=clamp(drag.pose.x-(e.clientX-drag.x)*w/canvas.clientWidth/(sw-w));
      if(sh-h>1)currentPose().y=clamp(drag.pose.y-(e.clientY-drag.y)*h/canvas.clientHeight/(sh-h));
      sync();
    });
    canvas.addEventListener('lostpointercapture',()=>{drag=null;});
    const observer=new MutationObserver(()=>{if(!valid())close();});
    for(const el of [document.body,document.documentElement])observer.observe(el,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    document.body.append(d);libraryList();d.showModal();
    const item=ctx.file||(ctx.url?{url:ctx.url,name:ctx.name}:ctx.assetId?assets.find(a=>a.id===ctx.assetId):
      ctx.preferOutput&&allowed(current)?assets[0]:null);
    // Only the first, explicitly supplied source receives the hand-off.
    // Swapping videos later starts with that video's own default range.
    if(item)void load(item,ctx);else button('local').focus({preventScroll:true});
  }
  return {open,range,startingRange,bounds,tween,allowed,readVideo,encode};
})();
