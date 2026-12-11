'use strict';
/* Deterministic visual/audio accents. Input timings are estimated scene plans,
   not speech alignment, face tracking, optical flow or physical simulations. */
window.StudioEffects = (() => {
  const kinds=new Set(['push_in','punch_zoom','keyword','typewriter','search_box','glitch','light_flash','whoosh','chime','tick','brand_intro','brand_outro']);
  const soundKinds=new Set(['whoosh','chime','tick']);
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0));
  const cleanText=value=>Array.from(String(value||'').replace(/[\u0000-\u001f]/g,' ').trim()).slice(0,16).join('');
  function prepare(project,{duration=180}={}){
    const plan=project.settings?.effects_plan;
    const branded=project.settings?.brand_bookends===true&&project.settings?.brand_bookends_version===1;
    if(!plan||plan.version!==1){if(branded)throw new Error('固定片头片尾的包装计划尚未准备好，请先更新对白与制作计划。');return null;}
    const storyOff=plan.style==='off'||project.settings?.effects_style==='off';
    if(storyOff&&!branded)return null;
    const total=clamp(duration,.04,180),events=[],brandKeys=new Set();
    // HappyWan's actual duration may differ from the requested script length.
    // Branded plans cover the whole output, with the outro anchored to its end.
    const ratio=branded&&Number(plan.duration)>0?total/Number(plan.duration):1;
    for(const scene of (Array.isArray(plan.scenes)?plan.scenes:[]).slice(0,60)){
      const rawEvents=Array.isArray(scene.effects)?scene.effects:[];
      const candidateEvents=[...rawEvents.filter(raw=>raw.scope==='brand').slice(0,4),...rawEvents.filter(raw=>raw.scope!=='brand').slice(0,8)];
      for(const raw of candidateEvents){
        if(raw.delivery!=='export'||!kinds.has(raw.kind)||!Number.isFinite(Number(raw.start))||!Number.isFinite(Number(raw.duration)))continue;
        const isBrand=raw.scope==='brand';
        if(isBrand&&!branded||!isBrand&&storyOff||/^brand_/.test(raw.kind)&&!isBrand)continue;
        if(isBrand){const key=`${raw.brand_role}:${raw.kind}`;if(brandKeys.has(key))continue;brandKeys.add(key);}
        let start=clamp(Number(raw.start)*ratio,0,total),length=clamp(Number(raw.duration)*ratio,.04,total-start);
        if(raw.kind==='brand_intro')start=0;
        if(raw.kind==='brand_outro')start=Math.max(0,total-length);
        if(start>=total||length<=0)continue;
        events.push({...raw,start,duration:length,text:cleanText(raw.text),subtitle:cleanText(raw.subtitle),amount:clamp(raw.amount??.025,0,.065),gain:clamp(raw.gain??.025,0,isBrand?.02:.035)});
      }
    }
    if(branded&&!['brand_intro','brand_outro'].every(kind=>events.some(event=>event.kind===kind)))throw new Error('固定片头片尾包装不完整，请先更新对白与制作计划后再导出。');
    const active=(kind,time)=>events.filter(event=>(!kind||event.kind===kind)&&time>=event.start&&time<event.start+event.duration);
    function camera(time){
      const event=active(null,time).find(event=>['push_in','punch_zoom'].includes(event.kind));
      if(!event)return {scale:1};
      const p=clamp((time-event.start)/event.duration,0,1);
      const envelope=Math.sin(Math.PI*p)**2;
      return {scale:1+event.amount*envelope};
    }
    function panel(ctx,x,y,w,h,r){
      if(ctx.beginPath&&ctx.roundRect&&ctx.fill){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
      else ctx.fillRect(x,y,w,h);
    }
    function drawBrand(ctx,event,time,width,height){
      const elapsed=time-event.start,remaining=event.duration-elapsed;
      const enter=clamp(elapsed/Math.min(.36,event.duration*.25),0,1),ease=1-(1-enter)**3;
      const alpha=Math.min(1,elapsed/Math.min(.16,event.duration*.2),remaining/Math.min(.18,event.duration*.2));
      const outro=event.kind==='brand_outro',scale=.95+.05*ease;
      const motto=project.settings?.brand_motto===true;
      const w=width*.82*scale,h=width*(motto?(outro?.29:.26):(outro?.24:.2))*scale,x=(width-w)/2,y=height*.76+(1-ease)*height*.018;
      const pad=width*.038*scale,accent=motto?'#8DB5FF':'#80E1C1',left=x+pad;
      ctx.save();ctx.globalAlpha=clamp(alpha,0,1);
      ctx.fillStyle='rgba(12,24,29,.92)';panel(ctx,x,y,w,h,width*.018);
      ctx.fillStyle=accent;panel(ctx,x,y,width*.009,h,width*.004);
      // A single bounded highlight sweep introduces the card without flashing.
      ctx.fillStyle='rgba(128,225,193,.26)';ctx.fillRect(x+pad,y,w-2*pad,Math.max(1,width*.002));
      ctx.fillStyle=accent;ctx.fillRect(x+pad,y,Math.max(0,(w-2*pad)*Math.sin(Math.PI*enter)),Math.max(2,width*.003));
      ctx.textAlign='left';ctx.textBaseline='middle';
      if(outro){
        ctx.font=`600 ${width*.057*scale}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
        ctx.fillStyle='#FFFFFF';ctx.fillText('关注小都',left,y+h*.35,w-pad*2);
        ctx.font=`500 ${width*.036*scale}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
        ctx.fillStyle=accent;ctx.fillText('企业经营不迷路',left,y+h*(motto?.60:.72),w-pad*2);
        // A compact animated follow mark, drawn with plain geometry.
        const side=width*.065*scale,px=x+w-pad-side,py=y+(h-side)/2;
        ctx.fillStyle=accent;panel(ctx,px,py,side,side,side*.23);
        ctx.fillStyle='#12251F';ctx.fillRect(px+side*.24,py+side*.45,side*.52,side*.1);ctx.fillRect(px+side*.45,py+side*.24,side*.1,side*.52);
      }else{
        ctx.font=`500 ${width*.026*scale}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
        ctx.fillStyle=accent;ctx.fillText('小都说财税',left,y+h*.29,w-pad*2);
        ctx.font=`600 ${width*.043*scale}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
        ctx.fillStyle='#FFFFFF';ctx.fillText('大家好，我是小都',left,y+h*(motto?.55:.67),w-pad*2);
      }
      if(motto){ctx.font=`400 ${width*.025*scale}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;ctx.fillStyle='#D3DCEB';ctx.fillText('先说条件，再说财税',left,y+h*.84,w-pad*2);}
      ctx.restore();
    }
    function draw(ctx,time,width,height){
      for(const event of active(null,time).filter(event=>event.kind==='glitch'||event.kind==='light_flash')){
        const p=(time-event.start)/event.duration;ctx.save();
        if(event.kind==='light_flash'){
          ctx.globalAlpha=.12*Math.sin(Math.PI*p);ctx.fillStyle='#ffffff';ctx.fillRect(0,0,width,height);
        }else{
          ctx.globalAlpha=.12*Math.sin(Math.PI*p);
          for(let i=0;i<4;i++){
            ctx.fillStyle=i%2?'#67d9e8':'#e89675';
            const y=height*(.15+((i*.19+Math.floor(p*8)*.037)% .7));
            ctx.fillRect(width*(.08+(i%2)*.1),y,width*.72,Math.max(1,height*.007));
          }
        }
        ctx.restore();
      }
      const brand=active(null,time).find(event=>event.kind==='brand_intro'||event.kind==='brand_outro');
      if(brand){drawBrand(ctx,brand,time,width,height);return;}
      const label=active(null,time).filter(event=>['keyword','typewriter','search_box'].includes(event.kind)&&event.text).at(-1);
      if(!label)return;
      const p=clamp((time-label.start)/label.duration,0,1),fade=Math.min(1,p/.09,(1-p)/.15);
      const letters=Array.from(label.text),text=label.kind==='typewriter'?letters.slice(0,Math.max(1,Math.ceil(letters.length*Math.min(1,p/.5)))).join(''):label.text;
      const size=Math.max(12,width*.037),prefix=label.kind==='search_box'?'搜索  ':'';
      ctx.save();ctx.globalAlpha=clamp(fade,0,1);ctx.font=`500 ${size}px "Noto Sans SC", "PingFang SC", system-ui, sans-serif`;
      const measured=ctx.measureText(prefix+label.text).width;
      const w=Math.min(width*.84,Math.max(width*.3,measured+width*.07)),h=size*1.75,x=(width-w)/2,y=height*.8;
      ctx.fillStyle='rgba(13,18,24,.85)';panel(ctx,x,y,w,h,Math.max(4,width*.012));
      ctx.fillStyle='#F5D68B';ctx.fillRect(x,y+h-2,w,2);
      ctx.fillStyle='#FFFFFF';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(prefix+text,width/2,y+h/2,w-width*.045);ctx.restore();
    }
    function scheduleAudio(context,{destination=context.destination,origin=0,onSource}={}){
      // Reserve the two bookend sounds outside the regular story-event cap.
      const audio=[...events.filter(event=>soundKinds.has(event.kind)&&event.scope==='brand').slice(0,2),...events.filter(event=>soundKinds.has(event.kind)&&event.scope!=='brand').slice(0,10)].sort((a,b)=>a.start-b.start);
      if(audio.length&&!context.createBuffer)throw new Error('当前浏览器无法合成提示音，请使用支持音频处理的新版浏览器后导出。');
      for(const event of audio){
        const sampleRate=context.sampleRate||48000,length=Math.max(1,Math.round(Math.min(event.duration,event.kind==='whoosh'?.4:.32)*sampleRate));
        const buffer=context.createBuffer(1,length,sampleRate),samples=buffer.getChannelData(0);let seed=(Math.round(event.start*1000)+7919)>>>0,previous=0;
        for(let i=0;i<length;i++){
          const p=i/Math.max(1,length-1),t=i/sampleRate,envelope=Math.sin(Math.PI*p)**2;
          if(event.kind==='whoosh'){
            seed=(1664525*seed+1013904223)>>>0;const noise=(seed/4294967296)*2-1;
            previous=.75*previous+.25*noise;samples[i]=previous*envelope*.7;
          }else{
            const frequency=event.kind==='tick'?880:660;
            samples[i]=(Math.sin(2*Math.PI*frequency*t)+.25*Math.sin(2*Math.PI*frequency*1.5*t))*envelope*Math.exp(-p*3)*.65;
          }
        }
        const source=context.createBufferSource(),gain=context.createGain();source.buffer=buffer;gain.gain.value=event.gain;
        source.connect(gain);gain.connect(destination);source.start(Math.max(0,Number(origin)||0)+Math.round(event.start*sampleRate)/sampleRate);onSource?.(source);
      }
      return audio.length;
    }
    return {events,camera,draw,scheduleAudio,visualCount:events.filter(event=>!soundKinds.has(event.kind)).length,soundCount:events.filter(event=>soundKinds.has(event.kind)).length,timing:'script_estimate'};
  }
  return {prepare};
})();
