'use strict';
window.VoiceOver=(()=>{
  const MB=1024*1024, rate=48000, block=960;
  const library=()=>window.Mediabunny||import('/vendor/mediabunny.min.mjs');
  const allowed=u=>typeof u==='string'&&/^\/media\/(?:uploads|outputs|seed)\/[^\\?#]+$/u.test(u)&&!/(?:\.\.|%(?:2e|5c|2f))/i.test(u);
  const clock=t=>{const n=Math.round(t*10);return Math.floor(n/600)+':'+(n%600/10).toFixed(1).padStart(4,'0');};
  function limits(f,voice){
    if(!f?.size||f.size>(voice?30:180)*MB)throw Error(voice?'请选择 30 MB 以内的旁白。':'请选择 180 MB 以内的视频。');
  }
  function range(duration,offset,voice){
    if(!Number.isFinite(duration)||duration<.2||duration>120.001)throw Error('视频请控制在 0.2 至 120 秒。');
    if(!Number.isFinite(offset)||offset<0||offset>duration-.1)throw Error('旁白开始点要在片内，至少留出 0.1 秒。');
    if(!Number.isFinite(voice)||voice<.1||voice>120.001)throw Error('旁白请控制在 0.1 至 120 秒。');
    return Math.min(voice,duration-offset);
  }
  // Follow speech rather than ducking the original throughout long pauses.
  function envelope(channels){
    const frames=Math.ceil(channels[0].length/block),gains=new Float32Array(frames+1).fill(1);
    let gain=1,hold=0;
    for(let i=0;i<frames;i++){
      let energy=0;
      const end=Math.min((i+1)*block,channels[0].length);
      for(const ch of channels)for(let j=i*block;j<end;j++)energy+=ch[j]*ch[j];
      if(energy>0.00011*(end-i*block)*channels.length)hold=10;
      gain=hold>0?Math.max(.25,gain-.375):Math.min(1,gain+.05);
      if(hold>0)hold--;gains[i+1]=gain;
    }
    return gains;
  }
  function combine(dst,bg,vo,at,original,volume,duck){
    for(let j=0;j<dst.length;j++){
      const k=j-at;
      let g=1,v=0;
      if(k>=0&&k<vo.length){
        if(duck){
          const i=Math.floor(k/block);
          g=duck[i]+(duck[i+1]-duck[i])*(k%block)/block;
        }
        v=volume*vo[k];
      }else if(duck&&k>=vo.length)g=Math.min(1,duck[duck.length-1]+(k-vo.length)/(rate*.28));
      const sample=v+(bg?.[j]||0)*original*g;
      dst[j]=Math.max(-1,Math.min(1,sample));
    }
  }
  function mix(bg,vo,seconds,offset,original,volume,automatic){
    range(seconds,offset,vo.duration);
    const channels=Math.max(bg?.numberOfChannels||1,vo.numberOfChannels);
    const result=new AudioBuffer({length:Math.round(seconds*rate),sampleRate:rate,numberOfChannels:channels});
    const duck=automatic&&bg&&envelope(Array.from({length:vo.numberOfChannels},(_,i)=>vo.getChannelData(i)));
    for(let i=0;i<channels;i++)combine(result.getChannelData(i),bg?.getChannelData(i%bg.numberOfChannels),
      vo.getChannelData(i%vo.numberOfChannels),Math.round(offset*rate),original,volume,duck);
    return result;
  }
  async function read(url,signal){
    if(!allowed(url))throw Error('仅支持当前空间的视频。');
    const space=document.documentElement.dataset.spaceId;
    const r=await fetch(url,{signal,redirect:'error',cache:'no-store',credentials:'same-origin',headers:space?{'X-Xiaodu-Space':space}:{}});
    if(!r.ok||!r.body)throw Error('原视频不可用，请重新选择。');
    if(Number(r.headers.get('Content-Length'))>180*MB){await r.body.cancel();throw Error('请选择 180 MB 以内的视频。');}
    const reader=r.body.getReader(),chunks=[];let size=0;
    while(true){
      const {done,value}=await reader.read();if(done)break;
      size+=value.byteLength;
      if(size>180*MB){await reader.cancel();throw Error('请选择 180 MB 以内的视频。');}
      chunks.push(value);
    }
    return new Blob(chunks,{type:r.headers.get('Content-Type')||'video/mp4'});
  }
  async function sound(lib,track,duration,signal){
    const hz=await track.getSampleRate(),channels=await track.getNumberOfChannels();
    if(channels>2||hz>96000||!await track.canDecode())throw Error('无法解码原声。');
    const raw=new AudioBuffer({length:Math.round(duration*hz),sampleRate:hz,numberOfChannels:channels});
    let wrote=0;
    for await(const {timestamp,buffer} of new lib.AudioBufferSink(track).buffers(0,duration)){
      signal.throwIfAborted();
      if(buffer.sampleRate!==hz||channels!==buffer.numberOfChannels)throw Error('原声音轨发生变化。');
      const position=Math.round(timestamp*hz),to=Math.max(0,position),skip=Math.max(0,-position);
      const count=Math.min(raw.length-to,buffer.length-skip);
      if(count<=0)continue;
      for(let c=0;c<channels;c++)raw.copyToChannel(buffer.getChannelData(c).subarray(skip,skip+count),c,to);
      wrote+=count;
    }
    if(!wrote)throw Error('原声为空。');
    if(hz===rate)return raw;
    const offline=new OfflineAudioContext(channels,Math.round(duration*rate),rate);
    const source=offline.createBufferSource();source.buffer=raw;source.connect(offline.destination);source.start();
    return offline.startRendering();
  }
  // Copy H.264 samples directly, retaining the source framing, rotation and timing.
  async function output(file,pcm,signal,progress){
    const lib=await library();signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
    const target=new lib.BufferTarget(),out=new lib.Output({format:new lib.Mp4OutputFormat({fastStart:'in-memory'}),target});
    let finished=false,started=false;
    try{
      const track=await input.getPrimaryVideoTrack();
      if(!track||await track.getCodec()!=='avc')throw Error('请使用 H.264 视频。');
      const cfg=await track.getDecoderConfig(),matrix=await track.getTransformationMatrix();
      const video=new lib.EncodedVideoPacketSource('avc');
      out.addVideoTrack(video,{decoderConfig:cfg,transformationMatrix:matrix});
      if(!await lib.canEncodeAudio('aac',{sampleRate:rate,numberOfChannels:pcm.numberOfChannels,bitrate:160000}))
        throw Error('浏览器不支持 AAC 导出，请换用新版桌面 Chrome 或 Edge。');
      let packets=0;
      const audio=new lib.AudioBufferSource({codec:'aac',bitrate:160000,onEncodedPacket:()=>packets++});
      out.addAudioTrack(audio);signal.throwIfAborted();await out.start();started=true;
      const sink=new lib.EncodedPacketSink(track);let n=0;
      await audio.add(pcm);audio.close();
      for await(const packet of sink.packets()){
        signal.throwIfAborted();await video.add(packet,n?undefined:{decoderConfig:cfg});
        if(n++%50===0){progress(Math.min(99,Math.ceil(packet.timestamp*100/pcm.duration)));await new Promise(r=>setTimeout(r,0));}
      }
      signal.throwIfAborted();video.close();await out.finalize();finished=true;
      if(!n||!packets||!target.buffer?.byteLength)throw Error('导出不完整，请换个视频试试。');
      return new Blob([target.buffer],{type:'video/mp4'});
    }finally{
      input.dispose();
      if(started&&!finished)try{await out.cancel();}catch{}
    }
  }
  function open(ctx={}){
    const initial=document.activeElement,space=document.documentElement.dataset.spaceId;
    const valid=()=>!document.body.hasAttribute('data-space-changed')&&space===document.documentElement.dataset.spaceId&&(!ctx.valid||ctx.valid());
    if(!valid()||document.querySelector('#voiceOver'))return;
    const d=document.createElement('dialog');d.id='voiceOver';d.setAttribute('aria-labelledby','voTitle');
    const btn=(key,label,attr='')=>'<button type="button" data-vo="'+key+'" '+attr+'>'+label+'</button>';
    const volume=(k,label,max,value)=>'<label class="vo-vol">'+label+'<input type="range" id="vo'+k+'" min="0" max="'+max+'" value="'+value+'"><output>'+value+'%</output></label>';
    const bars=Array.from({length:43},(_,i)=>'<i style="height:'+Math.round(10+Math.abs(Math.cos(i*.45))*Math.abs(Math.sin(i*4))*54)+'px"></i>').join('');
    d.innerHTML='<header><h2 id="voTitle">'+(ctx.icon?.('audio')||'')+'给视频配音</h2><span id="voName"></span>'+
      btn('change','换视频','hidden')+btn('close','×','aria-label="关闭配音"')+'</header>'+
      '<input type="file" id="voVideo" accept="video/mp4,video/quicktime,.mp4,.m4v,.mov" hidden>'+
      '<input type="file" id="voFile" accept="audio/*,.mp3,.wav,.m4a" hidden>'+
      '<section class="vo-start"><div aria-hidden="true">'+bars+'</div><h3>看着画面，把话说出来</h3>'+
      '<p>选一条视频，加一段旁白。录音和混音都在本机完成。</p>'+btn('pick','选择视频','class="vo-go"')+
      '<small>建议用 H.264 的 MP4 · 最长 120 秒 · 180 MB 以内</small></section>'+
      '<main hidden><section class="vo-screen"><div class="vo-stage"><video muted playsinline preload="auto"></video><strong id="voCount" hidden></strong></div>'+
      '<div class="vo-row">'+btn('play','播放')+'<input type="range" id="voTime" min="0" step=".01" value="0" aria-label="播放进度"><time></time></div>'+
      '<div class="vo-wave"><canvas width="960" height="80"></canvas><i></i></div>'+
      '<div class="vo-row vo-meta"><span id="voStatus">还没有旁白</span><span id="voDuration"></span></div></section>'+
      '<aside><section><h3>旁白</h3><div class="vo-buttons">'+btn('audio','导入音频')+btn('record','开始录音')+'</div>'+
      '<p id="voHint">从当前画面倒数 3 秒后录音，录制时原片静音。</p><label class="vo-script">提词稿 <small>只供自己看</small>'+
      '<textarea id="voText" placeholder="把想说的话贴在这里…" rows="3" maxlength="6000"></textarea></label></section>'+
      '<section id="voPanel"><h3>混音</h3><label class="vo-offset">旁白从第 <input type="number" id="voOffset" min="0" value="0" step=".01"> 秒开始</label>'+
      '<div class="vo-buttons">'+btn('here','用当前点')+btn('listen','从旁白试听')+'</div>'+
      volume('Volume','旁白',180,100)+volume('Bg','原声',100,70)+
      '<label class="vo-duck"><input id="voDuck" type="checkbox" checked>说话时自动压低原声</label><p id="voNote"></p></section></aside></main>'+
      '<footer><p id="voMsg" role="status"></p>'+btn('stop','停止录音','hidden')+btn('cancel','取消','hidden')+
      btn('save','导出 MP4','class="vo-go" hidden')+'</footer>';
    const q=s=>d.querySelector(s),button=k=>q('[data-vo="'+k+'"]'),video=q('video'),aside=q('aside');
    const start=q('.vo-start'),work=q('main'),time=q('#voTime'),offset=q('#voOffset'),count=q('#voCount');
    const msg=t=>q('#voMsg').textContent=t,live=()=>d.open&&valid(),duration=()=>video.duration;
    let file,url,name,original,voice,voiceName,buffer,engine,playing,node,rec,stream,recording,recordTimer;
    let busy,dirty=false,ready=false,playStart=0,phase=0;
    const sourceText=String(ctx.text||'').slice(0,6000);
    q('#voText').value=sourceText;
    const observer=new MutationObserver(()=>{if(!valid())dispose();});
    function updateTime(){
      time.value=video.currentTime;q('time').textContent=clock(video.currentTime)+' / '+clock(duration());
      q('.vo-wave i').style.left=Math.min(100,video.currentTime/duration()*100)+'%';
    }
    function wave(){
      const canvas=q('canvas'),c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
      c.clearRect(0,0,w,h);
      const data=voice?.getChannelData(0),track=original?.getChannelData(0);
      function line(samples,y,amp,color,shift){
        c.fillStyle=color;const step=duration()*rate*7/w;
        for(let x=0;x<w;x+=7){
          const i=Math.round(x*duration()*rate/w)-shift;
          if(i<0||!samples||i>=samples.length)continue;
          let peak=0;for(let j=i;j<Math.min(i+step,samples.length);j+=11)peak=Math.max(Math.abs(samples[j]),peak);
          const px=Math.max(1,Math.round(Math.min(1,peak*2.1)*amp));
          c.fillRect(x,y-px,4,2*px);
        }
      }
      line(track,62,16,'#90a9cf',0);line(data,23,21,'#8af6d8',Math.round(offset.valueAsNumber*rate)||0);
    }
    function sync(){
      button('cancel').hidden=!busy;button('stop').hidden=!recording;
      button('change').hidden=work.hidden||!!busy;button('save').hidden=work.hidden||!!busy;
      start.inert=!!busy;work.inert=!!busy&&!recording;
      d.classList.toggle('vo-recording',!!recording);
      for(const e of work.querySelectorAll('button,input,textarea'))e.disabled=!!busy;
      if(work.hidden)return;
      q('#voBg').disabled=q('#voDuck').disabled=!original||!voice||!!busy;
      q('#voVolume').disabled=button('listen').disabled=!voice||!!busy;
      q('#voStatus').textContent=voiceName||'还没有旁白';
      q('#voDuration').textContent=voice?clock(voice.duration):'';
      let warning='',ok=false;
      if(voice)try{
        const n=range(duration(),offset.valueAsNumber,voice.duration);
        if(q('#voVolume').valueAsNumber===0)warning='请先调高旁白音量。';
        else{ok=true;if(n<voice.duration-.01)warning='片尾会截掉 '+(voice.duration-n).toFixed(2)+' 秒旁白。';}
      }catch(e){warning=e.message;}
      q('#voNote').textContent=warning;button('save').disabled=!ok;
      updateTime();wave();
    }
    function silence(){
      if(node){try{node.stop();}catch{}node.disconnect();node=null;}
    }
    function stop(){
      playing=false;video.pause();silence();button('play').textContent='播放';
    }
    function audio(){
      if(!voice)return original;
      if(!buffer)buffer=mix(original,voice,duration(),offset.valueAsNumber,q('#voBg').valueAsNumber/100,q('#voVolume').valueAsNumber/100,q('#voDuck').checked);
      return buffer;
    }
    function hear(){
      silence();if(!playing||!engine||video.paused||!live())return;
      const pcm=audio();if(!pcm||video.currentTime>=pcm.duration)return;
      node=engine.createBufferSource();node.buffer=pcm;node.connect(engine.destination);
      playStart=engine.currentTime-video.currentTime;node.start(0,video.currentTime);
    }
    async function play(fromVoice){
      if(playing&&!fromVoice)return stop();
      stop();const point=fromVoice?offset.valueAsNumber:video.ended||duration()-video.currentTime<.02?0:video.currentTime;
      try{
        if(!engine)engine=new AudioContext();
        await engine.resume();if(!live()||busy)return;
        if(!Number.isFinite(point))throw Error('请填写开始时间。');
        audio();video.currentTime=point;playing=true;button('play').textContent='暂停';
        await video.play();
      }catch(e){if(live()&&e.name!=='AbortError'){stop();msg(e.message||'暂时无法试听。');}}
    }
    video.addEventListener('playing',hear);
    video.addEventListener('waiting',silence);
    video.addEventListener('pause',silence);
    video.addEventListener('timeupdate',()=>{
      if(!live())return dispose();
      if(!ready)return;
      updateTime();
      if(playing&&node&&Math.abs(engine.currentTime-playStart-video.currentTime)>.13)hear();
    });
    video.addEventListener('ended',()=>recording?finish():stop());
    function release(){
      ready=false;stop();video.onloadeddata=null;video.onerror=null;
      video.removeAttribute('src');video.load();if(url)URL.revokeObjectURL(url);
      file=url=original=voice=voiceName=buffer=null;offset.value=0;
      start.hidden=false;work.hidden=true;q('#voName').textContent='';dirty=false;
    }
    function cleanupMic(){
      clearTimeout(recordTimer);count.hidden=true;stop();
      if(rec?.state==='recording')rec.stop();
      stream?.getTracks().forEach(t=>t.stop());stream=rec=null;recording=false;
    }
    function cancel(){
      phase++;busy?.abort();busy=null;cleanupMic();
      if(!ready)release();if(live()){sync();msg('已取消，原片不变。');}
    }
    function dispose(){
      if(!d.isConnected)return;
      observer.disconnect();cancel();release();engine?.close().catch(()=>{});engine=null;
      if(d.open)d.close();d.remove();if(initial?.isConnected)initial.focus({preventScroll:true});
    }
    async function run(job){
      if(busy||!live())return;
      stop();const id=++phase,ctrl=busy=new AbortController();sync();
      const timer=setTimeout(()=>{if(busy===ctrl){cancel();msg('操作超时，请重新选择。');}},155000);
      try{await job(ctrl.signal);}
      catch(e){
        if(live()&&phase===id){
          if(!ready)release();
          msg(/[\u4e00-\u9fff]/u.test(e.message)?e.message:'读写失败，请检查格式，或使用新版桌面 Chrome。');
        }
      }finally{
        clearTimeout(timer);
        if(phase===id){
          cleanupMic();busy=null;if(live())sync();
        }
      }
    }
    async function load(item,audioFile){
      return run(async signal=>{
        release();msg('读取视频和原声…');
        const blob=item instanceof Blob?item:await read(item,signal);signal.throwIfAborted();limits(blob,false);
        file=blob;name=blob.name||ctx.title||'视频';url=URL.createObjectURL(blob);
        await new Promise((resolve,reject)=>{
          video.onloadeddata=resolve;video.onerror=()=>reject(Error('视频无法播放，请选择 H.264 的 MP4。'));
          signal.addEventListener('abort',()=>reject(signal.reason),{once:true});video.src=url;
        });
        signal.throwIfAborted();range(duration(),0,.1);
        const lib=await library(),input=new lib.Input({source:new lib.BlobSource(blob),formats:lib.ALL_FORMATS});
        let bg=null,info='原片没有音轨，将只保留旁白。';
        try{
          const track=await input.getPrimaryVideoTrack();
          if(!track||await track.getCodec()!=='avc')throw Error('请选 H.264 视频，其他编码可先用「视频改画幅」另存。');
          const soundTrack=await input.getPrimaryAudioTrack();signal.throwIfAborted();
          if(soundTrack){bg=await sound(lib,soundTrack,duration(),signal);info='先导入旁白，或从当前画面开始录音。';}
        }finally{input.dispose();}
        signal.throwIfAborted();if(!live())return;
        video.onloadeddata=video.onerror=null;original=bg;
        q('#voName').textContent=name+' · '+video.videoWidth+' × '+video.videoHeight;
        time.max=duration();offset.max=Math.max(0,duration()-.1).toFixed(2);
        ready=true;work.hidden=false;start.hidden=true;msg(info);aside.scrollTop=0;
        if(audioFile)await decode(audioFile,signal);
      });
    }
    async function decode(data,signal,point){
      limits(data,true);msg('读取旁白…');
      if(point===undefined){
        const probe=new Audio(),link=URL.createObjectURL(data);
        try{
          await new Promise((resolve,reject)=>{
            probe.onloadedmetadata=resolve;probe.onerror=()=>reject(Error('读不到旁白，请试试 MP3 或 WAV。'));
            signal.addEventListener('abort',()=>reject(signal.reason),{once:true});probe.src=link;
          });
          range(duration(),0,probe.duration);
        }finally{probe.removeAttribute('src');probe.load();URL.revokeObjectURL(link);}
      }
      signal.throwIfAborted();
      const raw=await new OfflineAudioContext(2,1,rate).decodeAudioData(await data.arrayBuffer());
      signal.throwIfAborted();if(!live())return;
      if(raw.numberOfChannels>2)throw Error('旁白只支持单声道或双声道。');
      range(duration(),0,raw.duration);
      if(point!==undefined)offset.value=point.toFixed(2);
      voice=raw;voiceName=data.name||'本次录音';buffer=null;dirty=point!==undefined;
      video.currentTime=Math.max(0,Math.min(duration()-.1,offset.valueAsNumber||0));
      msg('旁白已就位，先试听再导出。');aside.scrollTop=aside.scrollHeight;
    }
    function finish(){if(rec?.state==='recording'){clearTimeout(recordTimer);video.pause();rec.stop();}}
    async function record(signal){
      if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error('浏览器不支持录音，请直接导入旁白。');
      const point=duration()-video.currentTime<.25?0:video.currentTime;
      video.currentTime=point;msg('请允许使用麦克风。');
      const mic=await navigator.mediaDevices.getUserMedia({audio:true}).catch(()=>{throw Error('没能打开麦克风，请检查授权或直接导入音频。');});
      if(signal.aborted||!live()){mic.getTracks().forEach(t=>t.stop());return;}
      stream=mic;
      for(let i=3;i>0;i--){
        count.textContent=i;count.hidden=false;msg('准备好，倒数后跟着画面说。');
        await new Promise(r=>setTimeout(r,1000));signal.throwIfAborted();if(!live())return;
      }
      count.hidden=true;
      const chunks=[],recorder=rec=new MediaRecorder(stream);
      await new Promise((resolve,reject)=>{
        recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
        recorder.onstop=resolve;recorder.onerror=()=>reject(Error('录音中断，请再录一次。'));
        signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
        recording=true;sync();aside.scrollTop=0;msg('正在录音，画面播完会自动停。');
        recorder.start(1000);recordTimer=setTimeout(finish,Math.ceil((duration()-point)*1000)+150);
        video.play().catch(()=>reject(Error('视频未能播放，请重试。')));
      });
      signal.throwIfAborted();if(!live())return;
      cleanupMic();sync();await decode(new Blob(chunks,{type:recorder.mimeType}),signal,point);
    }
    async function save(signal){
      msg('正在合成旁白和原声…');
      const blob=await output(file,audio(),signal,n=>{if(!signal.aborted)msg('正在导出 · '+n+'%');});
      if(!live()||signal.aborted)return;
      const filename=name.replace(/\.[^.]+$/,'').replace(/[<>:"/\\|?*\x00-\x1f]/gu,'_').slice(0,72)+'-配音.mp4';
      const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=filename;
      document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),60000);
      dirty=false;msg('已生成 '+(blob.size/MB).toFixed(1)+' MB 的配音版，已发起下载。');
      window.CutSuite?.keep?.(blob,filename,'voice-over');
    }
    async function discard(){
      if(!dirty&&!recording)return true;
      return (ctx.ask?await ctx.ask('放弃本次录音？','这段录音还没有导出。','放弃录音'):window.confirm('这段录音还没导出，确认放弃？'));
    }
    async function click(k){
      if(!live())return dispose();
      if(k==='close'){if(await discard())dispose();return;}
      if(k==='cancel')return cancel();
      if(k==='stop')return finish();
      if(busy)return;
      if(k==='pick'||k==='change'){stop();q('#voVideo').click();return;}
      if(k==='audio'){stop();q('#voFile').click();return;}
      if(k==='record'){stop();if(await discard())return run(record);return;}
      if(k==='here'){stop();offset.value=video.currentTime.toFixed(2);buffer=null;sync();return;}
      if(k==='play'||k==='listen')return play(k==='listen');
      if(k==='save')return run(save);
    }
    d.addEventListener('click',e=>{e.stopPropagation();const el=e.target.closest('[data-vo]');if(el)void click(el.dataset.vo);});
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('cancel',e=>{e.preventDefault();if(busy&&!recording)cancel();else void click('close');});
    d.addEventListener('close',dispose,{once:true});
    for(const picker of [q('#voFile'),q('#voVideo')])picker.onchange=async()=>{
      const f=picker.files[0];picker.value='';if(!f||busy||!await discard()||!live())return;
      if(picker.id==='voFile')return run(signal=>decode(f,signal));
      return load(f);
    };
    time.oninput=()=>{if(!busy){stop();video.currentTime=time.valueAsNumber;updateTime();}};
    q('#voPanel').oninput=e=>{
      if(busy)return;
      stop();buffer=null;
      if(e.target.type==='range')e.target.nextElementSibling.textContent=e.target.value+'%';
      sync();
    };
    document.body.append(d);d.showModal();button('pick').focus();
    for(const root of [document.body,document.documentElement])observer.observe(root,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    msg('本页临时编辑，原视频保持不变。');
    if(ctx.file||ctx.url)void load(ctx.file||ctx.url,ctx.audioFile);
  }
  return {open,allowed,limits,range,envelope,combine};
})();
