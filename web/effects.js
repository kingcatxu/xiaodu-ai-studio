'use strict';
/* Shared video presentation for preview and export. Saved plans supply timing;
   the renderer owns current brand pixels, safe areas and restrained motion. */
window.StudioEffects = (() => {
  const VERSION=3,LOGO_URL='/brand/logo.webp',LOGO_CROP=[196,196,358,358];
  const FONT='"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const kinds=new Set(['push_in','punch_zoom','keyword','typewriter','search_box','glitch','light_flash','whoosh','chime','tick','brand_intro','brand_outro']);
  const soundKinds=new Set(['whoosh','chime','tick']);
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0));
  const text=value=>String(value||'').replace(/[\u0000-\u001f]/g,' ').trim();
  const cleanText=value=>Array.from(text(value)).slice(0,24).join('');
  const abortError=()=>new DOMException('视频包装加载已取消','AbortError');
  const eased=value=>{const p=clamp(value,0,1);return p*p*(3-2*p);};
  const opacity=(elapsed,duration,fade=.24)=>Math.min(eased(elapsed/Math.min(fade,duration*.25)),eased((duration-elapsed)/Math.min(fade,duration*.25)));
  const branded=project=>project.settings?.brand_bookends===true&&project.settings?.brand_bookends_version===1;
  let logoPromise;

  function waitFor(promise,signal){
    if(!signal)return promise;
    if(signal.aborted)return Promise.reject(signal.reason instanceof Error?signal.reason:abortError());
    // Cancelling one preview must not cancel another preview or an export.
    return new Promise((resolve,reject)=>{
      const stop=()=>{signal.removeEventListener('abort',stop);reject(signal.reason instanceof Error?signal.reason:abortError());};
      signal.addEventListener('abort',stop,{once:true});
      promise.then(value=>{signal.removeEventListener('abort',stop);resolve(value);},error=>{signal.removeEventListener('abort',stop);reject(error);});
    });
  }
  function loadLogo(signal){
    if(signal?.aborted)return Promise.reject(signal.reason instanceof Error?signal.reason:abortError());
    if(!logoPromise){
      logoPromise=new Promise((resolve,reject)=>{
        const ImageClass=window.Image||globalThis.Image;
        if(!ImageClass){reject(new Error('浏览器无法读取品牌 Logo，已停止导出。请刷新后重试。'));return;}
        const image=new ImageClass();let timer,settled=false;
        const finish=(error)=>{
          if(settled)return;settled=true;clearTimeout(timer);image.onload=null;image.onerror=null;
          if(error)reject(error);else resolve(image);
        };
        image.decoding='async';
        image.onload=()=>{
          if(image.naturalWidth!==750||image.naturalHeight!==750){finish(new Error('品牌 Logo 文件尺寸不符，已停止导出。请恢复原始标志文件。'));return;}
          finish();
        };
        image.onerror=()=>finish(new Error('品牌 Logo 加载失败，已停止导出。请检查连接后重试。'));
        timer=setTimeout(()=>finish(new Error('品牌 Logo 加载超时，已停止导出。请检查连接后重试。')),12000);
        image.src=LOGO_URL;
      }).catch(error=>{logoPromise=null;throw error;});
    }
    return waitFor(logoPromise,signal);
  }
  function rounded(ctx,x,y,w,h,r){
    if(ctx.beginPath&&ctx.roundRect&&ctx.fill){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
    else ctx.fillRect(x,y,w,h);
  }
  function wrap(ctx,value,width,cache){
    const source=String(value||''),key=JSON.stringify([ctx.font,width,source]);
    if(cache?.has(key))return cache.get(key);
    const result=[];
    for(const paragraph of source.split(/\r?\n/)){
      let line='';
      for(const char of paragraph){
        if(line&&ctx.measureText(line+char).width>width&&!/^[，。！？、；：,.!?;:）】》」』]$/.test(char)){result.push(line);line=char;}
        else line+=char;
      }
      if(line)result.push(line);
    }
    if(cache)cache.set(key,result);
    return result;
  }
  function ink(ctx,value,x,y,maxWidth,{size,weight=500,color='#F8FAFC',shadow=true,align='left'}={}){
    ctx.font=`${weight} ${size}px ${FONT}`;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=color;
    if(shadow){
      ctx.shadowColor='rgba(8,19,32,.48)';ctx.shadowBlur=size*.18;ctx.shadowOffsetY=size*.045;
      ctx.lineJoin='round';ctx.lineWidth=Math.max(.7,size*.055);ctx.strokeStyle='rgba(8,19,32,.42)';
      ctx.strokeText?.(value,x,y,maxWidth);
    }
    ctx.fillText(value,x,y,maxWidth);
    ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
  }
  function prepare(project,{duration=180}={}){
    const plan=project.settings?.effects_plan,isBranded=branded(project);
    if(!plan||![1,2].includes(plan.version)){
      if(isBranded)throw new Error('片头片尾的包装计划尚未准备好，请更新制作计划后重试。');
      return null;
    }
    const storyOff=plan.style==='off'||project.settings?.effects_style==='off';
    if(storyOff&&!isBranded)return null;
    const total=clamp(duration,.04,180),events=[],brandKeys=new Set();
    const ratio=isBranded&&Number(plan.duration)>0?total/Number(plan.duration):1;
    for(const scene of (Array.isArray(plan.scenes)?plan.scenes:[]).slice(0,60)){
      const rawEvents=Array.isArray(scene.effects)?scene.effects:[];
      const candidates=[...rawEvents.filter(raw=>/^brand_/.test(raw.kind)).slice(0,2),...rawEvents.filter(raw=>raw.scope!=='brand').slice(0,8)];
      for(const raw of candidates){
        if(raw.delivery!=='export'||!kinds.has(raw.kind)||!Number.isFinite(Number(raw.start))||!Number.isFinite(Number(raw.duration)))continue;
        const isBrand=/^brand_/.test(raw.kind)&&raw.scope==='brand';
        // Old snapshots never restore automatic cards, beeps, flashes or zooms.
        // New, motivated story effects carry explicit provenance from planning.
        if(isBrand&&!isBranded||!isBrand&&(raw.scope==='brand'||storyOff||raw.explicit!==true)||/^brand_/.test(raw.kind)&&!isBrand)continue;
        if(isBrand){if(brandKeys.has(raw.kind))continue;brandKeys.add(raw.kind);}
        let start=clamp(Number(raw.start)*ratio,0,total),length=Math.min(Math.max(.04,Number(raw.duration)*ratio),total-start);
        if(raw.kind==='brand_intro')start=0;
        if(raw.kind==='brand_outro')start=Math.max(0,total-length);
        if(start>=total||length<=0)continue;
        events.push({...raw,scene_id:scene.scene_id||scene.id,start,duration:length,text:cleanText(raw.text),amount:clamp(raw.amount??.015,0,.025),gain:clamp(raw.gain??.012,0,.025)});
      }
    }
    if(isBranded&&!['brand_intro','brand_outro'].every(kind=>events.some(event=>event.kind===kind)))throw new Error('片头片尾包装不完整，请更新制作计划后重试。');
    const active=(kind,time)=>events.filter(event=>(!kind||event.kind===kind)&&time>=event.start&&time<event.start+event.duration);
    function camera(time){
      const event=active(null,time).find(event=>['push_in','punch_zoom'].includes(event.kind));
      if(!event)return {scale:1};
      const scene=project.scenes?.find(item=>item.id===event.scene_id),visible=scene?.visible_actor_ids||scene?.direction?.visible_actor_ids||[];
      if(visible.length>1)return {scale:1};
      const p=clamp((time-event.start)/event.duration,0,1);
      return {scale:1+event.amount*(Math.sin(Math.PI*p)**2)};
    }
    function draw(ctx,time,width,height){
      const unit=Math.min(width,height);
      for(const event of active(null,time).filter(event=>event.kind==='glitch'||event.kind==='light_flash')){
        // One smooth lighting pass; no jumping bars, strobe or random flicker.
        const p=(time-event.start)/event.duration;ctx.save();ctx.globalAlpha=.055*Math.sin(Math.PI*p);
        const wash=ctx.createLinearGradient(0,0,width,height*.35);wash.addColorStop(0,event.kind==='glitch'?'#79A9E8':'#FFFFFF');wash.addColorStop(.5,'rgba(255,255,255,0)');wash.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=wash;ctx.fillRect(0,0,width,height);ctx.restore();
      }
      const label=active(null,time).filter(event=>['keyword','typewriter','search_box'].includes(event.kind)&&event.text).at(-1);
      if(!label)return;
      const elapsed=time-label.start,p=clamp(elapsed/label.duration,0,1),fade=opacity(elapsed,label.duration,.18);
      const letters=Array.from(label.text),value=label.kind==='typewriter'?letters.slice(0,Math.max(1,Math.ceil(letters.length*Math.min(1,p/.42)))).join(''):label.text;
      const size=unit*.031,pad=unit*.018,x=width*.065,y=height*(height>width?.71:.66)+(1-eased(elapsed/.24))*unit*.008;
      ctx.save();ctx.globalAlpha=fade;ctx.font=`500 ${size}px ${FONT}`;
      const w=Math.min(width*.66,ctx.measureText(label.text).width+pad*2),h=size*1.8;
      ctx.shadowColor='rgba(17,38,63,.12)';ctx.shadowBlur=unit*.012;ctx.shadowOffsetY=unit*.003;
      ctx.fillStyle='rgba(248,251,255,.94)';rounded(ctx,x,y,w,h,unit*.009);
      ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
      ctx.fillStyle='#397EC6';rounded(ctx,x,y+pad*.55,Math.max(1,unit*.0025),h-pad*1.1,unit*.001);
      ink(ctx,value,x+pad,y+h/2,w-pad*2,{size,color:'#1C3858',shadow:false});ctx.restore();
    }
    function scheduleAudio(context,{destination=context.destination,origin=0,onSource}={}){
      // Brand identity is silent. Only a deliberately requested story accent is mixed.
      const audio=events.filter(event=>soundKinds.has(event.kind)&&event.scope!=='brand'&&event.explicit===true).slice(0,4).sort((a,b)=>a.start-b.start);
      if(audio.length&&!context.createBuffer)throw new Error('当前浏览器无法合成提示音，请使用支持音频处理的新版浏览器后导出。');
      for(const event of audio){
        const sampleRate=context.sampleRate||48000,length=Math.max(1,Math.round(Math.min(event.duration,event.kind==='whoosh'?.35:.26)*sampleRate));
        const buffer=context.createBuffer(1,length,sampleRate),samples=buffer.getChannelData(0);let seed=(Math.round(event.start*1000)+7919)>>>0,previous=0;
        for(let i=0;i<length;i++){
          const p=i/Math.max(1,length-1),t=i/sampleRate,envelope=Math.sin(Math.PI*p)**2;
          if(event.kind==='whoosh'){seed=(1664525*seed+1013904223)>>>0;const noise=(seed/4294967296)*2-1;previous=.75*previous+.25*noise;samples[i]=previous*envelope*.55;}
          else{const frequency=event.kind==='tick'?720:600;samples[i]=(Math.sin(2*Math.PI*frequency*t)+.16*Math.sin(2*Math.PI*frequency*1.5*t))*envelope*Math.exp(-p*3)*.5;}
        }
        const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;gain.gain.value=event.gain;
        source.connect(gain);gain.connect(destination);source.start(Math.max(0,Number(origin)||0)+Math.round(event.start*sampleRate)/sampleRate);onSource?.(source);
      }
      return audio.length;
    }
    return {events,camera,draw,scheduleAudio,visualCount:events.filter(event=>!soundKinds.has(event.kind)).length,soundCount:events.filter(event=>soundKinds.has(event.kind)&&event.scope!=='brand').length,timing:'script_estimate'};
  }
  async function createPresentation(project,{duration=180,signal}={}){
    const effects=prepare(project,{duration}),brandEnabled=project.settings?.brand_mark!==false,isBranded=branded(project);
    const needsLogo=brandEnabled||isBranded,logo=needsLogo?await loadLogo(signal):null,layoutCache=new Map();
    await waitFor(globalThis.document?.fonts?.ready||Promise.resolve(),signal);
    if(signal?.aborted)throw signal.reason instanceof Error?signal.reason:abortError();
    function drawBrand(ctx,time,width,height){
      const event=effects?.events.find(item=>/^brand_/.test(item.kind)&&time>=item.start&&time<item.start+item.duration);
      if(!logo||!brandEnabled&&!event)return;
      const unit=Math.min(width,height),side=unit*.062,pad=unit*.009,x=width*.06,y=Math.max(height*.042,unit*.045),badge=side+pad*2;
      const alpha=brandEnabled?1:opacity(time-event.start,event.duration,.32);
      ctx.save();ctx.globalAlpha=alpha;
      // The original blue artwork, cropped only for layout, sits on a small light ground.
      ctx.shadowColor='rgba(13,36,62,.12)';ctx.shadowBlur=unit*.012;ctx.shadowOffsetY=unit*.003;
      ctx.fillStyle='rgba(255,255,255,.91)';rounded(ctx,x,y,badge,badge,unit*.013);
      ctx.shadowColor='transparent';ctx.shadowBlur=0;ctx.shadowOffsetY=0;
      ctx.drawImage(logo,...LOGO_CROP,x+pad,y+pad,side,side);
      ink(ctx,'小都说财税',x+badge+unit*.012,y+badge/2,width*.35,{size:unit*.034,weight:500});
      ctx.restore();
    }
    function drawCaption(ctx,caption,time,width,height){
      if(project.settings?.auto_caption===false||!caption?.text||caption.enabled===false)return;
      const unit=Math.min(width,height),projectWidth=Number(project.width)||width;
      // Conversational size changes must reach the exported pixels. Keep a
      // wide safety range instead of collapsing every small/large request
      // back to the old nearly fixed type size.
      const size=clamp((Number(caption.font_size)||Number(project.settings?.subtitle_size)||40)/projectWidth*width,unit*.018,unit*.10);
      const available=width*.79,maxLines=2,lineHeight=size*1.38;
      ctx.save();ctx.font=`500 ${size}px ${FONT}`;
      const wrapped=wrap(ctx,caption.text,available,layoutCache),pages=Math.max(1,Math.ceil(wrapped.length/maxLines));
      const elapsed=Math.max(0,time-(Number(caption.start)||0)),length=Math.max(.04,Number(caption.duration)||duration);
      const page=Math.min(pages-1,Math.floor(elapsed/length*pages)),shown=wrapped.slice(page*maxLines,(page+1)*maxLines);
      const x=clamp(width*.5+(Number(caption.x)||0)/projectWidth*width,width*.15,width*.85);
      const desired=height*(height>width?.818:.835)+(Number(caption.y??project.settings?.subtitle_y)||0)/(Number(project.height)||height)*height;
      const y=clamp(desired,height*.18,height*.89-lineHeight*shown.length/2),color=/^#[a-f0-9]{3,8}$/i.test(caption.color||project.settings?.subtitle_color||'')?(caption.color||project.settings.subtitle_color):'#F8FAFC';
      shown.forEach((line,index)=>ink(ctx,line,x,y+(index-(shown.length-1)/2)*lineHeight,available,{size,weight:500,color,align:'center'}));
      ctx.restore();
    }
    function draw(ctx,time,width,height,{caption=null,title,showTitle=project.settings?.show_title===true,fx=null}={}){
      const unit=Math.min(width,height);
      effects?.draw(ctx,time,width,height);
      // Titles are an explicit opening choice, never an automatic persistent banner.
      if(showTitle&&time<Math.min(3.2,duration)){
        const value=text(title||project.script?.title||project.name);
        if(value){ctx.save();const size=unit*.046;ctx.font=`600 ${size}px ${FONT}`;const titleLines=wrap(ctx,value,width*.78,layoutCache).slice(0,2),alpha=opacity(time,Math.min(3.2,duration),.3);ctx.globalAlpha=alpha;titleLines.forEach((line,index)=>ink(ctx,line,width*.5,height*.66+index*size*1.32,width*.78,{size,weight:600,align:'center'}));ctx.restore();}
      }
      drawCaption(ctx,caption,time,width,height);
      // Deprecated brand_ai_label / brand_profile snapshots never enter this renderer.
      // Legacy fx labels are not treated as a second, configurable brand identity.
      drawBrand(ctx,time,width,height);
    }
    return {version:VERSION,presentation_version:VERSION,logoReady:Boolean(logo),logoUrl:logo?LOGO_URL:null,events:effects?.events||[],draw,camera:effects?.camera||(()=>({scale:1})),scheduleAudio:effects?.scheduleAudio||(()=>0),visualCount:effects?.visualCount||0,soundCount:effects?.soundCount||0,timing:'script_estimate'};
  }
  return {prepare,createPresentation,version:VERSION};
})();
