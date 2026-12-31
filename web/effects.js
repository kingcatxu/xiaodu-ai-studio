'use strict';
/* Shared presentation for preview and both export paths. Only dialogue,
   requested titles and story effects belong on the picture. */
window.StudioEffects = (() => {
  const VERSION=4;
  const FONT='"Noto Sans SC", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
  const soundKinds=new Set(['whoosh','chime','tick','impact','paper','shutter']);
  const visualKinds=new Set(['push_in','punch_zoom','glitch','light_flash','spotlight','sweep']);
  const kinds=new Set([...visualKinds,...soundKinds,'keyword','typewriter','search_box']);
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0));
  const text=value=>String(value||'').replace(/[\u0000-\u001f]/g,' ').trim();
  const cleanText=value=>Array.from(text(value)).slice(0,24).join('');
  const abortError=()=>new DOMException('视频包装加载已取消','AbortError');
  const eased=value=>{const p=clamp(value,0,1);return p*p*(3-2*p);};
  const opacity=(elapsed,duration,fade=.24)=>Math.min(eased(elapsed/Math.min(fade,duration*.25)),eased((duration-elapsed)/Math.min(fade,duration*.25)));
  // Old snapshots can also contain a label as a text clip or a keyword.
  // Match entire notices only. A sentence discussing AI stays intact.
  function isLabel({scope,kind,text:value}={}){
    if([scope,kind].some(v=>typeof v==='string'&&/^(?:brand(?:_.*)?|logo|signature|watermark|disclosure|ai_label)$/i.test(v)))return true;
    const clean=text(value).normalize('NFKC').replace(/[\s\p{P}\p{Cf}]+/gu,'');
    return /^(?:本(?:视频|片|作品)|内容|画面)?(?:由|为|含)?(?:AI|人工智能)(?:生成(?:内容|画面|视频)?|合成(?:内容|画面|视频)?|(?:情景|剧情|场景|动漫|动画|虚拟)?演绎)$/i.test(clean);
  }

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
  // An accent belongs to a position in the source shot. When the editor
  // moves, splits, trims or mutes a shot, never leave a stray cue behind.
  function position(shot,raw,videos,whole,total){
    const seconds=Number(shot.duration);
    if(!Number.isFinite(seconds)||seconds<=0||!Number.isFinite(raw.at))return null;
    const point=Math.min(Math.max(0,seconds-.001),seconds*clamp(raw.at,0,1));
    let a=Number(shot.start)||0,b=Math.min(total,a+seconds),mark=a+point;
    if(videos.length){
      if(!whole)mark=point;
      const clip=videos.find(c=>{
        if(c.enabled===false||!whole&&c.scene_id!==shot.scene_id)return false;
        const trim=(Number(c.in??c.trim_start)||0)-(Number(c.source_start)||0);
        return mark>=trim&&mark<trim+Number(c.duration);
      });
      if(!clip)return null;
      const start=Number(clip.start)||0,end=start+Number(clip.duration);
      const shift=start-(Number(clip.in??clip.trim_start)||0)+(Number(clip.source_start)||0);
      mark+=shift;
      a=whole?Math.max(start,a+shift):start;b=Math.min(total,end,whole?b+shift:Infinity);
    }
    if(!Number.isFinite(mark)||!Number.isFinite(b)||mark<a||mark>=b)return null;
    const length=Math.min(b-a,clamp(raw.duration,.04,2));
    return {start:clamp(mark-length*clamp(raw.phase,0,1),a,b-length),duration:length};
  }

  // Generate short foley transients from scratch. Deterministic noise makes
  // playback, the real-time recorder and the offline MP4 mixer identical.
  function foley(samples,sampleRate,kind){
    let seed=921751,low=0,slow=0;
    const tau=Math.PI*2;
    for(let i=0;i<samples.length;i++){
      const p=i/(samples.length-1||1),t=i/sampleRate;
      seed=(1664525*seed+1013904223)>>>0;
      const noise=seed/2147483648-1;
      low+=.46*(noise-low);slow+=.095*(low-slow);
      const crisp=noise-low,mid=low-slow,pulse=(at,spread)=>Math.exp(-(((p-at)/spread)**2));
      const click=(at,decay)=>p<at?0:Math.exp(-(p-at)*decay);
      let value=0;
      switch(kind){
        case 'whoosh':value=(1.4*mid+slow*.66+crisp*p*.42)*Math.sin(Math.PI*p)**2;break;
        case 'chime':value=(.73*Math.sin(tau*960*t)+.22*Math.sin(tau*2475*t))*Math.exp(-4.8*p);break;
        case 'tick':value=(.75*crisp+.56*Math.sin(tau*1450*t))*click(0,9);break;
        case 'impact':value=.86*Math.sin(tau*(92*t+4*(1-Math.exp(-45*t))))*Math.exp(-5*p)+mid*click(0,16);break;
        case 'paper':value=(.9*mid+.38*crisp)*(.78*pulse(.26,.13)+pulse(.55,.24)+.48*pulse(.82,.06))*(.74+.26*Math.sin(127*p));break;
        case 'shutter':value=(.84*mid+.45*crisp+.32*Math.sin(tau*590*t))*(click(0,24)+.65*click(.2,22)+click(.58,17));break;
      }
      samples[i]=clamp(value,-1,1)*Math.min(1,i/(sampleRate*.002),(samples.length-1-i)/(sampleRate*.01));
    }
  }

  function shotWash(ctx,kind,p,w,h){
    const alpha=Math.sin(Math.PI*p)**2;
    ctx.save();
    if(kind==='spotlight'){
      const shade=ctx.createRadialGradient(w*.5,h*.43,0,w*.5,h*.43,Math.hypot(w,h)*.55);
      shade.addColorStop(0,'rgba(10,16,36,0)');shade.addColorStop(.38,'rgba(10,16,36,0)');shade.addColorStop(1,'#0a1024');
      ctx.fillStyle=shade;ctx.globalAlpha=alpha*.55;ctx.fillRect(0,0,w,h);
    }else if(kind==='glitch'){
      // Stagger a few translucent scan lines rather than flashing the frame.
      for(let i=0;i<7;i++){
        const y=(.12+.12*i)*h,x=(w*1.8*eased(p)-w*.85)-(i%3)*w*.07;
        ctx.fillStyle=i%2?'#7dd8ff':'#ffad94';ctx.globalAlpha=alpha*.3;
        ctx.fillRect(x,y,w*(.46+i%3*.07),h*(.004+i%2*.012));
      }
    }else{
      const x=w*(1.8*p-.4),b=w*(kind==='sweep'?.32:.94),shift=w*.19;
      const light=ctx.createLinearGradient(x-b,h*.42,x+b,h*.42+shift);
      light.addColorStop(0,'rgba(255,246,211,0)');light.addColorStop(.5,'#fff6d3');light.addColorStop(1,'rgba(255,246,211,0)');
      ctx.fillStyle=light;ctx.globalAlpha=alpha*(kind==='sweep'?.32:.2);ctx.fillRect(0,0,w,h);
    }
    ctx.restore();
  }

  function prepare(project,{duration=180}={}){
    const plan=project.settings?.effects_plan;
    if(!plan||![1,2].includes(plan.version)||plan.style==='off'||project.settings?.effects_style==='off')return null;
    const total=clamp(duration,.04,600),events=[];
    // Keep the timing of explicit story cues on old bookended timelines.
    const stretch=project.settings.brand_bookends===true&&project.settings.brand_bookends_version===1;
    const ratio=stretch&&Number(plan.duration)>0?total/Number(plan.duration):1;
    const videos=(project.clips||[]).filter(c=>c.track==='video');
    const whole=Boolean(project.settings.happywan_output_asset_id)&&videos.every(c=>c.asset_id===project.settings.happywan_output_asset_id);
    let legacySounds=0;
    for(const scene of (Array.isArray(plan.scenes)?plan.scenes:[]).slice(0,60)){
      const rawEvents=Array.isArray(scene.effects)?scene.effects:[];
      const candidates=rawEvents.filter(raw=>raw?.delivery==='export'&&raw.explicit===true&&kinds.has(raw.kind)&&!isLabel(raw)).slice(0,8);
      let hasSound=false,hasPicture=false;
      for(const raw of candidates){
        if(!Number.isFinite(Number(raw.start))||!Number.isFinite(Number(raw.duration)))continue;
        if(raw.scope==='reference'){
          if(scene.brand_role||(!soundKinds.has(raw.kind)&&!visualKinds.has(raw.kind)))continue;
          const audio=soundKinds.has(raw.kind);
          if(audio?hasSound:hasPicture)continue;
          const times=position(scene,raw,videos,whole,total);
          if(!times)continue;
          if(audio)hasSound=true;else hasPicture=true;
          events.push({...raw,...times,scene_id:scene.scene_id,text:'',amount:clamp(raw.amount,0,.10),gain:clamp(raw.gain,0,.15)});
          continue;
        }
        const start=clamp(Number(raw.start)*ratio,0,total),length=Math.min(Math.max(.04,Number(raw.duration)*ratio),total-start);
        if(start>=total||length<=0)continue;
        if(soundKinds.has(raw.kind)&&legacySounds++>=4)continue;
        events.push({...raw,scene_id:scene.scene_id||scene.id,start,duration:length,text:cleanText(raw.text),amount:clamp(raw.amount??.015,0,.025),gain:clamp(raw.gain??.012,0,.025)});
      }
    }
    const active=(kind,time)=>events.filter(event=>(!kind||event.kind===kind)&&time>=event.start&&time<event.start+event.duration);
    function camera(time){
      const event=active(null,time).find(event=>['push_in','punch_zoom'].includes(event.kind));
      if(!event)return {scale:1};
      const scene=project.scenes?.find(item=>item.id===event.scene_id),visible=scene?.visible_actor_ids||scene?.direction?.visible_actor_ids||[];
      if(visible.length>1)return {scale:1};
      const p=clamp((time-event.start)/event.duration,0,1);
      if(event.scope==='reference'&&event.kind==='punch_zoom'){
        return {scale:1+event.amount*eased(p<.33?p/.33:(1-p)/.67)};
      }
      return {scale:1+event.amount*(Math.sin(Math.PI*p)**2)};
    }
    function draw(ctx,time,width,height){
      const unit=Math.min(width,height);
      for(const event of active(null,time).filter(event=>['glitch','light_flash','spotlight','sweep'].includes(event.kind))){
        if(event.scope==='reference'){shotWash(ctx,event.kind,(time-event.start)/event.duration,width,height);continue;}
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
    function scheduleAudio(context,{destination=context.destination,origin=0,onSource,referenceOnly=false,from=0,to=Infinity}={}){
      // Brand identity is silent. Only a deliberately requested story accent is mixed.
      const audio=events.filter(event=>soundKinds.has(event.kind)&&event.scope!=='brand'&&event.explicit===true&&
        (!referenceOnly||event.scope==='reference')&&event.start>=from&&event.start<to).sort((a,b)=>a.start-b.start);
      if(audio.length&&!context.createBuffer)throw new Error('当前浏览器无法合成提示音，请使用支持音频处理的新版浏览器后导出。');
      for(const event of audio){
        const sampleRate=context.sampleRate||48000,limit=event.scope==='reference'?.35:event.kind==='whoosh'?.35:.26;
        const length=Math.max(1,Math.round(Math.min(event.duration,limit)*sampleRate));
        const buffer=context.createBuffer(1,length,sampleRate),samples=buffer.getChannelData(0);let seed=(Math.round(event.start*1000)+7919)>>>0,previous=0;
        if(event.scope==='reference')foley(samples,sampleRate,event.kind);
        else for(let i=0;i<length;i++){
          const p=i/Math.max(1,length-1),t=i/sampleRate,envelope=Math.sin(Math.PI*p)**2;
          if(event.kind==='whoosh'){seed=(1664525*seed+1013904223)>>>0;const noise=(seed/4294967296)*2-1;previous=.75*previous+.25*noise;samples[i]=previous*envelope*.55;}
          else{const frequency=event.kind==='tick'?720:600;samples[i]=(Math.sin(2*Math.PI*frequency*t)+.16*Math.sin(2*Math.PI*frequency*1.5*t))*envelope*Math.exp(-p*3)*.5;}
        }
        const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;gain.gain.value=event.gain;
        source.connect(gain);gain.connect(destination);source.start(Math.max(0,Number(origin)||0)+Math.round((event.start-from)*sampleRate)/sampleRate);onSource?.(source);
      }
      return audio.length;
    }
    return {events,camera,draw,scheduleAudio,visualCount:events.filter(event=>!soundKinds.has(event.kind)).length,soundCount:events.filter(event=>soundKinds.has(event.kind)&&event.scope!=='brand').length,timing:'script_estimate'};
  }
  async function createPresentation(project,{duration=180,signal}={}){
    const effects=prepare(project,{duration}),layoutCache=new Map();
    await waitFor(globalThis.document?.fonts?.ready||Promise.resolve(),signal);
    if(signal?.aborted)throw signal.reason instanceof Error?signal.reason:abortError();
    function drawCaption(ctx,caption,time,width,height){
      if(project.settings?.auto_caption===false||!caption?.text||caption.enabled===false||isLabel(caption))return;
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
    function draw(ctx,time,width,height,{caption=null,title,showTitle=project.settings?.show_title===true}={}){
      const unit=Math.min(width,height);
      effects?.draw(ctx,time,width,height);
      // Titles are an explicit opening choice, never an automatic persistent banner.
      if(showTitle&&time<Math.min(3.2,duration)){
        const value=text(title||project.script?.title||project.name);
        if(value&&!isLabel({text:value})){ctx.save();const size=unit*.046;ctx.font=`600 ${size}px ${FONT}`;const titleLines=wrap(ctx,value,width*.78,layoutCache).slice(0,2),alpha=opacity(time,Math.min(3.2,duration),.3);ctx.globalAlpha=alpha;titleLines.forEach((line,index)=>ink(ctx,line,width*.5,height*.66+index*size*1.32,width*.78,{size,weight:600,align:'center'}));ctx.restore();}
      }
      drawCaption(ctx,caption,time,width,height);
    }
    return {version:VERSION,presentation_version:VERSION,events:effects?.events||[],draw,camera:effects?.camera||(()=>({scale:1})),scheduleAudio:effects?.scheduleAudio||(()=>0),visualCount:effects?.visualCount||0,soundCount:effects?.soundCount||0,timing:'script_estimate'};
  }
  return {prepare,createPresentation,isLabel,version:VERSION};
})();
