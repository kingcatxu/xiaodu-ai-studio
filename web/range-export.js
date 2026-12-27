'use strict';
// One input, one audio decode, one absolute timeline. Adjacent ranges may be
// out of order; no intermediate MP4s and no duration drift from cut rounding.
window.RangeExport=(()=>{
  const fps=25,hz=48000;
  function timeline(ranges,duration){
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
    if(seconds>120.000001)throw Error('剪完不能超过 120 秒，请减少保留片段。');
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
  async function splice(lib,track,plan,signal){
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
    if(!written)throw Error('所选片段中没有可读取的原声。');
    // Taper only the two milliseconds immediately surrounding each splice.
    for(let c=0;c<nc;c++){
      const channel=data.getChannelData(c),fade=Math.floor(rate*.002);
      for(let i=1;i<spans.length;i++)for(let j=0;j<fade;j++){
        channel[spans[i].at+j]*=j/fade;
        channel[spans[i].at-j-1]*=j/fade;
      }
    }
    if(rate===hz)return data;
    const ctx=new OfflineAudioContext(nc,Math.round(plan.seconds*hz),hz);
    const node=ctx.createBufferSource();node.buffer=data;node.connect(ctx.destination);node.start();
    return ctx.startRendering();
  }
  async function encode(file,ranges,{signal=new AbortController().signal,progress=()=>{},mute=false,duration}={}){
    if(!file?.size||file.size>240*1048576)throw Error('视频请控制在 240 MB 以内。');
    const plan=timeline(ranges,duration);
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
      const bitrate=Math.min(8000000,Math.max(2500000,width*height*4));
      if(!await lib.canEncodeVideo('avc',{width,height,bitrate,frameRate:fps}))throw Error('当前设备不支持 H.264 编码，请换新版桌面 Chrome 或 Edge。');
      const audio=mute?null:await input.getPrimaryAudioTrack();
      signal.throwIfAborted();
      if(audio&&!await lib.canEncodeAudio('aac',{sampleRate:hz,numberOfChannels:await audio.getNumberOfChannels(),bitrate:128000}))
        throw Error('当前设备不支持 AAC 原声导出，请换新版桌面 Chrome 或 Edge。');
      progress(1);
      let pcm=audio?await splice(lib,audio,plan,signal):null;
      signal.throwIfAborted();
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
      const ctx=canvas.getContext('2d',{alpha:false});
      const target=new lib.BufferTarget();
      output=new lib.Output({target,format:new lib.Mp4OutputFormat({fastStart:'in-memory'})});
      let frames=0,packets=0;
      const videoSource=new lib.CanvasSource(canvas,{codec:'avc',bitrate,keyFrameInterval:2,onEncodedPacket:()=>frames++});
      output.addVideoTrack(videoSource,{frameRate:fps});
      const voice=pcm&&new lib.AudioBufferSource({codec:'aac',bitrate:128000,onEncodedPacket:()=>packets++});
      if(voice)output.addAudioTrack(voice);
      await output.start();signal.throwIfAborted();
      if(voice){await voice.add(pcm);voice.close();pcm=null;}
      const sink=new lib.VideoSampleSink(track),times=plan.times.map(t=>Math.max(first,Math.min(last-.000001,t)));
      let index=0;
      while(index<times.length){
        let end=index+1;
        while(end<times.length&&times[end]>=times[end-1])end++;
        iterator=sink.samplesAtTimestamps(times.slice(index,end));
        for(;index<end;index++){
          signal.throwIfAborted();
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
      signal.throwIfAborted();videoSource.close();await output.finalize();done=true;signal.throwIfAborted();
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
  return {encode,dimensions,timeline};
})();
