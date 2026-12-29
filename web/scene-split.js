// Local hard-cut analysis. An isolated spike in frame differences is a hint, never a destructive edit.
window.SceneSplit=(()=>{
  'use strict';
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const stamp=t=>{const ticks=Math.round(t*100);return Math.floor(ticks/6000)+':'+(ticks%6000/100).toFixed(2).padStart(5,'0');};
  const sec=t=>Math.round(t*1e6)/1e6;
  function feature(rgba){
    const hist=new Uint16Array(64);
    for(let i=0;i<rgba.length;i+=4)hist[(rgba[i]>>6)*16+(rgba[i+1]>>6)*4+(rgba[i+2]>>6)]++;
    return {rgba,hist};
  }
  function change(a,b){
    if(!a||!b)return 0;
    const count=a.rgba.length/4;
    let diff=0,area=0,distribution=0;
    for(let i=0;i<a.rgba.length;i+=4){
      const d=Math.abs(a.rgba[i]-b.rgba[i])+Math.abs(a.rgba[i+1]-b.rgba[i+1])+Math.abs(a.rgba[i+2]-b.rgba[i+2]);
      diff+=d;
      if(d>90)area++;
    }
    for(let i=0;i<a.hist.length;i++)distribution+=Math.abs(a.hist[i]-b.hist[i]);
    // Histogram alone is unstable when many pixels lie on a bin boundary.
    const average=diff/(765*count);
    return .53*average+.29*area/count+.18*Math.min(average*5,distribution/(2*count));
  }
  function detect(series,duration,sensitivity='normal'){
    const threshold={few:.34,normal:.205,many:.133}[sensitivity]||.205;
    const candidates=[];
    for(let i=1;i<series.length;i++){
      const {t,value,skip}=series[i],after=series[i+1];
      if(value<threshold||t<.22||t>duration-.22)continue;
      // Reject a flash that returns to the same picture within one frame.
      if(skip<value*.34||after&&after.skip<value*.34)continue;
      const local=series.slice(Math.max(0,i-4),i+5).map(s=>s.value).sort((a,b)=>a-b);
      if(value<local[Math.floor((local.length-1)/2)]*1.8+.04)continue;
      candidates.push({t,value});
    }
    const result=[];
    for(const item of candidates.sort((a,b)=>b.value-a.value)){
      if(!result.some(t=>Math.abs(t-item.t)<.4))result.push(item.t);
      if(result.length>=100)break;
    }
    return result.sort((a,b)=>a-b);
  }
  function clips(cuts,duration){
    if(!Number.isFinite(duration)||duration<.2||duration>120.001)throw Error('请选择 0.2 到 120 秒的视频。');
    if(cuts.length>=100)throw Error('最多保留 100 个镜头，请先合并。');
    return [...cuts,duration].map((end,i)=>{
      const start=i?cuts[i-1]:0;
      if(!Number.isFinite(end)||end-start<.079999)throw Error('每个镜头请保留至少 0.08 秒。');
      return {start,end,keep:true};
    });
  }
  function splitAt(rows,t){
    if(rows.length>=100)throw Error('最多保留 100 个镜头，请先合并。');
    const i=rows.findIndex(r=>t-r.start>=.079999&&r.end-t>=.079999);
    if(i<0)throw Error('这里太靠近镜头边缘。切点两侧至少各留 0.08 秒。');
    const result=rows.slice();
    result.splice(i,1,{...rows[i],end:t},{...rows[i],start:t});
    return result;
  }
  function join(rows,i){
    if(i<1||i>=rows.length)throw Error('请先选第二镜或后面的镜头。');
    const result=rows.slice();
    result.splice(i-1,2,{start:rows[i-1].start,end:rows[i].end,keep:rows[i].keep||rows[i-1].keep});
    return result;
  }
  function frameStep(times,t,dir){
    const i=times.findIndex(v=>v>t+.00001);
    if(dir>0)return i<0?t:times[i];
    let j=(i<0?times.length:i)-1;
    while(j>0&&times[j]>=t-.00001)j--;
    return times[j]||0;
  }
  async function analyze(file,duration,signal,report){
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
    const stop=()=>input.dispose();
    signal.addEventListener('abort',stop,{once:true});
    try{
      const track=await input.getPrimaryVideoTrack();
      if(!track||!await track.canDecode())throw Error('这个浏览器无法拆镜。请试试新版 Chrome 或 Edge，视频用 H.264 的 MP4。');
      const audio=!!await input.getPrimaryAudioTrack();
      const samples=new lib.VideoSampleSink(track);
      const small=document.createElement('canvas'),big=document.createElement('canvas');
      small.width=40;small.height=24;
      const ctx=small.getContext('2d',{alpha:false,willReadFrequently:true});
      const photo=big.getContext('2d',{alpha:false});
      const series=[],thumbs=[];
      let prev,older;
      for await(const frame of samples.samples()){
        try{
          signal.throwIfAborted();
          const t=sec(Math.max(0,frame.timestamp));
          if(t>=duration||series.length&&t<=series.at(-1).t)continue;
          if(series.length>=18000)throw Error('帧数过多，请先截取较短的片段。');
          frame.draw(ctx,0,0,40,24);
          const f=feature(ctx.getImageData(0,0,40,24).data),value=change(prev,f);
          series.push({t,value,skip:older?change(older,f):value});
          older=prev;prev=f;
          if(!thumbs.length){
            const scale=172/Math.max(frame.displayWidth,frame.displayHeight);
            big.width=Math.max(1,Math.round(frame.displayWidth*scale));
            big.height=Math.max(1,Math.round(frame.displayHeight*scale));
          }
          if(!thumbs.length||t-thumbs.at(-1).t>.33||value>.12&&thumbs.length<550){
            frame.draw(photo,0,0,big.width,big.height);
            thumbs.push({t,src:big.toDataURL('image/jpeg',.79)});
          }
          if(series.length%25===0){
            report(Math.floor(100*t/duration));
            await new Promise(r=>setTimeout(r,0));
          }
        }finally{frame.close();}
      }
      signal.throwIfAborted();
      if(!series.length)throw Error('没找到可用画面，换一段视频试试。');
      return {audio,series,thumbs,times:series.map(v=>v.t)};
    }finally{signal.removeEventListener('abort',stop);input.dispose();}
  }
  function open(ctx={}){
    if(window.CutDock?.reopen('sceneSplit',ctx))return;
    const space=document.documentElement.dataset.spaceId;
    const valid=()=>space===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!ctx.valid||ctx.valid());
    if(!valid()||document.querySelector('#sceneSplit'))return;
    const draft=ctx.cutDraft==null?null:window.RangeDraft.read('sceneSplit',ctx.cutDraft);
    const original=document.activeElement;
    const d=document.createElement('dialog');d.id='sceneSplit';d.setAttribute('aria-labelledby','ssTitle');
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)],icon=name=>ctx.icon?.(name)||'';
    const btn=(name,label,props='')=>'<button type="button" data-ss="'+name+'" '+props+'>'+label+'</button>';
    const button=name=>q('[data-ss="'+name+'"]');
    d.innerHTML='<header><h2 id="ssTitle">'+icon('scissors')+'智能拆镜</h2><span id="ssName"></span>'+btn('change','换片','hidden')+btn('close',icon('close')||'×','aria-label="关闭智能拆镜"')+'</header>'+
      '<input id="ssPick" type="file" accept=".mp4,.webm,.mov,.m4v" hidden>'+
      '<div id="ssStart"><div class="ss-poster" aria-hidden="true"><i></i><i></i><i></i></div><h3>找出每一次切镜</h3>'+
      '<p>逐帧找画面突变，挑出想留下的镜头。<br>在本机处理，不上传视频。</p>'+btn('pick',icon('plus')+'选择本机视频','class="ss-go"')+
      '<small>也可以直接拖进来 · 最长 120 秒，240 MB 以内<br>建议用 H.264 的 MP4 和新版桌面浏览器</small></div>'+
      '<main hidden><div class="ss-left"><div class="ss-screen"><video playsinline preload="auto" aria-label="原片预览"></video></div>'+
      '<div id="ssTrack"><div id="ssMarks"></div><input type="range" id="ssSeek" min="0" max="1" step=".00001" value="0" aria-label="定位原片时间"></div>'+
      '<div class="ss-transport">'+btn('play',icon('play')||'播','aria-label="播放当前镜头"')+'<time id="ssNow"></time>'+
      btn('prev','−1 帧','aria-label="上一帧"')+btn('next','+1 帧','aria-label="下一帧"')+btn('split',icon('scissors')+'在这拆开')+'</div></div>'+
      '<aside><div class="ss-label"><h3>镜头清单</h3><label>识别灵敏度<select id="ssMode"><option value="few">低</option><option selected value="normal">中</option><option value="many">高</option></select></label></div>'+
      '<div class="ss-actions">'+btn('toggle','全选')+btn('merge','并入前一镜')+btn('undo','撤销')+btn('preview','连播已选')+'</div>'+
      '<div id="ssClips"></div></aside></main>'+
      '<footer><div class="ss-summary"><strong id="ssTotal"></strong><p role="status" id="ssStatus"></p></div>'+
      '<div class="ss-out" hidden>'+btn('join','去拼视频')+btn('cards','做图文')+'<label><input id="ssSound" type="checkbox">原声</label>'+btn('one','导出本镜')+btn('export',icon('download')+'导出已选','class="ss-go"')+'</div>'+
      btn('cancel','取消','hidden')+'</footer>';
    const video=q('video'),seek=q('#ssSeek'),mode=q('#ssMode'),sound=q('#ssSound'),list=q('#ssClips');
    let rows=[],index=0,duration=0,source,scan,prior=[],url,step=0,busy,playing='',closed=false,task=0;
    const live=()=>!closed&&d.open&&valid();
    const decisions=()=>JSON.stringify([mode.value,sound.checked,rows.map(r=>[r.start,r.end,r.keep])]);
    let saved;
    const dirty=()=>!!source&&decisions()!==saved;
    let guard,dock;
    const back=()=>guard?guard.back():close();
    const say=(s,err=false)=>{q('#ssStatus').textContent=s;q('#ssStatus').classList.toggle('ss-err',err);};
    function pause(){
      playing='';task++;cancelAnimationFrame(step);video.pause();
      button('play').innerHTML=icon('play')||'播';button('play').setAttribute('aria-label','播放当前镜头');button('preview').textContent='连播已选';
    }
    function release(){
      pause();video.removeAttribute('src');video.load();
      if(url)URL.revokeObjectURL(url);url=null;
    }
    function close(){
      if(closed)return;
      closed=true;guard?.remove();dock?.remove();observer.disconnect();busy?.abort();release();
      if(d.open)d.close();d.remove();
      if(valid()&&original?.isConnected)original.focus({preventScroll:true});
    }
    function summary(){
      const kept=rows.filter(r=>r.keep);
      q('#ssTotal').textContent=rows.length?'已选 '+kept.length+' / '+rows.length+' 镜 · '+kept.reduce((a,b)=>a+b.end-b.start,0).toFixed(2)+' 秒':'';
      button('toggle').textContent=kept.length===rows.length?'全不选':'全选';
      button('preview').disabled=button('export').disabled=!kept.length;
      button('join').disabled=button('cards').disabled=!kept.length;
      button('undo').disabled=!prior.length;button('merge').disabled=!index;
      q('.ss-out').hidden=!!busy||!rows.length;
      q('main').inert=!!busy;
      button('change').hidden=!rows.length||!!busy;button('cancel').hidden=!busy;
      button('pick').disabled=!!busy;
    }
    function snapshot(){
      prior.push({rows:rows.map(r=>({...r})),index,mode:scan.mode});
      if(prior.length>50)prior.shift();
    }
    function mark(t=video.currentTime){
      seek.value=t;q('#ssNow').textContent=stamp(t);
    }
    function position(i,t=rows[i].start){
      index=i;button('merge').disabled=!i;
      const el=list.children[i];
      for(const b of list.children)b.classList.toggle('ss-current',b===el);
      if(el.offsetTop<list.scrollTop||el.offsetTop+el.offsetHeight>list.scrollTop+list.clientHeight)
        list.scrollTop=el.offsetTop-8;
      if(Math.abs(video.currentTime-t)>.000001)video.currentTime=t;
      mark(t);
    }
    function render(t){
      const focus=document.activeElement?.dataset.ss==='keep'?document.activeElement.dataset.i:null;
      list.innerHTML=rows.map((r,i)=>{
        const pic=scan.thumbs.find(x=>x.t>=r.start&&x.t<r.end)||scan.thumbs.findLast(x=>x.t<r.end);
        return '<div class="ss-item"><label><input type="checkbox" data-ss="keep" data-i="'+i+'" aria-label="保留第 '+(i+1)+' 镜"'+(r.keep?' checked':'')+'></label>'+
          btn('select','<img alt="" src="'+(pic?.src||'')+'"><span><strong>镜头 '+String(i+1).padStart(2,'0')+'</strong><small>'+stamp(r.start)+' – '+stamp(r.end)+'</small></span><b>'+(r.end-r.start).toFixed(2)+'s</b>','data-i="'+i+'"')+'</div>';
      }).join('');
      q('#ssMarks').innerHTML=rows.map(r=>'<i style="width:'+100*(r.end-r.start)/duration+'%"'+(r.keep?'':' class="ss-outside"')+'></i>').join('');
      position(index,t);summary();
      if(focus!==null)list.querySelector('[data-ss=keep][data-i="'+focus+'"]')?.focus({preventScroll:true});
    }
    function rebuild(){
      const cuts=detect(scan.series,duration,mode.value);
      rows=clips(cuts.slice(0,99),duration);index=0;scan.mode=mode.value;render();
      say(cuts.length>=100?'切点太多，先列出前 100 镜。请调低灵敏度或手动检查。':
        cuts.length?'切点仅供参考。可逐帧找位置再拆开，或合并误切的镜头。':'没找到明显切点，试试调高灵敏度或手动拆开。');
    }
    async function load(file,restore){
      if(busy||!live()||!file)return;
      if(!file.size||file.size>240*1048576)return say('视频请控制在 240 MB 以内，文件不能为空。',true);
      pause();const ctl=busy=new AbortController();
      summary();say('正在读取视频…');
      const next=document.createElement('video'),src=URL.createObjectURL(file);
      let adopted=false;
      try{
        next.preload='auto';next.playsInline=true;next.muted=true;
        await new Promise((ok,no)=>{
          next.onloadeddata=ok;next.onerror=()=>no(Error('视频无法播放，试试 H.264 编码的 MP4。'));
          ctl.signal.addEventListener('abort',()=>no(ctl.signal.reason),{once:true});next.src=src;
        });
        ctl.signal.throwIfAborted();
        if(!(next.videoWidth&&next.videoHeight&&next.videoWidth*next.videoHeight<=9216000))throw Error('请使用 4K 以内的视频。');
        const end=sec(next.duration);
        clips([],end);
        if(restore)window.RangeDraft.match(restore,end);
        if(dirty()&&ctx.ask){
          const approved=await ctx.ask('换一条视频？','换片会清空当前切点、勾选和撤销记录。','换片');
          if(!live()||ctl.signal.aborted)return;
          if(!approved){say('已保留当前镜头和勾选。');return;}
        }
        say('正在逐帧找切点…');
        const data=await analyze(file,end,ctl.signal,n=>{if(live()&&!ctl.signal.aborted)say('正在逐帧找切点 · '+n+'%');});
        if(!live()||ctl.signal.aborted)return;
        if(restore?.sound&&!data.audio)throw Error('草稿里的原声不可用，请检查视频。');
        release();url=src;adopted=true;scan=data;duration=end;source=file;prior=[];
        video.src=src;seek.max=end;sound.checked=restore?.sound??data.audio;sound.disabled=!data.audio;video.muted=!sound.checked;
        mode.value=restore?.mode||'normal';q('#ssName').textContent=file.name||'本机片段';
        q('#ssStart').hidden=true;q('main').hidden=false;
        if(restore){
          rows=restore.rows;index=restore.current;scan.mode=mode.value;
          render(restore.time);say('已恢复上次的切点和勾选。');
        }else rebuild();
        saved=decisions();
      }catch(e){
        if(live())say(ctl.signal.aborted?'已取消分析。':/[\u4e00-\u9fff]/.test(e.message)?e.message:'无法读出画面，请换新版浏览器，或转换成 H.264 的 MP4。',true);
      }finally{
        next.onloadeddata=next.onerror=null;next.removeAttribute('src');next.load();
        if(!adopted)URL.revokeObjectURL(src);
        busy=null;if(live())summary();
      }
    }
    async function play(key){
      const stop=key===playing;pause();
      if(stop)return;
      const run=task;
      playing=key;
      if(key==='preview'){
        const first=rows.findIndex(r=>r.keep);
        if(first<0)return pause();
        position(first);button('preview').textContent='停止连播';
      }else{
        if(video.currentTime>=rows[index].end-.02||video.currentTime<rows[index].start)position(index);
        button('play').innerHTML=icon('pause')||'停';button('play').setAttribute('aria-label','暂停播放');
      }
      async function tick(){
        if(!live()||task!==run)return;
        mark();
        if(video.ended||video.currentTime>=rows[index].end-.001){
          const next=rows.findIndex((r,i)=>i>index&&r.keep);
          if(key!=='preview'||next<0){pause();position(index);return;}
          position(next);
          if(video.paused){
            try{await video.play();}catch{if(task===run)pause();return;}
          }
        }
        if(task===run)step=requestAnimationFrame(tick);
      }
      try{await video.play();await tick();}
      catch{if(task===run){pause();say('播放遇到问题，请重新试一下。',true);}}
    }
    async function save(single){
      if(busy||!live())return;
      const ranges=single?[rows[index]]:rows.filter(r=>r.keep);
      if(!ranges.length)return;
      const ctl=busy=new AbortController();summary();say('正在准备导出…');
      try{
        const blob=await window.RangeExport.encode(source,ranges,{duration,signal:ctl.signal,mute:!sound.checked,
          progress:n=>{if(live()&&!ctl.signal.aborted)say('正在导出 · '+n+'%');}});
        if(!live()||ctl.signal.aborted)return;
        const a=document.createElement('a');a.href=URL.createObjectURL(blob);
        a.download='拆镜-'+(single?'第'+(index+1)+'镜':'已选'+ranges.length+'镜')+'.mp4';
        try{a.click();}finally{setTimeout(()=>URL.revokeObjectURL(a.href),60000);}
        if(live())window.CutSuite?.keep?.(blob,a.download,'scene-split');
        if(!single)saved=decisions();
        say('已生成 '+(blob.size/1048576).toFixed(1)+' MB 的视频，已请求下载。');
      }catch(e){if(live())say(ctl.signal.aborted?'已取消导出，选择仍在。':/[\u4e00-\u9fff]/.test(e.message)?e.message:'本机无法导出，请换新版桌面 Chrome 或 Edge。',true);}
      finally{busy=null;if(live())summary();}
    }
    function action(b){
      const k=b.dataset.ss,i=Number(b.dataset.i);
      if(!live())return close();
      if(k==='close')return back();
      if(k==='cancel')return busy?.abort();
      if(busy)return;
      if(k==='play'||k==='preview')return play(k);
      pause();
      if(k==='pick'||k==='change')return q('#ssPick').click();
      if(k==='export'||k==='one')return save(k==='one');
      if(k==='join'||k==='cards'){
        const picked=rows.filter(r=>r.keep),join=k==='join',limit=join?8:12;
        if(!picked.length||picked.length>limit)return say((join?'拼视频':'做图文')+'可带入 1 至 '+limit+' 镜，当前已选 '+picked.length+' 镜。',true);
        if(join&&picked.some(r=>r.end-r.start<.19999))return say('拼视频每段至少 0.2 秒，请合并太短的镜头。',true);
        const ranges=picked.map(r=>({start:r.start,end:r.end,name:'镜头 '+String(rows.indexOf(r)+1).padStart(2,'0')}));
        const args={...ctx,cutDraft:undefined,file:source,ranges};
        if(join)window.ClipJoin.open(args);
        else window.VideoCards.open({...args,valid:live});
        return;
      }
      if(k==='select')return position(i);
      const t=video.currentTime;
      if(k==='prev'||k==='next'){
        const point=frameStep(scan.times,t,k==='next'?1:-1);
        position(Math.max(0,rows.findLastIndex(r=>r.start<=point)),point);return;
      }
      if(k==='undo'){
        const prev=prior.pop();if(!prev)return;
        rows=prev.rows;index=prev.index;mode.value=scan.mode=prev.mode;render();say('已撤销上次调整。');return;
      }
      if(k==='toggle'||k==='keep'){
        snapshot();
        if(k==='toggle'){const all=rows.every(r=>r.keep);rows.forEach(r=>r.keep=!all);}
        else rows[i].keep=b.checked;
        const before=list.scrollTop;render(t);list.scrollTop=before;
        say('按原片顺序导出勾选的镜头。');return;
      }
      if(k==='split'){
        const stamp=sec(t),next=splitAt(rows,stamp);
        snapshot();rows=next;index=next.findIndex(r=>r.start===stamp);render();say('已拆开，两边都可以单独选择。');
      }
      if(k==='merge'){
        const next=join(rows,index);
        snapshot();index--;rows=next;render();say('已并入前一镜，请检查是否保留。');
      }
    }
    const observer=new MutationObserver(()=>{if(!valid())close();});
    d.addEventListener('click',e=>{
      e.stopPropagation();const b=e.target.closest('[data-ss]');if(!b)return;
      try{action(b);}catch(err){say(err.message,true);}
    });
    d.addEventListener('cancel',e=>{e.preventDefault();back();});
    d.onclose=()=>{if(!d.open&&!dock?.parked())close();};
    d.onkeydown=e=>e.stopPropagation();
    d.ondragover=e=>{e.preventDefault();e.stopPropagation();};
    d.ondrop=e=>{e.preventDefault();e.stopPropagation();if(!busy)load(e.dataTransfer.files[0]);};
    q('#ssPick').onchange=e=>{const file=e.target.files[0];e.target.value='';load(file);};
    mode.onchange=()=>{if(!busy&&live()){pause();snapshot();rebuild();}};
    seek.oninput=()=>{
      if(busy||!live())return;
      pause();const t=Number(seek.value);position(Math.max(0,rows.findLastIndex(r=>r.start<=t)),t);
    };
    sound.onchange=()=>video.muted=!sound.checked;
    document.body.append(d);d.showModal();
    guard=window.CutDock?.guard({d,title:'智能拆镜',dirty,busy:()=>!!busy,close,pause});
    dock=window.CutDock?.attach({
      d,valid,before:button('close'),title:'智能拆镜',pause,dispose:close,dirty,
      canPark:()=>!!(live()&&source&&rows.length&&!busy),
      snapshot:async signal=>{
        if(closed||!valid()||busy)throw Error('剪辑状态已变，请重新打开。');
        return window.RangeDraft.pack('sceneSplit',source,duration,video.currentTime,{
          cuts:rows.slice(1).map(r=>r.start),keep:rows.map(r=>r.keep),
          current:index,mode:mode.value,sound:sound.checked
        },signal);
      },
      info:()=>({file:source,name:source.name,time:video.currentTime,duration,detail:'第 '+(index+1)+' 镜 · 已选 '+rows.filter(r=>r.keep).length+' 镜',canvas:video})
    });
    for(const el of [document.documentElement,document.body])observer.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    say('收起后可存为本机草稿。');
    if(draft)load(draft.file,draft);
    else if(ctx.file)load(ctx.file);
  }
  return {open,feature,change,detect,clips,splitAt,join,frameStep};
})();
