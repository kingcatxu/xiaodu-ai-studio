// Shared, fixed-resolution preview and export. No off-site images, fonts or branding.
window.PostArt=(()=>{
  'use strict';
  const width=1080, heights={'1:1':1080,'3:4':1440,'9:16':1920};
  const tones={
    ink:{base:'#10213D',top:'#0A172F',title:'#F5FCFF',body:'#CFE6F3',accent:'#7FD9FF'},
    mint:{base:'#E0F4E9',top:'#F2FAEE',title:'#063D35',body:'#164F44',accent:'#006754'},
    sunset:{base:'#FF593C',top:'#FF855B',title:'#311229',body:'#301327',accent:'#481835'},
    paper:{base:'#F8F1DE',top:'#FFF9E9',title:'#272724',body:'#34352F',accent:'#AE3929'}
  };
  const sans='"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const serif='"Songti SC","STSong","Noto Serif CJK SC",SimSun,serif';
  const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
  const graphemes=s=>segmenter?[...segmenter.segment(s)].map(item=>item.segment):Array.from(s);
  const starts=/[（「『《〈“‘【\[({]/u,ends=/[！？），。；：、…」』》〉”’】\])},.?!:;%％]/u;
  const latin=/[\da-z]/i;
  const digits=n=>String(n).padStart(2,'0');
  function face(size,heading,paper){
    return (heading?'bold ':'400 ')+size+'px '+(paper?serif:sans);
  }
  // Keep punctuation and short Latin words together. Count blank lines and
  // preserve deliberate line breaks, even when a heading has been balanced.
  function wrap(c,paragraphs,max,heading,exact=false){
    // Estimate break candidates from glyph widths, then verify full lines
    // against the shaped text. Re-run with kerning if a line no longer fits.
    const result=[],widths=new Map();
    for(const chars of paragraphs){
      const length=chars.length;
      if(!length){result.push('');continue;}
      const advances=chars.map(glyph=>{
        if(!widths.has(glyph))widths.set(glyph,c.measureText(glyph).width);
        return widths.get(glyph);
      });
      const cost=Array(length+1).fill(Infinity),next=[];
      cost[length]=0;
      for(let i=length-1;i>=0;i--){
        let used=0;
        for(let j=i+1;j<=length;j++){
          used=exact?c.measureText(chars.slice(i,j).join('')).width:used+advances[j-1];
          if(used>max)break;
          const last=j===length,ragged=(max-used)/max;
          let score=1+cost[j]+(!last||heading?ragged*ragged:0);
          if(last&&i>0&&j-i===1)score+=0.45;
          if(!last){
            if(ends.test(chars[j])||starts.test(chars[j-1]))score+=8;
            if(latin.test(chars[j])&&latin.test(chars[j-1]))score+=4;
            if(heading&&/[，。？！：；]/u.test(chars[j-1]))score-=0.18;
          }
          if(score<cost[i]){cost[i]=score;next[i]=j;}
        }
      }
      if(!Number.isFinite(cost[0]))return null;
      for(let i=0;i<length;i=next[i])result.push(chars.slice(i,next[i]).join(''));
    }
    if(!exact&&result.some(line=>c.measureText(line).width>max))return wrap(c,paragraphs,max,heading,true);
    return result;
  }
  function fit(c,title,body,theme,cover,mode,h,top,margin){
    const hasPicture=mode==='photo'||mode==='inset',textOnly=mode==='text';
    const maxWidth=width-2*margin,paper=theme==='paper';
    const reserve=textOnly?0:mode==='photo'?0.34:hasPicture?0.24:0.15;
    const target=textOnly?0:mode==='photo'?0.55:hasPicture?0.4:cover?0.43:0.35;
    const room=h-top-(hasPicture?54:66);
    let high=cover?147:109;
    const low=54;
    const bodyHigh=!title?78:cover?57:62;
    const split=s=>s?s.split('\n').map(graphemes):[];
    let titleChars=split(title);
    const bodyChars=split(body);
    // A modest size reduction can preserve an author's line break, or
    // keep a short headline's two clauses intact at the comma.
    c.font=face(high,true,paper);
    const explicit=title.includes('\n');
    if(explicit||c.measureText(title).width>maxWidth){
      const lines=explicit?title.split('\n'):title.split(/(?<=[，。？！：；])(?=.)/u);
      const sizes=lines.map(line=>c.measureText(line).width),longest=Math.max(...sizes);
      if((explicit||lines.length===2&&Math.min(...sizes)>longest/3)&&longest<=maxWidth*1.18){
        high=Math.min(high,Math.floor(high*maxWidth/longest));
        titleChars=lines.map(graphemes);
      }
    }
    let plan=null;
    for(let size=high;size>=low;size=Math.max(low,size-5)){
      const scale=(size-low)/(high-low),small=Math.round(39+(bodyHigh-39)*scale);
      if(plan&&scale<=plan.score)break;
      c.font=face(size,true,paper);
      const heading=wrap(c,titleChars,maxWidth,true);
      c.font=face(small,false,false);
      const copy=wrap(c,bodyChars,maxWidth,false);
      if(heading&&copy){
        const leading=Math.round(size*1.20),step=Math.round(small*1.47);
        const gap=heading.length&&copy.length?Math.round(26+scale*22):0;
        const used=leading*heading.length+step*copy.length+gap;
        const extra=room-used;
        const score=scale-1.65*Math.max(0,target-extra/h);
        if(extra>=reserve*h&&(!plan||score>plan.score)){
          plan={size,small,heading,copy,leading,step,gap,used,extra,score};
          if(extra>=target*h)break;
        }
      }
      if(size===low)break;
    }
    return plan;
  }
  // An oversized draft remains visible at reduced size. The caller gets
  // an explicit warning and export refuses this rendering.
  function draft(c,title,body,t,w,h){
    let y=90;
    for(const [s,size,step,head] of [[title,48,58,true],[body,32,42,false]]){
      if(!s)continue;
      c.font=face(size,head,head&&t===tones.paper);c.fillStyle=head?t.title:t.body;
      const lines=wrap(c,s.split('\n').map(graphemes),w,head)||[];
      for(const line of lines){
        if(y+step>h-30){c.fillText('…',76,y);return;}
        c.fillText(line,76,y);y+=step;
      }
      y+=25;
    }
  }
  function paintText(c,plan,t,x,y){
    const paper=t===tones.paper;
    c.textAlign='left';c.textBaseline='middle';
    c.font=face(plan.size,true,paper);c.fillStyle=t.title;
    for(const line of plan.heading){
      c.fillText(line,x,y+plan.leading/2);
      y+=plan.leading;
    }
    y+=plan.gap;
    c.font=face(plan.small,false,false);c.fillStyle=t.body;
    for(const line of plan.copy){
      c.fillText(line,x,y+plan.step/2);y+=plan.step;
    }
  }
  function gradient(c,x1,y1,x2,y2,stops){
    const g=c.createLinearGradient(x1,y1,x2,y2);
    stops.forEach((v,i)=>g.addColorStop(i/(stops.length-1),v));return g;
  }
  function disk(c,x,y,r,color,ys=1){
    // Preserve the circular sun/planet while the landscape behind it
    // grows with the amount of space left below the copy.
    c.beginPath();c.ellipse(x,y,r*Math.min(1,ys),r/Math.max(1,ys),0,0,2*Math.PI);c.fillStyle=color;c.fill();
  }
  function stroke(c,color,weight=2){c.strokeStyle=color;c.lineWidth=weight;c.stroke();}
  function fill(c,color){c.fillStyle=color;c.fill();}
  function orbit(c,index,ys){
    // Parametric wave bands and an eclipsed planet.
    const x=715+65*Math.sin(index*2),y=197;
    const glow=c.createRadialGradient(x,y,55,x,y,345);
    glow.addColorStop(0,'#589EFF');glow.addColorStop(1,'#397BFF00');
    disk(c,x,y,345,glow);
    disk(c,x,y,157,gradient(c,x-100,42,x+40,350,['#E6F8FF','#76D4FF','#4A79EF','#202F83']),ys);
    c.save();c.translate(x,y);c.rotate(-0.35);
    c.beginPath();c.ellipse(0,0,327,78,0,-0.52,Math.PI+0.28);stroke(c,'#E9FDFF',3);
    disk(c,273,44,10,'#F7FAFF');
    c.restore();
    for(let i=0;i<48;i++){
      const dy=i*8;
      c.beginPath();c.moveTo(-8,169+dy);
      c.bezierCurveTo(286,60+dy*0.35,352,545+dy*0.11,744,344+dy*0.87);
      c.bezierCurveTo(945,232+dy,1025,94+dy*1.1,1100,145+dy);
      stroke(c,i%6===0?'#AAE8FF':'#5AA5EF',i%6===0?2.7:1.4);
    }
    for(const [a,b,r] of [[90,56,4],[322,91,6],[468,33,3],[200,135,2],[949,40,5],[534,196,3]])disk(c,a,b,r,'#B7EAFF');
  }
  function foliage(c,index,ys){
    disk(c,773,214,180,'#FCD773',ys);
    c.beginPath();c.moveTo(0,327);c.bezierCurveTo(332,126,510,442,1080,127);c.lineTo(1080,560);c.lineTo(0,560);fill(c,'#9BDABC');
    c.beginPath();c.moveTo(0,368);c.bezierCurveTo(360,290,463,178,1080,372);c.lineTo(1080,560);c.lineTo(0,560);fill(c,'#2CAF89');
    c.beginPath();c.moveTo(0,338);c.bezierCurveTo(568,581,740,207,1080,278);c.lineTo(1080,560);c.lineTo(0,560);fill(c,'#006754');
    for(const [x,y,a,size,color] of [[330,526,-0.58,472,'#147D65'],[296,541,0.22,506,'#006754'],[341,530,0.87,396,'#74D0A9'],[985,577,-0.3,319,'#073E37'],[48,579,0.75,287,'#063E36']]){
      c.save();c.translate(x,y);c.rotate(a);c.scale(size/500,size/500);
      c.beginPath();c.moveTo(0,0);c.bezierCurveTo(-176,-193,-88,-390,0,-500);c.bezierCurveTo(122,-297,119,-130,0,0);fill(c,color);
      c.beginPath();c.moveTo(0,0);c.quadraticCurveTo(-31,-280,0,-482);stroke(c,'#CCF3CE',3);
      c.restore();
    }
  }
  function sunset(c,index,ys){
    const radius=333/Math.max(1,ys);
    disk(c,538,47+radius,333,'#FFE698',ys);
    for(let i=0;i<11;i++){
      c.fillStyle='#FF6842';c.fillRect(146,177+i*25,786,1+i*1.55);
    }
    for(const [bottom,y,col] of [[350,135,'#C0393D'],[413,233,'#842645'],[475,322,'#351A3A']]){
      c.beginPath();c.moveTo(-10,y);c.bezierCurveTo(330,y-17,367,bottom+136,643,bottom-30);
      c.bezierCurveTo(874,bottom-160,980,y+52,1100,y+12);c.lineTo(1100,554);c.lineTo(-10,554);fill(c,col);
    }
    for(let i=0;i<6;i++){
      c.beginPath();c.moveTo(400+i*62,536);
      c.quadraticCurveTo(601,479,660+i*9,439);stroke(c,'#FFAF67',4);
    }
  }
  function paperHills(c,index,ys){
    disk(c,339,155,112,'#C14930',ys);
    for(let layer=0;layer<4;layer++){
      c.beginPath();c.moveTo(-10,540);
      for(let x=-10;x<=1100;x+=5){
        const z=x/172+layer*1.02+index*0.15;
        const y=188+layer*82+78*Math.cos(z)+23*Math.cos(3.4*z)+5*Math.sin(17*z)+4*Math.sin(37*z);
        c.lineTo(x,y);
      }
      c.lineTo(1100,540);c.closePath();
      fill(c,gradient(c,0,100+layer*81,0,415+layer*53,[['#A6B0A1','#718781','#385650','#243F3E'][layer],'#F8F1DE']));
    }
    for(const [x,y,s] of [[645,56,20],[707,90,16],[757,34,13]]){
      c.beginPath();c.moveTo(x-s,y-s/3);c.quadraticCurveTo(x-s/4,y-s/4,x,y+s/3);c.quadraticCurveTo(x+s*0.5,y-s/4,x+s*1.2,y-s/5);stroke(c,'#272724',3);
    }
  }
  // A cut-paper horizon. The vertical scale follows the remaining blank
  // area below the copy, while the disc stays round at every aspect ratio.
  function brandHills(c,t,index,h,free){
    const extent=Math.min(free,h*.54,795);
    if(extent<=0)return;
    const scale=extent/520;
    c.save();c.translate(index%2?width:0,h-extent);c.scale(index%2?-1:1,scale);
    const key=t.color===t.base?t.title:t.color;
    const x=714+74*Math.sin(index*2),y=200;
    const radius=196*Math.min(1,scale);
    const glow=c.createRadialGradient(x,y,12,x,y,radius);
    glow.addColorStop(0,key+'79');glow.addColorStop(1,key+'00');
    if(radius>12)disk(c,x,y,radius,glow,scale);
    disk(c,x,y,166,gradient(c,0,25,0,366,[t.accent,key+'A0']),scale);
    for(let n=0;n<4;n++){
      const hill=x=>185+n*81+54*Math.sin(x/215+n*1.8+index*.7)+35*Math.cos(x/158+n+index)+18*Math.cos(x/81);
      c.beginPath();c.moveTo(0,522);
      for(let x=0;x<=width;x+=4)c.lineTo(x,hill(x));
      c.lineTo(width,522);c.closePath();
      fill(c,t.base);
      fill(c,gradient(c,0,125+n*84,0,522,[key+['40','9A','CE','FE'][n],t.accent+['05','66','A0','DD'][n]]));
      c.beginPath();
      for(let x=0;x<=width;x+=4)c.lineTo(x,hill(x));
      stroke(c,t.title+'38',2);
    }
    c.restore();
  }
  function poster(c,theme,index,h,free){
    const extent=Math.min(free,Math.round(h*0.55),790);
    c.save();c.translate(index%2?width:0,h-extent);
    c.scale(index%2?-1:1,extent/520);
    ({ink:orbit,mint:foliage,sunset,paper:paperHills})[theme](c,index,extent/520);
    c.restore();
  }
  // Fill the frame and move along the axis that actually gets cropped.
  function picture(c,image,x,y,w,h,focus){
    const iw=image.naturalWidth||image.width,ih=image.naturalHeight||image.height;
    const scale=Math.max(w/iw,h/ih);
    const offset=Number.isFinite(focus)?Math.min(100,Math.max(0,focus))/100:0.5;
    const sw=w/scale,sh=h/scale;
    c.imageSmoothingQuality='high';
    c.drawImage(image,(iw-sw)*offset,(ih-sh)*offset,sw,sh,x,y,w,h);
  }
  function folio(c,t,index,count,asPhoto){
    if(count<2)return;
    const fg=asPhoto?'#FFFFFF':t.accent;
    if(asPhoto){
      c.fillStyle=gradient(c,0,0,0,200,['#00000085','#00000000']);
      c.fillRect(0,0,width,200);
    }
    c.font='bold 32px Arial,sans-serif';c.textBaseline='middle';c.textAlign='left';
    c.fillStyle=fg;c.fillText(digits(index+1)+' / '+digits(count),76,77);
    let x=width-76;
    for(let i=count-1;i>=0;i--){
      const w=i===index?60:14;
      c.globalAlpha=i===index?1:0.42;
      c.fillRect(x-w,72,w,8);x-=w+10;
    }
    c.globalAlpha=1;
  }
  const clean=value=>String(value??'').replace(/\r\n?/g,'\n').trim();
  function draw(canvas,post,index,{image,checkOnly=false,film=false}={}){
    const page=post?.pages?.[index];
    if(!page)throw Error('这一页已移除，请重新选择。');
    const brand=window.BrandColors?.tones(post.theme);
    const theme=Object.hasOwn(tones,post.theme)?post.theme:'ink';
    const h=Object.hasOwn(heights,post.ratio)?heights[post.ratio]:1440,t=brand||tones[theme];
    const textOnly=page.layout==='text',cover=index===0;
    const source=!textOnly&&image&&image.complete!==false&&(image.naturalWidth||image.width)>0&&(image.naturalHeight||image.height)>0;
    const photo=source&&page.layout==='photo',mode=photo?'photo':textOnly?'text':source?'inset':'illustration';
    const many=post.pages.length>1;
    const top=photo?62:many?148:92,margin=76;
    const title=clean(page.title),body=clean(page.body);
    const missing=!source&&!textOnly&&(page.image||page.layout==='photo');
    const warning=missing?'请添加可用的图片，或切换到文字排版。':!title&&!body&&!source?'请添加标题、正文或图片。':'';
    // Check other pages with a 1px scratch canvas. Font metrics and fit
    // are the same as export, but no bitmap or illustration is required.
    if(!checkOnly){canvas.width=width;canvas.height=h;}
    const c=canvas.getContext('2d');
    if(!c)throw Error('浏览器暂时无法绘制图片。');
    if(!checkOnly){
      c.fillStyle=gradient(c,0,0,0,h,[t.top,t.base]);c.fillRect(0,0,width,h);
      if(theme==='paper'){
        c.fillStyle='#A8763110';
        for(let i=0;i<1300;i++)c.fillRect((i*139)%width,(i*i*29+i*31)%h,3,2);
      }
    }
    if(source&&!title&&!body){
      if(checkOnly)return {warning:''};
      picture(c,image,0,0,width,h,page.focus);
      if(!film)folio(c,t,index,post.pages.length,true);
      return {warning:''};
    }
    if(title.length>36||body.length>180)return {warning:'每页标题最多 36 字，正文最多 180 字，请拆成多页。'};
    const plan=fit(c,title,body,theme,cover,mode,h,top,margin);
    if(!plan){
      if(!checkOnly)draft(c,title,body,t,width-2*margin,h);
      return {warning:'当前仅为缩略预览。文字或换行太多，请拆成两页或改用更长的画幅。'};
    }
    if(checkOnly)return {warning};
    let start=top;
    if(photo){
      const photoHeight=Math.floor(plan.extra);
      picture(c,image,0,0,width,photoHeight,page.focus);
      start+=photoHeight;
      c.fillStyle=t.accent;c.fillRect(margin,photoHeight,84,10);
    }else if(source){
      const frameHeight=plan.extra-62;
      picture(c,image,margin,top+plan.used+40,width-2*margin,frameHeight,page.focus);
    }else if(textOnly){
      start+=Math.floor(plan.extra*(cover?0.38:0.31));
      c.fillStyle=t.accent;c.fillRect(margin,start-34,104,9);
      c.fillRect(margin,h-68,width-2*margin,2);
    }else{
      start+=Math.floor(Math.max(0,plan.extra-h*0.46)*0.38);
      if(brand)brandHills(c,t,index,h,h-start-plan.used-28);
      else poster(c,theme,index,h,h-start-plan.used-28);
    }
    if(!film)folio(c,t,index,post.pages.length,photo);
    paintText(c,plan,t,margin,start);
    return {warning};
  }
  const filename=s=>graphemes(clean(s).replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ')).slice(0,45).join('').trim()||'图文';
  function publication(post){
    const tags=(post.tags||[]).map(x=>clean(x).replace(/^[#＃]+/,'')).filter(Boolean).map(tag=>'#'+tag);
    return '\ufeff'+[clean(post.title),clean(post.caption),tags.join(' ')].filter(Boolean).join('\n\n').replace(/\n/g,'\r\n');
  }
  function png(canvas){
    return new Promise((resolve,reject)=>canvas.toBlob(
      blob=>blob?resolve(blob):reject(Error('无法生成图片，请稍后重试。')),'image/png'
    ));
  }
  async function exportPost(value,{index,loadImage,progress,ratios}={}){
    // Copy now, before decoding any pictures. A later edit must not change
    // the order, heading or caption midway through the archive.
    const post=structuredClone(value),pages=post.pages;
    if(!Array.isArray(pages)||!pages.length||pages.length>12)throw Error('请保留 1 到 12 页图文。');
    const single=index!==undefined;
    if(single&&(!Number.isInteger(index)||!pages[index]))throw Error('请重新选择要导出的页面。');
    const pack=ratios!==undefined;
    if(pack&&(single||!Array.isArray(ratios)||!ratios.length||
        ratios.some(r=>typeof r!=='string'||!Object.hasOwn(heights,r))))throw Error('请重新选择导出尺寸。');
    const sizes=pack?[...new Set(ratios)]:[post.ratio];
    const indices=single?[index]:pages.map((_,i)=>i);
    const canvas=document.createElement('canvas'),files=[],name=filename(post.title);
    if(document.fonts?.ready)await document.fonts.ready;
    try{
      for(const i of indices){
        const page=pages[i],number='第 '+(i+1)+' 页';
        let image;
        if(page.image&&page.layout!=='text'){
          try{image=await loadImage(page.image);}
          catch{throw Error(number+'的图片读取失败，请重新选择图片。');}
        }
        // Page-major traversal decodes each source once, even for three sizes.
        for(const ratio of sizes){
          const {warning}=draw(canvas,{...post,ratio},i,{image});
          if(warning)throw Error(number+'，'+(pack?ratio+' ':'')+warning);
          const blob=await png(canvas);
          const file=(pack?width+'x'+heights[ratio]+'/':'')+digits(i+1)+'.png';
          if(!single)files.push([file,new Uint8Array(await blob.arrayBuffer())]);
          progress?.(single?1:files.length,indices.length*sizes.length);
          if(single)return {blob,filename:name+'_'+file};
        }
      }
      files.push(['发布文案.txt',publication(post)]);
      const {makeZip}=await import('./douyin-data.js');
      return {blob:makeZip(files,{asBlob:true}),filename:name+(pack?'_多尺寸图文.zip':'_图文.zip')};
    }finally{canvas.width=canvas.height=1;}
  }
  return {draw,export:exportPost,heights:Object.freeze(heights)};
})();
