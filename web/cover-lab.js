// Private, local-only poster compositor. Platform guides are HTML, never drawn into the export.
window.XiaoduCoverLab=(()=>{
  'use strict';
  const sizes={'9:16':1920,'3:4':1440,'1:1':1080};
  const styles=['电影感','醒目黄','杂志风'];
  const positions=[92,9,54];
  const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
  const line=s=>String(s||'').replace(/\s+/gu,' ').trim();
  const segments=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'grapheme'}):null;
  const chars=s=>segments?Array.from(segments.segment(s),x=>x.segment):Array.from(s);

  function film({project:p,output:o}={}){
    const url=o?.result?.video_url;
    if(!p?.id||p.id!==o?.project_id||o.status!=='completed'||o.result?.stale||
      p.revision==null||o.result?.output_revision==null||Number(p.revision)!==Number(o.result.output_revision)||
      typeof url!=='string'||!/^\/media\/(?:outputs|uploads)\//u.test(url))return '';
    try{
      const name=decodeURIComponent(url.slice(7));
      if(/[?#%\\\u0000-\u001f]/u.test(name)||name.split('/').some(s=>!s||s==='.'||s==='..'))return '';
    }catch{return '';}
    return url;
  }

  function crop(w,h,height,focus){
    const scale=Math.max(1080/w,height/h),width=1080/scale,cut=height/scale;
    const fraction=clamp(focus/100,0,1);
    return [Math.max(0,w-width)*fraction,Math.max(0,h-cut)*fraction,width,cut];
  }
  function target(cue,duration){
    if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(cue.start)||cue.start<0||
      !Number.isFinite(cue.end)||cue.end<=cue.start||cue.start/1000>=duration)return null;
    return (cue.start/1000+Math.min(duration,cue.end/1000))/2;
  }
  // Low-resolution, on-demand comparison. Prefer detail in the middle of
  // the shot and useful lighting. A score is never treated as a subject label.
  function score(rgba,w,h){
    const luma=new Uint8ClampedArray(w*h);
    for(let i=0;i<luma.length;i++){
      const p=i*4;
      luma[i]=rgba[p]*.2126+rgba[p+1]*.7152+rgba[p+2]*.0722;
    }
    let count=0,lit=0,contrast=0,detail=0,clipped=0;
    for(let y=Math.ceil(h*.12);y<h*.80;y++){
      for(let x=Math.ceil(w*.12);x<w*.88;x++){
        const i=y*w+x,v=luma[i];
        count++;lit+=v;contrast+=v*v;
        if(v<16||v>244)clipped++;
        detail+=Math.min(90,Math.abs(4*v-luma[i-1]-luma[i+1]-luma[i-w]-luma[i+w]));
      }
    }
    const mean=lit/count;
    return detail/count+.24*Math.sqrt(Math.max(0,contrast/count-mean*mean))-.14*Math.abs(mean-120)-35*clipped/count;
  }
  function ranked(samples,duration){
    const best=[];
    for(const s of samples.slice().sort((a,b)=>b.score-a.score)){
      if(best.every(c=>Math.abs(c.at-s.at)>duration*.13))best.push(s);
      if(best.length===3)break;
    }
    return best;
  }
  const family=' "PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  function wrap(ctx,text,width,size,weight){
    ctx.font=weight+' '+size+'px'+family;
    const rows=[];
    for(const p of text.trim().split(/\r?\n/u)){
      let row='';
      for(const c of chars(p.trim())){
        if(row&&ctx.measureText(row+c).width>width){
          // Keep punctuation attached to the previous character when a line wraps.
          const prev=chars(row),lead=/^[，。？！：；、）》」』…,.!?]/u.test(c)||/[《「『（]$/u.test(row);
          const carry=lead&&prev.length>1?prev.pop():'';
          rows.push(prev.join('').trimEnd());
          row=carry;
        }
        if(row||c.trim())row+=c;
      }
      if(row)rows.push(row);
    }
    return rows;
  }
  function layout(ctx,{title,subtitle='',style=0,height,position}){
    if(!line(title))throw Error('请先写个封面标题。');
    if(title.length>1024||subtitle.length>1024||chars(title).length>60||chars(subtitle).length>38)throw Error('标题最多 60 字，副标题最多 38 字。');
    const rail=style===2?46:0;
    const width=732-rail;
    const cap=style===2?130:146;
    const manual=title.trim().split(/\r?\n/u).filter(s=>s.trim()).length;
    for(let size=cap;size>=46;size-=4){
      const heading=wrap(ctx,title,width,size,900);
      if(manual>1&&heading.length>manual&&size>96)continue;
      const small=clamp(Math.round(size*.46),38,55);
      const sub=wrap(ctx,line(subtitle),width,small,600);
      const lineH=Math.round(size*(style===1?1.32:1.17)),step=Math.round(small*1.35);
      const box=heading.length*lineH+(sub.length?sub.length*step+32:0)+48;
      if(heading.length>5||sub.length>3||box>height*.60)continue;
      const top=Math.round(height*.14+(height*.60-box)*clamp(position/100,0,1));
      return {top,heading,lineH,size,step,small,sub,box};
    }
    throw Error('这组字放不下，试试缩短标题或少换几行。');
  }
  function gradient(ctx,x,y,w,h,colors){
    const g=ctx.createLinearGradient(x,y,x+w,y+h);
    colors.forEach((v,i)=>g.addColorStop(i/(colors.length-1),v));
    return g;
  }
  function backdrop(ctx,h,style){
    const tones=[['#17364a','#135b65','#051827'],['#4c2339','#b43933','#261727'],['#f0925c','#e8b48b','#3e7680']][style];
    ctx.fillStyle=gradient(ctx,0,0,1080,h,tones);ctx.fillRect(0,0,1080,h);
    // A simple local typographic poster, also available before a film exists.
    ctx.fillStyle=style===1?'#ffa948':'#ffda98';
    ctx.beginPath();ctx.arc(style===1?300:735,h*(style===1 ? .72 : .29),200,0,Math.PI*2);ctx.fill();
    for(let i=0;i<5;i++){
      ctx.fillStyle=tones[i%3]+'bc';ctx.beginPath();ctx.moveTo(0,h);
      ctx.lineTo(0,h*(.34+i*.09));ctx.bezierCurveTo(420,h*(.39+i*.10),590,h*(.03+i*.17),1080,h*(.42+i*.08));
      ctx.lineTo(1080,h);ctx.fill();
    }
  }
  function paint(canvas,config,media,width=1080){
    const {style,focus,height:h}=config;
    canvas.width=width;canvas.height=Math.round(h*width/1080);
    const ctx=canvas.getContext('2d',{alpha:false});
    ctx.scale(width/1080,canvas.height/h);
    ctx.imageSmoothingQuality='high';
    ctx.fillStyle='#132330';ctx.fillRect(0,0,1080,h);
    if(media){
      const box=crop(media.videoWidth||media.naturalWidth,media.videoHeight||media.naturalHeight,h,focus);
      ctx.drawImage(media,...box,0,0,1080,h);
    }else backdrop(ctx,h,style);
    const {top,heading,lineH,size,step,small,sub,box}=layout(ctx,config);
    const x=style===2?144:112;
    if(style===2){
      ctx.fillStyle='#fff8eaee';ctx.fillRect(82,top-8,796,box+16);
      ctx.fillStyle='#e84e2c';ctx.fillRect(100,top+24,14,box-48);
    }else{
      ctx.fillStyle=gradient(ctx,0,top-200,0,box+400,['#06102200','#060e1e80','#051124bb','#06102200']);
      ctx.fillRect(0,0,1080,h);
    }
    ctx.textBaseline='middle';ctx.font='900 '+size+'px'+family;
    let y=top+24;
    heading.forEach((row,i)=>{
      if(style===1){
        ctx.fillStyle='#ffe557';
        ctx.fillRect(x-22,y,Math.ceil(ctx.measureText(row).width)+44,lineH-8);
      }else if(style===0){
        ctx.shadowColor='#00131ddd';ctx.shadowBlur=18*width/1080;ctx.shadowOffsetY=6*width/1080;
      }
      ctx.fillStyle=style===2?'#15313b':style===1?'#161312':i===heading.length-1?'#ffdf99':'#fff';
      ctx.fillText(row,x,y+lineH*.51,732);
      y+=lineH;
    });
    if(sub.length){
      ctx.font='600 '+small+'px'+family;y+=32;
      ctx.fillStyle=style===2?'#4e4540':'white';
      for(const row of sub){ctx.fillText(row,x,y+step*.5,732);y+=step;}
    }
  }
  function mount(root,{data,input,download,publication}){
    const url=film(input);
    root.innerHTML=`
      <div class="cl-design">
        <div class="cl-board">
          <div class="cl-print">
            <canvas role="img" aria-label="当前封面预览"></canvas>
            <div class="cl-guides" hidden aria-hidden="true"><span>标题和字幕</span></div>
          </div>
          <div class="cl-styles" role="group" aria-label="排版对比">
            ${styles.map((s,i)=>'<button type="button" data-style="'+i+'"><canvas aria-hidden="true"></canvas>'+s+'</button>').join('')}
          </div>
        </div>
        <div class="cl-bottom"><label><input type="checkbox">显示遮挡区</label><small>仅预览，不会导出</small></div>
      </div>
      <div class="cl-tools">
        <div class="cl-row cl-aspects" role="group" aria-label="封面比例">
          <strong>画幅</strong>${Object.keys(sizes).map(s=>'<button type="button" data-ratio="'+s+'">'+s+'</button>').join('')}
        </div>
        <div class="cl-sources">
          <div class="cl-row">
            <strong>底图</strong>
            <button type="button" data-source="plain">插画</button>
            <button type="button" data-source="film" ${url?'':'hidden'}>成片选帧</button>
            <button type="button" data-source="file">本机图片或视频</button>
            <input type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime" hidden aria-label="选择本机文件">
          </div>
          <div class="cl-timeline" hidden>
            <div class="cl-time"><label>选帧<input type="range" min="0" step="0.01" aria-label="选择视频画面"><output></output></label>
              <button class="cl-suggest" type="button" title="在本机比较九帧的亮度和清晰度">帮我挑帧</button>
            </div>
            <div class="cl-picks" role="group" aria-label="点选备选画面" hidden></div>
            <select aria-label="按字幕定位画面"></select>
          </div>
          <label class="cl-crop" hidden><span>取景</span><input type="range" min="0" max="100" value="50" aria-label="移动底图"></label>
        </div>
        <div class="cl-row cl-writing">
          <label for="cl-title">封面标题</label>
          <select aria-label="从现有文案取标题"></select>
        </div>
        <textarea id="cl-title" rows="2" placeholder="写一句让人想点开的标题，可手动换行"></textarea>
        <input id="cl-deck" type="text" placeholder="副标题（选填）" aria-label="副标题">
        <label class="cl-move">文字高低<input type="range" min="0" max="100" value="92" aria-label="文字位置，从上到下"></label>
        <div class="cl-tip" role="status" aria-live="polite"></div>
        <div class="cl-actions"><button type="button" class="cl-check">看效果 ↑</button><small></small><button type="button" class="cl-save">下载封面 PNG</button></div>
      </div>`;
    const $=s=>root.querySelector(s),all=s=>[...root.querySelectorAll(s)];
    const canvas=$('.cl-print canvas'),title=$('#cl-title'),sub=$('#cl-deck'),pick=$('.cl-writing select');
    const overlay=$('.cl-guides'),guides=$('.cl-bottom input'),save=$('.cl-save'),note=$('.cl-tip');
    const file=$('input[type=file]'),frag=$('.cl-timeline'),time=frag.querySelector('input'),jump=frag.querySelector('select');
    const frameAt=frag.querySelector('output'),focus=$('.cl-crop input'),position=$('.cl-move input');
    const preview=canvas.parentNode,styleNodes=all('[data-style]'),options=all('[data-ratio]'),sources=all('[data-source]');
    let choices;
    function sync(){
      choices=[['作品名称',data.title],['发布首句',line(publication().split(/\r?\n/)[0])],...data.rows.map((s,i)=>['台词 '+(i+1),s.text])];
      pick.replaceChildren(new Option('用现有文案',''));
      choices.forEach(([label,s],i)=>{if(line(s))pick.add(new Option(label+' · '+s,i));});
      if(media?.videoWidth&&source==='film'){
        const before=jump.value;
        jump.replaceChildren(new Option(data.estimated?'按字幕找画面（估时）':'按字幕找画面',''));
        data.cues.forEach((cue,i)=>{
          const at=target(cue,media.duration);
          if(at!==null&&line(cue.text))jump.add(new Option((i+1)+' · '+cue.text,at));
        });
        jump.value=before;if(jump.selectedIndex<0)jump.selectedIndex=0;
        jump.hidden=jump.length===1;
      }else jump.hidden=true;
    }
    title.value=data.title||data.rows[0]?.text||'';
    let style=0,ratio='9:16',media=null,local='',source='plain',loading=false,disposed=false,frame=0,timer;
    let revision=0,exporting=false,sourceError='',valid=false;
    const workspace=document.documentElement.dataset.spaceId;
    const live=()=>!disposed&&workspace===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed');
    function notice(text,warn=false){note.classList.toggle('cl-warn',warn);note.textContent=text;}
    function ready(){save.disabled=loading||exporting||!!frame||!valid||!live();}
    function refresh(){
      if(!live())return;
      const height=sizes[ratio];
      preview.style.setProperty('--cl-ratio',String(1080/height));
      for(const btn of options)btn.setAttribute('aria-pressed',String(btn.dataset.ratio===ratio));
      for(const [i,btn] of styleNodes.entries())btn.setAttribute('aria-pressed',String(i===style));
      for(const btn of sources)btn.setAttribute('aria-pressed',String(btn.dataset.source===source));
      $('.cl-actions small').textContent='1080 × '+height+' px';
      valid=false;
      if(loading){
        notice('正在读取画面…');ready();return;
      }
      const config={style,height,title:title.value,subtitle:sub.value,focus:focus.value,position:position.value};
      const mw=media?.videoWidth||media?.naturalWidth,mh=media?.videoHeight||media?.naturalHeight;
      $('.cl-crop').hidden=!mw||Math.abs(mw/mh-1080/height)<.001;
      $('.cl-crop span').textContent=mw/mh>1080/height?'左右取景':'上下取景';
      try{
        paint(canvas,config,media);
        let partial=false;
        styleNodes.forEach((btn,i)=>{
          const tile=btn.querySelector('canvas');
          try{paint(tile,{...config,style:i,position:i===style?position.value:positions[i]},media,216);}
          catch{partial=true;}
        });
        notice(sourceError||(partial?'其他排版有字放不下，当前封面可下载。':'只在本机制作，关闭前请下载。'),!!sourceError);
        valid=true;
      }catch(e){
        for(const b of styleNodes)b.querySelector('canvas').width=1;
        notice(e.message||'这帧暂时无法绘制，请换一帧。',true);
      }
      ready();
    }
    function schedule(){
      revision++;
      if(!frame)frame=requestAnimationFrame(()=>{frame=0;refresh();});
      ready();
    }
    const picks=$('.cl-picks'),suggestBtn=$('.cl-suggest');
    let cancelScan;
    function release(){
      clearPicks();
      clearTimeout(timer);
      if(media){
        media.onerror=media.onload=media.onloadeddata=media.onseeked=null;
        media.removeAttribute('src');media.load?.();media=null;
      }
      if(local)URL.revokeObjectURL(local);
      local='';frag.hidden=true;$('.cl-crop').hidden=true;loading=false;
    }
    function reject(){
      release();source='plain';
      sourceError='无法读取这份素材，已切回插画。请换一张图片或一段能播放的视频。';
      schedule();
    }
    function waiting(){
      clearTimeout(timer);timer=setTimeout(reject,20000);
      loading=true;schedule();
    }
    function load(type,item){
      if(!live())return;
      if(type==='file'&&(!item||!/^image\/(png|jpeg|webp)$|^video\/(mp4|webm|quicktime)$/u.test(item.type))){
        notice('请选 JPG、PNG、WebP 图片或 MP4、MOV、WebM 视频。',true);return;
      }
      release();source=type;focus.value=50;sourceError='';
      if(type==='plain'){schedule();return;}
      const video=type==='film'||item.type.startsWith('video/');
      const node=media=document.createElement(video?'video':'img');
      waiting();
      node.onerror=()=>{if(node===media)reject();};
      const show=()=>{
        if(media!==node||!live())return;
        if(video){
          if(!Number.isFinite(node.duration)||!node.videoWidth||node.duration<=0){reject();return;}
          if(node.seeking||node.readyState<2)return;
          frameAt.textContent=node.currentTime.toFixed(2)+' 秒';
          time.value=String(node.currentTime);
        }
        clearTimeout(timer);loading=false;schedule();
      };
      if(video){
        node.playsInline=true;node.muted=true;node.preload='auto';
        node.onloadeddata=()=>{
          if(media!==node||!live())return;
          frag.hidden=false;
          time.max=Math.max(0,node.duration-.01);time.value=0;
          sync();show();
        };
        node.onseeked=show;
      }else node.onload=show;
      node.src=type==='film'?url:(local=URL.createObjectURL(item));
    }
    function clearPicks(){
      cancelScan?.();picks.replaceChildren();picks.hidden=true;
    }
    function suggest(){
      if(cancelScan){cancelScan();return;}
      if(!live()||!media?.videoWidth||!Number.isFinite(media.duration)||media.duration<=0)return;
      clearPicks();
      const v=document.createElement('video'),samples=[];
      const duration=media.duration;
      let timeout;
      const finish=message=>{
        clearTimeout(timeout);
        v.onseeked=v.onloadeddata=v.onerror=null;
        v.removeAttribute('src');v.load();cancelScan=null;
        suggestBtn.textContent='帮我挑帧';
        if(live()&&message)notice(message,true);
      };
      cancelScan=()=>finish();
      const failure=()=>finish('这段视频暂时无法比较，请手动拖动选帧。');
      const next=()=>{
        if(!live()){finish();return;}
        clearTimeout(timeout);
        timeout=setTimeout(failure,12000);
        suggestBtn.textContent='停 '+samples.length+'/9';
        v.currentTime=duration*(samples.length+.5)/9;
      };
      v.onloadeddata=next;
      v.onseeked=()=>{
        if(!live()){finish();return;}
        try{
          const thumb=document.createElement('canvas');
          const w=thumb.width=120,h=thumb.height=120;
          const ctx=thumb.getContext('2d',{willReadFrequently:true});
          ctx.drawImage(v,...crop(v.videoWidth,v.videoHeight,1080,50),0,0,w,h);
          samples.push({at:v.currentTime,thumb,score:score(ctx.getImageData(0,0,w,h).data,w,h)});
          if(samples.length<9){next();return;}
          for(const sample of ranked(samples,duration)){
            const b=document.createElement('button');b.type='button';
            b.append(sample.thumb,sample.at.toFixed(2)+' 秒');
            b.addEventListener('click',()=>{jump.value='';seek(sample.at);});
            picks.append(b);
          }
          picks.hidden=false;
          finish();
          if(valid)notice('按亮度和清晰度挑了几个画面。点缩略图更换。');
        }catch{failure();}
      };
      timeout=setTimeout(failure,12000);
      suggestBtn.textContent='停 0/9';
      v.onerror=failure;v.muted=true;v.playsInline=true;v.preload='auto';v.src=media.src;
    }
    suggestBtn.addEventListener('click',suggest);
    $('.cl-check').addEventListener('click',()=>{root.scrollTop=0;guides.focus({preventScroll:true});});
    function seek(value){
      if(!live()||!media?.videoWidth||!Number.isFinite(value))return;
      waiting();media.currentTime=value;
    }
    for(const el of [title,sub,position,focus])el.addEventListener('input',schedule);
    for(const [i,button] of styleNodes.entries())button.addEventListener('click',()=>{
      if(style===i)return;
      style=i;position.value=positions[i];schedule();
    });
    for(const button of options)button.addEventListener('click',()=>{ratio=button.dataset.ratio;schedule();});
    for(const button of sources)button.addEventListener('click',()=>{
      if(button.dataset.source==='file'){file.click();return;}
      load(button.dataset.source);
    });
    file.addEventListener('change',()=>{const item=file.files[0];file.value='';if(item)load('file',item);});
    time.addEventListener('input',()=>{jump.value='';seek(Number(time.value));});
    jump.addEventListener('change',()=>{if(jump.value)seek(Number(jump.value));});
    pick.addEventListener('change',()=>{
      if(!pick.value)return;
      title.value=choices[Number(pick.value)][1];pick.value='';schedule();
    });
    guides.addEventListener('change',()=>{overlay.hidden=!guides.checked;});
    save.addEventListener('click',async()=>{
      if(!live()||save.disabled)return;
      exporting=true;ready();const token=revision;
      try{
        const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
        if(!live()||revision!==token)return;
        if(!blob)throw Error();
        download(data.filename+'_封面_'+ratio.replace(':','x')+'_'+styles[style]+'.png',blob);
        notice('已请求下载封面。遮挡提示不会出现在图片里。');
      }catch{if(live())notice('图片没能导出，请换底图再试。',true);}
      finally{exporting=false;ready();}
    });
    sync();load(url?'film':'plain');
    return {sync,dispose(){disposed=true;cancelAnimationFrame(frame);release();}};
  }
  return {mount,film,target,crop,layout,wrap,score,ranked};
})();
