'use strict';
// Only an explicitly shared browser tab. There is no device fallback, network
// request for media, automatic upload or persistent storage in this module.
window.ReferenceCapture=(()=>{
  const limit=240*1048576,seconds=240,mime='video/webm;codecs=vp8,opus';
  let busy=false;
  const supported=()=>Boolean(window.isSecureContext&&window.VideoDecoder&&window.AudioDecoder&&
    navigator.mediaDevices?.getDisplayMedia&&window.MediaRecorder?.isTypeSupported?.(mime));
  const cancelled=()=>new DOMException('已取消录入。','AbortError');
  const noAudio='没有分享标签页声音。请重新选择视频标签页，并勾选“分享标签页音频”。';
  const tooLarge='录入内容超过 240 MB。请分段录入。';
  function release(stream){for(const t of stream?.getTracks()||[])t.stop();}

  // Chrome emits a live WebM with missing duration/seek metadata. Repackage
  // existing compressed packets locally without re-encoding either track.
  async function finalize(blob,signal){
    signal.throwIfAborted();
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(blob),formats:[lib.WEBM]});
    const target=new lib.BufferTarget();
    const output=new lib.Output({target,format:new lib.WebMOutputFormat()});
    let started=false,done=false;
    const dispose=()=>input.dispose();
    signal.addEventListener('abort',dispose,{once:true});
    try{
      const v=await input.getPrimaryVideoTrack(),a=await input.getPrimaryAudioTrack();
      if(!v||!await v.canDecode())throw Error('没有可用画面。请播放已获授权的原片再试。');
      if(!a||!await a.canDecode())throw Error(noAudio);
      const video=new lib.EncodedVideoPacketSource(await v.getCodec());
      const audio=new lib.EncodedAudioPacketSource(await a.getCodec());
      const vc=await v.getDecoderConfig(),ac=await a.getDecoderConfig();
      output.addVideoTrack(video,{decoderConfig:vc});
      output.addAudioTrack(audio,{decoderConfig:ac});
      signal.throwIfAborted();
      await output.start();started=true;
      async function copy(track,source,config){
        let count=0,end=0;
        for await(const p of new lib.EncodedPacketSink(track).packets()){
          signal.throwIfAborted();
          if(p.timestamp>=seconds)break;
          const packet=p.timestamp+p.duration>seconds?p.clone({duration:seconds-p.timestamp}):p;
          await source.add(packet,count?undefined:{decoderConfig:config});
          end=Math.max(end,packet.timestamp+packet.duration);
          if(++count%200===0)await new Promise(resolve=>setTimeout(resolve,0));
        }
        source.close();
        return end;
      }
      const [videoEnd,audioEnd]=await Promise.all([copy(v,video,vc),copy(a,audio,ac)]);
      if(videoEnd<.2)throw Error('录入太短。请先播放视频，再停止录入。');
      if(!audioEnd)throw Error(noAudio);
      signal.throwIfAborted();
      await output.finalize();done=true;
      signal.throwIfAborted();
      if(!target.buffer?.byteLength)throw Error('没有录到视频，请重试。');
      if(target.buffer.byteLength>limit)throw Error(tooLarge);
      return new File([target.buffer],'参考视频.webm',{type:'video/webm'});
    }finally{
      signal.removeEventListener('abort',dispose);
      if(!signal.aborted)dispose();
      if(started&&!done)try{await output.cancel();}catch{}
    }
  }

  async function record({signal,onProgress=()=>{},onReady=()=>{}}={}){
    if(signal?.aborted)throw cancelled();
    if(!supported())throw Error('录入标签页需要 HTTPS 和新版桌面 Chrome 或 Edge，也可以直接选原片文件。');
    if(busy)throw Error('已有一次录入，请先结束。');
    const space=document.documentElement.dataset.spaceId;
    const valid=()=>!signal?.aborted&&!document.body.hasAttribute('data-space-changed')&&
      space===document.documentElement.dataset.spaceId;
    if(!valid())throw cancelled();
    busy=true;
    return new Promise((resolve,reject)=>{
      let stream,rec,interval,deadline,grace,started=0,bytes=0,stopping=false,settled=false;
      const parts=[],controller=new AbortController();
      const observer=new MutationObserver(()=>{if(!valid())abort();});
      function cleanup(){
        clearInterval(interval);clearTimeout(deadline);clearTimeout(grace);
        for(const track of stream?.getTracks()||[])track.removeEventListener('ended',stop);
        release(stream);stream=null;
      }
      function finish(error,file){
        if(settled)return;
        settled=true;busy=false;
        observer.disconnect();
        signal?.removeEventListener('abort',abort);
        window.removeEventListener('pagehide',abort);
        if(rec){
          rec.ondataavailable=rec.onstop=rec.onerror=null;
          if(rec.state!=='inactive')try{rec.stop();}catch{}
        }
        cleanup();parts.length=0;
        if(error){controller.abort();reject(error);}else resolve(file);
      }
      function abort(){finish(cancelled());}
      function stop(){
        if(!valid())return abort();
        if(settled||stopping||!rec)return;
        stopping=true;
        clearInterval(interval);clearTimeout(deadline);
        try{
          if(rec.state!=='inactive')rec.stop();
          release(stream);
          grace=setTimeout(()=>finish(Error('浏览器没有完成录入，请重试。')),8000);
        }catch{finish(Error('停止录入时遇到问题，请重新选择视频。'));}
      }
      function update(){
        if(!valid())return abort();
        if(settled||stopping)return;
        const t=(performance.now()-started)/1000;
        try{onProgress(Math.min(seconds,t));}catch(e){finish(e);return;}
        if(t>=seconds)stop();
      }
      async function complete(){
        if(settled)return;
        stopping=true;
        cleanup();
        if(!valid())return abort();
        if(!bytes)return finish(Error('没有录到内容，请播放视频后重试。'));
        try{
          const blob=new Blob(parts,{type:'video/webm'});parts.length=0;
          const file=await finalize(blob,controller.signal);
          if(!valid())return abort();
          finish(null,file);
        }catch(e){
          finish(/[\u4e00-\u9fff]/u.test(e.message)?e:Error('录入文件无法读取，请重新播放后再试，或直接选原片。'));
        }
      }
      function begin(result){
        // The browser picker has no programmatic Cancel. A late selection
        // after dismissing the parent must be released without recording.
        if(settled){release(result);return;}
        stream=result;
        if(!valid())return abort();
        const [v]=stream.getVideoTracks(),[a]=stream.getAudioTracks();
        if(!v||v.getSettings?.().displaySurface!=='browser'||v.readyState!=='live')
          return finish(Error('只能录入浏览器标签页。请选择播放视频的另一个标签页，请勿选择窗口或整个屏幕。'));
        if(!a||a.readyState!=='live')return finish(Error(noAudio));
        try{
          rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:3000000,audioBitsPerSecond:96000});
          rec.ondataavailable=e=>{
            if(!valid())return abort();
            if(settled||!e.data.size)return;
            bytes+=e.data.size;
            if(bytes>limit)return finish(Error(tooLarge));
            parts.push(e.data);
          };
          rec.onerror=()=>finish(Error('浏览器无法录入这个标签页。请检查共享权限，或直接选择文件。'));
          rec.onstop=complete;
          for(const t of stream.getTracks())t.addEventListener('ended',stop);
          started=performance.now();
          rec.start(500);
          interval=setInterval(update,300);
          deadline=setTimeout(stop,seconds*1000);
          update();
          if(!settled)onReady(stop);
        }catch{finish(Error('无法开始录入。请换用新版桌面 Chrome 或 Edge。'));}
      }
      try{
        signal?.addEventListener('abort',abort,{once:true});
        window.addEventListener('pagehide',abort,{once:true});
        for(const n of [document.documentElement,document.body])
          observer.observe(n,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
        // Called in the original click task. Hints do not replace validating
        // displaySurface. Never record a selected monitor or window.
        navigator.mediaDevices.getDisplayMedia({
          video:{displaySurface:'browser',width:{ideal:1280},height:{ideal:720},frameRate:{ideal:25,max:30}},
          audio:true,monitorTypeSurfaces:'exclude',selfBrowserSurface:'exclude',
          surfaceSwitching:'exclude',systemAudio:'exclude'
        }).then(begin).catch(e=>{
          if(!valid())return abort();
          finish(Error(e.name==='NotAllowedError'||e.name==='AbortError'?'没有共享标签页，已取消录入。':
            '浏览器没能共享标签页。请重新点击录入，或直接选择原片文件。'));
        });
      }catch{finish(Error('无法打开共享选择器，请用新版桌面 Chrome 或 Edge。'));}
    });
  }
  return {record,supported};
})();
