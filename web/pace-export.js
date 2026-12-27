'use strict';
// Times are seconds. Both the video sampler and the voice grains use the same
// absolute output-to-source clock, even if the speed changes mid-syllable.
window.PaceExport=(()=>{
  const fps=25,rate=48000;
  const library=()=>window.Mediabunny||import('/vendor/mediabunny.min.mjs');
  const breathe=()=>new Promise(done=>setTimeout(done,0));
  function size(w,h,quality=720){
    return window.MotionExport.size(w,h,quality);
  }
  function validateFile(file){
    if(!file?.size||file.size>240*1048576)throw Error('请选择 240 MB 以内的视频。');
  }
  function schedule(map){
    if(!Number.isFinite(map?.duration)||map.duration<.5||map.duration>120.000001)
      throw Error('主视频时长须在 0.5 到 120 秒之间。');
    if(!Number.isFinite(map.length)||map.length<.199999||map.length>150.000001)
      throw Error('变速后的视频最长 150 秒。请缩短慢放，或提高速度。');
    const fail=()=>{throw Error('变速曲线无效，请调整速度后重试。');};
    if(typeof map.sourceAt!=='function'||!(Math.abs(map.sourceAt(0))<=1e-6))fail();
    const times=[];
    let last=0,prev=0;
    const count=Math.ceil(Math.round(map.length*1e6)/40000);
    for(let i=0;i<=count;i++){
      const at=i===count?map.length:i/fps,t=map.sourceAt(at);
      const delta=t-last,step=at-prev;
      if(!Number.isFinite(t)||t< -1e-6||t>map.duration+1e-6||
        (i&&(delta<=0||delta<step*.5-1e-6||delta>step*2.5+1e-6)))fail();
      if(i<count)times.push(Math.max(0,Math.round(t*1e6)/1e6));
      last=t;prev=at;
    }
    if(Math.abs(last-map.duration)>1e-6)fail();
    return times;
  }

  async function decode(lib,track,seconds,signal){
    if(!track)return null;
    if(!await track.canDecode())throw Error('无法解码原声，请换片或选择无声导出。');
    const sr=await track.getSampleRate(),channels=await track.getNumberOfChannels();
    if(![1,2].includes(channels)||!Number.isFinite(sr)||sr<8000||sr>96000)
      throw Error('只支持单声道或双声道，采样率 8 至 96 kHz。可选择无声导出。');
    signal.throwIfAborted();
    const data=new AudioBuffer({numberOfChannels:channels,sampleRate:sr,length:Math.round(seconds*sr)});
    let written=0;
    for await(const {timestamp,buffer} of new lib.AudioBufferSink(track).buffers(0,seconds)){
      signal.throwIfAborted();
      if(sr!==buffer.sampleRate||channels!==buffer.numberOfChannels||!Number.isFinite(timestamp))
        throw Error('原声格式中途变化，请先转换视频或选择无声导出。');
      // Respect genuine leading blanks and gaps. Ignore AAC padding beyond the film.
      const offset=Math.round(timestamp*sr),start=Math.max(0,offset),skip=Math.max(0,-offset);
      const n=Math.min(data.length-start,buffer.length-skip);
      if(n<=0)continue;
      for(let ch=0;ch<channels;ch++)data.copyToChannel(buffer.getChannelData(ch).subarray(skip,skip+n),ch,start);
      written+=n;
    }
    signal.throwIfAborted();
    if(!written)throw Error('没有读到可用的声音，请换片或选择无声导出。');
    if(sr===rate)return data;
    const offline=new OfflineAudioContext(channels,Math.round(seconds*rate),rate);
    const node=offline.createBufferSource();node.buffer=data;node.connect(offline.destination);node.start();
    const result=await offline.startRendering();
    signal.throwIfAborted();
    return result;
  }
  async function readAudio(file,signal=new AbortController().signal){
    signal.throwIfAborted();validateFile(file);
    const lib=await library();signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
    let disposed=false;
    const cancel=()=>{if(!disposed){disposed=true;input.dispose();}};
    signal.addEventListener('abort',cancel,{once:true});
    try{
      const audio=await input.getPrimaryAudioTrack();
      if(!audio)return null;
      const track=await input.getPrimaryVideoTrack();
      const seconds=await (track||audio).computeDuration();
      if(!Number.isFinite(seconds)||seconds<=0||seconds>150.12)throw Error('音轨长度不合适，请先缩短视频。');
      return await decode(lib,audio,seconds,signal);
    }finally{
      signal.removeEventListener('abort',cancel);
      cancel();signal.throwIfAborted();
    }
  }

  // Find one common WSOLA offset for both channels. Match the loudest side
  // against the previous grain using a coarse search and sample-level refinement.
  function match(input,out,pos,center,last,hop,radius){
    let power=0,side=0;
    for(let ch=0;ch<input.length;ch++){
      let sum=0;
      for(let i=0;i<hop;i+=2)sum+=out[ch][pos+i]**2;
      if(sum>power){power=sum;side=ch;}
    }
    if(power<1e-8)return center;
    const a=input[side],b=out[side],lo=Math.max(0,center-radius),hi=Math.min(last,center+radius);
    let best=center,score=-Infinity;
    function search(left,right,stride,step){
      score=-Infinity;
      let ref=0;
      for(let j=0;j<hop;j+=step)ref+=b[pos+j]**2;
      for(let k=left;k<=right;k+=stride){
        let dot=0,pow=0;
        for(let j=0;j<hop;j+=step){
          const x=a[k+j];
          dot+=b[pos+j]*x;pow+=x*x;
        }
        const value=dot/Math.sqrt(ref*pow+1e-16)-.045*Math.abs(k-center)/radius;
        if(value>score){score=value;best=k;}
      }
    }
    search(lo,hi,6,6);
    search(Math.max(lo,best-5),Math.min(hi,best+5),1,2);
    return best;
  }
  async function timeStretch(source,map,signal=new AbortController().signal){
    signal.throwIfAborted();
    if(!source)return null;
    schedule(map);
    const {sampleRate:sr,numberOfChannels:channels}=source;
    if(![1,2].includes(channels)||!Number.isFinite(sr)||sr<8000||sr>96000||
        !Number.isSafeInteger(source.length)||Math.abs(source.length/sr-map.duration)>.12)
      throw Error('声音与视频时长对不上，请重新选择原片。');
    const count=Math.round(map.length*sr);
    const result=new AudioBuffer({length:count,sampleRate:sr,numberOfChannels:channels});
    const hop=Math.round(sr*.016),radius=Math.round(sr*.010);
    const fade=Float32Array.from({length:hop},(_,i)=>.5-.5*Math.cos(Math.PI*i/(hop-1)));
    const input=Array.from({length:channels},(_,i)=>source.getChannelData(i));
    const out=input.map((_,i)=>result.getChannelData(i));
    for(let ch=0;ch<channels;ch++)out[ch].set(input[ch].subarray(0,2*hop));
    let prior=0;
    for(let pos=hop;pos+hop<count;pos+=hop){
      if(pos%(hop*64)===0)await breathe();
      signal.throwIfAborted();
      const n=Math.min(2*hop,count-pos),last=source.length-n;
      const t=map.sourceAt((pos+hop)/sr);
      if(!Number.isFinite(t)||t<0||t>map.duration+1e-6)throw Error('变速曲线超出视频范围。');
      const center=Math.max(0,Math.min(last,Math.round(t*sr)-hop));
      // Pin both endpoints, including any final partial grain. Unity-rate
      // passages can copy contiguous PCM without search or amplitude changes.
      const start=pos+n===count?last:center===prior+hop?center:match(input,out,pos,center,last,hop,radius);
      for(let ch=0;ch<channels;ch++){
        const a=input[ch],b=out[ch];
        if(start!==prior+hop){
          for(let i=0;i<hop;i++)b[pos+i]+=(a[start+i]-b[pos+i])*fade[i];
        }
        b.set(a.subarray(start+hop,start+n),pos+hop);
      }
      prior=start;
    }
    return result;
  }

  async function encode(file,{map,mute=false,quality=720,paint,mix,progress=()=>{},signal=new AbortController().signal}={}){
    signal.throwIfAborted();
    validateFile(file);
    const times=schedule(map);
    const update=n=>{progress(n);signal.throwIfAborted();};
    update(0);
    const lib=await library();signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
    let output,iterator,source,canvas,finished=false,disposed=false,cancelling;
    function cancel(){
      if(!disposed){disposed=true;input.dispose();}
      if(output&&!finished&&!cancelling)cancelling=output.cancel().catch(()=>{});
    }
    signal.addEventListener('abort',cancel,{once:true});
    try{
      const track=await input.getPrimaryVideoTrack();
      if(!track||!await track.canDecode())throw Error('无法逐帧读取画面，请换用 H.264 编码的 MP4 视频。');
      const first=await track.getFirstTimestamp(),end=await track.computeDuration();
      if(!Number.isFinite(first+end)||end<=first||first>=map.duration||Math.abs(end-map.duration)>.12)
        throw Error('视频时长与变速曲线不同，请重新读取视频。');
      const {width,height}=size(await track.getDisplayWidth(),await track.getDisplayHeight(),quality);
      const bitrate=Math.min(8000000,Math.max(3000000,width*height*4));
      if(!await lib.canEncodeVideo('avc',{width,height,bitrate,frameRate:fps}))
        throw Error('这台设备不支持 H.264 编码，请试试桌面版 Chrome 或 Edge。');
      update(1);
      const audio=mute?null:await input.getPrimaryAudioTrack();
      let pcm=null;
      if(audio){
        const original=await decode(lib,audio,map.duration,signal);
        update(4);
        pcm=await timeStretch(original,map,signal);
      }
      // Foley and imported audio stay on the output clock, even on silent clips.
      if(mix)pcm=await mix(pcm,map,signal);
      update(8);
      canvas=document.createElement('canvas');
      source=document.createElement('canvas');
      canvas.width=source.width=width;canvas.height=source.height=height;
      const ctx=canvas.getContext('2d',{alpha:false}),frame=source.getContext('2d',{alpha:false});
      if(!ctx||!frame)throw Error('画布没有准备好，请关闭其他视频或选择 720p。');
      const target=new lib.BufferTarget();
      output=new lib.Output({format:new lib.Mp4OutputFormat({fastStart:'in-memory'}),target});
      let pictures=0,packets=0,sound;
      const video=new lib.CanvasSource(canvas,{codec:'avc',bitrate,keyFrameInterval:2,onEncodedPacket:()=>pictures++});
      // A rate hint forces the last frame to 40 ms even when it should be
      // shorter. Explicit sample durations keep the movie on the edit clock.
      output.addVideoTrack(video);
      if(pcm){
        const spec={sampleRate:rate,numberOfChannels:pcm.numberOfChannels,bitrate:128000};
        if(!await lib.canEncodeAudio('aac',spec))throw Error('设备不支持 AAC 编码，请换浏览器或选择无声导出。');
        signal.throwIfAborted();
        sound=new lib.AudioBufferSource({codec:'aac',bitrate:128000,onEncodedPacket:()=>packets++});
        output.addAudioTrack(sound);
      }
      await output.start();signal.throwIfAborted();
      if(sound){await sound.add(pcm);sound.close();pcm=null;}
      update(10);
      // Sampling times are monotonic. A slow portion can ask for the same
      // recorded frame repeatedly; the sampler still owns every VideoSample.
      const stamps=times.map(t=>Math.max(first,Math.min(t,end-.000001)));
      iterator=new lib.VideoSampleSink(track).samplesAtTimestamps(stamps);
      for(let i=0;i<times.length;i++){
        signal.throwIfAborted();
        const {value:sample}=await iterator.next();
        if(!sample)throw Error('有画面没读到，请重新导入或改用 H.264 视频。');
        try{
          signal.throwIfAborted();
          sample.draw(paint?frame:ctx,0,0,width,height);
        }finally{sample.close();}
        const elapsed=i/fps;
        if(paint){
          ctx.save();
          try{await paint(ctx,source,times[i],elapsed);}
          finally{ctx.restore();}
        }
        signal.throwIfAborted();
        await video.add(elapsed,Math.min(1/fps,map.length-elapsed));
        if(i%5===0){update(10+Math.floor((i+1)/times.length*89));await breathe();}
      }
      signal.throwIfAborted();
      video.close();
      await output.finalize();
      finished=true;signal.throwIfAborted();
      if(pictures!==times.length||sound&&!packets||!target.buffer?.byteLength)
        throw Error('画面或声音没有完整导出，请换较低画质后再试。');
      const movie=new Blob([target.buffer],{type:'video/mp4'});
      update(100);
      return movie;
    }catch(e){
      signal.throwIfAborted();throw e;
    }finally{
      signal.removeEventListener('abort',cancel);
      try{await iterator?.return();}catch{}
      cancel();
      await cancelling;
      if(source)source.width=source.height=1;
      if(canvas)canvas.width=canvas.height=1;
    }
  }
  return {size,readAudio,timeStretch,encode};
})();
