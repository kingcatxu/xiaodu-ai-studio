'use strict';
// Track one textured patch in the original picture. Keep only positions and
// source timestamps. No decoded frame, template or pixel data leaves this call.
window.MotionTrack=(()=>{
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const round=x=>Math.round(x*1000)/1000;
  function at(points,t){
    if(!points?.length||!Number.isFinite(t))throw Error('没有可用的跟随位置。');
    let left=0,right=points.length-1;
    while(right-left>1){
      const mid=(left+right)>>1;
      if(points[mid].t>t)right=mid;else left=mid;
    }
    const a=points[left],b=points[right];
    const f=b.t>a.t?clamp((t-a.t)/(b.t-a.t),0,1):0;
    return {x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f};
  }

  function frame(ctx,w,h,previous){
    const rgba=ctx.getImageData(0,0,w,h).data;
    const luma=new Uint8Array(w*h);
    let delta=0,changed=0;
    for(let i=0,j=0;i<rgba.length;i+=4,j++){
      luma[j]=(77*rgba[i]+150*rgba[i+1]+29*rgba[i+2])>>8;
      if(previous&&j%13===0){
        const d=Math.abs(rgba[i]-previous[i])+Math.abs(rgba[i+1]-previous[i+1])+Math.abs(rgba[i+2]-previous[i+2]);
        delta+=d;
        if(d>90)changed++;
      }
    }
    const n=Math.ceil(luma.length/13);
    // A closer shot may keep the very same patch. Stop even if that patch
    // still matches when a large part of the remaining frame has changed.
    return {rgba,luma,cut:changed>n*.27&&delta>n*72};
  }

  // A larger window can pick up the edges of a solid block. Keep the number
  // of samples bounded, including for 4K sources.
  function template(luma,index,offsets){
    let sum=0,square=0;
    for(let i=0;i<offsets.length;i++){
      const a=luma[index+offsets[i]];
      sum+=a;square+=a*a;
    }
    const mean=sum/offsets.length,norm=Math.sqrt(Math.max(0,square-sum*mean));
    if(norm<5*Math.sqrt(offsets.length))return null;
    const v=new Float32Array(offsets.length);
    for(let i=0;i<v.length;i++)v[i]=(luma[index+offsets[i]]-mean)/norm;
    return {v,mean,norm};
  }
  function begin(luma,w,h,x,y){
    const cx=Math.round(x*(w-1)/100),cy=Math.round(y*(h-1)/100);
    const size=clamp(Math.round(Math.min(w,h)*.047),6,12);
    for(const r of [size,size*2,size*3]){
      if(r>Math.min(cx,cy,w-1-cx,h-1-cy))break;
      const offsets=[],step=r/size;
      for(let j=-r;j<=r;j+=step)for(let i=-r;i<=r;i+=step)offsets.push(j*w+i);
      const origin=template(luma,cy*w+cx,offsets);
      if(origin)return {cx,cy,dx:0,dy:0,ox:cx,oy:cy,w,h,r,offsets:new Int32Array(offsets),origin,prev:origin};
    }
    throw Error('起点太靠边或画面太平。请点在目标上纹理清楚、有明暗变化的地方。');
  }

  function step(s,luma){
    const {cx,cy,dx,dy,w,h,r,offsets,origin,prev}=s;
    const n=offsets.length;
    // Normalized correlation tolerates exposure changes. Keep the initial
    // template as a second reference so small errors cannot drift unchecked.
    function score(x,y){
      if(x<r||x>=w-r||y<r||y>=h-r)return -1;
      const index=y*w+x;
      let a=0,b=0,sum=0,square=0;
      for(let i=0;i<n;i++){
        const k=luma[index+offsets[i]];
        a+=k*prev.v[i];b+=k*origin.v[i];
        sum+=k;square+=k*k;
      }
      const norm=Math.sqrt(Math.max(0,square-sum*sum/n));
      if(norm<prev.norm*.4||norm>prev.norm*2.6||Math.abs(sum/n-prev.mean)>56)return -1;
      a/=norm;b/=norm;
      if(a<.62||b<.24)return -1;
      return .76*a+.24*b;
    }
    const reach=clamp(Math.round(Math.min(w,h)*.105),14,32);
    const px=cx+Math.round(dx),py=cy+Math.round(dy);
    let best=-1,x=cx,y=cy;
    function test(i,j){
      const value=score(i,j)-.002*Math.hypot(i-px,j-py);
      if(value>best){best=value;x=i;y=j;}
    }
    test(cx,cy);
    for(let j=py-reach;j<=py+reach;j+=2){
      for(let i=px-reach;i<=px+reach;i+=2)test(i,j);
    }
    const bx=x,by=y;
    for(let j=by-2;j<=by+2;j++)for(let i=bx-2;i<=bx+2;i++)test(i,j);
    if(best<.59)return null;
    const match=template(luma,y*w+x,offsets);
    if(!match)return null;
    // Stop on repeated patterns instead of jumping to a similar neighbour.
    for(let j=py-reach;j<=py+reach;j+=3){
      for(let i=px-reach;i<=px+reach;i+=3){
        if(Math.abs(x-i)+Math.abs(y-j)<r)continue;
        if(score(i,j)-.002*Math.hypot(i-px,j-py)>best-.035)return null;
      }
    }
    s.prev=match;
    s.dx=.65*(x-cx)+.35*dx;s.dy=.65*(y-cy)+.35*dy;
    s.cx=x;s.cy=y;
    return {x:100*(x-s.ox)/(w-1),y:100*(y-s.oy)/(h-1)};
  }

  async function follow(file,{start,end,x,y,signal=new AbortController().signal,progress=()=>{}}={}){
    signal.throwIfAborted();
    if(!file?.size||file.size>240*1048576)throw Error('请选择 240 MB 以内的视频。');
    if(![x,y].every(a=>Number.isFinite(a)&&a>=0&&a<=100))throw Error('请先点一下画面里的目标。');
    const span=end-start;
    if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||end>300||span<.19999||span>12.00001)
      throw Error('一次跟随 0.2 到 12 秒，请先调整图层起止时间。');
    const times=[];
    let input,canvas;
    function dispose(){input?.dispose();input=null;}
    try{
      progress(0);signal.throwIfAborted();
      const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
      signal.throwIfAborted();
      input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
      signal.addEventListener('abort',dispose,{once:true});
      const track=await input.getPrimaryVideoTrack();
      if(!track||!await track.canDecode())throw Error('无法解码这条视频，请试试新版 Chrome 或 Edge 和 H.264 的 MP4。');
      const first=await track.getFirstTimestamp(),last=await track.computeDuration();
      if(!Number.isFinite(first+last)||first>=end||end>last+.12)throw Error('所选时间超出视频画面范围，请缩短片段。');
      signal.throwIfAborted();
      const count=Math.ceil(span*12);
      for(let i=0;i<=count;i++)times.push(clamp(start+i*span/count,first,Math.min(end-.000001,last-.000001)));
      const samples=new lib.VideoSampleSink(track);
      canvas=document.createElement('canvas');
      let prev,s,ctx,i=0,stopped=false;
      const points=[];
      for await(const sample of samples.samplesAtTimestamps(times)){
        try{
          signal.throwIfAborted();
          if(!sample)throw Error('读不到这一帧，请缩短片段后再试。');
          if(!s){
            const f=Math.min(1,384/Math.max(sample.displayWidth,sample.displayHeight));
            canvas.width=Math.round(sample.displayWidth*f);canvas.height=Math.round(sample.displayHeight*f);
            if(Math.min(canvas.width,canvas.height)<32)throw Error('画面太小，无法跟随目标。');
            ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true});
            if(!ctx)throw Error('无法读取画面，请关闭其他视频后再试。');
          }
          const {width:w,height:h}=canvas;
          sample.draw(ctx,0,0,w,h);
          const {luma,rgba,cut}=frame(ctx,w,h,prev);
          prev=rgba;
          if(!s){
            s=begin(luma,w,h,x,y);
            points.push({t:start,x,y});
          }else{
            const offset=!cut&&step(s,luma);
            if(!offset){stopped=true;break;}
            const t=Math.min(end,round(Math.max(start,sample.timestamp)));
            if(t>points.at(-1).t)
              points.push({t,x:round(clamp(x+offset.x,0,100)),y:round(clamp(y+offset.y,0,100))});
          }
          progress(Math.round(++i/times.length*99));
        }finally{sample?.close();}
        if(i%6===0)await new Promise(r=>setTimeout(r,0));
        signal.throwIfAborted();
      }
      signal.throwIfAborted();
      if(!stopped&&i!==times.length)throw Error('视频未读取完整，请缩短片段重试。');
      if(points.length<2||stopped&&points.at(-1).t-start<.19999)
        throw Error('很快就切镜或跟丢了。请从镜头内轮廓更清楚的位置开始。');
      if(!points.some(p=>Math.hypot(p.x-x,p.y-y)>.45))
        throw Error('没有看到明显移动。请在会移动的物体上重新选点。');
      if(!stopped&&points.at(-1).t<end)points.push({...points.at(-1),t:end});
      progress(100);signal.throwIfAborted();
      return {points,stopped};
    }catch(e){
      signal.throwIfAborted();
      if(/[\u4e00-\u9fff]/u.test(e.message||''))throw e;
      throw Error('跟随失败，请换一段画面，或试试新版 Chrome 和 Edge。');
    }finally{
      signal.removeEventListener('abort',dispose);dispose();
      if(canvas)canvas.width=canvas.height=1;
    }
  }
  return {at,follow};
})();
