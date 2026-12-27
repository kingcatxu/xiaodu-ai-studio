'use strict';
// Two clocks: each accent is attached to a source frame. Once triggered, the
// sound itself (including the uploaded backing track) runs at natural speed.
window.AccentAudio=(()=>{
  const rate=48000,block=480;
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  const pct=(x,fallback,limit=100)=>clamp(Number.isFinite(x)?x:fallback,0,limit)/100;
  const wait=()=>new Promise(done=>setTimeout(done,0));
  const seconds={hit:.43,sweep:.36,click:.18,pop:.17,flick:.29,pulse:.53};
  const sounds=new Map();
  // Short, seeded noise bursts and damped physical impulses. A single cached
  // take per sound makes seeking and repeating an export deterministic.
  function effect(kind){
    if(sounds.has(kind))return sounds.get(kind);
    const length=Math.round(seconds[kind]*rate);
    const buffer=new AudioBuffer({numberOfChannels:1,length,sampleRate:rate});
    const x=buffer.getChannelData(0),tau=Math.PI*2;
    let state=81543,low=0,band=0,peak=0;
    const decay=(t,d)=>t<0?0:Math.exp(-t/d);
    for(let i=0;i<length;i++){
      const t=i/rate,u=i/length;
      state=(Math.imul(state,1664525)+1013904223)>>>0;
      const noise=state/2147483648-1;
      low+=.043*(noise-low);
      band+=(kind==='sweep'?.11+.56*(1-u):.33)*(noise-low-band);
      let s=0;
      if(kind==='hit'){
        // Dull thud with a dry attack and a rapidly falling resonance.
        s=Math.sin(tau*(65*t+2.4*(1-decay(t,.013))))*decay(t,.081)
          +.65*band*decay(t,.019)+.38*noise*decay(t,.004);
      }else if(kind==='sweep'){
        s=(band+.7*low)*(t<.07?(t/.07)**2:decay(t-.07,.112));
      }else if(kind==='click'){
        for(const at of [0,.017,.063]){
          const d=t-at;
          s+=(at===0?1:.62)*((noise-low)*decay(d,.004)+.4*Math.sin(tau*393*d)*decay(d,.015));
        }
      }else if(kind==='pop'){
        s=Math.sin(tau*(310*t+2900*t*t))*decay(t,.023)+band*decay(t,.006);
      }else if(kind==='flick'){
        s=(noise-low+.55*band)*(Math.min(1,t/.034)*decay(t,.069)
          +.6*decay(t-.077,.02)+.44*decay(t-.113,.028))*(.72+.28*Math.sin(tau*46*t));
      }else{
        for(const at of [0,.111,.227,.344]){
          const d=t-at;
          s+=decay(at,.118)*(band*decay(d,.013)+.6*Math.sin(tau*235*d)*decay(d,.021));
        }
      }
      x[i]=s*Math.min(1,t/.0008,(length-1-i)/600);
      peak=Math.max(peak,Math.abs(x[i]));
    }
    for(let i=0;i<length;i++)x[i]/=peak;
    sounds.set(kind,buffer);
    return buffer;
  }

  function validate(buffer){
    if(![1,2].includes(buffer?.numberOfChannels)||buffer.sampleRate!==rate||
      !Number.isSafeInteger(buffer.length)||buffer.length<1||buffer.length>300*rate)
      throw Error('请选择 5 分钟以内的单声道或双声道音频。');
  }
  async function decode(file,signal=new AbortController().signal){
    signal.throwIfAborted();
    if(!file?.size||file.size>30*1048576)throw Error('请选择 30 MB 以内的音频。');
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    signal.throwIfAborted();
    // Reject long or multichannel uploads before allocating uncompressed PCM.
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS.filter(f=>f!==lib.HLS)});
    const dispose=()=>input.dispose();
    signal.addEventListener('abort',dispose,{once:true});
    let duration,channels;
    try{
      const audio=await input.getPrimaryAudioTrack();
      channels=await audio?.getNumberOfChannels();
      duration=await audio?.computeDuration();
    }catch{
      throw Error('读不出音频，请换一份 MP3 或 WAV。');
    }finally{
      signal.removeEventListener('abort',dispose);
      if(!signal.aborted)dispose();
      signal.throwIfAborted();
    }
    if(![1,2].includes(channels)||!Number.isFinite(duration)||duration<=0||duration>300.05)
      throw Error('请选择 5 分钟以内的单声道或双声道音频。');
    let buffer;
    try{
      const bytes=await file.arrayBuffer();
      signal.throwIfAborted();
      buffer=await new OfflineAudioContext(2,1,rate).decodeAudioData(bytes);
    }catch{
      signal.throwIfAborted();
      throw Error('本机打不开这条音频，请换一份 MP3 或 WAV。');
    }
    signal.throwIfAborted();
    validate(buffer);
    return buffer;
  }

  const measured=new WeakMap();
  function levels(pcm){
    if(measured.has(pcm))return measured.get(pcm);
    // Inspect channels independently so dialogue in opposite phase still ducks.
    const left=pcm.getChannelData(0),right=pcm.numberOfChannels>1?pcm.getChannelData(1):left;
    const rms=new Float32Array(Math.ceil(pcm.length/block));
    for(let i=0;i<rms.length;i++){
      const start=i*block,end=Math.min(pcm.length,start+block);
      let sum=0;
      for(let j=start;j<end;j++)sum+=Math.max(left[j]*left[j],right[j]*right[j]);
      rms[i]=Math.sqrt(sum/(end-start));
    }
    measured.set(pcm,rms);return rms;
  }

  function plan(map,options,speech,preview){
    if(!Number.isFinite(map?.length)||map.length<=0||map.length>(preview?240:150)+.000001)
      throw Error('请检查成片时长。');
    const samples=Math.round(map.length*rate),original=pct(options.original,100,150);
    const volume=pct(options.volume,26);
    const offset=Math.round(Math.max(0,Number.isFinite(options.offset)?options.offset:0)*rate);
    const bed=volume>0?options.bed:null;
    if(bed)validate(bed);
    const n=bed?clamp(bed.length-offset,0,samples):0;
    const events=[];
    for(const m of options.marks||[]){
      if(!Object.hasOwn(seconds,m?.kind)||!Number.isFinite(m.t)||m.t<0||m.t>=map.duration)continue;
      const at=Math.round(map.outputAt(m.t)*rate),gain=pct(m.gain,55);
      if(gain&&at>=0&&at<samples)events.push({at,gain:gain*.34,buffer:effect(m.kind)});
    }
    // Bound stacked impulses, including when a ramp moves two accents closer.
    for(const e of events){
      const overlaps=events.filter(o=>Math.abs(o.at-e.at)<rate*.075).length;
      e.gain/=overlaps;
    }
    const count=Math.ceil(samples/block)+1;
    const backing=new Float32Array(count),foley=new Float32Array(count);
    const rms=speech&&original&&options.duck!==false&&(events.length||n)?levels(speech):null;
    // Hold across tiny gaps. Look ahead on the output clock, release gradually.
    let duck=0,hold=0;
    for(let i=0;i<count;i++){
      if(rms){
        const a=preview?map.sourceAt(i/100)*100:i;
        const b=preview?map.sourceAt((i+1)/100)*100:i+1;
        for(let j=Math.floor(a);j<Math.ceil(b);j++){
          if(rms[j]>.009){hold=12;break;}
        }
        if(hold>0){duck=1;hold--;}else duck*=.932;
        foley[i]=duck;
      }
    }
    for(let i=count-1;i>0;i--)foley[i-1]=Math.max(foley[i-1],foley[i]-.18);
    for(let i=0;i<count;i++){
      const duck=foley[i],at=i*block;
      backing[i]=volume*(1-duck*.79)*clamp(Math.min(at/(rate*.025),(n-at)/(rate*.11)),0,1);
      foley[i]=(1-duck*.5)*clamp((samples-at)/(rate*.012),0,1);
    }
    return {original,offset,bed,n,events,samples,foley,backing};
  }

  async function mix(pcm,map,signal=new AbortController().signal,options={}){
    signal.throwIfAborted();
    if(pcm)validate(pcm);
    const {original,offset,bed,n,events,samples,foley,backing}=plan(map,options,pcm,false);
    if(pcm&&Math.abs(pcm.length-samples)>1)throw Error('原声与成片时长不一致。');
    const channels=Math.max(pcm?.numberOfChannels||1,n?bed.numberOfChannels:1);
    const result=new AudioBuffer({numberOfChannels:channels,sampleRate:rate,length:samples});
    const out=[],voice=[],extra=[];
    for(let ch=0;ch<channels;ch++){
      out.push(result.getChannelData(ch));
      voice.push(pcm?.getChannelData(ch%pcm.numberOfChannels));
      extra.push(n?bed.getChannelData(ch%bed.numberOfChannels):null);
    }
    // Mix into the output in place. Use one short scratch block for the
    // effects instead of allocating a full third movie-length audio buffer.
    const impulses=new Float32Array(block),limits=new Float32Array(foley.length).fill(1);
    for(let i=0;i<limits.length-1;i++){
      if(i%320===0){await wait();signal.throwIfAborted();}
      const start=i*block,end=Math.min(samples,start+block);
      impulses.fill(0);
      for(const {at,buffer,gain} of events){
        if(at>=end||at+buffer.length<=start)continue;
        const data=buffer.getChannelData(0);
        for(let j=Math.max(start,at);j<Math.min(end,at+buffer.length);j++)
          impulses[j-start]+=data[j-at]*gain;
      }
      let peak=0;
      for(let j=start;j<end;j++){
        const f=(j-start)/block;
        const sound=impulses[j-start]*(foley[i]+f*(foley[i+1]-foley[i]));
        const gain=backing[i]+f*(backing[i+1]-backing[i]);
        for(let ch=0;ch<channels;ch++){
          const value=(voice[ch]?.[j]||0)*original+(j<n?(extra[ch][j+offset]||0)*gain:0)+sound;
          out[ch][j]=Number.isFinite(value)?value:0;
          peak=Math.max(peak,Math.abs(out[ch][j]));
        }
      }
      if(peak>.93)limits[i]=.93/peak;
    }
    // Linked stereo limiter. Both ends of a ramp must protect the entire
    // block, with 10 ms anticipation and a slower recovery after each peak.
    let gain=1;
    for(let i=0;i<limits.length-1;i++){
      if(i&&i%640===0){await wait();signal.throwIfAborted();}
      gain=Math.min(gain,limits[i]);
      const target=Math.min(limits[i+1],limits[i],gain+(1-gain)*.075);
      if(gain===1&&target===1)continue;
      const start=i*block,end=Math.min(samples,start+block);
      for(let j=start;j<end;j++){
        const value=gain+(target-gain)*(j-start)/block;
        for(const channel of out)channel[j]*=value;
      }
      gain=target;
    }
    return result;
  }

  function preview(ctx,map,options={}){
    const {offset,bed,n,events,samples,foley,backing}=plan(map,options,options.speech,true);
    let nodes=[],buses=[],base=null,disposed=false;
    function stop(){
      base=null;
      for(const node of nodes){
        try{node.stop();}catch{}
        node.disconnect();
      }
      for(const bus of buses)bus.disconnect();
      nodes=[];buses=[];
    }
    function start(elapsed=0){
      stop();
      if(disposed||!Number.isFinite(elapsed)||elapsed>=map.length)return;
      const first=clamp(Math.round(elapsed*rate),0,samples);
      const now=ctx.currentTime;
      base=now-first/rate;
      function bus(curve){
        const node=ctx.createGain();
        node.connect(ctx.destination);buses.push(node);
        const i=Math.floor(first/block),f=first/block-i;
        node.gain.setValueAtTime(curve[i]+f*((curve[i+1]??curve[i])-curve[i]),now);
        const next=base+(i+1)/100;
        if(i+1<curve.length)node.gain.linearRampToValueAtTime(curve[i+1],next);
        if(i+2<curve.length)node.gain.setValueCurveAtTime(curve.subarray(i+1),next,(curve.length-i-2)/100);
        return node;
      }
      function play(dest,buffer,at,skip,end){
        if(first>=end)return;
        const begin=Math.max(first,at),src=ctx.createBufferSource();
        src.buffer=buffer;src.connect(dest);nodes.push(src);
        src.start(now+(begin-first)/rate,(skip+begin-at)/rate,(end-begin)/rate);
      }
      try{
        if(first<n)play(bus(backing),bed,0,offset,n);
        if(events.length){
          const fx=bus(foley);
          for(const {at,buffer,gain} of events){
            const end=Math.min(samples,at+buffer.length);
            if(end<=first)continue;
            const channel=ctx.createGain();buses.push(channel);
            channel.gain.value=gain;channel.connect(fx);
            play(channel,buffer,at,0,end);
          }
        }
      }catch(err){stop();throw err;}
    }
    function sync(elapsed){
      if(base===null||!Number.isFinite(elapsed))return;
      if(elapsed>=map.length)return stop();
      if(Math.abs(ctx.currentTime-base-elapsed)>.085)start(elapsed);
    }
    function dispose(){stop();disposed=true;}
    return {start,sync,stop,dispose};
  }
  return {mix,preview,decode};
})();
