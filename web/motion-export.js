'use strict';
// Keep the existing AVC/AAC muxer and sample-accurate audio trim. Effects use
// source time, while the output video's first timestamp is always zero.
window.MotionExport=(()=>{
  const ms=t=>Math.round(t*1000)/1000;

  function size(w,h,quality=720){
    if(![720,1080].includes(quality))throw Error('请选择 720 或 1080 档画质。');
    const short=Math.min(w,h),long=Math.max(w,h);
    if(!Number.isFinite(w)||!Number.isFinite(h)||short<2||short>2160||long>4096)
      throw Error('画面尺寸不支持。请用 4K 以内的视频，横竖屏都可以。');
    const scale=Math.min(1,quality/short,(quality===720?1280:1920)/long);
    const even=x=>Math.max(2,2*Math.round(x*scale/2));
    return {width:even(w),height:even(h)};
  }

  function trim(duration,start=0,end=duration){
    if(!Number.isFinite(duration)||duration<.199||duration>300.001)
      throw Error('原视频须在 0.2 秒到 5 分钟之间。');
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>duration+.001)
      throw Error('剪辑时间超出原视频范围。');
    end=Math.min(end,duration);
    if(ms(end-start)<.2)throw Error('请至少保留 0.2 秒画面。');
    if(end-start>120.001)throw Error('每次最多导出 120 秒，请缩短范围。');
    return {start,end:Math.min(end,start+120),duration};
  }

  async function dimensions(file,quality,signal){
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
    const dispose=()=>input.dispose();
    signal.addEventListener('abort',dispose,{once:true});
    try{
      const track=await input.getPrimaryVideoTrack();
      if(!track)throw Error('没有找到视频画面，请换一个文件。');
      return size(await track.getDisplayWidth(),await track.getDisplayHeight(),quality);
    }finally{
      signal.removeEventListener('abort',dispose);
      input.dispose();
    }
  }

  async function encode(file,{duration,start,end,paint,mute=false,quality=720,overlays=[],
    signal=new AbortController().signal,progress=()=>{}}={}){
    signal.throwIfAborted();
    if(!file?.size||file.size>240*1048576)throw Error('请选择 240 MB 以内的视频。');
    if(typeof paint!=='function')throw Error('没有收到动效画面，请重新打开工具。');
    const range=trim(duration,start,end);
    let source,reader;
    try{
      progress(0);signal.throwIfAborted();
      const {width,height}=await dimensions(file,quality,signal);
      signal.throwIfAborted();
      source=document.createElement('canvas');
      source.width=width;source.height=height;
      const copy=source.getContext('2d',{alpha:false});
      if(!copy)throw Error('无法准备画布，请关闭其他视频后再试。');
      const active=overlays.filter(l=>l.id==='overlay'&&!l.hidden&&l.end>range.start&&l.start<range.end);
      function compose(ctx,t,frames){
        signal.throwIfAborted();
        // Keep the source independent of all drawing passes on the output.
        copy.drawImage(ctx.canvas,0,0);
        ctx.save();
        try{paint(ctx,source,t,frames);}
        finally{ctx.restore();}
        signal.throwIfAborted();
      }
      const burn={
        dimensions:[width,height],
        paint(ctx,elapsedMs,index,fps,count){
          const t=range.start+elapsedMs/1000;
          if(!active.length)return compose(ctx,t);
          reader??=window.MotionMedia.reader(active,range.start,{fps,count,width,height,signal});
          return reader.frames(index).then(frames=>compose(ctx,t,frames));
        }
      };
      const blob=await window.Reframe.encode(file,{...range,burn,include:!mute},signal,progress);
      signal.throwIfAborted();
      progress(100);
      return blob;
    }catch(err){
      signal.throwIfAborted();
      throw err;
    }finally{
      if(source)source.width=source.height=1;
      if(reader)await reader.close();
    }
  }
  return {size,trim,encode};
})();
