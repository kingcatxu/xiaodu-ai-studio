// Explicit, opt-in requests only. No video, local paths, links or account
// details are sent here. The caller owns the review step and any persistence.
window.ReferenceRead=(()=>{
  'use strict';
  const rate=16000,limit=60*rate;
  function guard({signal,valid}){
    signal?.throwIfAborted();
    if(valid&&!valid())throw new DOMException('当前作品或账号已变化。','AbortError');
  }
  async function send(options,data){
    guard(options);
    const result=await options.api('/reference-read',{method:'POST',signal:options.signal,data});
    guard(options);
    return result;
  }
  async function frames(shots,options){
    guard(options);
    if(!Array.isArray(shots)||!shots.length||shots.length>16||
      shots.some(s=>typeof s?.frame!=='string'||s.frame.length>40023||!s.frame.startsWith('data:image/jpeg;base64,')))
      throw Error('请先在本机读出 1 到 16 张关键画面。');
    const result=await send(options,{kind:'frames',frames:shots.map(s=>s.frame)});
    if(!Array.isArray(result?.frames)||result.frames.length!==shots.length||result.frames.some(t=>typeof t!=='string'))
      throw Error('画面和镜头对不上，请重新核对。');
    return result.frames;
  }
  // Accumulate by timestamp; this preserves silent gaps, negative priming
  // packets and the position of a delayed audio track on the video timeline.
  function mix(dst,{timestamp,buffer}){
    const inputRate=buffer.sampleRate,channels=buffer.numberOfChannels;
    if(!Number.isFinite(timestamp)||!(inputRate>=8000&&inputRate<=96000)||![1,2].includes(channels))
      throw Error('音轨格式不支持。请用单声道或双声道的 MP4。');
    const a=buffer.getChannelData(0),b=channels===1?a:buffer.getChannelData(1);
    const scale=inputRate/rate,offset=timestamp*rate;
    const end=Math.min(dst.length,Math.ceil(offset+a.length/scale));
    for(let i=Math.max(0,Math.floor(offset));i<end;i++){
      const from=Math.max(0,(i-offset)*scale),until=Math.min(a.length,(i+1-offset)*scale);
      let sum=0;
      for(let j=Math.floor(from);j<until;j++){
        const overlap=Math.min(until,j+1)-Math.max(from,j);
        sum+=(a[j]+b[j])*.5*overlap;
      }
      dst[i]+=sum/scale;
    }
  }
  async function decode(file,options){
    guard(options);
    if(!file?.size||file.size>240*1048576)throw Error('请选择 240 MB 以内的原片。');
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    guard(options);
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS.filter(f=>f!==lib.HLS)});
    const drop=()=>input.dispose();
    options.signal?.addEventListener('abort',drop,{once:true});
    try{
      const track=await input.getPrimaryAudioTrack(),picture=await input.getPrimaryVideoTrack();
      if(!track||!await track.canDecode())throw Error('没读到可用的原声，请上传带声音的 MP4 或导入字幕。');
      const duration=Math.round(1000*await (picture||track).computeDuration())/1000;
      if(!(duration>=.2&&duration<=240))throw Error('原片需在 0.2 秒到 4 分钟之间。');
      const pcm=new Float32Array(Math.round(duration*rate));
      let samples=0;
      for await(const packet of new lib.AudioBufferSink(track).buffers(0,duration)){
        guard(options);
        samples+=packet.buffer.length;
        if(samples>241*96000)throw Error('音轨过长，请先截取原片。');
        mix(pcm,packet);
      }
      return pcm;
    }catch(e){
      guard(options);
      if(/[\u4e00-\u9fff]/u.test(e.message))throw e;
      throw Error('该浏览器无法读取原声。请换用 H.264 和 AAC 编码的 MP4，或导入字幕。');
    }finally{
      options.signal?.removeEventListener('abort',drop);
      if(!options.signal?.aborted)drop();
    }
  }
  // Choose a low-energy 40 ms speech break around each target boundary.
  // The nearest fallback always keeps the full clip in <=4 disjoint chunks.
  function intervals(pcm){
    const count=Math.ceil(pcm.length/limit),spans=[];
    let start=0;
    for(let left=count;left>1;left--){
      const target=start+Math.round((pcm.length-start)/left);
      const lo=Math.max(target-rate,pcm.length-(left-1)*limit),hi=Math.min(start+limit,target+rate);
      let end=target,best=Infinity;
      for(let t=lo;t<=hi;t+=160){
        let power=0;
        for(let i=t-320;i<t+320;i++)power+=pcm[i]*pcm[i];
        power+=Math.abs(t-target)*1e-10;
        if(power<best){best=power;end=t;}
      }
      spans.push([start,end]);start=end;
    }
    spans.push([start,pcm.length]);
    return spans;
  }
  function wav(samples){
    if(!samples.length||samples.length>limit)throw Error('原声片段时长有误。');
    const bytes=new Uint8Array(44+samples.length*2),v=new DataView(bytes.buffer);
    const u16=(i,n)=>v.setUint16(i,n,true),u32=(i,n)=>v.setUint32(i,n,true);
    const chars=(i,text)=>{for(const c of text)bytes[i++]=c.charCodeAt(0);};
    chars(0,'RIFF');u32(4,bytes.length-8);chars(8,'WAVEfmt ');u32(16,16);
    u16(20,1);u16(22,1);u32(24,rate);u32(28,rate*2);u16(32,2);u16(34,16);
    chars(36,'data');u32(40,bytes.length-44);
    let peak=0;
    for(let i=0;i<samples.length;i++){
      const n=Math.max(-32768,Math.min(32767,Math.round(samples[i]*32768)));
      v.setInt16(44+i*2,n,true);peak=Math.max(peak,Math.abs(n));
    }
    if(peak<5)return '';
    let s='';
    for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return btoa(s);
  }
  async function audio(file,options){
    const pcm=await decode(file,options);
    const chunks=intervals(pcm),rows=[],events=[];
    guard(options);options.onProgress?.(0,chunks.length);
    for(const [i,[a,b]] of chunks.entries()){
      guard(options);
      const clip=wav(pcm.subarray(a,b));
      if(clip){
        const preset=options.preset==='seed-2.2-turbo'?{audio_preset:options.preset}:{};
        const result=await send(options,{kind:'audio',audio:clip,...preset});
        const time=n=>Math.min(b/rate,Math.round(a/rate*1000+n)/1000);
        if(!Array.isArray(result?.rows))throw Error('原声转写结果不完整，请先核对字幕。');
        for(const r of result.rows)rows.push({start:time(r.start),end:time(r.end),text:r.text});
        for(const e of result.events||[])events.push({at:time(e.at),text:e.text});
      }
      options.onProgress?.(i+1,chunks.length);
    }
    guard(options);
    if(!rows.length)throw Error('没有识别到说话内容，请检查音量或导入字幕。');
    return {text:rows.map(r=>r.text).join('\n'),rows,events};
  }
  return {audio,frames};
})();
