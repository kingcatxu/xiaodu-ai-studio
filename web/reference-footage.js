'use strict';
// All measurements use the source clock, in seconds. Peaks and light changes
// are suggestions to review, not recognized dialogue, named effects or music.
window.ReferenceFootage=(()=>{
  const ms=n=>Math.round(n*1000)/1000;
  const wait=()=>new Promise(resolve=>setTimeout(resolve,0));
  const strength=(a,b)=>b.value-a.value||a.t-b.t;

  // A brief, broad increase in brightness that falls back. A switch to a
  // light background that stays bright should not become a flash.
  function flashes(series){
    const found=[];
    for(let i=1;i+1<series.length;i++){
      const a=series[i-1],b=series[i];
      if(b.light-a.light<52||b.light<125||b.t-a.t>.15)continue;
      for(let j=i+1;j<series.length&&series[j].t-b.t<=.24;j++){
        const c=series[j];
        if(b.light-c.light<45)continue;
        found.push({t:b.t,until:c.t,value:b.light-Math.max(a.light,c.light)});
        i=j;break;
      }
    }
    return found;
  }

  // Look for onsets in a 10 ms energy envelope. Unknown bins (missing
  // packets) are not silence. Ordinary speech can also create a peak.
  function onsets(levels){
    const candidates=[];
    let peak=0;
    for(const n of levels)peak=Math.max(peak,n);
    const floor=Math.max(.017,peak*.13);
    for(let i=8;i<levels.length;i++){
      const v=levels[i];
      if(v<floor)continue;
      let past=0;
      for(let j=i-8;j<i;j++){
        if(levels[j]<0){past=Infinity;break;}
        past+=levels[j];
      }
      past/=8;
      if(v>past*2.2+.009&&v>levels[i-1]*1.22)
        candidates.push({t:i/100,value:v-past});
    }
    const result=[];
    for(const row of candidates.sort(strength)){
      if(result.every(p=>Math.abs(p.t-row.t)>=.25))result.push(row);
      if(result.length===100)break;
    }
    return result.sort((a,b)=>a.t-b.t);
  }

  // Keep the strongest isolated transitions. If a long scene stays on the
  // same camera, collect additional stills without inventing camera cuts.
  function plan(series,duration,peaks=[]){
    const bright=flashes(series);
    const raw=window.SceneSplit.detect(series,duration);
    const cuts=raw.filter(t=>!bright.some(f=>t>=f.t&&t<=f.until));
    const scores=new Map(series.map(row=>[row.t,row.value]));
    // Limit the storyboard, not the measurements. Weight a candidate by
    // distance to already selected neighbors so that rapid early edits
    // cannot crowd all the frames from the end out of the storyboard.
    const boundaries=[0,duration];
    const remaining=new Set(cuts);
    // Always preserve the opening and closing shots of a fast-cut piece.
    for(const edge of [cuts[0],cuts.at(-1)]){
      if(remaining.delete(edge))boundaries.push(edge);
    }
    while(remaining.size&&boundaries.length<17){
      let best,priority=-1;
      for(const t of remaining){
        const spacing=Math.min(...boundaries.map(b=>Math.abs(t-b)));
        const score=spacing*(.5+scores.get(t));
        if(score>priority){best=t;priority=score;}
      }
      remaining.delete(best);
      boundaries.push(best);
    }
    boundaries.sort((a,b)=>a-b);
    while(boundaries.length<17){
      let k=0,longest=9;
      for(let i=1;i<boundaries.length;i++){
        const len=boundaries[i]-boundaries[i-1];
        if(len>longest){longest=len;k=i;}
      }
      if(!k)break;
      boundaries.splice(k,0,ms(boundaries[k-1]+longest/2));
    }
    const shots=boundaries.slice(1).map((end,i)=>{
      const start=boundaries[i],mid=(start+end)/2;
      const frames=series.filter(r=>r.t>=start&&r.t<end);
      const candidates=frames.filter(r=>!bright.some(f=>r.t>=f.t&&r.t<f.until));
      const chosen=(candidates.length?candidates:frames).reduce((best,f)=>
        !best||Math.abs(f.t-mid)<Math.abs(best.t-mid)?f:best,null);
      const levels=candidates.slice(1).map(r=>r.value).sort((a,b)=>a-b);
      const amount=levels[Math.floor(levels.length*.8)]||0;
      const event=list=>list.filter(r=>r.t>=start&&r.t<end).sort(strength)[0]?.t??null;
      return {start,end,frameAt:chosen?.t??ms(mid),
        boundary:!i?'开头':cuts.includes(start)?'切镜候选':'分段取样',
        motion:amount<.018?'静稳':amount<.1?'有变化':'变化快',
        accent:event(peaks),flash:event(bright)};
    });
    return {shots,cuts,flashes:bright.map(r=>r.t),peaks:peaks.map(r=>r.t)};
  }

  async function measureVideo(sink,duration,signal,progress){
    const canvas=document.createElement('canvas');
    canvas.width=40;canvas.height=24;
    const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
    const series=[],{feature,change}=window.SceneSplit;
    let prev,older,count=0;
    for await(const frame of sink.samples()){
      try{
        signal.throwIfAborted();
        if(++count>24000)throw Error('视频帧数太多，请先截取较短的一段。');
        const t=ms(Math.max(0,frame.timestamp));
        if(!Number.isFinite(t)||t>=duration||series.length&&t<=series.at(-1).t)continue;
        frame.draw(ctx,0,0,40,24);
        const pixels=ctx.getImageData(0,0,40,24).data;
        const current=feature(pixels),value=change(prev,current);
        let sum=0;
        for(let i=0;i<pixels.length;i+=4)sum+=pixels[i]*.213+pixels[i+1]*.715+pixels[i+2]*.072;
        series.push({t,light:sum/(pixels.length/4),value,skip:older?change(older,current):value});
        older=prev;prev=current;
      }finally{frame.close();}
      if(count%40===0){
        progress(.03+.67*series.at(-1).t/duration);
        await wait();
      }
    }
    if(!series.length)throw Error('没读到画面，请换一份能正常播放的 MP4。');
    return series;
  }

  async function measureAudio(lib,input,duration,signal,progress){
    const track=await input.getPrimaryAudioTrack();
    if(!track)return {audio:'none',peaks:[]};
    const rate=await track.getSampleRate(),channels=await track.getNumberOfChannels();
    const unsupported={audio:'unsupported',peaks:[]};
    if(![1,2].includes(channels)||rate<8000||rate>96000||!await track.canDecode())return unsupported;
    const n=Math.ceil(duration*100),sum=new Float64Array(n),samples=new Uint32Array(n);
    let packets=0;
    for await(const {timestamp,buffer} of new lib.AudioBufferSink(track).buffers(0,duration)){
      signal.throwIfAborted();
      if(buffer.sampleRate!==rate||buffer.numberOfChannels!==channels)return unsupported;
      const left=buffer.getChannelData(0),right=channels===1?left:buffer.getChannelData(1);
      const offset=Math.round(timestamp*rate);
      for(let i=Math.max(0,-offset);i<left.length;i++){
        const k=Math.floor((offset+i)*100/rate);
        if(k>=n)break;
        sum[k]+=Math.max(left[i]*left[i],right[i]*right[i]);samples[k]++;
      }
      if(++packets%100===0){
        progress(.7+.14*Math.max(0,Math.min(1,timestamp/duration)));
        await wait();
      }
    }
    if(!packets)return unsupported;
    return {audio:'ok',peaks:onsets(sum.map((s,i)=>samples[i]?Math.sqrt(s/samples[i]):-1))};
  }

  async function stills(sink,shots,signal,progress){
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
    // Sample slightly inside the measured frame to avoid rounding down
    // across a cut when media timestamps are fractional milliseconds.
    const times=shots.map(s=>Math.min(s.end-.0001,s.frameAt+.0006));
    let i=0;
    for await(const frame of sink.samplesAtTimestamps(times)){
      if(!frame)throw Error('有些镜头读取失败，请换成 H.264 编码的 MP4。');
      try{
        signal.throwIfAborted();
        const scale=Math.min(1,384/Math.max(frame.displayWidth,frame.displayHeight));
        canvas.width=Math.max(1,Math.round(frame.displayWidth*scale));
        canvas.height=Math.max(1,Math.round(frame.displayHeight*scale));
        frame.draw(ctx,0,0,canvas.width,canvas.height);
        let url;
        for(const quality of [.79,.58,.38,.2]){
          url=canvas.toDataURL('image/jpeg',quality);
          if(url.length<=28000)break;
        }
        while(url.length>28000&&Math.max(canvas.width,canvas.height)>64){
          canvas.width=Math.max(1,Math.round(canvas.width/2));
          canvas.height=Math.max(1,Math.round(canvas.height/2));
          frame.draw(ctx,0,0,canvas.width,canvas.height);
          url=canvas.toDataURL('image/jpeg',.45);
        }
        if(!url.startsWith('data:image/jpeg;base64,')||url.length>28000)throw Error('没能读取关键画面，请换一份视频。');
        shots[i].frame=url;
      }finally{frame.close();}
      progress(.84+.15*(++i/shots.length));
    }
    if(i!==shots.length)throw Error('部分画面没能读完，请换一份视频重试。');
  }

  async function scan(file,{signal=new AbortController().signal,onProgress=()=>{}}={}){
    signal.throwIfAborted();
    if(!file?.size||file.size>240*1048576)throw Error('请选择 240 MB 以内的视频。');
    const progress=n=>{signal.throwIfAborted();onProgress(n);signal.throwIfAborted();};
    progress(0);
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS.filter(f=>f!==lib.HLS)});
    const drop=()=>input.dispose();
    signal.addEventListener('abort',drop,{once:true});
    try{
      const track=await input.getPrimaryVideoTrack();
      if(!track||!await track.canDecode())throw Error('请用新版 Chrome 或 Edge 打开，视频选 H.264 编码的 MP4。');
      const duration=ms(await track.computeDuration());
      if(!Number.isFinite(duration)||duration<.2||duration>240)throw Error('请选择 0.2 秒到 4 分钟的视频。');
      const width=await track.getDisplayWidth(),height=await track.getDisplayHeight();
      if(width*height>4096*2160)throw Error('分辨率过高，请先缩小到 4K 以内。');
      progress(.03);
      const sink=new lib.VideoSampleSink(track);
      const series=await measureVideo(sink,duration,signal,progress);
      progress(.7);
      let audio;
      try{audio=await measureAudio(lib,input,duration,signal,progress);}
      catch{signal.throwIfAborted();audio={audio:'unsupported',peaks:[]};}
      progress(.84);
      const layout=plan(series,duration,audio.peaks);
      await stills(sink,layout.shots,signal,progress);
      progress(1);
      return {duration,audio:audio.audio,...layout};
    }catch(e){
      signal.throwIfAborted();
      if(/[\u4e00-\u9fff]/u.test(e.message))throw e;
      throw Error('没能完整读到这条视频。请尝试 H.264 画面、AAC 声音的 MP4 文件。');
    }finally{
      signal.removeEventListener('abort',drop);
      if(!signal.aborted)drop();
    }
  }
  return {scan,plan,onsets,flashes};
})();
