'use strict';
// One input and one absolute timeline. Adjacent ranges may be
// out of order; no intermediate MP4s and no duration drift from cut rounding.
window.RangeExport=(()=>{
  const fps=25,hz=48000;
  function timeline(ranges,duration,{review=false}={}){
    if(!Number.isFinite(duration)||duration<=0||duration>300||!Array.isArray(ranges)||!ranges.length||ranges.length>100)
      throw Error('原片限 5 分钟，最多保留 100 段。');
    let seconds=0;
    const spans=ranges.map(({start,end},i)=>{
      if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration+.00001||end-start<.079999)
        throw Error('第 '+(i+1)+' 段超出原片或短于 0.08 秒。');
      const offset=seconds;
      seconds+=end-start;
      return {start,end,offset,until:seconds};
    });
    if(review){
      // Review cuts only remove footage. Reordering/duplicating material is
      // still subject to the normal export budget in all other editors.
      if(seconds>duration+.00001||spans.some((s,i)=>i&&s.start<spans[i-1].end))
        throw Error('审片剪辑要按原片顺序保留画面，不能重复。');
    }else if(seconds>120.000001)throw Error('剪完不能超过 120 秒，请减少保留片段。');
    const frames=Math.ceil(seconds*fps-1e-6);
    const times=[];let j=0;
    for(let i=0;i<frames;i++){
      while(j<spans.length-1&&spans[j].until<=i/fps+1e-9)j++;
      times.push(spans[j].start+Math.max(0,i/fps-spans[j].offset));
    }
    return {seconds,spans,times};
  }
  function dimensions(w,h){
    if(!Number.isFinite(w)||!Number.isFinite(h)||Math.min(w,h)<2)throw Error('视频尺寸异常。');
    const k=Math.min(1,1920/Math.max(w,h));
    return [w,h].map(x=>2*Math.max(1,Math.round(x*k/2)));
  }
  // Split the ordered review timeline into small PCM windows. Never insert a
  // fade at an artificial boundary, or split through a real two-ms splice.
  function* audioWindows(plan){
    for(let from=0;from<plan.seconds;){
      let to=Math.min(plan.seconds,from+8);
      const near=plan.spans.find(s=>Math.abs(s.until-to)<.01);
      if(near&&near.until<plan.seconds&&to<plan.seconds)to=Math.max(from,near.until-.02);
      if(plan.seconds-to<.04)to=plan.seconds;
      const spans=[];
      for(const s of plan.spans){
        const left=Math.max(from,s.offset),right=Math.min(to,s.until);
        if(left>=right)continue;
        spans.push({start:s.start+(left-s.offset),end:s.start+(right-s.offset),offset:left-from,until:right-from});
      }
      yield {seconds:to-from,spans,from,to};
      from=to;
    }
  }
  async function splice(lib,track,plan,signal,partial=false){
    if(!await track.canDecode())throw Error('原声无法解码，请换用 AAC 音轨的视频。');
    const rate=await track.getSampleRate(),nc=await track.getNumberOfChannels();
    if(nc>2||rate>96000)throw Error('仅支持 96 kHz 以内的单声道或双声道原声。');
    const data=new AudioBuffer({sampleRate:rate,numberOfChannels:nc,length:Math.round(plan.seconds*rate)});
    const spans=plan.spans.map(s=>({base:Math.round(s.start*rate),at:Math.round(s.offset*rate),to:Math.round(s.until*rate)}));
    const begin=Math.min(...plan.spans.map(x=>x.start)),end=Math.max(...plan.spans.map(x=>x.end));
    let written=0;
    for await(const {timestamp,buffer} of new lib.AudioBufferSink(track).buffers(Math.max(0,begin-.1),end)){
      signal.throwIfAborted();
      if(buffer.sampleRate!==rate||buffer.numberOfChannels!==nc)throw Error('音轨参数在中途改变，请先转换格式。');
      const stamp=Math.round(timestamp*rate);
      for(const {at,to,base} of spans){
        const src=Math.max(0,base-stamp),dest=at+Math.max(0,stamp-base);
        const n=Math.min(buffer.length-src,to-dest);
        if(n<=0)continue;
        for(let c=0;c<nc;c++)data.copyToChannel(buffer.getChannelData(c).subarray(src,src+n),c,dest);
        written+=n;
      }
    }
    if(!written&&!partial)throw Error('所选片段中没有可读取的原声。');
    // Taper only the two milliseconds immediately surrounding each splice.
    for(let c=0;c<nc;c++){
      const channel=data.getChannelData(c),fade=Math.floor(rate*.002);
      for(let i=1;i<spans.length;i++)for(let j=0;j<fade;j++){
        channel[spans[i].at+j]*=j/fade;
        channel[spans[i].at-j-1]*=j/fade;
      }
    }
    if(rate===hz)return {pcm:data,written};
    const ctx=new OfflineAudioContext(nc,Math.round(plan.seconds*hz),hz);
    const node=ctx.createBufferSource();node.buffer=data;node.connect(ctx.destination);node.start();
    return {pcm:await ctx.startRendering(),written};
  }
  async function encode(file,ranges,{signal=new AbortController().signal,progress=()=>{},mute=false,duration,review=false}={}){
    if(!file?.size||file.size>240*1048576)throw Error('视频请控制在 240 MB 以内。');
    const plan=timeline(ranges,duration,{review});
    const extended=review&&plan.seconds>120;
    signal.throwIfAborted();
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
    let output,iterator,done=false;
    function abort(){input.dispose();if(output&&!done)void output.cancel().catch(()=>{});}
    signal.addEventListener('abort',abort,{once:true});
    try{
      const track=await input.getPrimaryVideoTrack();
      if(!track||!await track.canDecode())throw Error('原片无法逐帧解码，请用 H.264 的 MP4 重试。');
      const first=await track.getFirstTimestamp(),last=await track.computeDuration();
      if(!Number.isFinite(first+last)||last<=first||plan.spans.some(s=>s.end>last+.12||s.end<=first))
        throw Error('有片段超出原片画面，请缩短所选时间。');
      const [width,height]=dimensions(await track.getDisplayWidth(),await track.getDisplayHeight());
      const bitrate=Math.min(extended?5500000:8000000,Math.max(2500000,width*height*4));
      if(!await lib.canEncodeVideo('avc',{width,height,bitrate,frameRate:fps}))throw Error('当前设备不支持 H.264 编码，请换新版桌面 Chrome 或 Edge。');
      const audio=mute?null:await input.getPrimaryAudioTrack();
      signal.throwIfAborted();
      if(audio&&!await lib.canEncodeAudio('aac',{sampleRate:hz,numberOfChannels:await audio.getNumberOfChannels(),bitrate:128000}))
        throw Error('当前设备不支持 AAC 原声导出，请换新版桌面 Chrome 或 Edge。');
      progress(1);
      signal.throwIfAborted();
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d',{alpha:false});
      const target=new lib.BufferTarget();
      // Reserve MP4 sample tables for long cuts so the muxer can write media
      // directly instead of caching another copy of all compressed packets.
      output=new lib.Output({target,format:new lib.Mp4OutputFormat({fastStart:extended?'reserve':'in-memory'})});
      let frames=0,packets=0;
      const videoSource=new lib.CanvasSource(canvas,{codec:'avc',bitrate,keyFrameInterval:2,onEncodedPacket:()=>frames++});
      output.addVideoTrack(videoSource,{frameRate:fps,maximumPacketCount:plan.times.length});
      const voice=audio&&new lib.AudioBufferSource({codec:'aac',bitrate:128000,onEncodedPacket:()=>packets++});
      if(voice)output.addAudioTrack(voice,{maximumPacketCount:Math.ceil(plan.seconds*hz/960)+16});
      await output.start();signal.throwIfAborted();
      const windows=extended?audioWindows(plan):[{...plan,to:plan.seconds}][Symbol.iterator]();
      let nextAudio=0,written=0;
      async function addAudio(){
        const {value:block,done}=windows.next();
        if(done)return;
        const part=await splice(lib,audio,block,signal,extended);
        signal.throwIfAborted();
        await voice.add(part.pcm);
        written+=part.written;nextAudio=block.to;
        if(nextAudio===plan.seconds){
          if(!written)throw Error('所选片段中没有可读取的原声。');
          voice.close();
        }
      }
      const sink=new lib.VideoSampleSink(track),times=plan.times.map(t=>Math.max(first,Math.min(last-.000001,t)));
      let index=0;
      while(index<times.length){
        let end=index+1;
        while(end<times.length&&times[end]>=times[end-1])end++;
        iterator=sink.samplesAtTimestamps(times.slice(index,end));
        for(;index<end;index++){
          signal.throwIfAborted();
          if(voice&&index/fps>=nextAudio)await addAudio();
          const {value:frame}=await iterator.next();
          if(!frame)throw Error('画面读取中断，试试较短的片段。');
          try{
            signal.throwIfAborted();
            frame.draw(ctx,0,0,width,height);
            await videoSource.add(index/fps,Math.min(1/fps,plan.seconds-index/fps));
          }finally{frame.close();}
          if(index%6===0){progress(5+Math.floor(index/times.length*94));await new Promise(r=>setTimeout(r,0));}
        }
        await iterator.return();iterator=null;
      }
      signal.throwIfAborted();
      if(voice&&nextAudio<plan.seconds)await addAudio();
      videoSource.close();await output.finalize();done=true;signal.throwIfAborted();
      if(frames!==times.length||voice&&!packets||!target.buffer?.byteLength)throw Error('导出不完整，试试较短的片段。');
      progress(100);
      return new Blob([target.buffer],{type:'video/mp4'});
    }finally{
      signal.removeEventListener('abort',abort);
      if(iterator)try{await iterator.return();}catch{}
      input.dispose();
      if(output&&!done)try{await output.cancel();}catch{}
    }
  }
  return {encode,dimensions,timeline,audioWindows};
})();
