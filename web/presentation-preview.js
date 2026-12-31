'use strict';

// The preview reads the saved cut and shares its presentation renderer with MP4 export.
// It does not create media, submit jobs, or write project data.
window.StudioPresentationPreview = (() => {
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0));
  const mediaUrl=value=>typeof value==='string'&&value.startsWith('/media/')?value:'';
  function mount(root,{project,assets=[],referenceUrl=''}={}){
    const canvas=root.querySelector('[data-presentation-canvas]');
    const video=root.querySelector('[data-presentation-source]');
    const seek=root.querySelector('[data-presentation-seek]');
    const play=root.querySelector('[data-presentation-play]');
    const clock=root.querySelector('[data-presentation-clock]');
    const status=root.querySelector('[data-presentation-status]');
    const controller=new AbortController(),signal=controller.signal;
    const assetMap=new Map(assets.map(item=>[item.id,item]));
    const enabledClips=(project.clips||[]).filter(item=>item.enabled!==false&&!(item.track==='text'&&window.StudioEffects?.isLabel?.(item)));
    const clips=enabledClips.filter(item=>item.track==='video').slice().sort((a,b)=>Number(a.start)-Number(b.start));
    const videos=clips.filter(item=>assetMap.get(item.asset_id)?.kind==='video'&&mediaUrl(assetMap.get(item.asset_id)?.url));
    const rawDuration=enabledClips.length?Math.max(.1,...enabledClips.map(item=>Number(item.start)+Number(item.duration))):Math.max(.1,(project.scenes||[]).reduce((sum,item)=>sum+(Number(item.duration)||0),0)||Number(project.settings?.planned_duration)||30);
    const fps=Number(project.fps)||25,duration=Math.ceil(rawDuration*fps-1e-7)/fps;
    const width=Math.round(clamp(project.width||1080,240,1920)),height=Math.round(clamp(project.height||1920,240,1920));
    canvas.width=width;canvas.height=height;
    seek.max=String(duration);seek.step=String(1/(Number(project.fps)||25));seek.value='0';
    play.disabled=true;
    const context=canvas.getContext('2d'),images=new Map();
    let runtime=null,time=0,currentClip=null,currentSource=null,frame=0,playing=false,loading=false,serial=0,lastTick=0,playIntent=0;
    const activeCaption=()=>{
      const caption=enabledClips.filter(item=>item.track==='text'&&Number(item.start)<=time&&Number(item.start)+Number(item.duration)>time).sort((a,b)=>Number(a.start)-Number(b.start)).at(-1);
      if(caption)return caption;
      if(videos.length)return null;
      let cursor=0;
      for(const item of project.scenes||[]){const start=cursor;cursor+=Number(item.duration)||0;if(time>=start&&time<cursor)return {text:item.text||'',start,duration:Number(item.duration)||0,enabled:true};}
      return null;
    };
    function updateControls(){
      seek.value=String(time);clock.textContent=`${time.toFixed(1)} / ${duration.toFixed(1)} 秒`;
      play.textContent=playing?'暂停预览':'播放预览';play.setAttribute('aria-pressed',String(playing));
      root.querySelectorAll('[data-presentation-moment]').forEach(button=>button.setAttribute('aria-pressed',String(Math.abs(time-Number(button.dataset.presentationMoment)*duration)<.25)));
    }
    function paint(){
      if(signal.aborted||!context)return;
      context.save();context.fillStyle='#0b0d10';context.fillRect(0,0,width,height);
      const source=currentSource;
      const sw=source?.videoWidth||source?.naturalWidth,sh=source?.videoHeight||source?.naturalHeight;
      if(sw&&sh){
        const zoom=runtime?.camera(time)?.scale||1,scale=Math.min(width/sw,height/sh)*clamp(currentClip?.scale??1,.3,3)*zoom;
        context.drawImage(source,(width-sw*scale)/2+(Number(currentClip?.x)||0)/(project.width||width)*width,(height-sh*scale)/2+(Number(currentClip?.y)||0)/(project.height||height)*height,sw*scale,sh*scale);
      }
      runtime?.draw(context,time,width,height,{caption:activeCaption(),showTitle:project.settings?.show_title===true});
      context.restore();updateControls();
    }
    let cueAudio;
    const sources=new Set();
    function stopCues(){
      for(const node of sources){try{node.stop();}catch{}}
      sources.clear();
    }
    function ensureCues(){
      if(!runtime?.events?.some(e=>e.scope==='reference'&&e.gain>0))return;
      try{
        const Audio=window.AudioContext||window.webkitAudioContext;
        cueAudio??=new Audio();
        if(cueAudio.state==='suspended')void cueAudio.resume().catch(()=>{});
      }catch{status.textContent='本设备无法试听短音效，画面仍可预览。';}
    }
    function playCues(){
      if(!cueAudio||!currentClip||signal.aborted)return;
      stopCues();
      try{
        runtime.scheduleAudio(cueAudio,{
          referenceOnly:true,origin:cueAudio.currentTime,from:time,
          to:Number(currentClip.start)+Number(currentClip.duration),
          onSource(node){sources.add(node);node.onended=()=>sources.delete(node);}
        });
      }catch{stopCues();status.textContent='没能播放短音效，画面仍可预览。';}
    }
    function pause(){playIntent++;playing=false;stopCues();video.pause();cancelAnimationFrame(frame);frame=0;updateControls();}
    function waitMedia(element,event){
      return new Promise((resolve,reject)=>{
        let timeout;
        const clean=()=>{clearTimeout(timeout);element.removeEventListener(event,done);element.removeEventListener('error',failed);signal.removeEventListener('abort',aborted);};
        const done=()=>{clean();resolve();},failed=()=>{clean();reject(new Error('素材暂时无法读取，请关闭预览后重试。'));},aborted=()=>{clean();reject(new DOMException('预览已关闭','AbortError'));};
        element.addEventListener(event,done,{once:true});element.addEventListener('error',failed,{once:true});signal.addEventListener('abort',aborted,{once:true});
        timeout=setTimeout(()=>{clean();reject(new Error('素材读取超时，请检查连接后重试。'));},20000);
        if(signal.aborted)aborted();
      });
    }
    async function imageFor(url){
      if(!mediaUrl(url))return null;
      if(!images.has(url)){
        const image=new Image();const loaded=waitMedia(image,'load');image.src=url;images.set(url,loaded.then(()=>image));
      }
      return images.get(url);
    }
    function showError(error){if(signal.aborted||error?.name==='AbortError')return;pause();status.textContent=error.message||'预览暂时不可用。';status.dataset.state='error';}
    async function at(next,{resume=playing}={}){
      const request=++serial,intent=playIntent;time=clamp(next,0,duration-.001);loading=true;stopCues();video.pause();cancelAnimationFrame(frame);updateControls();
      try{
        const clip=clips.filter(item=>Number(item.start)<=time&&Number(item.start)+Number(item.duration)>time).at(-1),asset=assetMap.get(clip?.asset_id);
        if(asset?.kind==='video'&&mediaUrl(asset.url)){
          if(currentClip?.asset_id!==clip.asset_id||!video.getAttribute('src')){
            const loaded=waitMedia(video,'loadeddata');video.src=asset.url;video.load();await loaded;
          }
          if(signal.aborted||request!==serial)return;
          currentClip=clip;currentSource=video;
          const target=clamp((Number(clip.in??clip.trim_start)||0)+time-Number(clip.start),0,Math.max(0,Number(video.duration)-.001));
          if(Math.abs(video.currentTime-target)>.015){const ready=waitMedia(video,'seeked');video.currentTime=target;await ready;}
          video.volume=(asset.pipeline_audio==='native_happywan'||clip.native_audio===true)?clamp(clip.volume??0,0,1):0;
        }else{
          currentClip=clip||null;
          currentSource=await imageFor(asset?.kind==='image'?asset.url:!videos.length?referenceUrl:'');
        }
        if(signal.aborted||request!==serial)return;
        loading=false;paint();
        if(resume&&videos.length&&intent===playIntent)await start();else pause();
      }catch(error){if(request===serial){loading=false;showError(error);}}
    }
    function tick(now){
      if(signal.aborted||!playing||loading)return;
      if(currentSource===video&&currentClip){
        const end=Number(currentClip.start)+Number(currentClip.duration);
        time=Number(currentClip.start)+Math.max(0,video.currentTime-(Number(currentClip.in??currentClip.trim_start)||0));
        const active=clips.filter(item=>Number(item.start)<=time&&Number(item.start)+Number(item.duration)>time).at(-1);
        if(active&&active.id!==currentClip.id){void at(time,{resume:true});return;}
        if(video.ended||time>=end-.025){if(end>=duration-.03){time=duration;pause();paint();return;}void at(end+.001,{resume:true});return;}
      }else{
        time+=Math.max(0,now-lastTick)/1000;
        const next=clips.filter(item=>Number(item.start)<=time&&Number(item.start)+Number(item.duration)>time).at(-1);
        if(next?.id!==currentClip?.id){void at(time,{resume:true});return;}
      }
      lastTick=now;if(time>=duration){time=duration;pause();paint();return;}
      paint();frame=requestAnimationFrame(tick);
    }
    async function start(){
      if(!runtime||loading||signal.aborted||!videos.length)return;
      ensureCues();
      if(time>=duration-.04){await at(0,{resume:true});return;}
      const intent=++playIntent;playing=true;
      if(currentSource===video)try{await video.play();}catch{pause();status.textContent='点击“播放预览”开始。';return;}
      if(signal.aborted||intent!==playIntent){video.pause();return;}
      playCues();
      lastTick=performance.now();updateControls();cancelAnimationFrame(frame);frame=requestAnimationFrame(tick);
    }
    play.addEventListener('click',()=>playing?pause():void start(),{signal});
    seek.addEventListener('input',()=>{pause();void at(Number(seek.value),{resume:false});},{signal});
    root.querySelectorAll('[data-presentation-moment]').forEach(button=>button.addEventListener('click',()=>{pause();void at(Number(button.dataset.presentationMoment)*duration,{resume:false});},{signal}));
    video.addEventListener('error',()=>showError(new Error('视频暂时无法播放，请检查素材后重试。')),{signal});
    video.addEventListener('pause',()=>{if(playing&&!loading){playing=false;stopCues();cancelAnimationFrame(frame);updateControls();}},{signal});
    const ready=(async()=>{
      try{
        if(!window.StudioEffects?.createPresentation)throw new Error('视频包装组件未载入，请刷新工作台。');
        if(!(window.StudioEffects.version>=4))throw new Error('剪辑组件已更新，请刷新工作台再预览。');
        runtime=await window.StudioEffects.createPresentation(project,{duration,signal});if(signal.aborted)return;
        const baked=videos.some(item=>assetMap.get(item.asset_id)?.origin==='browser-export');
        status.textContent=baked?'视频轨引用了已合成文件；源片里已有的文字会保留。更换为原始镜头可重新包装。':videos.length?'画面包装预览 · 播放当前片段原声，配乐与提示音以导出为准':'静帧样式预览 · 尚未生成视频';status.dataset.state='ready';
        if(!baked&&videos.length&&runtime.events?.some(e=>e.scope==='reference'&&e.gain>0))status.textContent='可试听原声和本镜短音效。最终衔接请核对导出视频。';
        play.disabled=!videos.length;await at(0,{resume:false});
      }catch(error){showError(error);}
    })();
    updateControls();
    return {ready,pause,seek:at,dispose(){pause();controller.abort();if(cueAudio)void cueAudio.close().catch(()=>{});video.removeAttribute('src');video.load();images.clear();},get time(){return time;}};
  }
  return {mount};
})();
