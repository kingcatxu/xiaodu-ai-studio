'use strict';
// Match transcript cues to the source in milliseconds. Only the media APIs use seconds.
window.TranscriptCut=(()=>{
  const mb=1048576,ms=t=>Math.round(t*1000);
  const clock=t=>{const ticks=Math.round(t*100);return Math.floor(ticks/6000)+':'+(ticks%6000/100).toFixed(2).padStart(5,'0');};
  function parse(raw){
    if(typeof raw!=='string'||raw.length>mb||(raw.length>mb/3&&new TextEncoder().encode(raw).length>mb))throw Error('字幕文件最多 1 MB。');
    const text=raw.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
    const isVtt=/^WEBVTT(?:\s|$)/.test(text);
    let clean=text;
    if(isVtt){
      const blocks=text.split(/\n[ \t]*\n+/);
      if(blocks[0].includes('-->'))throw Error('请在 WEBVTT 文件头后留一空行。');
      clean=blocks.slice(1).filter(s=>!/^(NOTE|STYLE|REGION)(\s|$)/.test(s)).map(part=>{
        const lines=part.split('\n');
        if(!lines[0].includes('-->')&&lines[1]?.includes('-->'))lines.shift();
        const header=lines.shift().trim().replace(/^(\S+\s*-->\s*[0-9:.,]+)(?:\s+.*)?$/,'$1');
        const caption=lines.join('\n').replace(/<[^>\n]*>/g,'').replace(/&nbsp;/g,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&amp;/g,'&');
        if(!caption.trim())throw Error('有一句字幕没有正文，请检查后再试。');
        return header+'\n'+caption;
      }).join('\n\n');
    }
    const rows=window.CaptionLab.parse(clean);
    const issues=window.CaptionLab.inspect(rows);
    rows.forEach((r,i)=>{
      if(issues[i].invalid)throw Error('第 '+(i+1)+' 句'+issues[i].invalid+'，请先在字幕精修里调整。');
    });
    return rows.map(r=>({text:r.text,start:r.start/1000,end:r.end/1000}));
  }
  function validate(cues,duration){
    if(!Number.isFinite(duration)||duration<.2||duration>300)throw Error('视频时长请控制在 0.2 秒到 5 分钟之间。');
    const i=cues.findIndex(c=>c.end>duration);
    if(i>=0)throw Error('第 '+(i+1)+' 句超过片尾，请选同一条视频的字幕。');
  }
  function plan(cues,selection,duration,pad=.12){
    validate(cues,duration);
    if(!Number.isFinite(pad)||pad<0||pad>1)throw Error('每侧最多留 1 秒。');
    const selected=new Set(selection),segments=[],margin=ms(pad);
    // Protect an unselected neighbour even when the user asks for a long breath.
    cues.forEach((c,i)=>{
      if(!selected.has(i))return;
      const start=Math.max(0,ms(c.start)-margin,i&&!selected.has(i-1)?ms(cues[i-1].end):0);
      const end=Math.min(Math.floor(duration*1000+1e-7),ms(c.end)+margin,i+1<cues.length&&!selected.has(i+1)?ms(cues[i+1].start):Infinity);
      const last=segments.at(-1);
      if(last&&start<=last.end){last.end=Math.max(last.end,end);last.indices.push(i);}
      else segments.push({start,end,indices:[i]});
    });
    let offset=0;
    const subtitles=[];
    const ranges=segments.map(({start,end,indices})=>{
      const first=indices[0],last=indices.at(-1);
      for(const i of indices){
        const c=cues[i];
        subtitles.push({start:offset+ms(c.start)-start,end:offset+ms(c.end)-start,text:c.text});
      }
      offset+=end-start;
      return {start:start/1000,end:end/1000,name:'第 '+(first+1)+(last===first?'':'–'+(last+1))+' 句 · '+Array.from(cues[first].text.replace(/\s+/g,' ')).slice(0,20).join('')};
    });
    const problem=!ranges.length?'勾选想留下的台词。':ranges.length>100?'最多保留 100 段。':
      offset>120000?'导出限 120 秒，请少选几句。':segments.some(s=>s.end-s.start<80)?'最短一段需 0.08 秒，可多留点气口。':'';
    const joinable=ranges.length>0&&ranges.length<=8&&segments.every(s=>s.end-s.start>=200);
    return {ranges,subtitles,seconds:offset/1000,problem,joinable};
  }
  function matches(cues,query){
    const normalize=s=>s.toLowerCase().replace(/\s+/g,'');
    const find=normalize(query);
    return cues.flatMap((c,i)=>!find||normalize(c.text).includes(find)?[i]:[]);
  }
  function open(opts={}){
    if(window.CutDock?.reopen('transcriptCut',opts))return;
    const space=document.documentElement.dataset.spaceId,origin=document.activeElement;
    const valid=()=>space===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!opts.valid||opts.valid());
    if(!valid()||document.getElementById('transcriptCut'))return;
    const draft=opts.cutDraft==null?null:window.RangeDraft.read('transcriptCut',opts.cutDraft);
    const d=document.createElement('dialog');
    d.id='transcriptCut';d.setAttribute('aria-labelledby','tcTitle');
    const q=s=>d.querySelector(s),button=k=>q('[data-tc="'+k+'"]'),icon=name=>opts.icon?.(name)||'';
    const btn=(name,label,props='')=>'<button type="button" data-tc="'+name+'" '+props+'>'+label+'</button>';
    const mark='<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="3"/><path d="M7 10h4m3 0h3M7 14h10"/></svg>';
    d.innerHTML='<input type="file" hidden id="tcVideoFile" accept="video/mp4,video/quicktime,video/webm,.m4v">'+
      '<input type="file" hidden id="tcSubFile" accept=".srt,.vtt">'+
      '<header><h2 id="tcTitle">'+mark+'按字幕剪</h2><div id="tcNames"></div>'+
      btn('video','换视频','hidden')+btn('sub','换字幕','hidden')+btn('close',icon('close')||'×','aria-label="关闭按字幕剪"')+'</header>'+
      '<div id="tcStart"><div class="tc-art" aria-hidden="true">'+mark+'</div><h3>勾几句台词，剪成一条片</h3>'+
      '<p>把视频和对应的字幕一起拖进来，或分别选择。</p>'+
      '<div class="tc-picks">'+btn('pick',icon('video')+'<strong>选择视频</strong><span>5 分钟内 · 最多 240 MB</span>')+
      btn('captions',mark+'<strong>选择字幕</strong><span>SRT 或 VTT · 最多 500 句</span>')+'</div>'+
      '<p>本机剪辑，原片不变。请使用 UTF-8 字幕，最多 1 MB。</p></div>'+
      '<div id="tcWork" hidden><div class="tc-stage"><div class="tc-screen"><video playsinline preload="auto" aria-label="原片预览"></video></div>'+
      '<div class="tc-track"><div id="tcBands"></div><input type="range" id="tcSeek" aria-label="定位原片时间" min="0" max="1" step=".001" value="0"></div>'+
      '<div class="tc-play">'+btn('play',icon('play')||'播','aria-label="播放原片"')+'<time id="tcTime"></time>'+btn('preview','连播已选')+'</div></div>'+
      '<div class="tc-transcript"><div class="tc-find"><input type="search" id="tcSearch" placeholder="搜一句台词" maxlength="200" aria-label="搜索字幕">'+
      btn('suggest',icon('spark')+'帮我挑句')+'</div>'+
      '<div class="tc-tools">'+btn('all','全选')+btn('invert','反选')+btn('span','连选','aria-pressed="false"')+btn('undo','撤销')+
      '<label>两侧各留<select id="tcPad"><option value="0">不留</option><option value="0.12" selected>0.12 秒</option><option value="0.25">0.25 秒</option><option value="0.5">0.5 秒</option></select></label></div>'+
      '<div id="tcList"></div><p id="tcEmpty" hidden>没找到这句话，换个关键词试试。</p></div></div>'+
      '<footer><div><strong id="tcSummary"></strong><p role="status" id="tcStatus"></p></div>'+
      '<div id="tcOut" hidden>'+btn('srt','下载 SRT')+btn('join','去拼视频','aria-haspopup="dialog"')+btn('export','导出 MP4','class="tc-go"')+'</div>'+btn('cancel','取消','hidden')+'</footer>';
    const video=q('video'),list=q('#tcList'),find=q('#tcSearch'),pad=q('#tcPad'),seek=q('#tcSeek');
    let cues=[],file,url,duration,selected=new Set(),history=[],visible=[],result,closed=false,busy,revision=0;
    let mode='',run=0,frame,now=-1,anchor=null,connecting=false,first=null;
    const live=()=>!closed&&d.open&&valid();
    const stamp=()=>pad.value+':'+[...selected].sort((a,b)=>a-b).join(',');
    let saved=stamp();
    const dirty=()=>!!file&&!!cues.length&&stamp()!==saved;
    let guard,dock;
    const back=()=>guard?guard.back():close();
    const say=(message,error=false)=>{
      q('#tcStatus').textContent=message;q('#tcStatus').classList.toggle('tc-error',error);
    };
    const friendly=(e,fallback)=>/[\u4e00-\u9fff]/.test(e?.message)?e.message:fallback;
    function stop(){
      mode='';run++;cancelAnimationFrame(frame);video.pause();
      button('play').innerHTML=icon('play')||'播';button('play').setAttribute('aria-label','播放原片');
      button('preview').textContent='连播已选';
      for(const el of list.querySelectorAll('[data-playing]'))delete el.dataset.playing;
    }
    function release(){
      stop();video.removeAttribute('src');video.load();
      if(url)URL.revokeObjectURL(url);url=null;
    }
    function close(){
      if(closed)return;
      closed=true;guard?.remove();dock?.remove();observer.disconnect();busy?.abort();release();
      if(d.open)d.close();d.remove();
      if(valid()&&origin?.isConnected)origin.focus({preventScroll:true});
    }
    function resetSpan(active=false){
      first=null;connecting=active;
      button('span').setAttribute('aria-pressed',String(active));button('span').textContent=active?'取消':'连选';
      list.querySelector('.tc-first')?.classList.remove('tc-first');
    }
    function current(t,reveal=false){
      seek.value=t;q('#tcTime').textContent=clock(t)+' / '+clock(duration);
      const i=cues.findIndex(r=>r.start<=t&&t<r.end);
      if(i===now&&!reveal)return;
      list.children[now]?.classList.remove('tc-current');now=i;
      const el=list.children[i];
      if(!el||el.hidden)return;
      el.classList.add('tc-current');
      if(reveal||mode){
        if(el.offsetTop<list.scrollTop||el.offsetTop+el.offsetHeight>list.scrollTop+list.clientHeight)
          list.scrollTop=el.offsetTop-6;
      }
    }
    function checkAll(){
      const all=visible.every(i=>selected.has(i));
      button('all').textContent=find.value?(all?'取消匹配':'选中匹配'):all?'全不选':'全选';
      button('all').disabled=button('invert').disabled=!visible.length;
      button('span').disabled=!!find.value;
    }
    function filter(){
      visible=matches(cues,find.value);
      const hits=new Set(visible);
      Array.from(list.children).forEach((item,i)=>item.hidden=!hits.has(i));
      q('#tcEmpty').hidden=!!visible.length;list.scrollTop=0;checkAll();
    }
    function update(message){
      result=plan(cues,selected,duration,+pad.value);
      const {ranges,problem,seconds,joinable}=result;
      Array.from(list.children).forEach((el,i)=>{
        el.querySelector('input').checked=selected.has(i);el.classList.toggle('tc-selected',selected.has(i));
      });
      checkAll();
      button('undo').disabled=!history.length;
      button('preview').disabled=!selected.size;
      button('export').disabled=!!problem;
      button('srt').disabled=!selected.size;
      button('join').hidden=typeof opts.onJoin!=='function';
      button('join').disabled=!joinable;button('join').title=joinable?'':'拼视频限 8 段，单段至少 0.2 秒';
      q('#tcSummary').textContent=selected.size+' / '+cues.length+' 句 · '+ranges.length+' 段 · '+seconds.toFixed(2)+' 秒';
      q('#tcBands').innerHTML=ranges.map(r=>'<i style="left:'+100*r.start/duration+'%;width:'+100*(r.end-r.start)/duration+'%"></i>').join('');
      say(problem&&selected.size?problem:message||problem||(!joinable&&opts.onJoin?'拼视频限 8 段，每段至少 0.2 秒。':'按原片顺序剪，另可下载对齐的新字幕。'),!!problem&&!!selected.size);
    }
    function select(next,msg){
      stop();resetSpan();
      if(next.size!==selected.size||[...next].some(i=>!selected.has(i))){
        history.push(selected);if(history.length>50)history.shift();
      }
      selected=next;revision++;update(msg);
    }
    function choose(i,shift){
      const next=new Set(selected);
      if(connecting&&first===null){
        first=i;list.children[i].classList.add('tc-first');list.children[i].querySelector('input').checked=selected.has(i);
        say('已从第 '+(i+1)+' 句开始，再点最后一句。');return;
      }
      const from=connecting?first:shift&&!find.value?anchor:null;
      if(from!==null)for(let k=Math.min(from,i);k<=Math.max(from,i);k++)next.add(k);
      else if(!next.delete(i))next.add(i);
      anchor=i;select(next);
    }
    function render(restore){
      list.replaceChildren();find.value=restore?.query||'';anchor=null;now=-1;resetSpan();history=[];
      selected=restore?.selected||new Set();
      if(restore)pad.value=restore.pad;
      saved=stamp();
      cues.forEach((r,i)=>{
        const row=document.createElement('div');row.className='tc-row';
        row.innerHTML='<label><input type="checkbox" data-tc="keep" data-i="'+i+'" aria-label="保留第 '+(i+1)+' 句"><span></span></label>'+
          btn('hear',icon('play')+'<time>'+clock(r.start)+'</time>','data-i="'+i+'" aria-label="试听第 '+(i+1)+' 句"');
        row.querySelector('span').textContent=r.text;
        list.append(row);
      });
      filter();update(restore?'已恢复上次的台词和勾选。':'勾选要留下的句子，点时间试听。');
      const t=restore?.time??cues[0].start;
      video.currentTime=t;current(t,!!restore);
    }
    function layout(){
      const ready=!!file&&!!cues.length;
      q('#tcWork').hidden=!ready;q('#tcStart').hidden=ready;
      q('#tcOut').hidden=!ready||!!busy;button('cancel').hidden=!busy;
      button('video').hidden=button('sub').hidden=!ready||!!busy;
      q('#tcWork').inert=q('#tcStart').inert=!!busy;
      button('suggest').hidden=!window.CuePicker?.open;
      q('#tcNames').textContent=ready?file.name||'本机视频':'';
      button('pick').classList.toggle('tc-ready',!!file);
      button('captions').classList.toggle('tc-ready',!!cues.length);
      button('pick').querySelector('strong').textContent=file?'视频已选 · 更换':'选择视频';
      button('captions').querySelector('strong').textContent=cues.length?'已读 '+cues.length+' 句 · 更换':'选择字幕';
      if(file)button('pick').querySelector('span').textContent=file.name||'本机视频';
    }
    async function load(nextFile,subFile,raw,restore){
      if(!live()||busy||(!nextFile&&!subFile&&raw==null))return;
      stop();revision++;
      const ctl=busy=new AbortController(),tmp=document.createElement('video');
      let src;
      layout();say('正在读文件…');
      try{
        if(subFile&&(!subFile.size||subFile.size>mb))throw Error('请选择 1 MB 内的字幕文件。');
        const nextCues=restore?restore.cues:subFile||raw!=null?parse(subFile?await subFile.text():raw):cues;
        ctl.signal.throwIfAborted();
        let seconds=duration;
        if(nextFile){
          if(!nextFile.size||nextFile.size>240*mb)throw Error('请选择 240 MB 内的视频。');
          src=URL.createObjectURL(nextFile);tmp.preload='auto';tmp.muted=true;tmp.playsInline=true;
          await new Promise((ok,no)=>{
            tmp.onloadeddata=ok;tmp.onerror=()=>no(Error('视频无法播放，建议用 H.264 的 MP4。'));
            ctl.signal.addEventListener('abort',()=>no(ctl.signal.reason),{once:true});tmp.src=src;
          });
          if(!tmp.videoWidth||!tmp.videoHeight||tmp.videoWidth*tmp.videoHeight>9216000)throw Error('请使用 4K 以内的视频。');
          seconds=tmp.duration;
        }
        if(restore)window.RangeDraft.match(restore,seconds);
        if(nextFile||file)validate(nextCues,seconds);
        if(!live()||ctl.signal.aborted)return;
        if(dirty()&&opts.ask){
          const approved=await opts.ask('替换当前素材？','之前勾的台词和撤销记录会清空，原文件不受影响。','替换');
          if(!live()||ctl.signal.aborted)return;
          if(!approved){say('已保留之前的勾选。');return;}
        }
        if(nextFile){
          release();file=nextFile;duration=seconds;url=src;src=null;
          video.src=url;seek.max=duration;
        }
        cues=nextCues;
        if(cues.length&&file){
          layout();
          render(restore);
        }
        else say(file?'再选一份同一条视频的 SRT 或 VTT 字幕。':'再选一条和字幕匹配的视频。');
      }catch(e){if(live())say(ctl.signal.aborted?'已取消读取。':friendly(e,'文件读不出来，请重试。'),true);}
      finally{
        tmp.onloadeddata=tmp.onerror=null;tmp.removeAttribute('src');tmp.load();
        if(src)URL.revokeObjectURL(src);
        busy=null;if(live())layout();
      }
    }
    async function play(key,index){
      const same=mode===key;stop();if(same)return;
      const parts=key==='preview'?result.ranges:key==='play'?[{start:video.currentTime>=duration-.02?0:video.currentTime,end:duration}]:[cues[index]];
      if(!parts.length)return;
      mode=key;
      const token=run;
      if(key==='preview')button('preview').textContent='停止连播';
      else if(key==='play'){
        button('play').innerHTML=icon('pause')||'停';button('play').setAttribute('aria-label','暂停原片');
      }else list.children[index].dataset.playing='true';
      let cursor=-1;
      async function next(){
        if(!live()||token!==run)return;
        const r=parts[++cursor];
        if(!r){stop();return;}
        video.currentTime=r.start;current(r.start,true);
        try{await video.play();if(token===run)frame=requestAnimationFrame(tick);}
        catch{if(token===run){stop();say('播放失败，请重试。',true);}}
      }
      function tick(){
        if(token!==run||!live())return;
        if(video.ended||video.currentTime>=parts[cursor].end-.001)return void next();
        current(video.currentTime);frame=requestAnimationFrame(tick);
      }
      await next();
    }
    function download(blob,name){
      const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);
      try{a.click();}finally{setTimeout(()=>URL.revokeObjectURL(a.href),60000);}
    }
    async function save(){
      if(result.problem)return;
      const ctl=busy=new AbortController();
      layout();say('准备导出…');
      try{
        const blob=await window.RangeExport.encode(file,result.ranges,{duration,signal:ctl.signal,
          progress:n=>{if(live()&&!ctl.signal.aborted)say('正在导出 · '+n+'%');}});
        if(!live()||ctl.signal.aborted)return;
        const name='按字幕剪-'+selected.size+'句.mp4';
        download(blob,name);window.CutSuite?.keep?.(blob,name,'transcript-cut',window.CaptionLab.encode(result.subtitles));
        saved=stamp();
        say('已请求下载视频。需要配套字幕时，点「下载 SRT」。');
      }catch(e){if(live())say(ctl.signal.aborted?'已取消导出，选择还在。':friendly(e,'导出失败，请换新版桌面 Chrome 或 Edge。'),true);}
      finally{busy=null;if(live())layout();}
    }
    async function action(el,shift){
      const key=el.dataset.tc,i=Number(el.dataset.i);
      if(!live())return close();
      if(key==='close')return back();
      if(key==='cancel')return busy?.abort();
      if(busy)return;
      if(key==='play'||key==='preview')return play(key);
      if(key==='hear'&&!connecting)return play('hear'+i,i);
      stop();
      if(key==='pick'||key==='video')return q('#tcVideoFile').click();
      if(key==='captions'||key==='sub')return q('#tcSubFile').click();
      if(key==='keep'||key==='hear')return choose(i,shift);
      if(key==='span'){
        resetSpan(!connecting);
        say(connecting?'依次点开头和结尾两句，选中中间所有台词。':'已取消连选。');return;
      }
      if(key==='join'&&result.joinable&&opts.onJoin){
        el.focus({preventScroll:true});
        return opts.onJoin({file,ranges:result.ranges.map(r=>({...r}))});
      }
      resetSpan();anchor=null;
      if(key==='undo'&&history.length){selected=history.pop();revision++;update('已撤销上次选择。');return;}
      if(key==='all'||key==='invert'){
        const clear=visible.every(i=>selected.has(i)),next=new Set(selected);
        for(const i of visible)if(key==='invert'?selected.has(i):clear)next.delete(i);else next.add(i);
        select(next,find.value?'只改了搜索结果，其他台词的勾选保持不变。':'');return;
      }
      if(key==='suggest'){
        const start=++revision;
        const fresh=()=>live()&&revision===start&&!busy;
        return window.CuePicker.open({cues:cues.map(c=>({...c})),valid:fresh,icon:opts.icon,aiPick:opts.aiPick,
          apply:indexes=>{
            if(!fresh()||!Array.isArray(indexes)||!indexes.length||indexes.some(i=>!Number.isInteger(i)||!cues[i]))return;
            find.value='';filter();select(new Set(indexes),'已更新选择，点「连播已选」听听效果。');
            const t=cues[Math.min(...indexes)].start;video.currentTime=t;current(t,true);
          }});
      }
      if(key==='srt'&&selected.size){
        const data=window.CaptionLab.encode(result.subtitles);
        download(new Blob([data],{type:'text/plain;charset=utf-8'}),'按字幕剪-'+selected.size+'句.srt');
        say('已请求下载按新时间排好的字幕。');return;
      }
      if(key==='export')return save();
    }
    const observer=new MutationObserver(()=>{if(!valid())close();});
    d.addEventListener('click',e=>{
      e.stopPropagation();const el=e.target.closest('[data-tc]');if(el)action(el,e.shiftKey).catch(err=>{if(live())say(friendly(err,'操作没成功，请重试。'),true);});
    });
    d.addEventListener('cancel',e=>{e.preventDefault();back();});
    d.onclose=()=>{if(!d.open&&!dock?.parked())close();};
    d.onkeydown=e=>e.stopPropagation();
    d.ondragover=e=>{e.preventDefault();e.stopPropagation();};
    d.ondrop=e=>{
      e.preventDefault();e.stopPropagation();if(!live()||busy)return;
      const files=Array.from(e.dataTransfer.files),sub=files.filter(f=>/\.(srt|vtt)$/i.test(f.name)),movies=files.filter(f=>/\.(mp4|mov|m4v|webm)$/i.test(f.name));
      if(!files.length||sub.length>1||movies.length>1||files.length!==sub.length+movies.length)return say('一次只拖一条视频和一份 SRT 或 VTT。',true);
      load(movies[0],sub[0]);
    };
    q('#tcVideoFile').onchange=e=>{const f=e.target.files[0];e.target.value='';load(f);};
    q('#tcSubFile').onchange=e=>{const f=e.target.files[0];e.target.value='';load(null,f);};
    pad.onchange=()=>{if(!busy&&live()){stop();update('只留句间空隙，不会带上没选的台词。');}};
    seek.oninput=()=>{if(!busy&&live()){stop();video.currentTime=+seek.value;current(+seek.value,true);}};
    find.oninput=()=>{stop();resetSpan();anchor=null;filter();say(find.value?'找到 '+visible.length+' 句。全选和反选只影响搜索结果。':'点时间试听，勾选想保留的句子。');};
    document.body.append(d);d.showModal();
    guard=window.CutDock?.guard({d,title:'按字幕剪',dirty,busy:()=>!!busy,close,pause:stop});
    dock=window.CutDock?.attach({
      d,valid,before:button('close'),title:'按字幕剪',pause:stop,dispose:close,dirty,
      canPark:()=>!!(live()&&file&&cues.length&&!busy),
      snapshot:async signal=>{
        if(closed||!valid()||busy)throw Error('剪辑状态已变，请重新打开。');
        return window.RangeDraft.pack('transcriptCut',file,duration,video.currentTime,{
          cues:cues.map(c=>({text:c.text,start:ms(c.start),end:ms(c.end)})),
          selected:[...selected],pad:pad.value,query:find.value
        },signal);
      },
      info:()=>({file,name:file.name,time:video.currentTime,duration,detail:'已选 '+selected.size+' / '+cues.length+' 句',canvas:video})
    });
    for(const el of [document.documentElement,document.body])observer.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    layout();say('已有的画面字幕会原样保留，导出不会额外压字。');
    if(draft)load(draft.file,null,null,draft);
    else load(opts.file,opts.subtitleFile,opts.subtitleText);
    return {close};
  }
  return {open,parse,validate,plan,matches};
})();
