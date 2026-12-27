'use strict';
// Local-only overlay video. Preview uses muted players; the export clock
// always comes from the main video, never from a playing element.
window.MotionMedia=(()=>{
  const states=new WeakMap(),active=new Set();
  const shown=(l,t)=>l.id==='overlay'&&!l.hidden&&l.start<=t&&t<l.end;
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

  function frameTime(layer,t){
    const {media:{duration},offset=0,rate=1,loop=false}=layer;
    const stop=duration-.0001,from=clamp(offset,0,stop);
    let elapsed=Math.max(0,t-layer.start)*rate;
    if(loop){
      const span=duration-from;
      // Avoid an extra frozen frame at 0.3 - 0.1 type loop boundaries.
      elapsed=Math.max(0,elapsed-Math.floor((elapsed+1e-9)/span)*span);
    }
    // Chrome truncates seek timestamps to microseconds. Without rounding,
    // 1.7199999999999995 can preview the frame before the one at 1.72.
    return Math.round(Math.min(stop,from+elapsed)*1e6)/1e6;
  }

  function player(url){
    const video=document.createElement('video');
    video.defaultMuted=video.muted=video.playsInline=true;
    video.volume=0;video.preload='auto';
    const slot={video,target:null,ready:null};
    const refresh=()=>{
      if(video.seeking||video.readyState<2)return;
      const ready=slot.ready;slot.ready=null;
      ready?.();
    };
    video.onseeked=video.oncanplay=video.onloadeddata=refresh;
    video.src=url;
    return slot;
  }
  function stop(slot){
    slot.ready=null;slot.target=null;slot.playing=null;slot.still=null;
    if(!slot.video.paused)slot.video.pause();
    active.delete(slot);
  }
  function pause(media){
    states.get(media)?.slots.forEach(stop);
  }
  async function open(file,signal=new AbortController().signal){
    signal.throwIfAborted();
    if(!(file instanceof Blob)||!file.size||file.size>120*1048576)throw Error('小窗视频需要在 120 MB 以内。');
    const url=URL.createObjectURL(file),slots=[];
    const poster=document.createElement('canvas');
    let media,disposed=false;
    function dispose(){
      if(disposed)return;
      disposed=true;
      for(const slot of slots){
        stop(slot);
        const v=slot.video;
        v.onseeked=v.oncanplay=v.onloadeddata=null;v.removeAttribute('src');v.load();
      }
      slots.length=0;
      if(media)states.delete(media);
      URL.revokeObjectURL(url);poster.width=poster.height=1;
    }
    try{
      const first=player(url);
      slots.push(first);
      const v=first.video;
      await new Promise((resolve,reject)=>{
        const fail=()=>reject(Error('无法读取小窗视频，请换一个能播放的 MP4 文件。'));
        const cancel=()=>reject(signal.reason);
        const timer=setTimeout(fail,20000);
        function finish(fn){
          clearTimeout(timer);
          signal.removeEventListener('abort',abort);
          v.removeEventListener('error',error);
          v.removeEventListener('loadeddata',ready);
          fn();
        }
        const ready=()=>finish(resolve),error=()=>finish(fail),abort=()=>finish(cancel);
        signal.addEventListener('abort',abort,{once:true});
        v.addEventListener('error',error);v.addEventListener('loadeddata',ready);
      });
      signal.throwIfAborted();
      const {duration,videoWidth:width,videoHeight:height}=v;
      if(!Number.isFinite(duration)||duration<.2||duration>300.001)throw Error('小窗视频的长度要在 0.2 秒至 5 分钟之间。');
      if(Math.min(width,height)<2||Math.min(width,height)>2160||Math.max(width,height)>4096)
        throw Error('请选用 4K 以内的小窗视频。');
      const scale=Math.min(1,192/Math.max(width,height));
      poster.width=Math.max(1,Math.round(width*scale));poster.height=Math.max(1,Math.round(height*scale));
      poster.getContext('2d').drawImage(v,0,0,poster.width,poster.height);
      media={file,duration,width,height,poster,dispose};
      states.set(media,{slots,url});
      return media;
    }catch(err){dispose();throw err;}
  }

  function sync(slot,layer,t,running,onReady){
    const v=slot.video,at=frameTime(layer,t),rate=layer.rate??1;
    const play=running&&at<layer.media.duration-.0001;
    // Rewinding a looping video can take several preview ticks. Keep its
    // last displayed frame visible only for that same, still running clip.
    if(!running||slot.playing!==layer){slot.playing=null;slot.still=null;}
    if(!play&&!v.paused)v.pause();
    if(v.readyState<2||v.seeking){slot.ready=onReady;return slot.still;}
    if(v.playbackRate!==rate)v.playbackRate=rate;
    const drift=Math.abs(at-v.currentTime);
    // The main clock keeps moving during a seek. A newly ready player must
    // be allowed to start even if the target has moved by a few milliseconds.
    const moving=play&&(!v.paused||slot.target!==null);
    if(drift>(moving ? .10 : .0001)&&slot.target!==at){
      if(slot.playing&&!slot.still){
        const still=document.createElement('canvas');
        const scale=Math.min(1,1280/Math.max(v.videoWidth,v.videoHeight));
        still.width=Math.max(1,Math.round(v.videoWidth*scale));
        still.height=Math.max(1,Math.round(v.videoHeight*scale));
        still.getContext('2d').drawImage(v,0,0,still.width,still.height);
        slot.still=still;
      }
      slot.ready=onReady;slot.target=at;v.currentTime=at;
      return slot.still;
    }
    slot.ready=null;slot.still=null;slot.playing=play?layer:null;
    if(play&&v.paused)void v.play().catch(()=>{});
    if(play)slot.target=null;
    return v;
  }
  function preview(layers,t,running,onReady){
    const frames=new Map(),used=new Map(),unused=new Set(active);
    for(const l of layers){
      if(!shown(l,t))continue;
      const s=states.get(l.media);
      if(!s)continue;
      // Two simultaneous instances of one file can need different frames.
      const i=used.get(s)||0;used.set(s,i+1);
      const slot=s.slots[i]??=player(s.url);
      active.add(slot);unused.delete(slot);
      const frame=sync(slot,l,t,running,onReady);
      if(frame)frames.set(l,frame);
    }
    unused.forEach(stop);
    return frames;
  }

  // Decode each layer only while visible. Independent iterators support
  // overlapping copies; they share the demuxed input for a given file.
  function reader(layers,start,{fps,count,width,height,signal}){
    const inputs=new Map(),streams=new Map();
    const time=i=>start+Math.round(i*1000/fps)/1000;
    const abort=()=>{for(const item of inputs.values())item.input.dispose();inputs.clear();};
    signal.addEventListener('abort',abort,{once:true});
    async function track(media){
      if(inputs.has(media))return inputs.get(media);
      const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
      signal.throwIfAborted();
      const input=new lib.Input({source:new lib.BlobSource(media.file),formats:lib.ALL_FORMATS});
      const item={input};inputs.set(media,item);
      const video=await input.getPrimaryVideoTrack();
      if(!video||!await video.canDecode())throw Error('无法解码小窗视频，请换 H.264 编码的 MP4。');
      const first=await video.getFirstTimestamp(),last=await video.computeDuration();
      if(!Number.isFinite(first+last)||last<=first)throw Error('小窗视频没有可用的画面。');
      return Object.assign(item,{first,last,sink:new lib.VideoSampleSink(video)});
    }
    async function begin(layer,index){
      const {first,last,sink}=await track(layer.media);
      signal.throwIfAborted();
      const times=[],advance=[];
      let end=index;
      while(end<count&&shown(layer,time(end))){
        const t=clamp(frameTime(layer,time(end++)),first,last-.000001);
        // Both late-starting tracks and frozen tails can hold one frame
        // for seconds. Skip duplicate decoder samples without losing time.
        const changed=t!==times[times.length-1];
        advance.push(changed);
        if(changed)times.push(t);
      }
      const canvas=document.createElement('canvas');
      const scale=Math.min(1,Math.max(width,height)/Math.max(layer.media.width,layer.media.height));
      canvas.width=Math.max(1,Math.round(scale*layer.media.width));
      canvas.height=Math.max(1,Math.round(scale*layer.media.height));
      const ctx=canvas.getContext('2d');
      if(!ctx)throw Error('无法准备小窗画面，请关闭其他视频后重试。');
      const stream={canvas,ctx,iterator:sink.samplesAtTimestamps(times),index,advance};
      streams.set(layer,stream);
      return stream;
    }
    async function release(layer){
      const stream=streams.get(layer);
      streams.delete(layer);
      stream.canvas.width=stream.canvas.height=1;
      try{await stream.iterator.return();}catch{}
    }
    async function frames(index){
      signal.throwIfAborted();
      const t=time(index),result=new Map();
      for(const layer of layers){
        if(!shown(layer,t)){
          if(streams.has(layer))await release(layer);
          continue;
        }
        const s=streams.get(layer)||await begin(layer,index);
        if(s.advance[index-s.index]){
          const {value:sample}=await s.iterator.next();
          if(!sample)throw Error('小窗视频解码中断，请更换素材或缩短片段。');
          try{
            signal.throwIfAborted();
            s.ctx.clearRect(0,0,s.canvas.width,s.canvas.height);
            sample.draw(s.ctx,0,0,s.canvas.width,s.canvas.height);
          }finally{sample.close();}
        }
        result.set(layer,s.canvas);
      }
      return result;
    }
    async function close(){
      signal.removeEventListener('abort',abort);
      for(const layer of streams.keys())await release(layer);
      abort();
    }
    return {frames,close};
  }
  return {open,preview,pause,frameTime,reader};
})();
