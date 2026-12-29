'use strict';
window.PauseCut=(()=>{
  const tick=.01,cap=160*1048576,round=t=>Math.round(t*1000)/1000;
  const time=s=>{
    const n=Math.round(Math.max(0,s)*100);
    return Math.floor(n/6000)+':'+(n/100%60).toFixed(2).padStart(5,'0');
  };
  // An absent packet is unknown, not proof of quiet. Preserve such intervals.
  async function levels(file,duration,signal,progress){
    const lib=window.Mediabunny||await import('/vendor/mediabunny.min.mjs');
    signal.throwIfAborted();
    const input=new lib.Input({source:new lib.BlobSource(file),formats:lib.ALL_FORMATS});
    const stop=()=>input.dispose();
    signal.addEventListener('abort',stop,{once:true});
    try{
      const track=await input.getPrimaryAudioTrack();
      if(!track)throw Error('这段视频没有原声，请选一段带说话声的视频。');
      if(!await track.canDecode())throw Error('无法读取原声，请换用 AAC 音轨的 MP4。');
      const rate=await track.getSampleRate(),nc=await track.getNumberOfChannels();
      if(nc>2||rate>96000)throw Error('仅支持 96 kHz 以内的单声道或双声道视频。');
      const n=Math.ceil(duration/tick),sum=new Float64Array(n),count=new Uint32Array(n);
      let decoded=0;
      for await(const {timestamp,buffer} of new lib.AudioBufferSink(track).buffers(0,duration)){
        signal.throwIfAborted();
        if(buffer.numberOfChannels!==nc||buffer.sampleRate!==rate)throw Error('音轨参数中途改变，请换用其他视频。');
        const a=buffer.getChannelData(0),b=nc===1?a:buffer.getChannelData(1);
        const base=Math.round(timestamp*rate);
        for(let i=Math.max(0,-base);i<a.length;i++){
          const k=Math.floor((i+base)/(rate*tick));
          if(k>=n)break;
          sum[k]+=Math.max(a[i]*a[i],b[i]*b[i]);count[k]++;
        }
        if(++decoded%64===0){
          progress(Math.max(0,Math.min(99,Math.floor(timestamp*100/duration))));
          await new Promise(r=>setTimeout(r,0));
        }
      }
      if(!decoded)throw Error('没读到原声，请换一条视频。');
      const data=new Float32Array(n);
      for(let k=0;k<n;k++)data[k]=count[k]?Math.sqrt(sum[k]/count[k]):-1;
      return data;
    }finally{signal.removeEventListener('abort',stop);input.dispose();}
  }
  function detect(data,duration,{sensitivity=1,minimum=.7,keep=.3}={}){
    const ref=Array.from(data).filter(x=>x>0).sort((a,b)=>a-b);
    const loud=ref[Math.floor(ref.length*.95)]||0,peak=ref.at(-1)||0;
    if(!Number.isFinite(loud+peak)||peak<.003)return [];
    const threshold=Math.min([.004,.009,.018][sensitivity],Math.max(loud,peak*.25)*[.024,.056,.11][sensitivity]);
    const found=[];
    let from=-1;
    for(let i=0;i<=data.length;i++){
      if(data[i]>=0&&data[i]<threshold){
        if(from<0)from=i;
        continue;
      }
      if(from<0)continue;
      const start=round(from*tick),end=round(Math.min(duration,i*tick)),len=round(end-start);
      from=-1;
      if(len<minimum||len<keep+.1||len>=duration-.08)continue;
      const cutStart=round(start===0?0:start+(end===duration?keep:keep/2));
      const cutEnd=round(end===duration?duration:end-(start===0?keep:keep/2));
      if(cutEnd-cutStart<.08)continue;
      found.push({start:cutStart,end:cutEnd,position:start===0?'开头':end===duration?'结尾':'中间',checked:true});
    }
    return found;
  }
  function retain(pauses,duration){
    const clips=[];let prev=0;
    for(const {start,end,checked} of pauses){
      if(!checked)continue;
      if(start>prev)clips.push({start:prev,end:start});
      prev=end;
    }
    if(prev<duration)clips.push({start:prev,end:duration});
    return clips;
  }
  function open(ctx={}){
    if(window.CutDock?.reopen('pauseCut',ctx))return;
    const space=document.documentElement.dataset.spaceId;
    const valid=()=>space===document.documentElement.dataset.spaceId&&!document.body.hasAttribute('data-space-changed')&&(!ctx.valid||ctx.valid());
    if(!valid()||document.getElementById('pauseCut'))return;
    const draft=ctx.cutDraft==null?null:window.RangeDraft.read('pauseCut',ctx.cutDraft);
    const d=document.createElement('dialog');d.id='pauseCut';d.setAttribute('aria-labelledby','paHeading');
    const q=s=>d.querySelector(s),all=s=>[...d.querySelectorAll(s)],icon=k=>ctx.icon?.(k)||'';
    const btn=(k,t,props='')=>'<button type="button" data-pa="'+k+'" '+props+'>'+t+'</button>';
    const b=k=>q('[data-pa="'+k+'"]');
    const select=(id,label,choices,current)=>'<label>'+label+'<select id="pa'+id+'">'+choices.map(([v,name])=>'<option value="'+v+'" '+(v===current?'selected':'')+'>'+name+'</option>').join('')+'</select></label>';
    const secs=values=>values.map(v=>[v,v+' 秒']);
    d.innerHTML='<header><h2 id="paHeading">'+icon('scissors')+'剪停顿</h2><span id="paName"></span>'+
      btn('change','换视频','hidden')+btn('close','×','aria-label="关闭剪停顿"')+'</header>'+
      '<input hidden id="paFile" type="file" accept="video/*,.mp4,.m4v,.webm,.mov">'+
      '<div id="paEmpty"><div class="pa-demo" aria-hidden="true">'+Array.from({length:56},(_,i)=>'<i style="height:'+(i>16&&i<34?6:Math.round(12+68*Math.abs(Math.cos(i*.23)*Math.sin(i*.97))))+'%"></i>').join('')+'</div>'+
      '<h3>把说话时的长停顿剪短</h3><p>先找安静的地方，你听过再决定剪哪段。</p>'+btn('pick','选择本机视频','class="pa-main"')+
      '<small>原片最多 5 分钟、160 MB · 在本机处理</small></div>'+
      '<main hidden><section><div id="paPlayer"><video playsinline preload="auto" aria-label="原视频"></video></div>'+
      '<div class="pa-transport">'+btn('play','播放原片')+btn('preview','试听剪后','aria-pressed="false"')+'<time id="paTime"></time></div>'+
      '<div id="paWave"><canvas width="1560" height="170" aria-hidden="true"></canvas><i></i><input type="range" id="paSeek" aria-label="原片进度" min="0" max="1" step=".01" value="0"></div>'+
      '<div class="pa-key"><span>原声</span><span>准备剪掉</span><span id="paLen"></span></div></section>'+
      '<aside><div class="pa-opts">'+select('Level','灵敏度',[[0,'低'],[1,'标准'],[2,'高']],1)+
      select('Min','最短停顿',secs([.5,.7,1,1.5,2]),.7)+select('Keep','留一点',secs([.2,.3,.4,.6]),.3)+'</div>'+
      '<p>只按音量找停顿，轻声说话也可能被选中。改设置后会重新选择。</p>'+
      '<div class="pa-tools"><h3 id="paCount"></h3>'+btn('all','全选')+btn('none','全不选')+'</div><div id="paList"></div></aside></main>'+
      '<footer><div><strong id="paResult"></strong><p role="status" id="paMsg"></p></div>'+btn('save',icon('download')+'导出 MP4','class="pa-main" hidden')+btn('cancel','取消','hidden')+'</footer>';
    const video=q('video'),seek=q('#paSeek'),canvas=q('canvas'),file=q('#paFile'),focus=document.activeElement;
    let current,url,bars,rows=[],duration=0,job,mode='',raf=0,limit=0,stopped=false,token=0,previewCuts=[];
    const live=()=>valid()&&!stopped&&d.open;
    const stamp=()=>JSON.stringify([q('#paLevel').value,q('#paMin').value,q('#paKeep').value,rows.map(r=>r.checked)]);
    let saved;
    const dirty=()=>!!bars&&stamp()!==saved;
    let guard,dock;
    const back=()=>guard?guard.back():close();
    const msg=(v,err=false)=>{q('#paMsg').textContent=v;q('#paMsg').classList.toggle('pa-err',err);};
    function setBusy(controller){
      job=controller;
      for(const c of all('main button, main input, main select'))c.disabled=!!job;
      b('save').hidden=!!job||!bars;b('cancel').hidden=!job;
      b('change').hidden=!!job||!bars;b('pick').disabled=!!job;
      if(!job&&bars)summary();
    }
    function clock(){
      if(!duration)return;
      q('#paTime').textContent=time(video.currentTime)+' / '+time(duration);
      seek.value=video.currentTime;
      q('#paWave i').style.left=Math.min(100,video.currentTime/duration*100)+'%';
    }
    function pause(){
      token++;cancelAnimationFrame(raf);video.pause();mode='';limit=0;clock();
      b('play').textContent='播放原片';b('preview').textContent='试听剪后';
      b('preview').setAttribute('aria-pressed','false');
      for(const el of all('[data-pa=hear][aria-pressed=true]')){el.textContent='试听';el.setAttribute('aria-pressed','false');}
    }
    function tickPlay(){
      if(!live()||!mode||video.ended)return pause();
      const now=video.currentTime;
      if(limit&&now>=limit)return pause();
      if(mode==='preview'&&!video.seeking){
        const cut=previewCuts.find(s=>now>=s.start&&now<s.end);
        if(cut){
          if(cut.end>=duration){video.currentTime=duration;return pause();}
          video.currentTime=cut.end;
        }
      }
      clock();raf=requestAnimationFrame(tickPlay);
    }
    async function play(type,el){
      const toggle=type===mode&&(type!=='hear'||el.getAttribute('aria-pressed')==='true');
      pause();if(toggle)return;
      mode=type;
      if(type==='hear'){
        const row=rows[Number(el.dataset.index)];
        video.currentTime=Math.max(0,row.start-.55);limit=Math.min(duration,row.end+.55);
        el.textContent='暂停';el.setAttribute('aria-pressed','true');
      }else if(type==='preview'){
        previewCuts=rows.filter(r=>r.checked);video.currentTime=previewCuts[0]?.start===0?previewCuts[0].end:0;
        b('preview').setAttribute('aria-pressed','true');b('preview').textContent='暂停试听';
      }else{
        if(video.ended||video.currentTime>=duration-.025)video.currentTime=0;
        b('play').textContent='暂停原片';
      }
      const session=token;
      try{await video.play();if(session===token&&live())tickPlay();}
      catch{if(session===token){pause();msg('暂时不能播放，请换 H.264 格式的 MP4。',true);}}
    }
    function paint(){
      const g=canvas.getContext('2d'),{width:w,height:h}=canvas;
      g.clearRect(0,0,w,h);let peak=.0001;
      for(const v of bars)peak=Math.max(v,peak);
      g.fillStyle='#8ccfc6';
      for(let i=0;i<w;i+=6){
        const start=Math.floor(i*bars.length/w),end=Math.ceil((i+6)*bars.length/w);
        let value=0;
        for(let j=start;j<end&&j<bars.length;j++)value=Math.max(value,bars[j]);
        const hh=Math.max(4,Math.round(h*.87*Math.sqrt(value/peak)));
        g.fillRect(i,(h-hh)/2,4,hh);
      }
      for(const r of rows)if(r.checked){
        const x=r.start*w/duration,len=(r.end-r.start)*w/duration;
        g.fillStyle='#ffb7854f';g.fillRect(x,0,len,h);g.fillStyle='#ffbc81';g.fillRect(x,0,len,7);
      }
      clock();
    }
    function summary(){
      const count=rows.filter(r=>r.checked).length;
      const plans=retain(rows,duration),kept=round(plans.reduce((n,r)=>n+r.end-r.start,0));
      q('#paResult').textContent=time(duration)+' → '+time(kept)+'　少 '+round(duration-kept).toFixed(2)+' 秒';
      q('#paCount').textContent='选了 '+count+' / '+rows.length+' 处';
      b('all').disabled=count===rows.length;b('none').disabled=!count;
      b('save').disabled=!count||kept>120||plans.length>100;
      b('preview').disabled=!count;
      q('#paLen').textContent='共 '+rows.length+' 处停顿';
      msg(kept>120?'剪完最长 120 秒，请多选几处，或换较短的原片。':plans.length>100?'最多保留 100 段，请少选几处停顿。':
        count?'请先试听。导出保留原声，原视频不变。':rows.length?'勾选要剪掉的停顿。':'没找到合适的停顿。可调高灵敏度或降低时长门槛。',kept>120||plans.length>100);
      paint();
    }
    function scan(restore){
      if(!bars)return;
      pause();
      if(restore){
        q('#paLevel').value=String(restore.level);q('#paMin').value=String(restore.minimum);
        q('#paKeep').value=String(restore.keep);video.currentTime=restore.time;
      }
      const minimum=+q('#paMin').value;
      for(const opt of q('#paKeep').options)opt.disabled=+opt.value>minimum-.099;
      if(+q('#paKeep').value>minimum-.099)q('#paKeep').value='0.3';
      rows=restore?restore.rows:detect(bars,duration,{sensitivity:+q('#paLevel').value,minimum,keep:+q('#paKeep').value});
      render();q('#paList').scrollTop=0;
    }
    function render(){
      q('#paList').innerHTML=rows.map((r,i)=>{
        const span=time(r.start)+' – '+time(r.end);
        return '<div class="pa-row"><label><input type="checkbox" data-index="'+i+'" '+(r.checked?'checked':'')+'>'+
          '<span>'+span+'<small>'+r.position+' · 减少 '+round(r.end-r.start).toFixed(2)+' 秒</small></span></label>'+
          btn('hear','试听','data-index="'+i+'" aria-pressed="false" aria-label="试听原片第 '+(i+1)+' 处停顿"')+'</div>';
      }).join('')||'<p>这段视频还没找到合适的停顿，整段没声音时不会建议删除。</p>';
      summary();
    }
    function dispose(){
      pause();duration=0;bars=null;current=null;rows=[];video.removeAttribute('src');video.load();
      if(url)URL.revokeObjectURL(url);url=null;
    }
    function close(){
      if(stopped)return;
      stopped=true;guard?.remove();dock?.remove();monitor.disconnect();job?.abort();dispose();
      if(d.open)d.close();d.remove();
      if(valid()&&focus?.isConnected)focus.focus({preventScroll:true});
    }
    async function load(f,restore){
      if(!f||!live()||job)return;
      if(!f.size||f.size>cap)return msg('文件须有内容，最多 160 MB。',true);
      pause();
      const control=new AbortController(),signal=control.signal;
      setBusy(control);
      // Decode the candidate separately. A cancelled or silent replacement must
      // leave the original video URL, waveform, playhead and choices usable.
      const probe=document.createElement('video');
      let candidate,notice,failed=false;
      msg('正在读取视频…');
      try{
        candidate=URL.createObjectURL(f);
        probe.preload='metadata';
        await new Promise((resolve,reject)=>{
          const finish=err=>{
            clearTimeout(timer);probe.onloadedmetadata=probe.onerror=null;
            signal.removeEventListener('abort',cancel);if(err)reject(err);else resolve();
          };
          const cancel=()=>finish(signal.reason),timer=setTimeout(()=>finish(Error('视频读取超时，请换一个文件。')),16000);
          signal.addEventListener('abort',cancel,{once:true});
          probe.onloadedmetadata=()=>finish();probe.onerror=()=>finish(Error('无法播放，请选 H.264 的 MP4 视频。'));probe.src=candidate;
        });
        if(!live()||signal.aborted)return;
        const length=probe.duration;
        if(!probe.videoWidth||!probe.videoHeight||!(length>=.5&&length<=300))
          throw Error('请选择 0.5 秒至 5 分钟的视频。');
        if(restore)window.RangeDraft.match(restore,length);
        if(dirty()&&ctx.ask){
          const approved=await ctx.ask('换一条视频？','换片后，之前勾选的停顿会清空。','换片');
          if(!live()||signal.aborted)return;
          if(!approved){notice='已保留之前的选择。';return;}
        }
        msg('正在查找停顿…');
        const values=await levels(f,length,signal,p=>{if(live()&&!signal.aborted)msg('正在查找停顿 · '+p+'%');});
        if(!live()||signal.aborted)return;
        dispose();url=candidate;candidate=null;video.src=url;duration=length;
        q('#paName').textContent=f.name;
        current=f;bars=values;seek.max=duration;q('#paEmpty').hidden=true;q('main').hidden=false;
        scan(restore);saved=stamp();
      }catch(e){
        failed=!signal.aborted;
        notice=signal.aborted?'已取消读取。':/[\u4e00-\u9fff]/u.test(e.message)?e.message:'读取失败，请换用带原声的 MP4。';
      }finally{
        probe.removeAttribute('src');probe.load();
        if(candidate)URL.revokeObjectURL(candidate);
        if(live()){setBusy(null);if(notice||signal.aborted)msg(notice||'已取消读取。',failed);}
      }
    }
    async function save(){
      if(job||!bars||b('save').disabled)return;
      pause();
      const control=new AbortController(),signal=control.signal,plan=retain(rows,duration);
      setBusy(control);msg('正在准备原声…');
      let result,failed=false;
      try{
        const data=await window.RangeExport.encode(current,plan,{duration,signal,progress:n=>{if(live())msg('正在导出 · '+n+'%');}});
        if(!live()||signal.aborted)return;
        const link=document.createElement('a');
        link.download=String(current.name||'口播').replace(/\.[^.]+$/,'').replace(/[<>:"/\\|?*\x00-\x1f]/gu,'_').slice(0,65)+'-剪停顿.mp4';
        link.href=URL.createObjectURL(data);
        try{link.click();}finally{setTimeout(()=>URL.revokeObjectURL(link.href),60000);}
        if(live())window.CutSuite?.keep?.(data,link.download,'pause-cut');
        saved=stamp();
        result='已生成 '+(data.size/1048576).toFixed(1)+' MB，已发起下载。';
      }catch(e){
        failed=!signal.aborted;
        result=signal.aborted?'已取消导出，选择已保留。':/[\u4e00-\u9fff]/u.test(e.message)?e.message:'本机导出失败，请用新版桌面 Chrome 或 Edge 重试。';
      }finally{if(live()){setBusy(null);msg(result||'已取消导出。',failed);}}
    }
    const monitor=new MutationObserver(()=>{if(!valid())close();});
    d.addEventListener('cancel',e=>{e.preventDefault();back();});
    d.onclose=()=>{if(!d.open&&!dock?.parked())close();};
    d.addEventListener('keydown',e=>e.stopPropagation());
    d.addEventListener('click',e=>{
      e.stopPropagation();
      const el=e.target.closest('[data-pa]');if(!el)return;
      const k=el.dataset.pa;
      if(!live())return close();
      if(k==='close')return back();
      if(k==='cancel')return job?.abort();
      if(job)return;
      if(k==='pick'||k==='change'){pause();return file.click();}
      if(!bars)return;
      if(k==='save')return save();
      if(k==='all'||k==='none'){pause();rows.forEach(r=>r.checked=k==='all');render();return;}
      if(['play','preview','hear'].includes(k))void play(k,el);
    });
    d.addEventListener('change',e=>{
      if(!live()||job)return;
      const node=e.target;
      if(node===file){const f=file.files[0];file.value='';void load(f);}
      else if(node.matches('select'))scan();
      else if(node.matches('#paList input')){pause();rows[Number(node.dataset.index)].checked=node.checked;summary();}
    });
    seek.oninput=()=>{const position=+seek.value;pause();video.currentTime=position;clock();};
    video.onended=()=>pause();video.onseeked=clock;
    d.ondragover=e=>{e.preventDefault();e.stopPropagation();};
    d.ondrop=e=>{e.preventDefault();e.stopPropagation();if(e.dataTransfer.files.length===1)void load(e.dataTransfer.files[0]);else msg('请一次选择一条视频。',true);};
    for(const root of [document.body,document.documentElement])monitor.observe(root,{attributes:true,attributeFilter:['data-space-id','data-space-changed']});
    document.body.append(d);d.showModal();b('close').focus();
    guard=window.CutDock?.guard({d,title:'剪停顿',dirty,busy:()=>!!job,close,pause});
    dock=window.CutDock?.attach({
      d,valid,before:b('close'),title:'剪停顿',pause,dispose:close,dirty,
      canPark:()=>!!(live()&&current&&bars&&!job),
      snapshot:async signal=>{
        if(stopped||!valid()||job)throw Error('剪辑状态已变，请重新打开。');
        return window.RangeDraft.pack('pauseCut',current,duration,video.currentTime,{
          level:+q('#paLevel').value,minimum:+q('#paMin').value,keep:+q('#paKeep').value,
          pauses:rows.map(({start,end,checked})=>({start,end,checked}))
        },signal);
      },
      info:()=>({file:current,name:current.name,time:video.currentTime,duration,detail:q('#paCount').textContent+'停顿',canvas:video}),
      refresh:()=>{if(bars)paint();}
    });
    msg('支持带原声的 MP4。背景音乐和杂音会影响识别。');
    if(draft)void load(draft.file,draft);
    else if(ctx.file)void load(ctx.file);
  }
  return {open,detect,retain,time,levels};
})();
