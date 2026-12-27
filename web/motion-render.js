'use strict';
// One deterministic painter for scrubbing, playback and export. All units other
// than time are relative to the output, including the mosaic grid and typography.
window.MotionRender=(()=>{
  const groups=['look','camera','effect','title'];
  const catalog=[
    ['cinema','电影青橙','阴影偏青，暖色更突出',8,66],
    ['amber','落日暖光','给肤色和灯光加点暖意',8,60],
    ['frost','冷冽蓝调','压低暖色，强化冷光',8,62],
    ['paper','奶油日光','提亮暗部，减轻反差',8,64],
    ['mono','银幕黑白','去除色彩，强化明暗',8,100],
    ['vintage','复古胶片','旧照片色调，四角稍暗',8,64],
    ['push','缓缓推近','从原景慢慢靠近焦点',3,58],
    ['pull','慢慢拉远','从局部回到全景',3,58],
    ['pan','横向摇镜','由左向右平移',3.5,52],
    ['rise','向上移镜','从低处抬升到高处',3.5,51],
    ['punch','快速推近','突然靠近，稍停再回落',1.2,55],
    ['drift','环绕微移','围绕焦点小幅移动',4,43],
    ['leak','胶片漏光','暖光扫过镜头',2,67],
    ['prism','轮廓色差','边缘短暂分出红蓝两色',1.4,55],
    ['spot','聚光灯','压暗焦点外的区域',3,64],
    ['blur','柔焦','柔化细节，保留底色',2.5,60],
    ['mosaic','局部打码','调位置和范围，逐段核对遮挡',3,65],
    ['vignette','暗角','让画面边缘变暗',5,62],
    ['pop','弹出强调','有弹性的醒目大字',2,60],
    ['type','逐字出现','像打字一样逐字显示',3,50],
    ['bar','色条扫入','横向揭开实色标题条',2.5,60],
    ['cinematic','电影片名','缓缓拉开，细线收边',3.5,60],
    ['marker','荧光划线','用彩色笔划出重点',2.5,56],
    ['tag','圆角标签','圆角底牌从下方滑入',2.5,56]
  ].map(([id,label,desc,duration,strength],i)=>Object.freeze({id,label,group:groups[Math.floor(i/6)],desc,duration,strength}));
  Object.freeze(catalog);
  const byId=new Map(catalog.map(k=>[k.id,k]));
  const clamp=x=>Math.max(0,Math.min(1,x));
  const fraction=(x,d)=>clamp((Number.isFinite(x)?x:d)/100);
  const ease=x=>{const t=clamp(x);return t*t*(3-2*t);};
  const mix=(a,b,t)=>a+(b-a)*t;
  const scratch=new WeakMap();
  function buffer(ctx,w,h,slot){
    let bank=scratch.get(ctx.canvas);
    if(!bank){bank=new Map();scratch.set(ctx.canvas,bank);}
    let p=bank.get(slot);
    if(!p){
      const c=typeof OffscreenCanvas==='function'?new OffscreenCanvas(w,h):document.createElement('canvas');
      p=c.getContext('2d',{alpha:false});
      if(!p)throw Error('当前设备无法绘制动效，请换浏览器再试。');
      bank.set(slot,p);
    }
    if(p.canvas.width!==w)p.canvas.width=w;
    if(p.canvas.height!==h)p.canvas.height=h;
    return p;
  }
  function layersAt(layers,time){
    const active={camera:[],look:[],effect:[],title:[]};
    if(!Number.isFinite(time)||!Array.isArray(layers))return active;
    for(const layer of layers){
      const item=byId.get(layer?.id);
      if(!item)continue;
      const {start,end,id}=layer;
      if(!Number.isFinite(start)||!Number.isFinite(end)||time<start||time>=end)continue;
      const k=fraction(layer.strength,item.strength);
      if(!k)continue;
      const text=typeof layer.text==='string'?layer.text.trim():'';
      if(item.group==='title'&&!text)continue;
      const x=fraction(layer.x,50),y=fraction(layer.y,item.group==='title'?70:50);
      const color=typeof layer.color==='string'&&/^#[0-9a-f]{6}$/i.test(layer.color)?layer.color:'#ffda57';
      const t=(time-start)/(end-start),fade=Math.min(.18/(end-start),.24);
      active[item.group].push({id,x,y,t,k,color,text,opacity:ease(t/fade)*ease((1-t)/fade)});
    }
    return active;
  }
  // Compose crops in display space. Offset never exceeds the overscan, even
  // when two camera moves share a frame or their anchor is on the very edge.
  function crop(moves){
    let scale=1,dx=0,dy=0;
    for(const r of moves){
      const p=ease(r.t);
      let {x,y,k}=r;
      switch(r.id){
        case 'push':k*=.64*p;break;
        case 'pull':k*=.64*(1-p);break;
        case 'punch':k*=.54*ease(r.t/.2)*ease((1-r.t)/.48);break;
        case 'pan':k*=.44;x=mix(x*.46,.54+x*.46,p);break;
        case 'rise':k*=.44;y=mix(.54+y*.46,y*.46,p);break;
        case 'drift':
          k*=.31;
          x=x*.58+.21+.21*Math.sin(2*Math.PI*r.t);
          y=y*.58+.21+.21*Math.cos(2*Math.PI*r.t);
          break;
      }
      k=Math.max(0,Math.min(k,3/scale-1));
      dx=dx*(1+k)+x*k;dy=dy*(1+k)+y*k;scale*=1+k;
    }
    return {dx,dy,scale};
  }
  function tint(ctx,color,alpha,mode='source-over'){
    if(!alpha)return;
    ctx.save();
    ctx.globalCompositeOperation=mode;ctx.globalAlpha=clamp(alpha);
    ctx.fillStyle=color;ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);
    ctx.restore();
  }
  function gradeFilter(looks){
    return looks.map(({id,k})=>{
      switch(id){
        case 'cinema':return 'contrast('+(1+.22*k)+') saturate('+(1+.24*k)+')';
        case 'amber':return 'sepia('+(.38*k)+') saturate('+(1+.21*k)+')';
        case 'frost':return 'saturate('+(1-.37*k)+') contrast('+(1+.12*k)+')';
        case 'paper':return 'brightness('+(1+.18*k)+') contrast('+(1-.16*k)+') saturate('+(1-.17*k)+')';
        case 'mono':return 'grayscale('+k+') contrast('+(1+.24*k)+')';
        case 'vintage':return 'sepia('+(.55*k)+') contrast('+(1-.15*k)+') saturate('+(1-.2*k)+')';
      }
    }).join(' ');
  }
  function vignette(ctx,x,y,k){
    const {width:w,height:h}=ctx.canvas;
    const radius=Math.hypot(w*Math.max(x,1-x),h*Math.max(y,1-y));
    const g=ctx.createRadialGradient(w*x,h*y,0,w*x,h*y,radius);
    g.addColorStop(0,'#02021500');g.addColorStop(.42,'#02021512');g.addColorStop(1,'#020215');
    tint(ctx,g,.92*k);
  }
  function grade(ctx,looks){
    for(const {id,k} of looks){
      switch(id){
        case 'cinema':
          tint(ctx,'#084761',.42*k,'screen');
          tint(ctx,'#ffa861',.42*k,'soft-light');break;
        case 'amber':tint(ctx,'#ffa861',.75*k,'soft-light');break;
        case 'frost':tint(ctx,'#2e87e6',.61*k,'soft-light');break;
        case 'paper':tint(ctx,'#fff2df',.16*k,'screen');break;
        case 'mono':tint(ctx,'#777777',k,'color');break;
        case 'vintage':
          tint(ctx,'#5e3557',.39*k,'screen');
          tint(ctx,'#e99857',.52*k,'soft-light');
          vignette(ctx,.5,.48,k*.67);break;
      }
    }
  }
  function effect(ctx,r){
    const {width:w,height:h}=ctx.canvas,d=Math.min(w,h),{id,x,y,k,t,opacity}=r;
    const a=k*opacity;
    if(!a&&id!=='mosaic')return;
    if(id==='leak'){
      const cx=w*clamp(x+.58*(ease(t)-.5)),cy=h*clamp(y+.16*Math.cos(t*Math.PI));
      const g=ctx.createRadialGradient(cx,cy,0,cx,cy,d*.86);
      g.addColorStop(0,'#fff3b9');g.addColorStop(.3,'#ff9944c0');
      g.addColorStop(.67,'#ff4b3e62');g.addColorStop(1,'#e6295300');
      tint(ctx,g,a*.93,'screen');
    }else if(id==='spot'){
      const g=ctx.createRadialGradient(w*x,h*y,0,w*x,h*y,d*(.62-.23*k));
      g.addColorStop(0,'#02051a00');g.addColorStop(.52,'#02051a00');g.addColorStop(1,'#02051a');
      tint(ctx,g,a*.86);
    }else if(id==='vignette'){
      vignette(ctx,x,y,a);
    }else if(id==='blur'){
      // A small intermediate raster also works without CanvasRenderingContext2D.filter.
      const size=1+d*('filter' in ctx ? .012 : .034)*k;
      const b=buffer(ctx,Math.max(1,Math.round(w/size)),Math.max(1,Math.round(h/size)),id);
      b.imageSmoothingQuality='high';
      b.drawImage(ctx.canvas,0,0,b.canvas.width,b.canvas.height);
      if('filter' in b){
        b.save();b.filter='blur(1.6px)';b.drawImage(b.canvas,0,0);b.restore();
      }
      ctx.save();ctx.globalAlpha=opacity*(1-(1-k)**3);ctx.imageSmoothingEnabled=true;
      ctx.imageSmoothingQuality='high';
      ctx.drawImage(b.canvas,0,0,w,h);ctx.restore();
    }else if(id==='mosaic'){
      // Keep the grid fully opaque from the first to last active frame.
      const side=Math.max(1,Math.round(d*(.08+.5*k)));
      const bx=Math.round(x*w-side/2),by=Math.round(y*h-side/2);
      const left=Math.max(0,bx),top=Math.max(0,by),width=Math.min(w,bx+side)-left,height=Math.min(h,by+side)-top;
      if(!width||!height)return;
      const block=Math.max(2,d*(.01+.045*k));
      const b=buffer(ctx,Math.max(1,Math.round(width/block)),Math.max(1,Math.round(height/block)),id);
      b.drawImage(ctx.canvas,left,top,width,height,0,0,b.canvas.width,b.canvas.height);
      ctx.save();ctx.imageSmoothingEnabled=false;
      ctx.drawImage(b.canvas,left,top,width,height);ctx.restore();
    }else if(id==='prism'){
      const delta=d*.024*a*(.46+.54*Math.sin(Math.PI*t));
      const b=buffer(ctx,w,h,id);
      b.drawImage(ctx.canvas,0,0,w,h);
      tint(b,'#ff0000',1,'multiply');tint(ctx,'#00ffff',1,'multiply');
      ctx.save();ctx.globalCompositeOperation='lighter';
      ctx.drawImage(b.canvas,-delta,-delta*.3,w+2*delta,h+.6*delta);ctx.restore();
    }
  }

  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
  const glyphs=s=>segmenter?Array.from(segmenter.segment(s),part=>part.segment):Array.from(s);
  const font=size=>'800 '+size+'px "Microsoft YaHei","PingFang SC","Noto Sans SC",sans-serif';
  function layout(ctx,text,w,h,k){
    let px=Math.min(w,h)*(.066+k*.064);
    ctx.font=font(100);
    const lines=[];
    for(const row of text.split(/\r?\n/)){
      let line='';
      for(const char of glyphs(row.trim())){
        if(line&&ctx.measureText(line+char).width*.01*px>w*.78&&!/^[，。！：？、.,!?”》）]/u.test(char)){
          lines.push(line);line='';
        }
        line+=char;
      }
      if(line.trim())lines.push(line.trim());
    }
    if(!lines.length)return null;
    const longest=Math.max(...lines.map(s=>ctx.measureText(s).width));
    px=Math.min(px,w*.78*100/Math.max(1,longest),h*.58/(lines.length*1.28));
    ctx.font=font(px);
    const width=Math.max(...lines.map(s=>ctx.measureText(s).width));
    return {px,width,lines,height:lines.length*px*1.28};
  }
  function ink(color){
    const [r,g,b]=color.slice(1).match(/../g).map(s=>parseInt(s,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
    return r*.2126+g*.7152+b*.0722>.21?'#101325':'#ffffff';
  }
  function box(ctx,x,y,w,h,r){
    if(ctx.roundRect){
      ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();
    }else ctx.fillRect(x,y,w,h);
  }
  function title(ctx,r){
    const {id,x,y,k,t,color,text,opacity}=r;
    if(!opacity)return;
    const {width:w,height:h}=ctx.canvas;
    const block=layout(ctx,text,w,h,k);
    if(!block)return;
    const {lines,px,width,height}=block;
    const entry=ease(t/.25),exit=ease((1-t)/.17);
    const pad=Math.min(w*.065,px*.58),bw=width+pad*2,bh=height+px*.4;
    const safe=(n,a)=>Math.max(a,Math.min(n,1-a));
    const tx=w*safe(x,bw*.5/w+.022),ty=h*safe(y,bh*.5/h+.046);
    ctx.save();
    ctx.translate(tx,ty);
    ctx.globalAlpha=opacity;
    let fg='#fff',edge=true;
    if(id==='pop'){
      const s=.74+.26*ease(t/.2)+.055*Math.sin(Math.PI*clamp((t-.14)/.19));
      ctx.scale(s,s);fg=color;
    }else if(id==='bar'){
      ctx.beginPath();ctx.rect(-bw/2,-bh/2,bw*entry,bh);ctx.clip();
      ctx.fillStyle=color;box(ctx,-bw/2,-bh/2,bw,bh,px*.1);
      fg=ink(color);edge=false;
    }else if(id==='tag'){
      ctx.translate(0,(1-entry)*px*.28);
      ctx.fillStyle='#080d23e8';box(ctx,-bw/2,-bh/2,bw,bh,px*.36);
      ctx.fillStyle=color;box(ctx,-bw/2+.17*px,-height*.32,px*.094,height*.64,px*.047);
      edge=false;
    }else if(id==='cinematic'){
      const s=.90+.10*ease(t);
      ctx.scale(s,s);
      ctx.fillStyle=color;
      const size=(.28+.51*entry)*width*exit;
      ctx.fillRect(-size/2,height*.5+px*.035,size,px*.043);
      ctx.fillRect(-size/2,-height*.5-px*.078,size,px*.043);
    }
    ctx.lineJoin='round';ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.lineWidth=px*(id==='cinematic'?.045:.095);
    ctx.strokeStyle='#080b17cc';
    let remaining=id==='type'?Math.ceil(glyphs(lines.join('')).length*clamp(t/.62)):Infinity;
    for(let i=0;i<lines.length;i++){
      const line=lines[i],baseline=(i-(lines.length-1)/2)*px*1.28;
      const lineWidth=ctx.measureText(line).width;
      if(id==='marker'){
        const amount=ease(t*3.1*lines.length-i);
        ctx.fillStyle=color;
        ctx.fillRect(-lineWidth/2-px*.1,baseline+px*.17,(lineWidth+.2*px)*amount,px*.38);
      }
      let word=line,cx=0;
      if(id==='type'){
        const letters=glyphs(line);
        word=letters.slice(0,remaining).join('');
        remaining-=letters.length;
        const current=ctx.measureText(word).width;
        cx=(current-lineWidth)/2;
        if(remaining<0||i===lines.length-1&&t<.78){
          ctx.fillStyle=color;
          ctx.fillRect(-lineWidth/2+current+px*.062,baseline-px*.46,px*.08,px*.91);
        }
      }
      if(edge){
        ctx.shadowBlur=.11*px;ctx.shadowColor='#06081ec0';ctx.shadowOffsetY=.05*px;
        ctx.strokeText(word,cx,baseline);
        ctx.shadowBlur=ctx.shadowOffsetY=0;ctx.shadowColor='transparent';
      }
      ctx.fillStyle=fg;
      ctx.fillText(word,cx,baseline);
      if(remaining<=0)break;
    }
    ctx.restore();
  }
  function paint(ctx,source,seconds,layers){
    const {width:w,height:h}=ctx.canvas;
    const active=layersAt(layers,seconds),{scale,dx,dy}=crop(active.camera);
    ctx.save();
    try{
      ctx.setTransform(1,0,0,1,0,0);
      ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;ctx.imageSmoothingEnabled=true;
      ctx.shadowColor='transparent';ctx.shadowOffsetX=ctx.shadowOffsetY=ctx.shadowBlur=0;
      const filtered='filter' in ctx;
      if(filtered)ctx.filter=active.look.length?gradeFilter(active.look):'none';
      ctx.drawImage(source,-w*dx,-h*dy,w*scale,h*scale);
      if(filtered)ctx.filter='none';
      grade(ctx,active.look);
      for(const r of active.effect)effect(ctx,r);
      for(const r of active.title)title(ctx,r);
    }finally{ctx.restore();}
  }
  return Object.freeze({catalog,paint});
})();
