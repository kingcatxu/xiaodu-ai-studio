'use strict';
/* 私人站点的浏览器导出器。只录制真实时间轴；不伪装成云端 FFmpeg 或 AI 视频。 */
window.CloudExport = (() => {
  const mediaTypes = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42001E,mp4a.40.2', 'video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  const clamp = (n, a, b) => Math.min(b, Math.max(a, Number(n) || 0));
  const abortError = () => new DOMException('导出已取消', 'AbortError');
  const check = signal => { if (signal?.aborted) throw signal.reason instanceof Error ? signal.reason : abortError(); };
  const mediaUrl = value => {
    if (typeof value !== 'string' || !value.startsWith('/media/')) throw new Error('素材地址无效，请重新导入素材。');
    return value;
  };
  // A container does not identify its codecs: Chrome can record VP9/Opus inside MP4.
  function describeEncoding(mime = '') {
    const type=String(mime).trim(),base=type.split(';')[0].trim().toLowerCase();
    const container=base==='video/mp4'?'mp4':base==='video/webm'?'webm':'';
    const match=type.match(/(?:^|;)\s*codecs\s*=\s*(?:"([^"]*)"|([^;]*))/i);
    const codecs=(match?.[1]||match?.[2]||'').split(',').map(c=>c.trim().toLowerCase()).filter(Boolean);
    const video=codecs.find(c=>/^(?:avc[13]|vp0?[89]|av01|hvc1|hev1)(?:\.|$)/.test(c));
    const audio=codecs.find(c=>/^(?:mp4a|opus|vorbis)(?:\.|$)/.test(c));
    const video_codec=video?/^avc/.test(video)?'H.264':/^vp0?9/.test(video)?'VP9':/^vp0?8/.test(video)?'VP8':/^av01/.test(video)?'AV1':'HEVC':null;
    const audio_codec=audio?/^mp4a\.40(?:\.|$)/.test(audio)?'AAC':audio==='opus'?'Opus':audio==='vorbis'?'Vorbis':audio:null;
    const codecLabel=video_codec&&audio_codec?`${video_codec} + ${audio_codec}`:'浏览器编码';
    return {mime:type,container,codecs,video_codec,audio_codec,label:`${container==='mp4'?'MP4':container==='webm'?'WebM':'视频'} / ${codecLabel}`};
  }
  function recordingEncoding(recorderMime,chunkMime,requestedMime) {
    const recorder=describeEncoding(recorderMime),chunk=describeEncoding(chunkMime),requested=describeEncoding(requestedMime);
    const actual=recorder.codecs.length?recorder:chunk.codecs.length&&(!recorder.container||chunk.container===recorder.container)?chunk:recorder.container?recorder:chunk.container?chunk:null;
    const container=actual?.container||requested.container;
    // Never turn requested codecs into an assertion about the recorded file.
    const mime=actual?.mime||`video/${container}`;
    const encoding=describeEncoding(mime);
    return {...encoding,container,requested_mime:String(requestedMime||''),recorder_mime:String(recorderMime||''),chunk_mime:String(chunkMime||''),codec_source:actual?.codecs.length?(actual===recorder?'recorder.mimeType':'dataavailable.type'):'unspecified'};
  }
  function frameSupport(){return Boolean(window.isSecureContext&&window.VideoEncoder&&window.VideoDecoder&&window.AudioEncoder&&(window.OfflineAudioContext||window.webkitOfflineAudioContext));}
  function support({engine='frame'}={}) {
    if (!window.isSecureContext) return {ok:false,reason:'视频导出需要 HTTPS 安全连接。'};
    if(engine!=='realtime'&&frameSupport())return {ok:true,engine:'frame',mime:'video/mp4',container:'mp4',label:'MP4 / 逐帧合成，编码器将在开始时检测'};
    if(engine!=='realtime')return {ok:false,engine:'frame',reason:'当前浏览器缺少逐帧视频编码能力，请使用新版 Chrome 或 Edge，或直接下载已有原片。'};
    if (!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream) return {ok:false,reason:'当前浏览器不支持视频录制，请使用最新版 Chrome 或 Edge。'};
    if (!(window.AudioContext || window.webkitAudioContext)) return {ok:false,reason:'当前浏览器不支持音频合成。'};
    const mime = mediaTypes.find(type => MediaRecorder.isTypeSupported(type));
    return mime ? {ok:true,engine:'realtime',...describeEncoding(mime)} : {ok:false,reason:'当前浏览器没有可用的视频编码器，请使用最新版 Chrome 或 Edge。'};
  }
  async function waitMedia(el, event, signal, timeout = 30000) {
    return new Promise((resolve, reject) => {
      let timer;
      const clean = () => { clearTimeout(timer); el.removeEventListener(event, done); el.removeEventListener('error', bad); signal?.removeEventListener('abort', aborted); };
      const done = () => { clean(); resolve(); };
      const bad = () => { clean(); reject(new Error('媒体无法解码。请检查文件是否损坏，或换成浏览器支持的格式。')); };
      const aborted = () => { clean(); reject(signal.reason instanceof Error ? signal.reason : abortError()); };
      el.addEventListener(event, done, {once:true}); el.addEventListener('error', bad, {once:true});
      signal?.addEventListener('abort', aborted, {once:true});
      timer = setTimeout(() => { clean(); reject(new Error('加载媒体超时，请检查连接并重试。')); }, timeout);
      if (signal?.aborted) aborted();
    });
  }
  async function inspectMedia(file) {
    const url = URL.createObjectURL(file);
    let el;
    try {
      if (file.type.startsWith('image/')) {
        el = new Image(); const loaded = waitMedia(el, 'load'); el.src = url; await loaded;
        return {width:el.naturalWidth,height:el.naturalHeight};
      }
      if (!/^(audio|video)\//.test(file.type)) return {};
      el = document.createElement(file.type.startsWith('video/') ? 'video' : 'audio'); el.preload = 'metadata';
      const loaded = waitMedia(el, 'loadedmetadata'); el.src = url; await loaded;
      const metadata = {duration:Number.isFinite(el.duration) ? el.duration : 0};
      if (el.tagName === 'VIDEO') {
        metadata.width = el.videoWidth; metadata.height = el.videoHeight;
        // Decode the audio stream: Chromium does not expose audioTracks consistently.
        const AC = window.AudioContext || window.webkitAudioContext;
        if (AC) {
          const context = new AC();
          try { const buffer=await context.decodeAudioData(await file.arrayBuffer()); metadata.has_audio=buffer.numberOfChannels>0&&buffer.duration>0; }
          catch { metadata.has_audio=false; }
          finally { await context.close().catch(()=>{}); }
        }
      }
      return metadata;
    } finally { if (el?.pause) { el.pause(); el.removeAttribute('src'); el.load(); } URL.revokeObjectURL(url); }
  }
  function lines(ctx, text, width, cache) {
    const key=cache?JSON.stringify([ctx.font,width,String(text||'')]):null;
    if(cache?.has(key))return cache.get(key);
    const result = [];
    for (const paragraph of String(text || '').split('\n')) {
      let line = '';
      for (const char of paragraph) {
        if (line && ctx.measureText(line + char).width > width) { result.push(line); line = char; }
        else line += char;
      }
      result.push(line);
    }
    if(cache)cache.set(key,result);
    return result;
  }
  function textBlock(ctx, text, {x,y,width,size,color='#fff',background=false,align='center',maxLines=6,weight=600,layoutCache}) {
    ctx.save();
    const requestedSize=size,setFont=()=>{ctx.font = `${weight} ${size}px "Noto Sans SC", "PingFang SC", "Microsoft YaHei", sans-serif`;};
    setFont();
    ctx.textAlign = align; ctx.textBaseline = 'middle';
    let wrapped = lines(ctx, text, width, layoutCache);
    // Keep a final punctuation mark with its sentence when a tiny fit adjustment is enough.
    for(let step=1;step<=6&&wrapped.length>1&&/^[，。！？、；：,.!?;:]+$/.test(wrapped.at(-1).trim());step++){
      size=requestedSize*(1-step*.01);setFont();wrapped=lines(ctx,text,width,layoutCache);
    }
    wrapped=wrapped.slice(0,maxLines);const lineHeight=size*1.45;
    const h = wrapped.length * lineHeight;
    if (background) { ctx.fillStyle = 'rgba(0,0,0,.58)'; ctx.fillRect(x-width/2-size*.4,y-h/2-size*.25,width+size*.8,h+size*.5); }
    ctx.fillStyle = /^#[a-f0-9]{3,8}$/i.test(color) ? color : '#fff';
    ctx.shadowColor = 'rgba(0,0,0,.7)'; ctx.shadowBlur = size*.16; ctx.shadowOffsetY = size*.06;
    wrapped.forEach((line, i) => ctx.fillText(line, x, y - h/2 + lineHeight*(i+.5)));
    ctx.restore();
  }
  function normalizedClips(project) {
    if (project.clips?.length) return project.clips.filter(c => c.enabled !== false).map(c => ({...c,start:Math.max(0,+c.start||0),duration:Math.max(0,+c.duration||0)}));
    const result = []; let start = 0;
    for (const scene of project.scenes || []) {
      const base = {start,duration:+scene.duration||3,scene_id:scene.id,enabled:true};
      result.push({...base,id:`${scene.id}_image`,track:'video',asset_id:scene.asset_id});
      if (scene.caption || scene.text) result.push({...base,id:`${scene.id}_text`,track:'text',text:scene.caption||scene.text});
      if (scene.audio_asset_id) result.push({...base,id:`${scene.id}_audio`,track:'audio',asset_id:scene.audio_asset_id,volume:1});
      start += base.duration;
    }
    return result;
  }
  // Generated video can carry its own dialogue. Video sound is opt-in, so
  // legacy silent pictures plus separate TTS never acquire a second voice.
  function soundClipsFor(clips,assetMap){
    return clips.filter(clip=>{
      if(clip.track==='audio')return (clip.volume??1)>0;
      const media=assetMap.get(clip.asset_id);
      return clip.track==='video'&&Number(clip.volume)>0&&media?.kind==='video'&&(media.pipeline_audio==='native_happywan'||clip.native_audio===true);
    });
  }
  function prepareEffects(project,options){
    const branded=project.settings?.brand_bookends===true&&project.settings?.brand_bookends_version===1;
    const runtime=window.StudioEffects;
    if(branded&&typeof runtime?.prepare!=='function')throw new Error('固定片头片尾的特效组件未加载，已停止导出。请刷新工作台后重试。');
    const effects=typeof runtime?.prepare==='function'?runtime.prepare(project,options):null;
    if(branded&&!effects)throw new Error('固定片头片尾的特效计划未准备好，已停止导出。请刷新作品后重试。');
    return effects;
  }
  let bunnyPromise;
  function loadFrameLibrary(){return window.Mediabunny?Promise.resolve(window.Mediabunny):(bunnyPromise ||= import('/vendor/mediabunny.min.mjs'));}
  async function frameCodecs(library,width,height,fps,bitrate){
    const [avc,vp9,aac,opus]=await Promise.all([
      library.canEncodeVideo('avc',{width,height,frameRate:fps,bitrate,latencyMode:'quality'}),
      library.canEncodeVideo('vp9',{width,height,frameRate:fps,bitrate,latencyMode:'quality'}),
      library.canEncodeAudio('aac',{sampleRate:48000,numberOfChannels:2,bitrate:128000}),
      library.canEncodeAudio('opus',{sampleRate:48000,numberOfChannels:2,bitrate:128000}),
    ]);
    if(avc&&aac)return {video:'avc',audio:'aac'};
    if(vp9&&opus)return {video:'vp9',audio:'opus'};
    if(avc&&opus)return {video:'avc',audio:'opus'};
    if(vp9&&aac)return {video:'vp9',audio:'aac'};
    throw new Error('当前浏览器没有可用的逐帧 MP4 编码组合，请换用支持 WebCodecs 的新版浏览器，或直接下载原片。');
  }
  async function recordFrames(snapshot,options={}){
    if(!frameSupport())throw new Error('当前浏览器不支持逐帧合成，请使用新版 Chrome 或 Edge，或直接下载原片。');
    const {project,assets=[],actors=[]}=snapshot,{signal,onProgress=()=>{}}=options;
    const width=Math.round(clamp(options.width||project.width,240,1920)),height=Math.round(clamp(options.height||project.height,240,1920)),fps=Math.round(clamp(options.fps||project.fps,12,30));
    const clips=normalizedClips(project),timelineDuration=Math.max(0,...clips.map(c=>c.start+c.duration));
    if(!timelineDuration)throw new Error('时间轴没有可导出的内容。');
    if(timelineDuration>180)throw new Error('逐帧导出目前支持最长 180 秒。');
    const frameCount=Math.ceil(timelineDuration*fps-1e-7),duration=frameCount/fps,sampleRate=48000,sampleFrames=Math.round(duration*sampleRate);
    const bitrate=Math.min(5000000,Math.max(500000,Math.floor(35*1024*1024*8/duration)-128000));
    const effects=prepareEffects(project,{duration});
    const stats={target_fps:fps,canvas_draws:0,encoded_video_frames:0,encoded_audio_packets:0,audio_sample_rate:sampleRate,audio_sample_frames:sampleFrames,total_draw_ms:0,max_draw_ms:0,max_encode_wait_ms:0,source_frame_error_max_ms:0,source_frame_error_mean_ms:0,recording_elapsed_ms:0,progress_updates:0,output_duration_seconds:duration,timeline_duration_seconds:timelineDuration};
    let output,finished=false,sourceErrorTotal=0,sourceSamples=0,lastProgress=-Infinity;
    const started=performance.now(),inputs=[],iterators=[],images=new Map(),resources=new Map(),assetMap=new Map(assets.map(a=>[a.id,a])),sceneMap=new Map((project.scenes||[]).map(s=>[s.id,s])),actorMap=new Map(actors.map(a=>[a.id,a]));
    const active=(track,time)=>clips.filter(c=>c.track===track&&c.start<=time&&c.start+c.duration>time).sort((a,b)=>a.start-b.start).at(-1);
    const emit=(stage,progress,message,force=false)=>{if(!force&&performance.now()-lastProgress<250)return;lastProgress=performance.now();stats.progress_updates++;onProgress({stage,progress,message,time:0,duration});};
    const aborted=()=>{for(const input of inputs){try{input.dispose();}catch{}}if(output)void output.cancel().catch(()=>{});};
    signal?.addEventListener('abort',aborted,{once:true});
    try{
      check(signal);emit('loading',0,'正在检测逐帧 MP4 编码能力…',true);
      const library=await loadFrameLibrary(),codecs=await frameCodecs(library,width,height,fps,bitrate);check(signal);
      const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const ctx=canvas.getContext('2d',{alpha:false});if(!ctx)throw new Error('无法创建逐帧合成画布。');
      await document.fonts?.ready;
      const frames=Array.from({length:frameCount},(_,index)=>({index,time:index/fps,clip:active('video',index/fps)}));
      const byClip=new Map();for(const frame of frames)if(frame.clip){if(!byClip.has(frame.clip.id))byClip.set(frame.clip.id,[]);byClip.get(frame.clip.id).push(frame);}
      for(const [id,plan] of byClip){
        check(signal);const clip=plan[0].clip,scene=sceneMap.get(clip.scene_id),media=assetMap.get(clip.asset_id||scene?.asset_id),actor=actorMap.get(scene?.actor_id),url=media?.url||actor?.portrait_url||actor?.preview_url;
        if(!url)throw new Error(`片段“${clip.title||id}”没有画面素材。`);
        if(media?.kind==='video'){
          const response=await fetch(mediaUrl(url),{signal,credentials:'same-origin'});if(!response.ok)throw new Error(`视频素材读取失败（${response.status}）。`);
          const input=new library.Input({source:new library.BlobSource(await response.blob()),formats:library.ALL_FORMATS});inputs.push(input);
          const track=await input.getPrimaryVideoTrack();if(!track||!await track.canDecode())throw new Error(`浏览器不能逐帧解码“${media.name||id}”，请换用新版浏览器，或下载原片。`);
          const first=await track.getFirstTimestamp(),end=await track.computeDuration(),offset=Math.max(0,Number(clip.in??clip.trim_start)||0);
          if(!Number.isFinite(first)||!Number.isFinite(end)||end<=first||offset>=end)throw new Error(`“${media.name||id}”的源视频范围或裁剪起点无效。`);
          const times=plan.map(frame=>Math.min(Math.max(first,offset+frame.time-clip.start),end-.000001));
          const sink=new library.VideoSampleSink(track),iterator=sink.samplesAtTimestamps(times);iterators.push(iterator);
          resources.set(id,{kind:'video',iterator,times,index:0,lastIndex:plan.at(-1).index});
        }else{
          if(!images.has(url)){const image=new Image();const ready=waitMedia(image,'load',signal);image.src=mediaUrl(url);await ready;images.set(url,image);}
          resources.set(id,{kind:'image',image:images.get(url)});
        }
        emit('loading',Math.round(resources.size/Math.max(1,byClip.size)*12),`已读取 ${resources.size} / ${byClip.size} 个画面源`);
      }
      const OfflineClass=window.OfflineAudioContext||window.webkitOfflineAudioContext;
      const offline=new OfflineClass(2,sampleFrames,sampleRate),audioBuffers=new Map();
      for(const clip of soundClipsFor(clips,assetMap)){
        check(signal);const media=assetMap.get(clip.asset_id);if(!media?.url)throw new Error(`音频“${clip.title||clip.id}”的源文件已丢失。`);
        if(!audioBuffers.has(media.url)){
          const response=await fetch(mediaUrl(media.url),{signal,credentials:'same-origin'});if(!response.ok)throw new Error(`配音读取失败（${response.status}）。`);
          try{audioBuffers.set(media.url,await offline.decodeAudioData(await response.arrayBuffer()));}catch{throw new Error(`无法解码配音“${media.name||clip.id}”。`);}
        }
        const buffer=audioBuffers.get(media.url),offset=Math.max(0,Number(clip.in??clip.trim_start)||0),length=Math.min(clip.duration,buffer.duration-offset,duration-clip.start);if(length<=0)continue;
        const source=offline.createBufferSource(),gain=offline.createGain();source.buffer=buffer;gain.gain.value=clamp(clip.volume??1,0,3);source.connect(gain);gain.connect(offline.destination);
        source.start(Math.round(clip.start*sampleRate)/sampleRate,offset,length);
      }
      stats.effects_video_events=effects?.visualCount||0;
      stats.effects_sound_events=effects?.scheduleAudio(offline)||0;
      emit('mixing',14,stats.effects_sound_events?'正在保留视频原声并合成轻量提示音…':'正在按固定 48 kHz 采样时间混合对白与视频原声…',true);
      const mixed=await offline.startRendering();check(signal);
      if(mixed.length!==sampleFrames||mixed.sampleRate!==sampleRate)throw new Error('离线音频采样长度与时间轴不一致，导出已停止。');
      const target=new library.BufferTarget();output=new library.Output({format:new library.Mp4OutputFormat({fastStart:'in-memory'}),target});
      const encodedTimes=new Set();
      const videoSource=new library.CanvasSource(canvas,{codec:codecs.video,bitrate,latencyMode:'quality',keyFrameInterval:2,onEncodedPacket:packet=>{stats.encoded_video_frames++;encodedTimes.add(Math.round(packet.timestamp*1e6));}});
      const audioSource=new library.AudioBufferSource({codec:codecs.audio,bitrate:128000,onEncodedPacket:()=>{stats.encoded_audio_packets++;}});
      output.addVideoTrack(videoSource,{frameRate:fps});output.addAudioTrack(audioSource);await output.start();check(signal);
      const layoutCache=new Map(),shade=ctx.createLinearGradient(0,0,0,height);shade.addColorStop(0,'rgba(0,0,0,.08)');shade.addColorStop(.58,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(0,0,0,.56)');
      const draw=async frame=>{
        const {clip,time}=frame,resource=clip&&resources.get(clip.id);let sample;
        try{
          if(resource?.kind==='video'){
            const entry=await resource.iterator.next();sample=entry.value;if(entry.done||!sample)throw new Error(`逐帧解码没有返回镜头“${clip.title||clip.id}”的第 ${resource.index+1} 帧。`);
            const delta=Math.abs(resource.times[resource.index++]-sample.timestamp)*1000;sourceErrorTotal+=delta;sourceSamples++;stats.source_frame_error_max_ms=Math.max(stats.source_frame_error_max_ms,delta);
          }
          check(signal);const drawStarted=performance.now();ctx.fillStyle=clip?'#dfd4c4':'#0b0d10';ctx.fillRect(0,0,width,height);
          const image=resource?.image,sw=sample?.displayWidth||image?.naturalWidth,sh=sample?.displayHeight||image?.naturalHeight;
          if(clip&&sw&&sh){const scale=Math.min(width/sw,height/sh)*clamp(clip.scale??1,.3,3)*(effects?.camera(time).scale||1),x=(width-sw*scale)/2+(+clip.x||0)/project.width*width,y=(height-sh*scale)/2+(+clip.y||0)/project.height*height;if(sample)sample.draw(ctx,x,y,sw*scale,sh*scale);else ctx.drawImage(image,x,y,sw*scale,sh*scale);}
          if(project.settings?.show_title!==false||project.settings?.auto_caption!==false){ctx.fillStyle=shade;ctx.fillRect(0,0,width,height);}
          if(clip&&project.settings?.show_title!==false)textBlock(ctx,project.script?.title||project.name,{x:width*.5,y:height*.72,width:width*.84,size:width*.065,maxLines:3,layoutCache});
          const caption=active('text',time);if(project.settings?.auto_caption!==false&&caption?.text)textBlock(ctx,caption.text,{x:width*.5+(+caption.x||0)/project.width*width,y:height*.865+(+caption.y||0)/project.height*height,width:width*.84,size:(caption.font_size||project.settings?.subtitle_size||42)/project.width*width,color:caption.color||project.settings?.subtitle_color||'#FFFFFF',background:true,maxLines:5,layoutCache});
          const fx=active('fx',time);if(project.settings?.brand_mark||fx){ctx.fillStyle='rgba(20,32,34,.8)';ctx.fillRect(width*.06,height*.05,width*.38,width*.07);textBlock(ctx,fx?.text||fx?.title||'小都说财税',{x:width*.25,y:height*.05+width*.035,width:width*.34,size:width*.034,maxLines:1,layoutCache});}
          effects?.draw(ctx,time,width,height);
          if(project.settings?.brand_ai_label===true){ctx.fillStyle='rgba(11,17,26,.80)';ctx.fillRect(width*.63,height*.035,width*.31,width*.055);textBlock(ctx,'AI 动漫演绎',{x:width*.785,y:height*.035+width*.028,width:width*.29,size:width*.025,maxLines:1,layoutCache});}
          const drawing=performance.now()-drawStarted;stats.canvas_draws++;stats.total_draw_ms+=drawing;stats.max_draw_ms=Math.max(stats.max_draw_ms,drawing);
          const encoding=performance.now();await videoSource.add(time,1/fps);stats.max_encode_wait_ms=Math.max(stats.max_encode_wait_ms,performance.now()-encoding);
          emit('encoding',16+Math.floor((frame.index+1)/frameCount*72),`逐帧编码 ${frame.index+1} / ${frameCount} 帧 · ${codecs.video==='avc'?'H.264':'VP9'}`);
          sample?.close();sample=null;
          if(resource?.kind==='video'&&frame.index===resource.lastIndex)await resource.iterator.return();
        }finally{sample?.close();}
      };
      await Promise.all([(async()=>{await audioSource.add(mixed);audioSource.close();})(),(async()=>{for(const frame of frames){check(signal);await draw(frame);if(frame.index%12===0)await new Promise(resolve=>setTimeout(resolve,0));}videoSource.close();})()]);
      check(signal);emit('finalizing',90,'正在封装固定时间戳的 MP4 文件…',true);await output.finalize();check(signal);
      if(stats.encoded_video_frames!==frameCount||encodedTimes.size!==frameCount)throw new Error(`编码帧数不完整：应为 ${frameCount} 帧，实际 ${stats.encoded_video_frames} 帧。文件未登记为成片。`);
      for(let index=0;index<frameCount;index++){const expected=Math.round(index/fps*1e6);if(!encodedTimes.has(expected)&&!encodedTimes.has(expected-1)&&!encodedTimes.has(expected+1))throw new Error('编码时间戳与目标帧网格不一致，文件未登记为成片。');}
      const mime=await output.getMimeType(),blob=new Blob([target.buffer],{type:mime});if(blob.size<1024||blob.size>40*1024*1024)throw new Error('生成文件为空或超过 40 MB，请调整分辨率或时长。');
      stats.recording_elapsed_ms=performance.now()-started;stats.source_frame_error_mean_ms=sourceSamples?sourceErrorTotal/sourceSamples:0;for(const key of Object.keys(stats))if(key.endsWith('_ms'))stats[key]=Math.round(stats[key]*1000)/1000;
      finished=true;emit('recorded',92,`逐帧合成完成：${frameCount} 帧，正在保存…`,true);
      return {...describeEncoding(mime),blob,width,height,fps,target_fps:fps,duration,timeline_duration:timelineDuration,container:'mp4',renderer:'browser-frame-mp4',export_engine:'frame',codec_source:'webcodecs-encoded-packets',render_stats:stats,size:blob.size};
    }catch(error){if(signal?.aborted)throw signal.reason||abortError();throw error;}
    finally{signal?.removeEventListener('abort',aborted);for(const iterator of iterators){try{await iterator.return();}catch{}}for(const input of inputs){try{input.dispose();}catch{}}if(output&&!finished){try{await output.cancel();}catch{}}}
  }
  async function record(snapshot,options={}){
    const capability=support({engine:options.engine||'frame'});if(!capability.ok)throw new Error(capability.reason);
    if(capability.engine==='frame')return recordFrames(snapshot,options);
    return recordRealtime(snapshot,options);
  }
  async function recordRealtime(snapshot, options = {}) {
    const capability = support({engine:'realtime'}); if (!capability.ok) throw new Error(capability.reason);
    const {project,assets=[],actors=[]} = snapshot, {signal,onProgress=()=>{}} = options;
    const width = Math.round(clamp(options.width||project.width,240,1920));
    const height = Math.round(clamp(options.height||project.height,240,1920));
    const fps = Math.round(clamp(options.fps||project.fps,12,30));
    // Compatibility recording is explicitly selected; avoid the costly 80 ms seek loop.
    const syncThreshold=.28,lastSeekAt=new Map();
    const renderStats={target_fps:fps,canvas_draws:0,total_draw_ms:0,max_draw_ms:0,seek_count:0,recording_elapsed_ms:0,progress_updates:1,video_warmup_ms:0,first_video_start_wait_ms:0,max_video_start_wait_ms:0,initial_video_lead_ms:0,total_seek_wait_ms:0,max_seek_wait_ms:0,max_video_clock_drift_ms:0,presented_frame_samples:0,presented_lag_mean_ms:0,presented_lag_max_ms:0,presented_lead_max_ms:0,sync_threshold_ms:syncThreshold*1000};
    const clips = normalizedClips(project);
    const duration = Math.max(0,...clips.map(c=>c.start+c.duration));
    if (!duration) throw new Error('时间轴没有可导出的内容。');
    if (duration > 180) throw new Error('浏览器导出目前支持最长 180 秒，请缩短时间轴后再试。');
    const effects=prepareEffects(project,{duration});
    renderStats.effects_video_events=effects?.visualCount||0;
    renderStats.effects_sound_events=0;
    check(signal);
    const AC = window.AudioContext || window.webkitAudioContext;
    const audioContext = options.audioContext || new AC();
    await audioContext.resume();
    if (audioContext.state !== 'running') throw new Error('浏览器尚未允许音频处理，请重新点击“开始导出”。');
    const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d', {alpha:false});
    if (!ctx) throw new Error('浏览器无法创建绘图画布。');
    const images = new Map(), videos = new Map(), audioBuffers = new Map(), sources = [];
    const pendingPlays=new Map(),pendingSeeks=new Map(),presentedFrames=new Map(),frameCallbacks=new Map();
    let probingFrames=true,presentedLagTotal=0,base=null;
    const assetMap = new Map(assets.map(a=>[a.id,a])), sceneMap = new Map((project.scenes||[]).map(s=>[s.id,s])), actorMap = new Map(actors.map(a=>[a.id,a]));
    const active = (track,time) => clips.filter(c=>c.track===track&&c.start<=time&&c.start+c.duration>time).sort((a,b)=>a.start-b.start);
    const resourceFor = c => { const scene = sceneMap.get(c.scene_id); const media = assetMap.get(c.asset_id||scene?.asset_id); const actor = actorMap.get(scene?.actor_id); return {media,url:media?.url||actor?.portrait_url||actor?.preview_url}; };
    let stream, recorder, animation, visibilityError, settled = false;
    const internalController = new AbortController();
    const onVisibility = () => { if (document.hidden && recorder?.state==='recording') { visibilityError = new Error('导出已停止：页面进入后台。请保持此页面在前台后重新导出。'); internalController.abort(visibilityError); } };
    const onAbort = () => internalController.abort(signal.reason || abortError());
    signal?.addEventListener('abort', onAbort, {once:true});
    document.addEventListener('visibilitychange', onVisibility);
    const observeFrames=(id,video)=>{
      if(typeof video.requestVideoFrameCallback!=='function')return;
      const observe=(_now,metadata)=>{if(!probingFrames)return;if(Number.isFinite(metadata.mediaTime))presentedFrames.set(id,metadata.mediaTime);frameCallbacks.set(id,video.requestVideoFrameCallback(observe));};
      frameCallbacks.set(id,video.requestVideoFrameCallback(observe));
    };
    const playReady=(id,video,first=false)=>{
      if(pendingPlays.has(id))return pendingPlays.get(id);
      const started=performance.now();
      const pending=Promise.resolve().then(()=>video.play()).then(()=>{
        const elapsed=performance.now()-started;renderStats.max_video_start_wait_ms=Math.max(renderStats.max_video_start_wait_ms,elapsed);if(first)renderStats.first_video_start_wait_ms=elapsed;
      }).finally(()=>pendingPlays.delete(id));
      pendingPlays.set(id,pending);return pending;
    };
    const seekReady=(id,video,position)=>{
      if(pendingSeeks.has(id))return pendingSeeks.get(id);
      const started=performance.now();lastSeekAt.set(id,started);renderStats.seek_count++;
      const pending=(async()=>{const ready=waitMedia(video,'seeked',internalController.signal,15000);video.currentTime=position;await ready;const elapsed=performance.now()-started;renderStats.total_seek_wait_ms+=elapsed;renderStats.max_seek_wait_ms=Math.max(renderStats.max_seek_wait_ms,elapsed);})().finally(()=>pendingSeeks.delete(id));
      pendingSeeks.set(id,pending);return pending;
    };
    try {
      onProgress({stage:'loading',progress:0,message:'正在读取时间轴中的真实素材…'});
      await document.fonts?.ready;
      const visual = clips.filter(c=>c.track==='video');
      for (let i=0; i<visual.length; i++) {
        check(signal); const c = visual[i], {media,url} = resourceFor(c);
        if (!url) throw new Error(`片段“${c.title||c.id}”没有画面素材，请绑定演员或导入图片。`);
        if (media?.kind==='video') {
          const video = document.createElement('video'); video.muted = true; video.playsInline = true; video.preload = 'auto';
          videos.set(c.id,video);
          const loaded = waitMedia(video,'loadeddata',signal); video.src = mediaUrl(url); video.load(); await loaded;
          const offset = Math.max(0,Number(c.in??c.trim_start)||0);
          if (Number.isFinite(video.duration) && offset >= video.duration) throw new Error(`“${c.title||media.name}”的裁剪起点超出源视频时长。`);
          if (offset > .01) { const ready = waitMedia(video,'seeked',signal); video.currentTime = offset; await ready; }
          // Warm the playback/decoder path before the shared recording clock starts.
          const warmed=performance.now();await video.play();video.pause();
          if(Math.abs(video.currentTime-offset)>.001){const ready=waitMedia(video,'seeked',signal);video.currentTime=offset;await ready;}
          renderStats.video_warmup_ms+=performance.now()-warmed;observeFrames(c.id,video);
        } else if (!images.has(url)) {
          const image = new Image(); images.set(url,image); const loaded=waitMedia(image,'load',signal); image.src=mediaUrl(url); await loaded;
        }
        onProgress({stage:'loading',progress:Math.round((i+1)/Math.max(1,visual.length)*8),message:`已读取 ${i+1} / ${visual.length} 个画面片段`});
      }
      const soundClips = soundClipsFor(clips,assetMap);
      for (const clip of soundClips) {
        check(signal); const media = assetMap.get(clip.asset_id);
        if (!media?.url) throw new Error(`音频片段“${clip.title||clip.id}”的源文件已丢失。`);
        if (audioBuffers.has(media.url)) continue;
        const response = await fetch(mediaUrl(media.url),{signal,credentials:'same-origin'});
        if (!response.ok) throw new Error(`无法读取音频“${media.name}”（${response.status}）。`);
        try { audioBuffers.set(media.url,await audioContext.decodeAudioData(await response.arrayBuffer())); }
        catch { throw new Error(`浏览器无法解码音频“${media.name}”，请导入 MP3、WAV 或 AAC 文件。`); }
      }
      check(signal); check(internalController.signal);
      if (document.hidden) throw new Error('请让当前页面保持前台后再导出。');
      const layoutCache=new Map();
      const shade=ctx.createLinearGradient(0,0,0,height);shade.addColorStop(0,'rgba(0,0,0,.08)');shade.addColorStop(.58,'rgba(0,0,0,0)');shade.addColorStop(1,'rgba(0,0,0,.56)');
      const paint = time => {
        const c = active('video',time).at(-1);
        ctx.fillStyle = c ? '#dfd4c4' : '#0b0d10'; ctx.fillRect(0,0,width,height);
        if (c) {
          const {media,url} = resourceFor(c), source = media?.kind==='video' ? videos.get(c.id) : images.get(url);
          if (source) {
            const sw = source.videoWidth || source.naturalWidth, sh = source.videoHeight || source.naturalHeight;
            if (sw && sh) {
              const scale = Math.min(width/sw,height/sh)*clamp(c.scale??1,.3,3)*(effects?.camera(time).scale||1);
              ctx.drawImage(source,(width-sw*scale)/2+(+c.x||0)/project.width*width,(height-sh*scale)/2+(+c.y||0)/project.height*height,sw*scale,sh*scale);
            }
          }
        }
        if(project.settings?.show_title!==false||project.settings?.auto_caption!==false){ctx.fillStyle=shade; ctx.fillRect(0,0,width,height);}
        if (c&&project.settings?.show_title!==false) textBlock(ctx,project.script?.title||project.name,{x:width*.5,y:height*.72,width:width*.84,size:width*.065,maxLines:3,layoutCache});
        if (project.settings?.auto_caption!==false) {
          const caption = active('text',time).at(-1);
          if (caption?.text) textBlock(ctx,caption.text,{x:width*.5+(+caption.x||0)/project.width*width,y:height*.865+(+caption.y||0)/project.height*height,width:width*.84,size:(caption.font_size||project.settings?.subtitle_size||42)/project.width*width,color:caption.color||project.settings?.subtitle_color||'#FFFFFF',background:true,maxLines:5,layoutCache});
        }
        const fx = active('fx',time).at(-1);
        if (project.settings?.brand_mark || fx) {
          ctx.fillStyle='rgba(20,32,34,.8)'; ctx.fillRect(width*.06,height*.05,width*.38,width*.07);
          textBlock(ctx,fx?.text||fx?.title||'小都说财税',{x:width*.25,y:height*.05+width*.035,width:width*.34,size:width*.034,maxLines:1,layoutCache});
        }
        effects?.draw(ctx,time,width,height);
        if(project.settings?.brand_ai_label===true){ctx.fillStyle='rgba(11,17,26,.80)';ctx.fillRect(width*.63,height*.035,width*.31,width*.055);textBlock(ctx,'AI 动漫演绎',{x:width*.785,y:height*.035+width*.028,width:width*.29,size:width*.025,maxLines:1,layoutCache});}
      };
      paint(0);
      stream = canvas.captureStream(fps);
      const destination = audioContext.createMediaStreamDestination();
      // A zero-gain oscillator keeps a valid silent audio track when a project has no dialogue.
      const silence = audioContext.createOscillator(), silenceGain=audioContext.createGain(); silenceGain.gain.value=0;
      silence.connect(silenceGain); silenceGain.connect(destination); silence.start(); sources.push(silence);
      destination.stream.getAudioTracks().forEach(track=>stream.addTrack(track));
      const budgetBits = Math.floor(36*1024*1024*8/duration) - 96000;
      const videoBitsPerSecond = Math.min(3600000,Math.max(500000,budgetBits));
      recorder = new MediaRecorder(stream,{mimeType:capability.mime,videoBitsPerSecond,audioBitsPerSecond:96000});
      const chunks=[];
      const recorded = new Promise((resolve,reject) => {
        recorder.ondataavailable=e=>{if(e.data?.size)chunks.push(e.data);};
        recorder.onerror=e=>{settled=true;reject(e.error||new Error('浏览器录制失败。'));};
        recorder.onstop=()=>{settled=true; if(signal?.aborted||internalController.signal.aborted)reject(visibilityError||signal?.reason||abortError());else{const encoding=recordingEncoding(recorder.mimeType,chunks.find(c=>c.type)?.type,capability.mime);resolve({blob:new Blob(chunks,{type:encoding.mime}),encoding});}};
        internalController.signal.addEventListener('abort',()=>{if(recorder.state!=='inactive')recorder.stop();else if(!settled)reject(internalController.signal.reason||abortError());},{once:true});
      });
      // Wait for the first moving shot, then establish one shared audio/timeline origin.
      const firstClip=active('video',0).at(-1),firstVideo=firstClip&&videos.get(firstClip.id);
      if(firstVideo){await playReady(firstClip.id,firstVideo,true);check(signal);check(internalController.signal);renderStats.initial_video_lead_ms=Math.max(0,firstVideo.currentTime-(Number(firstClip.in??firstClip.trim_start)||0))*1000;}
      const recordingStart=performance.now();recorder.start(1000);base=audioContext.currentTime;
      let nextDrawAt=0,nextProgressAt=.25;
      for (const c of soundClips) {
        const media = assetMap.get(c.asset_id), buffer = audioBuffers.get(media.url);
        const offset = Math.max(0,Number(c.in??c.trim_start)||0), durationToPlay=Math.min(c.duration,buffer.duration-offset);
        if (durationToPlay<=0) continue;
        const source=audioContext.createBufferSource(), gain=audioContext.createGain(); source.buffer=buffer; gain.gain.value=clamp(c.volume??1,0,3); source.connect(gain); gain.connect(destination);
        source.start(base+c.start,offset,durationToPlay); sources.push(source);
      }
      renderStats.effects_sound_events=effects?.scheduleAudio(audioContext,{destination,origin:base,onSource:source=>sources.push(source)})||0;
      onProgress({stage:'recording',progress:10,message:'正在按时间轴录制，请保持此页面在前台…',time:0,duration});
      const tick = () => {
        if (internalController.signal.aborted || signal?.aborted || recorder.state==='inactive') return;
        const time=Math.max(0,audioContext.currentTime-base);
        const activeVideo=active('video',Math.min(time,duration-.001)).at(-1);
        for (const [id,video] of videos) {
          if (id===activeVideo?.id) {
            const c=activeVideo, desired=Math.max(0,time-c.start+(Number(c.in??c.trim_start)||0));
            if (Number.isFinite(video.duration)&&desired<video.duration) {
              const drift=Math.abs(video.currentTime-desired);renderStats.max_video_clock_drift_ms=Math.max(renderStats.max_video_clock_drift_ms,drift*1000);
              if(video.paused&&!pendingPlays.has(id)){
                void playReady(id,video).then(async()=>{
                  if(recorder.state!=='recording'||active('video',Math.max(0,audioContext.currentTime-base)).at(-1)?.id!==id)return;
                  const current=Math.max(0,audioContext.currentTime-base-c.start+(Number(c.in??c.trim_start)||0));
                  if(current<video.duration&&Math.abs(video.currentTime-current)>syncThreshold)await seekReady(id,video,current);
                }).catch(error=>internalController.abort(new Error(`视频片段启动失败：${error.message||'请重试'}`)));
              }else if(drift>syncThreshold&&!video.seeking&&!pendingPlays.has(id)&&!pendingSeeks.has(id)&&performance.now()-(lastSeekAt.get(id)||-Infinity)>1000){
                void seekReady(id,video,desired).catch(error=>internalController.abort(new Error(`视频定位失败：${error.message||'请重试'}`)));
              }
            } else video.pause();
          } else video.pause();
        }
        const ending=time>=duration;
        const activeElement=activeVideo&&videos.get(activeVideo.id),videoReady=!activeElement||(!pendingPlays.has(activeVideo.id)&&!pendingSeeks.has(activeVideo.id)&&!activeElement.seeking);
        if((time+1e-6>=nextDrawAt||ending)&&videoReady){
          const presented=activeVideo&&presentedFrames.get(activeVideo.id);
          if(Number.isFinite(presented)&&activeElement){
            const desired=Math.min(Math.max(0,time-activeVideo.start+(Number(activeVideo.in??activeVideo.trim_start)||0)),Math.max(0,activeElement.duration-1/fps));
            const drift=(desired-presented)*1000;renderStats.presented_frame_samples++;presentedLagTotal+=Math.max(0,drift);renderStats.presented_lag_max_ms=Math.max(renderStats.presented_lag_max_ms,drift);renderStats.presented_lead_max_ms=Math.max(renderStats.presented_lead_max_ms,-drift);
          }
          const started=performance.now();paint(Math.min(time,duration-.001));const elapsed=performance.now()-started;
          renderStats.canvas_draws++;renderStats.total_draw_ms+=elapsed;renderStats.max_draw_ms=Math.max(renderStats.max_draw_ms,elapsed);
          // Skip missed slots instead of catching up with bursts of redundant draws.
          nextDrawAt=(Math.floor(time*fps+1e-6)+1)/fps;
        }
        if(time+1e-6>=nextProgressAt||ending){
          renderStats.progress_updates++;
          onProgress({stage:'recording',progress:10+Math.round(Math.min(1,time/duration)*80),message:`录制中 ${time.toFixed(1)} / ${duration.toFixed(1)} 秒`,time,duration});
          nextProgressAt=(Math.floor(time*4+1e-6)+1)/4;
        }
        if(time>=duration){recorder.stop();return;}
        animation=requestAnimationFrame(tick);
      };
      animation=requestAnimationFrame(tick);
      const {blob,encoding}=await recorded;
      renderStats.recording_elapsed_ms=performance.now()-recordingStart;
      renderStats.presented_lag_mean_ms=renderStats.presented_frame_samples?presentedLagTotal/renderStats.presented_frame_samples:0;
      for(const key of Object.keys(renderStats))if(key.endsWith('_ms'))renderStats[key]=Math.round(renderStats[key]*1000)/1000;
      if(blob.size<1024)throw new Error('导出文件为空，请重试。');
      if(blob.size>40*1024*1024)throw new Error('导出文件超过 40 MB，请降低分辨率或缩短时长后重试。');
      onProgress({stage:'recorded',progress:92,message:`录制完成 · ${encoding.label}，准备保存…`});
      return {...encoding,blob,width,height,fps,target_fps:fps,duration,export_engine:'realtime',render_stats:renderStats,renderer:'browser-'+encoding.container,size:blob.size};
    } finally {
      probingFrames=false;
      for(const [id,handle] of frameCallbacks)videos.get(id)?.cancelVideoFrameCallback?.(handle);
      cancelAnimationFrame(animation); document.removeEventListener('visibilitychange',onVisibility); signal?.removeEventListener('abort',onAbort);
      if(recorder?.state==='recording')recorder.stop();
      sources.forEach(source=>{try{source.stop();source.disconnect();}catch{}});
      videos.forEach(video=>{video.pause();video.removeAttribute('src');video.load();});
      stream?.getTracks().forEach(track=>track.stop());
      await audioContext.close().catch(()=>{});
    }
  }
  return {support,frameSupport,describeEncoding,recordingEncoding,inspectMedia,record};
})();
