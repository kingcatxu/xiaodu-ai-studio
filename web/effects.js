'use strict';
/* Deterministic visual/audio accents. Input timings are estimated scene plans,
   not speech alignment, face tracking, optical flow or physical simulations. */
window.StudioEffects = (() => {
  const kinds=new Set(['push_in','punch_zoom','keyword','typewriter','search_box','glitch','light_flash','whoosh','chime','tick']);
  const soundKinds=new Set(['whoosh','chime','tick']);
  const clamp=(value,min,max)=>Math.min(max,Math.max(min,Number(value)||0));
  const cleanText=value=>Array.from(String(value||'').replace(/[\u0000-\u001f]/g,' ').trim()).slice(0,16).join('');
  function prepare(project,{duration=180}={}){
    const plan=project.settings?.effects_plan;
    if(!plan||plan.version!==1||plan.style==='off'||project.settings?.effects_style==='off')return null;
    const total=clamp(duration,.04,180),events=[];
    for(const scene of (Array.isArray(plan.scenes)?plan.scenes:[]).slice(0,60)){
      for(const raw of (Array.isArray(scene.effects)?scene.effects:[]).slice(0,8)){
        if(raw.delivery!=='export'||!kinds.has(raw.kind)||!Number.isFinite(Number(raw.start))||!Number.isFinite(Number(raw.duration)))continue;
        const start=clamp(raw.start,0,total),length=clamp(raw.duration,.04,total-start);
        if(start>=total||length<=0)continue;
        events.push({...raw,start,duration:length,text:cleanText(raw.text),amount:clamp(raw.amount||.025,0,.065),gain:clamp(raw.gain||.025,0,.035)});
      }
    }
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
    function scheduleAudio(context){
      const audio=events.filter(event=>soundKinds.has(event.kind)).slice(0,10);
      if(audio.length&&!context.createBuffer)throw new Error('当前浏览器无法合成特效提示音，请关闭特效或更换浏览器后导出。');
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
        source.connect(gain);gain.connect(context.destination);source.start(Math.round(event.start*sampleRate)/sampleRate);
      }
      return audio.length;
    }
    return {events,camera,draw,scheduleAudio,visualCount:events.filter(event=>!soundKinds.has(event.kind)).length,soundCount:events.filter(event=>soundKinds.has(event.kind)).length,timing:'script_estimate'};
  }
  return {prepare};
})();
