// Export a bounded copy for another tool. The source stays in its workspace.
window.FilmExtract=(()=>{
  'use strict';
  function selection(atMs,range,total){
    if(!Number.isSafeInteger(total)||total<80||total>300000)throw Error('请用 0.08 秒到 5 分钟的成片。');
    const chosen=range&&Number.isSafeInteger(range.start)&&Number.isSafeInteger(range.end)&&
      range.start>=0&&range.end-range.start>=80&&range.end<=total;
    const start=chosen?range.start:Math.min(Math.max(0,Number.isSafeInteger(atMs)?atMs:0),total-80);
    return {start,end:Math.min(total,start+120000,chosen?range.end:start+10000)};
  }
  function rangeOf(start,end,total){
    if(![start,end,total].every(Number.isSafeInteger)||start<0||end>total||end-start<80)
      throw Error('请在片内选至少 0.08 秒，终点要晚于起点。');
    if(end-start>120000)throw Error('每次最多提取 2 分钟，请缩短这段。');
    return {start:start/1000,end:end/1000};
  }
  function open({cut,space,valid,initialMs,reviewRange,icon,send,store}){
    if(!valid()||document.getElementById('filmExtract'))return;
    const {clock,parseClock}=window.XiaoduReviewNotes,origin=document.activeElement;
    const d=document.createElement('dialog');d.id='filmExtract';d.setAttribute('aria-labelledby','feTitle');
    d.innerHTML='<header><h2 id="feTitle">提取片段</h2><button type="button" aria-label="关闭提取" data-fe="close">'+icon('close')+'</button></header>'+
      '<main><div class="fe-view"><video playsinline controls preload="metadata" aria-label="片段预览"></video></div>'+
      '<section><strong></strong><p class="fe-tip">只留选中的一段，原片不变。每次最多 2 分钟。</p>'+
      '<div class="fe-time"><label>起点<input aria-label="片段起点" maxlength="16" spellcheck="false" placeholder="00:00.000"></label>'+
      '<button data-fe="in">用当前时间</button><label>终点<input aria-label="片段终点" maxlength="16" spellcheck="false" placeholder="00:10.000"></label>'+
      '<button data-fe="out">用当前时间</button></div><div class="fe-actions"><button data-fe="preview">'+icon('play')+' 试看这段</button><output></output></div>'+
      '<progress hidden max="100" aria-label="提取进度"></progress><p class="fe-info" role="status"></p>'+
      '<div class="fe-final"><button data-fe="create">提取 MP4</button><a hidden download>下载片段</a><button data-fe="store" hidden>存到空间</button><button data-fe="send" hidden>接着剪</button></div></section></main>';
    const q=s=>d.querySelector(s),btn=k=>q('[data-fe="'+k+'"]'),v=q('video'),result=q('a'),progress=q('progress');
    const [start,end]=d.querySelectorAll('input'),inputs=[start,end,btn('in'),btn('out'),btn('preview')];
    let total=0,stopAt=null,job=null,file=null,closed=false,url='',saver;
    q('strong').textContent=cut.name;
    const live=()=>!closed&&valid()&&d.open&&!document.body.hasAttribute('data-space-changed');
    const tell=text=>{q('.fe-info').textContent=text;};
    const values=()=>rangeOf(parseClock(start.value),parseClock(end.value),total);
    function controls(){
      for(const el of inputs)el.disabled=!total||!!job;
      btn('create').disabled=!total;
      btn('create').textContent=job?'停止提取':'提取 MP4';
      btn('create').hidden=Boolean(file);
      btn('store').hidden=!file||!store;
      result.hidden=btn('send').hidden=!file;
      progress.hidden=!job;
    }
    function clear(){
      stopAt=null;file=null;btn('store').disabled=false;btn('store').textContent='存到空间';
      if(url)URL.revokeObjectURL(url);
      url='';result.removeAttribute('href');controls();
    }
    function reset(){
      if(job)return;
      clear();
      try{
        const r=values();q('output').textContent=+(r.end-r.start).toFixed(3)+' 秒';
        tell('在这台设备上处理，不调用模型。');
      }catch(e){q('output').textContent='';tell(e.message);}
    }
    function close(){
      if(closed)return;
      closed=true;watch.disconnect();job?.abort();saver?.close();clear();v.pause();v.removeAttribute('src');v.load();
      if(d.open)d.close();d.remove();
      if(valid()&&origin?.isConnected)origin.focus({preventScroll:true});
    }
    const watch=new MutationObserver(()=>{if(!live())close();});
    async function render(){
      if(job){job.abort();return;}
      try{
        const range=values();
        if(!window.ReviewExport?.supported())throw Error('当前浏览器不支持本机导出，请用新版桌面 Chrome 或 Edge。');
        v.pause();clear();job=new AbortController();
        progress.value=0;controls();tell('正在读取这版成片…');
        const {signal}=job;
        const {file:source}=await window.CutSuite.readVideo({url:cut.url,name:cut.name},{space,valid:live},signal);
        if(!live())return;
        const blob=await window.RangeExport.encode(source,[range],{duration:total/1000,signal,progress:n=>{
          if(live()){progress.value=n;tell('正在提取画面和原声 · '+Math.floor(n)+'%');}
        }});
        signal.throwIfAborted();
        if(!live())return;
        if(!blob?.size||blob.type!=='video/mp4')throw Error('没有得到完整的 MP4，请重试。');
        const name=cut.name.replace(/[\\/:*?"<>|]/g,'_').slice(0,96)+'-'+range.start+'-'+range.end+'s.mp4';
        file=new File([blob],name,{type:'video/mp4'});
        result.href=url=URL.createObjectURL(file);result.download=name;
        const tooLarge=file.size>40*1024*1024;
        btn('store').disabled=tooLarge;
        tell(tooLarge?'片段超过 40 MB，存入空间前请先剪短。':'片段已做好，原片没变。');
      }catch(e){if(live())tell(job?.signal.aborted?'已停止。':e.message||'提取失败，请重试。');}
      finally{job=null;if(live())controls();}
    }
    v.onloadedmetadata=()=>{
      if(!live())return;
      try{
        const ms=Math.round(v.duration*1000),r=selection(initialMs,reviewRange,ms);
        total=ms;start.value=clock(r.start);end.value=clock(r.end);v.currentTime=r.start/1000;reset();
        if(reviewRange&&reviewRange.end>r.end)tell('所选范围超过上限，已选取前 2 分钟。');
      }catch(e){tell(e.message);}
    };
    v.onerror=()=>{if(live())tell('读取视频失败，请关闭窗口重新选择。');};
    function stop(){
      if(!live()||stopAt===null||v.paused)return;
      if(v.currentTime>=stopAt){v.pause();v.currentTime=stopAt;stopAt=null;}
      else requestAnimationFrame(stop);
    }
    v.onpause=()=>{stopAt=null;btn('preview').innerHTML=icon('play')+' 试看这段';};
    for(const el of [start,end])el.oninput=reset;
    d.addEventListener('click',e=>{
      e.stopPropagation();
      if(!live()){e.preventDefault();return close();}
      const k=e.target.closest('button')?.dataset.fe;
      if(k==='close')return close();
      if(k==='create')return void render();
      if(k==='store'&&file&&store){
        v.pause();
        const blob=file,r=values();
        const label='片段 '+r.start+'–'+r.end+' 秒';
        saver=store({file,label,live:()=>live()&&file===blob,saved:item=>{
          if(!live()||file!==blob)return;
          btn('store').disabled=true;btn('store').textContent='已保存';
          tell('已存到当前空间的素材库 · '+item.name);
        }});
        return;
      }
      if(k==='send'&&file){v.pause();send(file);return;}
      if(k==='in'||k==='out'){(k==='in'?start:end).value=clock(Math.min(total,Math.round(v.currentTime*1000)));reset();}
      if(k==='preview')try{
        if(!v.paused){v.pause();return;}
        const r=values();v.currentTime=r.start;stopAt=r.end;
        void v.play().then(()=>{if(live()&&!v.paused){btn('preview').textContent='暂停';stop();}}).catch(()=>tell('无法播放，请重试。'));
      }catch(err){tell(err.message);}
    });
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('cancel',e=>{e.preventDefault();close();});d.addEventListener('close',close,{once:true});
    document.body.append(d);d.showModal();btn('close').focus();controls();tell('正在载入成片…');
    for(const el of [document.body,document.documentElement])watch.observe(el,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    v.src=cut.url;
  }
  return {open,selection,rangeOf};
})();
