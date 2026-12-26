'use strict';
// Use a frame grid common to previews, decoded narration and WebCodecs.
window.PhotoEncoder=(()=>{
  const fps=20,rate=48000,limit=120*fps;
  const ratios={'9:16':[1080,1920],'3:4':[1080,1440],'1:1':[1080,1080],'16:9':[1920,1080]};
  const clamp=(x,l,h)=>Math.max(l,Math.min(h,x));
  function timing(slides){
    let end=0;
    if(!Array.isArray(slides)||slides.length>12)throw Error('每次最多 12 张照片。');
    const shots=slides.map(s=>{
      if(!Number.isInteger(s.frames)||s.frames<fps/2||s.frames>limit)throw Error('每张照片至少停留半秒。');
      const start=end;end+=s.frames;
      return {...s,start,end};
    });
    if(end>limit)throw Error('整片最长 120 秒，请调短停留时间或移除几张。');
    return {shots,count:end,seconds:end/fps};
  }
  function spread(n,seconds){
    const total=Math.ceil(seconds*fps-1e-7);
    if(!Number.isFinite(seconds)||seconds<n*.5||!Number.isInteger(n)||n<1||n>12||total<n*fps/2||total>limit)throw Error('无法平分旁白，请让每张至少有半秒，整片不超过 120 秒。');
    return Array.from({length:n},(_,i)=>Math.round(total*(i+1)/n)-Math.round(total*i/n));
  }
  function placement(iw,ih,w,h,fit,focus){
    if(![iw,ih,w,h].every(v=>Number.isFinite(v)&&v>0))throw Error('图片尺寸不正确。');
    const scale=(fit?Math.min:Math.max)(w/iw,h/ih);
    const f=fit ? .5:clamp(focus/100,0,1);
    return [(w-iw*scale)*f,(h-ih*scale)*f,iw*scale,ih*scale];
  }
  function draw(c,plan,n,fade){
    const frame=clamp(Math.floor(n),0,plan.count-1);
    const i=plan.shots.findIndex(s=>s.end>frame),s=plan.shots[i],prev=plan.shots[i-1];
    const {width:w,height:h}=c.canvas;
    const paint=shot=>{
      const pic=shot.canvas;
      c.drawImage(pic,...placement(pic.width,pic.height,w,h,shot.fit,shot.focus));
    };
    c.globalAlpha=1;c.fillStyle='#0b0e19';c.fillRect(0,0,w,h);
    if(!s)return -1;
    const frames=fade&&prev?Math.min(8,Math.floor(s.frames*.4),Math.floor(prev.frames*.4)):0;
    if(frame-s.start<frames){
      paint(prev);
      const t=(frame-s.start+1)/(frames+1);
      c.globalAlpha=t*t*(3-2*t);
      // Fade letterboxing with the rest of a fitted image.
      if(s.fit){
        const [x,y,sw,sh]=placement(s.canvas.width,s.canvas.height,w,h,true,50);
        if(x>.01){c.fillRect(0,0,x,h);c.fillRect(x+sw,0,x,h);}
        if(y>.01){c.fillRect(0,0,w,y);c.fillRect(0,y+sh,w,y);}
      }
    }
    paint(s);c.globalAlpha=1;
    return i;
  }
  async function encode({plan,size,fade,voice,signal,progress,valid}){
    function check(){
      if(signal.aborted||!valid())throw new DOMException('已取消导出','AbortError');
    }
    check();
    if(!plan.count)throw Error('请先添加照片。');
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    const [width,height]=size,bitrate=width*height>1300000?5000000:3400000;
    const canVideo=codec=>lib.canEncodeVideo(codec,{width,height,bitrate,frameRate:fps,latencyMode:'quality'});
    const canAudio=codec=>lib.canEncodeAudio(codec,{sampleRate:rate,numberOfChannels:2,bitrate:128000});
    const video=await canVideo('avc')?'avc':await canVideo('vp9')?'vp9':null;
    const audio=!voice?null:await canAudio('aac')?'aac':await canAudio('opus')?'opus':null;
    if(!video||voice&&!audio)throw Error('当前浏览器无法编码所选 MP4，请换新版 Chrome 或 Edge。');
    check();
    const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
    const c=canvas.getContext('2d',{alpha:false});if(!c)throw Error('画布不可用，请关闭其他页面再试。');
    const target=new lib.BufferTarget(),out=new lib.Output({format:new lib.Mp4OutputFormat({fastStart:'in-memory'}),target});
    const times=new Set();let packets=0;
    const v=new lib.CanvasSource(canvas,{codec:video,bitrate,latencyMode:'quality',keyFrameInterval:2,
      onEncodedPacket:p=>times.add(Math.round(p.timestamp*fps))});
    const a=voice?new lib.AudioBufferSource({codec:audio,bitrate:128000,onEncodedPacket:()=>packets++}):null;
    try{
      out.addVideoTrack(v,{frameRate:fps});if(a)out.addAudioTrack(a);
      let mixed;
      if(a){
        const offline=new OfflineAudioContext(2,plan.count*(rate/fps),rate);
        const src=offline.createBufferSource();src.buffer=voice;src.connect(offline.destination);src.start();
        mixed=await offline.startRendering();check();
      }
      await out.start();check();
      let stopped=false;
      const videos=async()=>{
        for(let n=0;n<plan.count;n++){
          check();if(stopped)return;
          draw(c,plan,n,fade);
          await v.add(n/fps,1/fps);
          if(n%10===0){progress(n,plan.count);await new Promise(resolve=>setTimeout(resolve,0));}
        }
        v.close();
      };
      const narration=async()=>{if(a){await a.add(mixed);a.close();}};
      try{await Promise.all([videos(),narration()]);}finally{stopped=true;}
      check();await out.finalize();check();
      if(!target.buffer?.byteLength||times.size!==plan.count||a&&!packets||
        Array.from({length:plan.count},(_,i)=>i).some(i=>!times.has(i)))throw Error('有画面或声音没写完整，请重试。');
      return {blob:new Blob([target.buffer],{type:'video/mp4'}),codec:(video==='avc'?'H.264':'VP9')+(a?' / '+audio.toUpperCase():'')};
    }catch(e){
      try{await out.cancel();}catch{}
      if(signal.aborted||!valid())check();
      throw e;
    }finally{canvas.width=canvas.height=1;}
  }
  return {fps,limit,ratios,timing,spread,draw,placement,encode};
})();
