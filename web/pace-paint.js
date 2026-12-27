'use strict';
// One deterministic compositor for preview, seeking and encoding. Cue boundaries
// use source seconds. Continuous camera moves use output seconds.
window.PacePaint=(()=>{
  const catalog=rows=>rows.map(([id,label,desc])=>({id,label,desc}));
  const effects=catalog([
    ['none','原画','只调节奏，不改画面。'],
    ['focus','对白推镜','问句和数字出现时轻推近。没有字幕时缓慢推进。'],
    ['trails','边缘拖影','速度变化越大，两侧的拖影越明显，中间保持清楚。'],
    ['glow','暖光胶片','亮处透出暖光，画面边缘有柔和漏光。'],
    ['sway','跟拍律动','像手持相机一样轻轻跟拍，快放时动作更明显。']
  ]);
  const captions=catalog([
    ['none','不加字幕','原片已有字时选这项，避免叠字。'],
    ['highlight','逐字点亮','按每句时长估算进度，读到的字依次变色。'],
    ['pop','重点弹出','数字或重点词轻轻放大，其他字保留白色。'],
    ['box','深色底条','给字幕垫一层深色，亮背景也能看清。'],
    ['clean','白字描边','白字配深色描边，不加动画。']
  ]);
  const clamp=(n,lo=0,hi=1)=>Math.max(lo,Math.min(hi,n));
  const smooth=t=>{const v=clamp(t);return v*v*(3-2*v);};
  const temp=new WeakMap();
  function surface(ctx,w,h){
    const scale=Math.min(1,640/Math.max(w,h)),width=Math.round(w*scale),height=Math.round(h*scale);
    let c=temp.get(ctx);
    if(!c){
      const canvas=typeof OffscreenCanvas==='function'?new OffscreenCanvas(width,height):document.createElement('canvas');
      c=canvas.getContext('2d');
      temp.set(ctx,c);
    }
    if(c.canvas.width!==width||c.canvas.height!==height){
      c.canvas.width=width;c.canvas.height=height;
    }
    c.clearRect(0,0,width,height);
    return c;
  }
  function trails(ctx,source,w,h,seconds,rate,strength){
    const c=surface(ctx,w,h),a=c.canvas.width,b=c.canvas.height;
    const speed=clamp(Math.abs(rate-1)*1.4),k=.38+.55*speed+.06*Math.sin(seconds*2.1);
    const stretch=(.08+.2*k)*strength;
    c.save();
    for(let j=4;j>=1;j--){
      const dw=a*j*.25*stretch,dh=b*j*.075*stretch;
      c.globalAlpha=.27;
      c.drawImage(source,-dw/2,-dh/2,a+dw,b+dh);
    }
    c.globalCompositeOperation='destination-in';
    c.globalAlpha=1;
    const mask=c.createLinearGradient(0,0,a,0);
    for(const [p,color] of [[0,'#fff'],[.34,'#fff0'],[.66,'#fff0'],[1,'#fff']])mask.addColorStop(p,color);
    c.fillStyle=mask;c.fillRect(0,0,a,b);c.restore();
    ctx.globalAlpha=clamp(strength*(.7+k*.55));
    ctx.drawImage(c.canvas,0,0,w,h);
  }
  function glow(ctx,source,w,h,seconds,strength){
    // Blur a smaller copy. Use screen so the lights lift highlights without
    // painting an opaque patch over the image.
    const c=surface(ctx,w,h),a=c.canvas.width,b=c.canvas.height;
    c.save();
    if('filter'in c)c.filter='contrast(1.45) brightness(.83) sepia(.6) blur('+Math.max(1,a*.012)+'px)';
    c.drawImage(source,0,0,a,b);c.restore();
    ctx.globalCompositeOperation='screen';ctx.globalAlpha=strength*.25;
    ctx.drawImage(c.canvas,0,0,w,h);
    const x=(-.1+.11*Math.sin(seconds*.86))*w,y=(.32+.36*Math.sin(seconds*.71))*h;
    const g=ctx.createRadialGradient(x,y,0,x,y,w*.85);
    g.addColorStop(0,'#ffad55');g.addColorStop(.39,'#ff583aa8');g.addColorStop(1,'#d7233300');
    ctx.globalAlpha=strength*(.39+.08*Math.cos(seconds*1.7));ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
  }
  function frame(ctx,source,w,h,fx,strength,t,elapsed,map,cue){
    const rate=clamp(map?.speedAt?.(t)??1,.5,2.5);
    if(fx==='sway'&&strength){
      const power=strength*(.53+.47*clamp(rate-1));
      const dx=.019*Math.sin(elapsed*3.6)*power,dy=.013*Math.cos(elapsed*4.7)*power;
      const turn=.019*power*Math.sin(elapsed*2.25);
      const overscan=1+2*Math.max(Math.abs(dx),Math.abs(dy));
      const z=overscan*(1+Math.max(w/h,h/w)*Math.abs(Math.sin(turn)));
      ctx.translate(w*(.5+dx),h*(.5+dy));ctx.rotate(turn);
      ctx.drawImage(source,-w*z/2,-h*z/2,w*z,h*z);
    }else if(fx==='focus'&&strength){
      let push=0;
      if(cue){
        const span=cue.end-cue.start,progress=(t-cue.start)/span;
        const emphasis=/[0-9万亿百千？！?!]/u.test(cue.text)?1:.42;
        push=.063*emphasis*clamp(span/(1.3*rate))*smooth(progress/.56)*smooth((1-progress)/.44);
      }
      const travel=clamp(t/(map?.duration||8));
      const k=strength*(.042*smooth(travel)+push);
      ctx.drawImage(source,-.5*w*k,-.42*h*k,w*(1+k),h*(1+k));
    }else{
      ctx.drawImage(source,0,0,w,h);
      if(fx==='trails'&&strength)trails(ctx,source,w,h,elapsed,rate,strength);
      if(fx==='glow'&&strength)glow(ctx,source,w,h,elapsed,strength);
    }
  }

  // Cues supplied by TranscriptCut are ordered, non-overlapping, in seconds.
  function cueAt(cues,t){
    let lo=0,hi=cues.length;
    while(lo<hi){
      const mid=(lo+hi)>>1;
      if(cues[mid].end<=t)lo=mid+1;else hi=mid;
    }
    const cue=cues[lo];
    return cue&&cue.start<=t&&t<cue.end?cue:null;
  }
  const segment=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
  const chars=s=>segment?Array.from(segment.segment(s),x=>x.segment):Array.from(s);
  const font=px=>'800 '+px+'px "Microsoft YaHei","PingFang SC","Noto Sans CJK SC",sans-serif';
  const cache=new WeakMap();
  function linesOf(text,measure,limit){
    const lines=[];
    for(const line of text.split(/\r?\n/)){
      const units=chars(line.trim());
      let pos=0,remaining=units.reduce((n,unit)=>n+measure(unit),0);
      while(pos<units.length){
        let end=pos,best=pos,width=0,balanced=pos,cost=Infinity;
        while(end<units.length){
          const unit=units[end],next=units[end+1]||'';
          width+=measure(unit);
          if(width>limit&&end>pos)break;
          end++;
          if(!/^[，。！？、；：,.;:!?”’》）)]/u.test(next)&&!/[“‘《（(]$/u.test(unit)&&
            !(/[A-Za-z0-9]/.test(unit)&&/^[A-Za-z0-9.%％万元]/.test(next))){
            best=end;
            // Balance the last pair of lines; a comma between clauses is
            // often a better place to breathe than the exact midpoint.
            if(remaining-width<=limit){
              const score=Math.abs(width-remaining/2)-(/[，。！？、；：,.;:!?\s]/u.test(unit)?2:0);
              if(score<cost){cost=score;balanced=end;}
            }
          }
        }
        if(end<units.length){
          if(balanced>pos)end=balanced;
          else if(best>pos+(end-pos)*.55)end=best;
        }
        for(let j=pos;j<end;j++)remaining-=measure(units[j]);
        const part=units.slice(pos,end).join('').trim();
        if(part)lines.push(part);
        pos=end;
      }
    }
    return lines;
  }
  function emphasis(text){
    // Prefer the quantity, including its unit, over an earlier question word.
    const hit=text.match(/[0-9]+(?:[,.][0-9]+)*[百千万亿]?多?(?:公里|元|家|天|年|人|笔|次|%|％)?|[一二三四五六七八九十百千万亿两]+多?(?:公里|元|家|天|年|人|笔|次)|[一二三四五六七八九十百千万亿两]+[百千万亿]多?/u)||
      text.match(/[“「][^“”「」]{1,7}[”」]|[A-Za-z]{2,8}|为什么|怎么|哪儿|关键|没想到|结果|原来|突然|到底|切记|注意/u);
    if(hit)return [hit.index,hit[0].length];
    const tail=text.match(/[\p{L}\p{N}]{1,3}[^\p{L}\p{N}]*$/u);
    if(tail)return [tail.index,tail[0].match(/^[\p{L}\p{N}]+/u)[0].length];
    return [0,chars(text)[0].length];
  }
  function prepare(ctx,w,h,text){
    const prev=cache.get(ctx);
    if(prev?.text===text&&prev.w===w&&prev.h===h)return prev;
    // Break at a fixed em size so preview and export agree on the line ends.
    ctx.font=font(100);
    const widths=new Map(),measure=s=>{
      if(!widths.has(s))widths.set(s,ctx.measureText(s).width/100);
      return widths.get(s);
    };
    let size=Math.min(w*.068,h*.071);
    const lines=linesOf(text,measure,w*.815/size);
    let count=0;
    const rows=lines.map(line=>{
      const units=chars(line),offset=count;
      count+=units.length;
      const width=measure(line);
      if(width>0)size=Math.min(size,w*.82/width);
      const [a,b]=emphasis(line);
      const left=line.slice(0,a),word=line.slice(a,a+b),right=line.slice(a+b);
      return {line,width,units,offset,left,word,right,leftW:measure(left),wordW:measure(word),
        rightW:measure(right),score:/[0-9百千万亿]/u.test(word)?2:word.length>=2?1:0};
    });
    const block={w,h,text,rows,size,count};
    cache.set(ctx,block);
    return block;
  }
  function ink(ctx,s,x,y,fill,outline){
    if(!s)return;
    if(outline){
      ctx.strokeStyle=outline;ctx.strokeText(s,x,y);
    }
    ctx.fillStyle=fill;ctx.fillText(s,x,y);
  }
  const dark='#0b1020';
  function caption(ctx,w,h,cue,t,style,color,position){
    const {rows,size,count}=prepare(ctx,w,h,cue.text);
    if(!rows.length)return;
    const progress=clamp((t-cue.start)/(cue.end-cue.start)),at=progress*count;
    // Exceptionally long cues are paged so they never cover the whole image.
    let n=0;
    while(n+2<rows.length&&at>=rows[n+2].offset)n+=2;
    const page=rows.slice(n,n+2),step=size*1.29;
    const baseline=clamp(h*position/100,h*.045+size*1.18+step*(page.length-1),h*.94-size*.48);
    const focus=page.reduce((a,b)=>b.score>a.score?b:a);
    const edge=parseInt(color.slice(1,3),16)*.299+parseInt(color.slice(3,5),16)*.587+parseInt(color.slice(5,7),16)*.114<88?'#fff':dark;
    ctx.font=font(size);ctx.textBaseline='alphabetic';ctx.textAlign='left';
    ctx.lineWidth=size*.135;ctx.lineJoin='round';
    if(style==='box'){
      const top=baseline-(page.length-1)*step-size*1.13,height=step*page.length+size*.26;
      const width=Math.max(...page.map(row=>row.width))*size+size*1.02;
      const x=(w-width)/2;
      ctx.fillStyle='rgba(9,13,25,.88)';ctx.beginPath();
      ctx.roundRect(x,top,width,height,size*.24);ctx.fill();
      ctx.fillStyle=color;ctx.beginPath();
      ctx.roundRect(x+size*.16,top+size*.25,size*.085,height-size*.5,size*.04);ctx.fill();
    }
    for(const [i,row] of page.entries()){
      const y=baseline-step*(page.length-i-1);
      const x=(w-row.width*size)/2;
      if(style==='pop'&&row===focus){
        const p=clamp((at-page[0].offset)/(page.at(-1).offset+page.at(-1).units.length-page[0].offset));
        const peak=1+.17*smooth(p/.23)*smooth((.56-p)/.33);
        const width=row.leftW+row.wordW*peak+row.rightW+.24;
        const sx=Math.min(1,w*.86/(width*size));
        ctx.save();
        ctx.translate(w/2,y-.33*size);ctx.scale(sx,1);
        const left=-width*size/2,word=left+(row.leftW+.12)*size;
        ink(ctx,row.left,left,size*.33,'#fff',dark);
        ctx.save();
        ctx.translate(word,0);ctx.scale(peak,peak);
        ink(ctx,row.word,0,size*.33,color,edge);
        ctx.restore();
        ink(ctx,row.right,word+(row.wordW*peak+.12)*size,size*.33,'#fff',dark);
        ctx.restore();
      }else if(style==='highlight'){
        const part=clamp(Math.floor(at-row.offset)+1,0,row.units.length);
        const done=row.units.slice(0,part).join('');
        const span=part===row.units.length?row.width*size:ctx.measureText(done).width;
        ink(ctx,row.line,x,y,'#fff',dark);
        if(span>0){
          ctx.save();
          ctx.beginPath();ctx.rect(x-size*.1,y-size*1.2,span+size*.1,size*1.6);ctx.clip();
          ink(ctx,row.line,x,y,color,edge===dark?null:edge);
          ctx.restore();
        }
      }else ink(ctx,row.line,x,y,'#fff',style==='box'?null:dark);
    }
  }
  function render(ctx,source,t,elapsed,options={}){
    const {map,cues=[],fx='none',subtitle='none'}=options;
    const {width:w,height:h}=ctx.canvas;
    const cue=cueAt(cues,t);
    const power=Number.isFinite(options.intensity)?clamp(options.intensity/100):.65;
    const pos=Number.isFinite(options.position)?clamp(options.position,15,85):78;
    const color=/^#[a-fA-F0-9]{6}$/.test(options.color)?options.color:'#ffe16d';
    ctx.save();
    try{
      ctx.resetTransform();ctx.globalCompositeOperation='source-over';ctx.globalAlpha=1;
      if('filter'in ctx)ctx.filter='none';
      ctx.save();
      try{frame(ctx,source,w,h,fx,power,t,elapsed,map,cue);}
      finally{ctx.restore();}
      if(options.marks?.length)window.AccentFX?.render(ctx,elapsed,map,options.marks);
      if(cue?.text&&subtitle!=='none'&&captions.some(k=>k.id===subtitle))
        caption(ctx,w,h,cue,t,subtitle,color,pos);
    }finally{ctx.restore();}
  }
  return {effects,captions,render,cueAt};
})();
