'use strict';

// Capture only the original device stream. Prompt and controls are plain DOM,
// never drawn on the video, and takes have no upload or persistence path.
window.XiaoduTakeBooth=(()=>{
  const maxBytes=160*1024*1024,maxSeconds=300,maxTakes=3;
  const pad=n=>String(n).padStart(2,'0');
  const clock=ms=>pad(Math.floor(ms/60000))+':'+pad(Math.floor(ms/1000)%60);
  const format=(mime,video)=>/mp4/i.test(mime)?video?'mp4':'m4a':/ogg/i.test(mime)?'ogg':'webm';
  function filename(title,take){
    const name=Array.from(title.replace(/[\\/:*?"<>|\x00-\x1f]/gu,'_').trim()||'读稿').slice(0,54).join('');
    return name+'-'+(take.video?'视频':'录音')+'-'+pad(take.number)+'.'+format(take.blob.type,take.video);
  }
  function explain(e){
    switch(e?.name){
      case 'SecurityError':case 'NotAllowedError':return '未获设备权限。可以在浏览器的网站设置中允许访问，再点一次。';
      case 'NotFoundError':case 'OverconstrainedError':return '找不到所需设备。请检查连接，或选择只录声音。';
      case 'NotReadableError':case 'AbortError':return '设备可能正被占用。请关闭其他录制窗口，再试一次。';
      default:return '这次没能使用设备。请检查设备和浏览器的录制支持。';
    }
  }
  function makeRecorder(stream,video,Recorder){
    const preferred=video?['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/webm;codecs=vp8,opus','video/webm','video/mp4']:
      ['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'];
    for(const mimeType of preferred){
      try{if(Recorder.isTypeSupported?.(mimeType))return new Recorder(stream,{mimeType});}catch{}
    }
    return new Recorder(stream);
  }
  function release(stream){for(const track of stream?.getTracks()||[])track.stop();}
  let current;
  function close(){current?.close();}
  function open({rows,paginate,title,focus='',rate=1,source=0,valid,space}){
    if(current)return current;
    if(!rows?.length||valid&&!valid())return null;
    const startSpace=space||document.documentElement.dataset.spaceId;
    const origin=document.activeElement;
    const d=document.createElement('dialog');
    d.className='xd-booth';d.setAttribute('aria-labelledby','tbName');
    const button=(id,label,aria=label)=>'<button type="button" data-tb="'+id+'" aria-label="'+aria+'">'+label+'</button>';
    d.innerHTML='<header><h2 id="tbName">提词录制</h2><span class="tb-title"></span>'+
      '<button type="button" data-tb="exit" aria-label="关闭提词录制" title="关闭提词录制">×</button></header>'+
      '<div class="tb-notice" role="status" hidden></div>'+
      '<div class="tb-options"><div class="tb-modes" role="group" aria-label="录制方式">'+button('film','拍视频')+button('audio','只录声音')+'</div>'+
        '<label><span>角色</span><select class="tb-who" aria-label="提词角色"></select></label>'+
        '<label><span>提词速度</span><select class="tb-speed" aria-label="提词速度"></select></label></div>'+
      '<section class="tb-stage" aria-label="画面和提词">'+
        '<video class="tb-live" muted playsinline autoplay hidden></video>'+
        '<div class="tb-prompt"><div class="tb-badge"><b></b><span></span></div><p></p><div class="tb-next"></div></div>'+
        '<div class="tb-count" role="status" hidden></div>'+
        '<div class="tb-level" hidden><label>麦克风<meter min="0" max="1" value="0" aria-label="麦克风音量"></meter></label>'+
        '<span class="tb-elapsed"></span>'+button('text','显示提词')+'</div>'+
        '<div class="tb-review" hidden><div class="tb-player"></div><p hidden>无法预览时请下载后播放。</p></div>'+
      '</section>'+
      '<div class="tb-steps">'+button('prev','上一屏')+button('play','开始提词')+button('next','下一屏')+'</div>'+
      '<div class="tb-out" hidden><select class="tb-takes" aria-label="选择录制版本"></select>'+
        button('download','下载到本机')+button('voice-lab','人声精修')+button('retake','再录一条')+'</div>'+
      '<footer><span></span><div class="tb-control">'+button('list','查看已录')+button('end','关闭设备')+button('go','打开设备')+'</div></footer>'+
      '<div class="tb-confirm" hidden role="alertdialog" aria-labelledby="tbQuestion"><div><b id="tbQuestion">关闭后将清空本次所有录制</b>'+
        '<p>请先下载需要保留的版本。录制文件没有上传，也不会保存在作品里。</p>'+
        '<div>'+button('back','返回预览')+button('discard','确认关闭')+'</div></div></div>';
    const $=q=>d.querySelector(q),btn=k=>$('[data-tb="'+k+'"]');
    const who=$('.tb-who'),speed=$('.tb-speed'),takesSelect=$('.tb-takes'),live=$('.tb-live'),prompt=$('.tb-prompt');
    const player=$('.tb-player'),stage=$('.tb-stage'),note=$('.tb-notice'),elapsed=$('.tb-elapsed'),count=$('.tb-count');
    const go=btn('go'),end=btn('end'),confirm=$('.tb-confirm'),meter=$('meter');
    const controller=new AbortController();
    const listen=(el,event,fn)=>el.addEventListener(event,fn,{signal:controller.signal});
    const supports=!!(navigator.mediaDevices?.getUserMedia&&window.MediaRecorder);
    const unsupported=window.isSecureContext?'当前浏览器不支持本机录制，请换用支持录制的浏览器。仍可使用提词。':'请在安全连接中打开本页，仍可使用提词。';
    let phase='ready',video=true,pending=0,stream,session,observer,spaceObserver,mic,readLevel;
    let position=0,index=-1,pages=[],playing=false,lastTick=0,total=0,capacity=0,countEnd=0;
    let takes=[],currentTake,playerURL,disposed=false;
    function validSpace(){
      return !disposed&&!document.body.hasAttribute('data-space-changed')&&
        (!startSpace||!document.documentElement.dataset.spaceId||startSpace===document.documentElement.dataset.spaceId)&&(!valid||valid());
    }
    function notice(text=''){note.textContent=text;note.hidden=!text;}
    function opt(select,value,label){
      const option=document.createElement('option');option.value=value;option.textContent=label;select.append(option);
    }
    const speakers=[...new Set(rows.map(r=>r.speaker))];
    opt(who,'',speakers.length>1?'全部角色':'全部台词');
    if(speakers.length>1)speakers.forEach(name=>opt(who,name,name));
    who.value=focus;who.disabled=speakers.length<2;
    for(const r of [.5,.75,1,1.25,1.5,2])opt(speed,String(r),r+' 倍');
    speed.value=String(rate);$('.tb-title').textContent=title;
    function label(button,text){
      button.textContent=text;button.setAttribute('aria-label',text);
    }
    function paint(at){
      position=Math.max(0,Math.min(total,at));
      if(index<0||position<pages[index].start||position>=pages[index].end){
        index=pages.findIndex(p=>position<p.end);if(index<0)index=pages.length-1;
        const p=pages[index],next=pages[index+1];
        $('.tb-badge b').textContent=p.speaker;
        $('.tb-badge span').textContent=p.number+' / '+pages.at(-1).number+' 句'+(p.parts>1?' · '+p.part+'/'+p.parts+' 屏':'');
        $('.tb-prompt p').textContent=p.text;
        $('.tb-next').textContent=next?(p.source===next.source?'接着念':'接下来　'+next.speaker)+'　'+next.text:'最后一句';
        btn('prev').disabled=index===0;btn('next').disabled=index===pages.length-1;
      }
    }
    function layout(anchor){
      if(disposed||!stage.clientWidth||phase==='review')return;
      const size=Math.max(21,Math.min(40,Math.floor(stage.clientWidth/14),Math.floor((stage.clientHeight-68)/1.9)));
      const width=Math.min(700,stage.clientWidth-54),height=Math.max(size*1.4,stage.clientHeight-166);
      const limit=Math.min(32,Math.max(5,Math.floor(width/size)-1)*Math.max(1,Math.floor(height/(size*1.4))));
      prompt.classList.toggle('tb-short',stage.clientHeight<256);
      prompt.style.setProperty('--tb-size',size+'px');
      if(limit===capacity&&anchor===undefined)return;
      capacity=limit;pages=paginate(rows,who.value,limit);
      total=pages.at(-1).end;index=-1;
      if(anchor!==undefined)position=(pages.find(p=>p.source>=anchor)||pages.at(-1)).lineStart;
      paint(position);
    }
    function play(on){
      if(on&&prompt.hidden&&phase==='live')showPrompt(true);
      playing=on;
      if(on&&position===total)paint(0);
      lastTick=performance.now();
      label(btn('play'),on?'暂停提词':position===total?'重新提词':position?'继续提词':'开始提词');
    }
    function showPrompt(on){
      prompt.hidden=!on;
      label(btn('text'),on?'隐藏提词':'显示提词');
    }
    function render(next){
      phase=next;d.dataset.phase=next;
      const review=phase==='review',ready=phase==='ready',opened=phase==='live',recording=phase==='recording';
      const lock=['request','count','saving'].includes(phase);
      for(const type of ['audio','film']){
        btn(type).setAttribute('aria-pressed',String((type==='film')===video));
        btn(type).disabled=!ready;
      }
      $('.tb-options').hidden=review;$('.tb-review').hidden=!review;
      $('.tb-out').hidden=!review;$('.tb-steps').hidden=review;
      showPrompt(!review&&(!opened||!video));
      btn('text').hidden=!video||!(opened||recording);
      for(const key of ['prev','next','play'])btn(key).hidden=lock;
      who.disabled=speakers.length<2||lock||recording;
      speed.disabled=lock;count.hidden=next!=='count';
      live.hidden=!stream||!video;$('.tb-level').hidden=!stream;
      btn('list').hidden=!ready||!takes.length;
      go.hidden=review||lock;go.disabled=!supports;
      end.hidden=!['request','count','live'].includes(phase);
      label(end,phase==='live'?'关闭设备':'取消');
      label(go,recording?'停止录制':opened?'开始录制':video?'开启相机和麦克风':'开启麦克风');
      $('.tb-control').hidden=review;
      label(btn('play'),playing?'暂停提词':position===total?'重新提词':position?'继续提词':'开始提词');
      const tips={
        ready:'本机录制，免费不上传。提词不会录进去。',
        request:'请在浏览器确认设备权限。',live:'先试试音量，点开始后倒数 3 秒。最长录 5 分钟。',
        count:'倒数结束后开始录制。',recording:'暂停提词不会暂停录制。',saving:'正在整理本机文件…',
        review:'文件仅在本页保留，请及时下载。'+(takes.length>=maxTakes?'每次最多录 3 条。':'')
      };
      $('footer span').textContent=tips[next];btn('retake').disabled=takes.length>=maxTakes;
      if(!review)layout();
    }
    function clearPlayer(){
      const media=player.firstChild;
      if(media){media.pause();media.removeAttribute('src');media.load();player.replaceChildren();}
      if(playerURL)URL.revokeObjectURL(playerURL);
      playerURL=null;
    }
    function review(take){
      if(!take)return;
      play(false);clearPlayer();currentTake=take;
      takesSelect.value=String(take.number);
      const media=document.createElement(take.video?'video':'audio');
      $('.tb-review p').hidden=true;
      media.controls=true;media.playsInline=true;
      media.onerror=()=>{if(media.isConnected)$('.tb-review p').hidden=false;};
      playerURL=URL.createObjectURL(take.blob);
      media.src=playerURL;
      player.append(media);render('review');
    }
    function meterOff(){
      readLevel=null;meter.value=0;
      mic?.close?.().catch(()=>{});mic=null;
    }
    function disconnect(){
      pending++;meterOff();
      const s=stream;stream=null;live.srcObject=null;release(s);
    }
    function meterOn(s){
      $('.tb-level label').hidden=true;
      if(!window.AudioContext)return;
      try{
        mic=new AudioContext();
        const source=mic.createMediaStreamSource(s),analyzer=mic.createAnalyser();
        analyzer.fftSize=512;source.connect(analyzer);
        const levels=new Uint8Array(analyzer.fftSize);
        readLevel=()=>{
          analyzer.getByteTimeDomainData(levels);
          let peak=0;for(const v of levels)peak=Math.max(peak,Math.abs(v-128)/128);
          meter.value=Math.min(1,peak*3);
        };
        $('.tb-level label').hidden=false;
      }catch{meterOff();}
    }
    function stop(reason=''){
      if(disposed||phase==='saving')return;
      play(false);
      if(session){
        render('saving');
        session.reason=reason;
        if(session.recorder.state!=='inactive')session.recorder.stop();
        disconnect();
      }else{
        disconnect();render('ready');notice(reason);
      }
    }
    async function connect(){
      if(!supports||phase!=='ready'||!validSpace()||document.hidden)return;
      const id=++pending;
      notice();play(false);render('request');
      try{
        const acquired=await navigator.mediaDevices.getUserMedia({
          audio:true,video:video?{facingMode:{ideal:'user'},width:{ideal:1280},height:{ideal:720}}:false
        });
        if(id!==pending||!validSpace()||document.hidden||phase!=='request'){release(acquired);return;}
        stream=acquired;
        if(!stream.getAudioTracks().length||(video&&!stream.getVideoTracks().length))throw new Error('Missing tracks');
        for(const track of stream.getTracks()){
          listen(track,'ended',()=>{if(stream===acquired)stop('设备已断开，录制已停止。');});
        }
        meterOn(stream);elapsed.textContent='试音中';
        render('live');
        if(video){
          live.muted=true;live.srcObject=stream;
          await live.play();
        }
      }catch(e){
        if(id===pending&&validSpace())stop(explain(e));
      }
    }
    function start(){
      if(phase!=='count'||!stream||!validSpace()||document.hidden)return;
      try{
        const recorder=makeRecorder(stream,video,MediaRecorder);
        const task={recorder,chunks:[],size:0,started:performance.now(),video};
        session=task;
        recorder.ondataavailable=e=>{
          if(disposed||session!==task||!e.data?.size)return;
          task.chunks.push(e.data);task.size+=e.data.size;
          if(task.size>=maxBytes&&phase==='recording')stop('文件接近 160 MB，已自动停录。');
        };
        recorder.onerror=()=>{
          if(!disposed&&session===task)stop('录制中断，请检查已录的部分。');
        };
        recorder.onstop=()=>{
          if(disposed||session!==task)return;
          session=null;disconnect();play(false);
          if(!validSpace()){dispose();return;}
          if(!task.size){render('ready');notice('未录到内容。已关闭设备，请重新试录。');return;}
          const blob=new Blob(task.chunks,{type:task.chunks[0]?.type||recorder.mimeType});
          const take={blob,video:task.video,number:takes.length+1};
          takes.push(take);
          opt(takesSelect,String(take.number),'第 '+take.number+' 条 · '+(take.video?'视频':'声音')+' · '+format(blob.type,take.video).toUpperCase());
          review(take);notice(task.reason||'');
          btn('download').focus({preventScroll:true});
        };
        recorder.start(1000);
        render('recording');play(true);
      }catch{
        session=null;stop('浏览器无法录制这种格式，请换一种方式再试。');
      }
    }
    function tick(){
      if(disposed)return;
      if(!validSpace()){dispose();return;}
      const now=performance.now();
      if(phase==='count'){
        if(now>=countEnd)start();
        else count.textContent=String(Math.ceil((countEnd-now)/1000));
      }
      if(playing){
        paint(position+Math.max(0,now-lastTick)/1000*Number(speed.value));lastTick=now;
        if(position>=total){
          play(false);
          if(phase==='recording')$('footer span').textContent='提词结束。录制仍在继续，请点停止录制。';
        }
      }
      if(stream)readLevel?.();
      if(phase==='recording'){
        const diff=now-session.started;
        elapsed.textContent='录制中 '+clock(Math.max(0,diff));
        if(diff>=maxSeconds*1000)stop('已录满 5 分钟，自动停录。');
      }
    }
    const timer=setInterval(tick,80);
    function dispose(){
      if(disposed)return;
      disposed=true;clearInterval(timer);controller.abort();
      observer?.disconnect();spaceObserver?.disconnect();
      if(session&&session.recorder.state!=='inactive')session.recorder.stop();
      session=null;disconnect();clearPlayer();takes=[];currentTake=null;
      if(d.open)d.close();
      d.remove();current=null;
      if(origin?.isConnected)origin.focus({preventScroll:true});
    }
    function dismiss(){
      if(!confirm.hidden){confirm.hidden=true;btn('exit').focus();return;}
      if(phase==='saving')return;
      if(phase==='recording'){stop('已停录。关闭前请先下载。');return;}
      if(phase!=='ready'&&phase!=='review')stop();
      if(!takes.length){dispose();return;}
      play(false);player.firstChild?.pause();
      confirm.hidden=false;btn('back').focus();
    }
    function act(key){
      if(!validSpace()){dispose();return;}
      if(!confirm.hidden){
        if(key==='discard')dispose();
        else if(key==='back'){confirm.hidden=true;if(phase!=='review')review(takes.at(-1));btn('download').focus();}
        return;
      }
      if(key==='exit')return dismiss();
      if(key==='go'){
        if(phase==='ready')return void connect();
        if(phase==='recording')return stop();
        if(phase==='live'){
          play(false);if(position>=total)paint(0);
          count.textContent='3';countEnd=performance.now()+3000;render('count');end.focus({preventScroll:true});
        }
      }
      if(key==='end')return stop();
      if(key==='text')return showPrompt(prompt.hidden);
      if(key==='list')return review(takes.at(-1));
      if(key==='retake'&&takes.length<maxTakes){clearPlayer();notice();render('ready');paint(0);play(false);return;}
      if(key==='voice-lab'&&phase==='review'&&currentTake){
        if(!window.VoiceLab)return notice('精修工具没有加载。请先下载这条录制，再刷新页面。');
        player.firstChild?.pause();
        const take=currentTake;
        return window.VoiceLab.open({blob:take.blob,name:filename(title,take),
          valid:()=>validSpace()&&phase==='review'&&currentTake===take});
      }
      if(key==='download'&&currentTake&&playerURL){
        const link=document.createElement('a');link.href=playerURL;
        link.download=filename(title,currentTake);d.append(link);link.click();link.remove();return;
      }
      if(key==='film'||key==='audio'){video=key==='film';notice(supports?'':unsupported);render('ready');return;}
      if(['count','saving','request','review'].includes(phase))return;
      if(key==='prev'||key==='next'){
        showPrompt(true);
        const page=pages[index+(key==='prev'?-1:1)];
        if(page){paint(page.start);play(playing);}return;
      }
      if(key==='play')play(!playing);
    }
    listen(d,'click',e=>{
      e.stopPropagation();
      const b=e.target.closest('[data-tb]');
      if(b&&!b.disabled)act(b.dataset.tb);
    });
    listen(d,'keydown',e=>{
      e.stopPropagation();
      if(!confirm.hidden&&e.key==='Tab'){e.preventDefault();btn(document.activeElement===btn('back')?'discard':'back').focus();return;}
      if(e.key==='Escape'){e.preventDefault();if(!e.repeat)dismiss();return;}
      if(!confirm.hidden||e.ctrlKey||e.metaKey||e.altKey||e.isComposing||e.target.closest('select,video,audio'))return;
      if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();act(e.key==='ArrowLeft'?'prev':'next');}
    });
    listen(who,'change',()=>{play(false);layout(0);});
    listen(takesSelect,'change',()=>review(takes[Number(takesSelect.value)-1]));
    listen(d,'cancel',e=>{e.preventDefault();dismiss();});
    listen(d,'close',dispose);
    listen(document,'visibilitychange',()=>{
      if(!document.hidden)return;
      if(phase==='review'){player.firstChild?.pause();return;}
      if(phase==='ready'){play(false);return;}
      stop('窗口转到后台，设备已关闭。');
    });
    listen(window,'beforeunload',e=>{
      if(session||takes.length){e.preventDefault();e.returnValue='';}
    });
    listen(window,'pagehide',dispose);
    document.body.append(d);
    current={close:dispose};
    try{
      d.showModal();render('ready');layout(source);
      if(!supports)notice(unsupported);
      if(typeof ResizeObserver!=='undefined'){
        observer=new ResizeObserver(()=>layout());observer.observe(stage);
      }else listen(window,'resize',()=>layout());
      spaceObserver=new MutationObserver(()=>{if(!validSpace())dispose();});
      spaceObserver.observe(document.body,{attributes:true,attributeFilter:['data-space-changed']});
      spaceObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-space-id']});
      btn('play').focus({preventScroll:true});
    }catch(e){dispose();throw e;}
    return current;
  }
  return {open,close,get active(){return current;},filename,explain,makeRecorder,release};
})();
