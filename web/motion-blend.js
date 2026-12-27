'use strict';
// Overlay geometry is relative to the output, never to the CSS preview size.
// The same painter accepts a live video, decoded frame or canvas.
window.MotionBlend=(()=>{
  const initial={layout:'inset',blend:'normal',key:'none',tolerance:45,opacity:100,border:0,ease:'none'};
  const options={
    layout:['inset','circle','wide','fill','split','band'],
    blend:['normal','screen','multiply','overlay','lighten','difference'],
    key:['none','green','blue'],
    ease:['none','fade','pop','slide','wipe']
  };
  const defaults=()=>({...initial});
  function read(layer){
    const out={};
    for(const k of Object.keys(initial)){
      const value=layer?.[k];
      if(!Object.hasOwn(layer??{},k)||!(options[k]?options[k].includes(value):
        Number.isFinite(value)&&value>=0&&value<=100))throw Error('画中画参数有误，请检查工程文件。');
      out[k]=value;
    }
    return out;
  }
  const clamp=x=>Math.max(0,Math.min(1,x));
  const smooth=x=>{const p=clamp(x);return p*p*(3-2*p);};
  function box(layout,w,h,sw,sh){
    switch(layout){
      case 'fill':return [w,h];
      case 'band':return [w,h/2];
      case 'split':return [w/2,h];
      case 'circle':return [Math.min(w,h),Math.min(w,h)];
      default:{
        const ratio=layout==='wide'?16/9:sw/sh;
        return [Math.min(w,h*ratio),Math.min(h,w/ratio)];
      }
    }
  }
  // Key by the dominant channel relative to its two neighbours. A small
  // pedestal stops noise in near-black pixels from opening holes in shadows.
  // Save a bounded lookup table: no divisions or smoothstep per video pixel.
  const mattes=new Map();
  function matte(tolerance){
    if(mattes.has(tolerance))return mattes.get(tolerance);
    const table=new Uint8Array(65536);
    const edge=.57-.53*tolerance/100,feather=.22-.12*tolerance/100;
    for(let c=0;c<256;c++){
      for(let other=0;other<256;other++){
        const chroma=(c-other)/(c+32);
        table[(c<<8)|other]=Math.round(255*(1-smooth((chroma-edge)/feather)));
      }
    }
    if(mattes.size===6)mattes.delete(mattes.keys().next().value);
    mattes.set(tolerance,table);
    return table;
  }
  const buffers=new WeakMap();
  function keyed(canvas,frame,source,w,h,key,tolerance){
    // Read only the visible crop and never enlarge source pixels for keying.
    const width=Math.max(1,Math.ceil(Math.min(source[2],w)));
    const height=Math.max(1,Math.ceil(Math.min(source[3],h)));
    let ctx=buffers.get(canvas);
    if(!ctx){
      const work=typeof OffscreenCanvas==='function'?new OffscreenCanvas(width,height):document.createElement('canvas');
      ctx=work.getContext('2d',{willReadFrequently:true});
      if(!ctx)throw Error('无法读取抠像画面，请关闭其他视频后重试。');
      buffers.set(canvas,ctx);
    }
    const buf=ctx.canvas;
    if(buf.width<width)buf.width=Math.ceil(width/64)*64;
    if(buf.height<height)buf.height=Math.ceil(height/64)*64;
    ctx.clearRect(0,0,width+1,height+1);
    ctx.drawImage(frame,...source,0,0,width,height);
    const pixels=ctx.getImageData(0,0,width,height),p=pixels.data;
    const lut=matte(tolerance),k=key==='green'?1:2;
    for(let i=0;i<p.length;i+=4){
      const other=Math.max(p[i],p[i+3-k]),c=p[i+k],keep=lut[(c<<8)|other];
      if(keep===255)continue;
      // Suppress the coloured fringe only on partially transparent edges.
      p[i+3]=p[i+3]*keep/255;
      p[i+k]=other+(c-other)*(keep/255)**2;
    }
    ctx.putImageData(pixels,0,0);
    return [buf,0,0,width,height];
  }
  function paint(ctx,frame,l,t){
    if(!frame||!l||l.hidden||!Number.isFinite(t)||t<l.start||t>=l.end)return;
    const sw=frame.videoWidth??frame.displayWidth??frame.naturalWidth??frame.width;
    const sh=frame.videoHeight??frame.displayHeight??frame.naturalHeight??frame.height;
    const {width:w,height:h}=ctx.canvas;
    if(!sw||!sh||!w||!h)return;
    const {layout,blend,key,tolerance,opacity,border,ease}={...initial,...l};
    let scale=clamp((l.strength??40)/100),alpha=clamp(opacity/100);
    const x=w*(l.x??50)/100;
    let y=h*(l.y??50)/100;
    const [bw,bh]=box(layout,w,h,sw,sh);
    const span=l.end-l.start;
    const enter=clamp((t-l.start)/Math.min(.36,span*.35));
    const leave=clamp((l.end-t)/Math.min(.24,span*.25));
    const progress=smooth(enter)*smooth(leave);
    if(ease==='fade')alpha*=progress;
    if(ease==='slide'){
      alpha*=progress;
      y+=Math.min(w,h)*.15*(1-progress);
    }
    if(ease==='pop'){
      alpha*=smooth(enter*2)*smooth(leave*1.6);
      // Settle after one small overshoot. No dependency on playback order.
      scale*=1+.48*(enter-1)**2*(3*(enter-1)+2)-.16*(1-smooth(leave));
    }
    const width=bw*scale,height=bh*scale;
    if(!(alpha>0&&width>0&&height>0)||ease==='wipe'&&!progress)return;
    const left=x-width/2,top=y-height/2,short=Math.min(width,height);
    const fit=Math.min(sw/bw,sh/bh);
    const crop=[(sw-bw*fit)/2,(sh-bh*fit)/2,bw*fit,bh*fit];
    const image=key==='none'?[frame,...crop]:keyed(ctx.canvas,frame,crop,width,height,key,tolerance);
    const rounded=(layout==='inset'||layout==='wide')&&key==='none';
    const line=short*.046*clamp(border/100);
    ctx.save();
    try{
      ctx.globalAlpha=alpha;
      ctx.globalCompositeOperation=blend==='normal'?'source-over':blend;
      ctx.imageSmoothingEnabled=true;
      if(ease==='wipe'&&progress<1){
        const mask=new Path2D();
        mask.rect(left-line,top-line,(width+2*line)*progress,height+2*line);
        ctx.clip(mask);
      }
      let path;
      if(layout==='circle'||rounded||line){
        path=new Path2D();
        if(layout==='circle')path.arc(x,y,short/2,0,Math.PI*2);
        else if(rounded&&path.roundRect)path.roundRect(left,top,width,height,short*.075);
        else path.rect(left,top,width,height);
      }
      if(path){
        ctx.save();
        try{
          ctx.clip(path);
          ctx.drawImage(...image,left,top,width,height);
        }finally{ctx.restore();}
      }else ctx.drawImage(...image,left,top,width,height);
      // Draw over the image, so even a full-frame border remains visible.
      if(line){
        ctx.globalCompositeOperation='source-over';
        ctx.lineWidth=line*2;
        ctx.strokeStyle='#fff';
        ctx.shadowColor='rgba(5,12,35,.40)';
        ctx.shadowBlur=short*.055;
        ctx.shadowOffsetY=short*.018;
        ctx.stroke(path);
      }
    }finally{ctx.restore();}
  }
  return {defaults,read,paint};
})();
