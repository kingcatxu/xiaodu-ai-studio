// Frame cards stay local. The 1080×1440 canvas is shared by preview and download.
window.VideoCards=(()=>{
  'use strict';
  const maxPages=12,mb=1024*1024,W=1080,H=1440;
  const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
  const time=t=>{const ticks=Math.round(t*100);return Math.floor(ticks/6000)+':'+(ticks%6000/100).toFixed(2).padStart(5,'0');};
  const pad=n=>String(n).padStart(2,'0');
  const themes=[['杂志','#f7f3eb','#172029','#ec603d'],['夜幕','#131b32','#fff9ee','#ffce76'],['电影','#000','#fff','#fff']];
  function plan(duration,ranges){
    if(!Number.isFinite(duration)||duration<.2||duration>300)throw Error('视频长度需在 0.2 秒到 5 分钟之间。');
    if(!ranges?.length){
      const count=Math.min(6,Math.ceil(duration/2));
      ranges=Array.from({length:count},(_,i)=>({start:i*duration/count,end:(i+1)*duration/count}));
    }
    if(!Array.isArray(ranges)||ranges.length>maxPages)throw Error('一次最多 12 张，请先选出想做图文的镜头。');
    return ranges.map(({start,end},i)=>{
      if(!Number.isFinite(start)||!Number.isFinite(end)||start<0||start>=duration||end<=start||end>duration+.02)throw Error('第 '+(i+1)+' 镜的时间超出视频范围。');
      const sample=(start+Math.min(duration,end))/2;
      return Math.round(sample*1000)/1000;
    });
  }
  function parse(raw,duration){
    const rows=window.TranscriptCut.parse(raw);
    if(!rows.some(c=>c.start<duration))throw Error('字幕和这段视频的时间没有重合。');
    return rows.map(c=>({...c,text:c.text.replace(/\s+/g,' ').trim()}));
  }
  function match(cues,t){
    const cue=cues.find(c=>c.start<=t&&c.end>t);
    if(!cue)return '';
    // Never silently truncate a sentence or complete it with invented words.
    return cue.text.length<=48?cue.text:'';
  }
  function titleOf(item,cues){
    return item.manual?item.text:match(cues,item.t);
  }
  function layout(measure,text,maxWidth,maxHeight){
    const chars=Array.from(text.replace(/\s+/g,' ').trim());
    for(let size=97;size>=32;size-=2){
      const lines=[];let part='';
      for(const c of chars){
        if(part&&measure(part+c,size)>maxWidth){
          if(/^[，。；、？：！,.:?!】）”]$/.test(c)&&Array.from(part).length>1){
            const a=Array.from(part),last=a.pop();lines.push(a.join(''));part=last;
          }else{lines.push(part.trimEnd());part='';}
        }
        if(part||c!==' ')part+=c;
      }
      if(part)lines.push(part);
      const height=Math.round(size*1.25);
      if(lines.length*height<=maxHeight&&lines.every(s=>measure(s,size)<=maxWidth))return {size,lines,height};
    }
    throw Error('这一页标题太长，请精简后再下载。');
  }
  function crop(iw,ih,w,h,focus){
    const scale=Math.max(w/iw,h/ih),sw=w/scale,sh=h/scale;
    return [(iw-sw)*focus,(ih-sh)*focus,sw,sh];
  }
  function paint(canvas,item,theme){
    const ctx=canvas.getContext('2d',{alpha:false});
    const [,bg,fg,accent]=themes[theme],film=theme===2,src=item.frame;
    ctx.imageSmoothingQuality='high';
    const text=item.text.trim();
    const font=size=>{ctx.font='bold '+size+'px "Microsoft YaHei","PingFang SC",system-ui,sans-serif';};
    const {lines,size,height}=layout((s,n)=>{font(n);return ctx.measureText(s).width;},text,W-154,345);
    const block=lines.length*height;
    const photoH=text&&!film?H-Math.max(338,block+146):H;
    const padX=text&&!film?36:0;
    ctx.fillStyle=bg;ctx.fillRect(0,0,W,H);
    ctx.drawImage(src,...crop(src.width,src.height,W-2*padX,photoH-padX,item.focus),padX,padX,W-2*padX,photoH-padX);
    if(!text)return;
    if(film){
      const shade=ctx.createLinearGradient(0,H-block-460,0,H);
      shade.addColorStop(0,'rgba(7,10,20,0)');shade.addColorStop(.57,'#070a14');shade.addColorStop(1,'#070a14');
      ctx.fillStyle=shade;ctx.fillRect(0,0,W,H);
    }
    const top=film?H-104-block:photoH+(H-photoH-block)/2+12;
    if(!film){
      ctx.fillStyle=accent;ctx.fillRect(77,top-31,84,9);
    }
    ctx.fillStyle=fg;ctx.textBaseline='middle';font(size);
    lines.forEach((s,i)=>ctx.fillText(s,77,top+height*(i+.49)));
  }
  const formats=/\.(mp4|webm|mov|m4v)$/i,subtitle=/\.(srt|vtt)$/i;
  function open(opts={}){
    const home=document.documentElement.dataset.spaceId;
    const valid=()=>home===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!opts.valid||opts.valid());
    if(!valid()||document.querySelector('#videoCards'))return;
    const back=document.activeElement,d=document.createElement('dialog');
    d.id='videoCards';d.setAttribute('aria-labelledby','vcHeading');
    const q=s=>d.querySelector(s),icon=k=>opts.icon?.(k)||'';
    const btn=(k,title,extra='')=>'<button type="button" data-vc="'+k+'" '+extra+'>'+title+'</button>';
    const b=k=>q('[data-vc="'+k+'"]');
    d.innerHTML='<header><h2 id="vcHeading">'+icon('image')+'视频转图文</h2><span id="vcCount"></span>'+btn('change','换视频','hidden')+btn('close',icon('close')||'×','aria-label="关闭视频转图文"')+'</header>'+
      '<input id="vcFiles" hidden type="file" multiple accept=".mp4,.m4v,.mov,.webm,.srt,.vtt"><input id="vcSubs" hidden type="file" accept=".srt,.vtt">'+
      '<div id="vcIntro"><div class="vc-art" aria-hidden="true"><i></i><i></i><i></i></div><h3>把视频做成一组图</h3><p>自动取画面，配上视频里的台词。<br>可以同时选择一份 SRT 或 VTT 字幕。</p>'+btn('pick',icon('plus')+'选择本机视频','class="vc-go"')+
      '<small>支持拖入 · 最长 5 分钟，240 MB 以内<br>只在本机处理，不上传视频和字幕</small></div>'+
      '<main hidden><section class="vc-show"><canvas id="vcCanvas" width="1080" height="1440" aria-label="图文预览"></canvas></section>'+
      '<section class="vc-edit"><div class="vc-section"><h3 id="vcPage">这一页</h3>'+btn('add','＋ 加一页')+'</div><div id="vcRail"></div>'+
      '<div class="vc-row">'+btn('left','前移')+btn('right','后移')+btn('remove','移除')+btn('undo','撤销移除')+'</div>'+
      '<label for="vcTime">取画面 <output id="vcAt" for="vcTime"></output></label>'+
      '<div class="vc-row">'+btn('prev','−0.1 秒')+'<input type="range" min="0" step="0.001" id="vcTime" aria-label="取画面时间">'+btn('next','+0.1 秒')+'</div>'+
      '<label class="vc-shift">调取景<input type="range" min="0" max="100" id="vcFocus" value="50" aria-label="调整裁切位置"></label>'+
      '<div class="vc-section"><label for="vcTitle">图片标题</label>'+btn('subtitle','导入字幕')+btn('choose','挑台词','hidden aria-haspopup="dialog" aria-controls="vcPicker"')+btn('sync','跟随字幕','hidden')+'</div>'+
      '<textarea id="vcTitle" rows="2" maxlength="48" placeholder="写一句标题，留空只出画面"></textarea>'+
      '<div id="vcInfo"></div><h3>整组样式</h3><div class="vc-row vc-themes">'+themes.map(([name,bg,fg],i)=>btn('theme','<i aria-hidden="true" style="background:'+bg+';color:'+fg+'">字</i>'+name,'data-style="'+i+'"')).join('')+'</div>'+
      '</section><dialog id="vcPicker" aria-labelledby="vcPickTitle"><div class="vc-section"><h3 id="vcPickTitle">挑一句，取画面</h3>'+btn('back','返回编辑')+'</div>'+
      '<input id="vcSearch" type="search" aria-label="搜索台词" placeholder="搜一个词，找到那句话"><div id="vcHits"></div><p>选一句就能跳到对应画面，手写的标题会保留。</p></dialog></main><footer><div id="vcStatus" role="status"></div><div id="vcSave" hidden>'+btn('one','下载本页')+btn('zip',icon('download')+'整组下载','class="vc-go"')+'</div></footer>';
    const canvas=q('canvas'),seek=q('#vcTime'),title=q('#vcTitle'),slide=q('#vcFocus'),rail=q('#vcRail');
    const picker=q('#vcPicker'),find=q('#vcSearch'),hits=q('#vcHits');
    let resultCues=null,listTop=0;
    let pages=[],cues=[],pos=0,theme=0,video,url,name,busy=false,closed=false,undo,abort;
    const live=()=>!closed&&d.open&&valid();
    const report=(m,error=false)=>{q('#vcStatus').textContent=m;q('#vcStatus').classList.toggle('vc-error',error);};
    function close(){
      if(closed)return;
      closed=true;observer.disconnect();abort?.();if(picker.open)picker.close();
      if(d.open)d.close();d.remove();
      if(video)dispose(video,url);
      pages=[];cues=[];undo=null;
      if(valid()&&back?.isConnected)back.focus({preventScroll:true});
    }
    function dispose(v,u){v.removeAttribute('src');v.load();URL.revokeObjectURL(u);}
    function wait(v,event,go){
      return new Promise((resolve,reject)=>{
        let timer;
        const finish=e=>{
          clearTimeout(timer);abort=null;
          v.removeEventListener(event,finish);v.removeEventListener('error',finish);
          if(e?.type===event)resolve();
          else reject(Error('读不到这个画面，请换用 H.264 的 MP4 视频。'));
        };
        abort=()=>finish();timer=setTimeout(abort,15000);
        v.addEventListener(event,finish);v.addEventListener('error',finish);
        go();
      });
    }
    async function capture(v,t){
      if(!live())throw Error('已关闭');
      if(Math.abs(v.currentTime-t)>.00001)await wait(v,'seeked',()=>v.currentTime=t);
      if(!live())throw Error('已关闭');
      const frame=document.createElement('canvas'),scale=Math.min(1,1920/Math.max(v.videoWidth,v.videoHeight));
      frame.width=Math.max(1,Math.round(v.videoWidth*scale));frame.height=Math.max(1,Math.round(v.videoHeight*scale));
      frame.getContext('2d',{alpha:false}).drawImage(v,0,0,frame.width,frame.height);
      return frame;
    }
    const at=()=>pages[pos];
    function repaint(){
      paint(canvas,at(),theme);
      const thumb=document.createElement('canvas');thumb.width=108;thumb.height=144;
      thumb.getContext('2d').drawImage(canvas,0,0,108,144);
      rail.children[pos].querySelector('img').src=thumb.toDataURL('image/jpeg',.84);
      canvas.setAttribute('aria-label','第 '+(pos+1)+' 页，'+(at().text||'无标题'));
      const sample=match(cues,at().t);
      b('choose').hidden=!cues.length;b('sync').hidden=!cues.length||!at().manual;b('sync').disabled=!sample;
      q('#vcInfo').textContent=cues.length?(sample?(at().manual?'手写标题已保留。':'标题跟随所选画面的字幕。'):'这里没有可用的短字幕，可手写标题。'):'导入字幕后，自动匹配每一页的台词。';
    }
    function render(){
      if(!pages.length)return;
      const item=at();
      q('#vcIntro').hidden=true;q('main').hidden=false;b('change').hidden=false;q('#vcSave').hidden=false;
      q('#vcCount').textContent=pages.length+' 张 · 3:4';
      q('#vcPage').textContent='第 '+(pos+1)+' / '+pages.length+' 页';
      b('left').disabled=!pos;b('right').disabled=pos===pages.length-1;b('remove').disabled=pages.length===1;
      b('add').disabled=pages.length>=maxPages;b('undo').disabled=!undo||pages.length>=maxPages;
      b('subtitle').textContent=cues.length?'换字幕':'导入字幕';
      title.value=item.text;slide.value=Math.round(item.focus*100);
      seek.max=Math.max(0,video.duration-.001);seek.value=item.t;
      q('#vcAt').textContent=time(item.t)+' / '+time(video.duration);
      b('prev').disabled=item.t<=0;b('next').disabled=item.t>=Number(seek.max);
      d.querySelectorAll('[data-style]').forEach(el=>el.setAttribute('aria-pressed',String(Number(el.dataset.style)===theme)));
      rail.replaceChildren();
      const tiny=document.createElement('canvas');tiny.width=108;tiny.height=144;
      pages.forEach((page,i)=>{
        const card=document.createElement('button'),img=document.createElement('img'),num=document.createElement('span');
        card.type='button';card.dataset.vc='select';card.dataset.i=i;card.setAttribute('aria-pressed',String(pos===i));
        card.setAttribute('aria-label','第 '+(i+1)+' 页，'+time(page.t)+'，'+(page.text||'无标题'));
        const c=tiny.getContext('2d');c.setTransform(.1,0,0,.1,0,0);paint(tiny,page,theme);
        img.src=tiny.toDataURL('image/jpeg',.84);img.alt='';
        num.textContent=i+1;card.append(img,num);rail.append(card);
      });
      repaint();
    }

    async function run(fn){
      if(busy||!live())return;
      busy=true;
      const locks=[q('#vcSave'),q('.vc-edit'),q('#vcPicker'),b('change'),b('pick')];
      const focus=d.contains(document.activeElement)?document.activeElement:null;
      for(const el of locks)el.inert=true;
      try{await fn();}
      catch(e){if(live()){render();report(e.message||'处理失败，请换一段视频。',true);}}
      finally{
        busy=false;for(const el of locks)el.inert=false;
        if(live()&&(!document.activeElement||document.activeElement===document.body)&&focus?.isConnected)focus.focus({preventScroll:true});
      }
    }
    async function getSub(sub,duration){
      if(!sub)return [];
      if(typeof sub!=='string'&&(!subtitle.test(sub.name)||sub.size>mb))throw Error('请选 1 MB 以内的 SRT 或 VTT 字幕。');
      return parse(typeof sub==='string'?sub:await sub.text(),duration);
    }
    function load(file,ranges,sub){
      return run(async()=>{
        if(!file?.size||file.size>240*mb||(!formats.test(file.name)&&!/^video\//i.test(file.type)))throw Error('请选择 240 MB 以内的 MP4、MOV、M4V 或 WebM 视频。');
        report('正在读取视频…');
        const v=document.createElement('video'),u=URL.createObjectURL(file);
        v.muted=true;v.playsInline=true;v.preload='auto';
        try{
          await wait(v,'loadeddata',()=>v.src=u);
          if(!v.videoWidth||!v.videoHeight||v.videoWidth*v.videoHeight>9216000)throw Error('请选 4K 以内的视频。');
          const points=plan(v.duration,ranges),list=[];
          let subs=[],subError='';
          try{subs=await getSub(sub,v.duration);}catch(e){subError=e.message;}
          for(const t of points){
            report('正在取第 '+(list.length+1)+' / '+points.length+' 张画面…');
            const frame=await capture(v,t);
            list.push({t,frame,focus:frame.height>frame.width?.35:.5,text:match(subs,t),manual:false});
          }
          if(!live())return;
          if(video)dispose(video,url);
          video=v;url=u;cues=subs;pages=list;pos=0;undo=null;
          name=(file.name||'').replace(/\.[^.]+$/,'').replace(/[\/\\:*?"<>|\x00-\x1f]/g,'_').slice(0,65)||'视频';
          render();q('.vc-edit').scrollTop=0;
          report(subError||'每张 1080 × 1440，整组下载包含 PNG 和已填标题。',!!subError);
        }finally{if(video!==v)dispose(v,u);}
      });
    }
    function addSub(file){
      return run(async()=>{
        const subs=await getSub(file,video.duration);
        if(!live())return;
        cues=subs;
        for(const page of pages)page.text=titleOf(page,cues);
        render();report('已读入 '+cues.length+' 条字幕，手写的标题不会替换。');
      });
    }
    function pick(files){
      const list=[...files],v=list.filter(f=>formats.test(f.name)),s=list.filter(f=>subtitle.test(f.name));
      if(!v.length&&s.length===1&&video&&list.length===1)return addSub(s[0]);
      if(v.length!==1||s.length>1||s.length+1!==list.length)return report('请选择一个视频，可同时附带一份字幕。',true);
      load(v[0],null,s[0]);
    }
    function jump(t,insert=false){
      return run(async()=>{
        t=clamp(t,0,Number(seek.max));
        const frame=await capture(video,t);
        if(!live())return;
        if(insert){pages.splice(++pos,0,{t,frame,focus:frame.height>frame.width?.35:.5,text:match(cues,t),manual:false});}
        else{const p=at();p.frame=frame;p.t=t;p.text=titleOf(p,cues);}
        render();report('可调节取画面时间，单独修改这一页。');
      });
    }
    function download(blob,filename){
      const a=document.createElement('a'),url=URL.createObjectURL(blob);
      a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    }
    function save(all){
      return run(async()=>{
        const entries=[],out=document.createElement('canvas');
        out.width=W;out.height=H;
        const selected=all?pages:[at()];
        for(const [i,page] of selected.entries()){
          if(!live())return;
          report('生成图片 '+(i+1)+' / '+selected.length+'…');
          paint(out,page,theme);
          const blob=await new Promise(resolve=>out.toBlob(resolve,'image/png'));
          if(!blob)throw Error('无法生成图片，请减少页数再试。');
          if(!live())return;
          if(!all)download(blob,name+'_'+pad(pos+1)+'.png');
          else entries.push([pad(i+1)+'.png',new Uint8Array(await blob.arrayBuffer())]);
        }
        if(all){
          const {makeZip}=await import('./douyin-data.js');
          if(!live())return;
          const copy=pages.map(p=>p.text.trim()).filter(Boolean).join('\n\n');
          if(copy)entries.push(['发布文案.txt',copy]);
          download(makeZip(entries,{asBlob:true}),name+'_图文.zip');
        }
        report('下载已开始。关闭此页后不会保留本次编辑。');
      });
    }
    function search(){
      const term=find.value.trim().toLowerCase();
      hits.replaceChildren();hits.scrollTop=0;
      cues.forEach(({start,text},i)=>{
        if(start>=video.duration||!text.toLowerCase().includes(term))return;
        const row=document.createElement('button'),stamp=document.createElement('time');
        row.dataset.vc='cue';row.dataset.i=i;row.type='button';
        stamp.textContent=time(start);row.append(stamp,text);hits.append(row);
      });
      if(!hits.childElementCount)hits.textContent='没找到这句台词，换个词试试。';
    }
    function showPicker(){
      if(picker.open||!cues.length)return;
      if(cues!==resultCues){find.value='';listTop=0;search();resultCues=cues;}
      picker.showModal();find.focus({preventScroll:true});hits.scrollTop=listTop;
    }
    function hidePicker(){
      if(!picker.open)return;
      listTop=hits.scrollTop;picker.close();
      if(live())b('choose').focus({preventScroll:true});
    }
    find.oninput=search;
    picker.oncancel=e=>{e.preventDefault();e.stopPropagation();hidePicker();};
    function click(el){
      const k=el.dataset.vc;
      if(k==='close')return close();
      if(busy||!live())return;
      if(k==='pick'||k==='change')return q('#vcFiles').click();
      if(!pages.length)return;
      if(k==='choose')return showPicker();
      if(k==='back')return hidePicker();
      if(k==='cue'){
        const c=cues[Number(el.dataset.i)];hidePicker();
        return jump((c.start+Math.min(c.end,video.duration))/2);
      }
      if(k==='subtitle')return q('#vcSubs').click();
      if(k==='one'||k==='zip')return save(k==='zip');
      if(k==='next'||k==='prev')return jump(at().t+(k==='next'?.1:-.1));
      if(k==='add'&&pages.length<maxPages)return jump(at().t+1<video.duration?at().t+1:at().t/2,true);
      if(k==='theme')theme=Number(el.dataset.style);
      if(k==='select')pos=Number(el.dataset.i);
      if(k==='sync'){at().manual=false;at().text=match(cues,at().t);}
      if(k==='left'||k==='right'){
        const n=clamp(pos+(k==='left'?-1:1),0,pages.length-1);
        [pages[n],pages[pos]]=[pages[pos],pages[n]];pos=n;
      }
      if(k==='remove'&&pages.length>1){
        undo={page:pages.splice(pos,1)[0],pos};pos=Math.min(pos,pages.length-1);
      }
      if(k==='undo'&&undo&&pages.length<maxPages){
        pos=Math.min(undo.pos,pages.length);
        undo.page.text=titleOf(undo.page,cues);
        pages.splice(pos,0,undo.page);undo=null;
      }
      render();
      if(k==='select')rail.children[pos].focus({preventScroll:true});
      report('编辑只在本页保留。关闭或换片前请先下载。');
    }
    const observer=new MutationObserver(()=>{if(!valid())close();});
    d.onclick=e=>{e.stopPropagation();const el=e.target.closest('[data-vc]');if(el)click(el);};
    d.oncancel=e=>{e.preventDefault();if(picker.open)hidePicker();else close();};d.onclose=close;
    d.onkeydown=e=>e.stopPropagation();
    d.ondragover=e=>{e.stopPropagation();e.preventDefault();};
    d.ondrop=e=>{e.stopPropagation();e.preventDefault();if(!busy&&!picker.open)pick(e.dataTransfer.files);};
    for(const el of [q('#vcFiles'),q('#vcSubs')])el.onchange=()=>{if(el.files.length)pick(el.files);el.value='';};
    title.oninput=()=>{if(!busy&&live()){at().text=title.value;at().manual=true;repaint();}};
    seek.oninput=()=>q('#vcAt').textContent=time(Number(seek.value))+' / '+time(video.duration);
    seek.onchange=()=>jump(Number(seek.value));
    slide.oninput=()=>{if(!busy&&live()){at().focus=Number(slide.value)/100;repaint();}};
    document.body.append(d);d.showModal();
    for(const root of [document.body,document.documentElement])observer.observe(root,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    report('编辑只在本页保留，关闭前请先下载。');
    if(opts.file)load(opts.file,opts.ranges,opts.subtitleFile||opts.subtitleText);
    return {close};
  }
  return {open,plan,parse,match,titleOf,layout,crop};
})();
