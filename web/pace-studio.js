'use strict';
window.PaceStudio=(()=>{
  const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
  const ms=t=>Math.round(t*1000)/1000;
  const stamp=t=>{const cs=Math.round(Math.max(t,0)*100);return Math.floor(cs/6000)+':'+((cs%6000)/100).toFixed(2).padStart(5,'0');};
  const title=f=>f.name.replace(/\.[^.]*$/,'').slice(0,64);
  function mini(points,duration){
    const xs=points.map(p=>[4+88*p.t/duration,29-(p.rate-.5)*12.7]);
    let s='M'+xs[0].join(' ');
    for(let i=1;i<xs.length;i++){
      const [x,y]=xs[i-1],[a,b]=xs[i],m=(x+a)/2;
      s+='C'+[m,y,m,b,a,b].join(' ');
    }
    return '<svg class="pc-curve" viewBox="0 0 96 34" aria-hidden="true"><path d="'+s+' L92 32 H4Z" opacity=".13" fill="currentColor"/><path d="'+s+'" stroke="currentColor" stroke-width="2.3" fill="none" stroke-linecap="round"/></svg>';
  }
  function open(opts={}){
    if(window.CutDock?.reopen('paceStudio',opts))return;
    if(document.getElementById('paceStudio')||!opts.valid?.())return;
    const {icon}=opts,pm=window.PaceMap,plan=window.PacePlan,paint=window.PacePaint;
    const origin=document.activeElement,d=document.createElement('dialog');
    d.id='paceStudio';d.setAttribute('aria-labelledby','pcTitle');
    const q=s=>d.querySelector(s),all=s=>Array.from(d.querySelectorAll(s)),b=k=>q('[data-pc="'+k+'"]');
    const btn=(k,txt,extra='')=>'<button type="button" data-pc="'+k+'" '+extra+'>'+txt+'</button>';
    const glyph=(k,i,label)=>btn(k,icon(i),'aria-label="'+label+'" title="'+label+'"');
    const sel=(id,list)=>'<select id="pc'+id+'">'+list.map(v=>'<option value="'+v.id+'">'+v.label+'</option>').join('')+'</select>';
    const inp=(id,label,min,max,step)=>'<label>'+label+'<input aria-label="'+label+'" type="range" id="pc'+id+'" min="'+min+'" max="'+max+'" step="'+step+'"><output></output></label>';
    d.innerHTML='<header><h2 id="pcTitle">'+icon('audio')+'节奏剪辑</h2><span id="pcFile"></span><div class="pc-actions">'+
      btn('change','换视频')+btn('library',icon('folder')+'站内视频')+btn('export',icon('download')+'导出','class="pc-primary"')+glyph('exit','close','关闭节奏剪辑')+'</div></header>'+
      '<input type="file" hidden id="pcInput" accept=".mp4,.webm,.m4v,.mov,.srt,.vtt,.mp3,.wav,.aac,.flac,.ogg,.m4a" multiple><input type="file" hidden id="pcSub" accept=".srt,.vtt"><input type="file" hidden id="pcData" accept=".json">'+
      '<section id="pcStart"><div class="pc-intro"><span>'+icon('audio')+'节奏剪辑</span><h3>铺垫快一点<br>重点慢半拍</h3><p>选一条视频，拖动曲线调快慢。<br>带上字幕，还能单独调一句话。</p>'+
      '<div>'+btn('pick',icon('plus')+'选本机视频','class="pc-primary"')+btn('shelf',icon('folder')+'站内视频')+'</div>'+
      '<small>支持拖入视频和 SRT / VTT · 最长 120 秒 · 最大 240 MB</small></div>'+
      '<div class="pc-illus" aria-hidden="true">'+mini([{t:0,rate:1},{t:.22,rate:2.25},{t:.6,rate:.65},{t:.87,rate:1.65},{t:1,rate:1.4}],1)+'</div></section>'+
      '<main hidden><section class="pc-screen"><div class="pc-frame"><canvas id="pcVideo" aria-label="编辑效果预览"></canvas><span id="pcLive"></span></div>'+
      '<div class="pc-bar">'+glyph('play','play','播放')+'<time></time><input id="pcSeek" aria-label="预览进度" type="range" min="0" step=".001">'+glyph('sound','volume','试听声音开关')+btn('raw','看原片','aria-pressed="false"')+'</div></section>'+
      '<aside><nav aria-label="剪辑选项">'+['节奏','动效','台词','卡点'].map((v,i)=>btn('tab',v,'data-page="'+i+'"')).join('')+'</nav>'+
      '<div id="pcBody"><section id="pcTempo"><div class="pc-delta"><div>原片<b id="pcOld"></b></div>'+icon('forward')+'<div>剪完<b id="pcNew"></b></div><span id="pcGain"></span></div>'+
      '<div id="pcCards">'+plan.presets.map(([id,name,detail])=>btn('preset',mini(pm.preset(id,8,[],[{start:1.2,end:3},{start:4.9,end:6.4}]),8)+'<span><b>'+name+'</b><small>'+detail+'</small></span>','data-style="'+id+'"')).join('')+'</div>'+
      '<div class="pc-target"><label>想剪到<input type="number" id="pcTarget" aria-label="目标时长（秒）" inputmode="decimal" step=".01" value="45">秒</label>'+btn('fit','调整时长')+'</div>'+
      '<div class="pc-tools">'+btn('plan','存曲线')+btn('apply','套用曲线')+'</div></section>'+
      '<section id="pcFx" hidden><h3>画面跟着节奏动</h3><div id="pcLooks">'+paint.effects.map(m=>btn('look','<canvas width="222" height="125" aria-hidden="true"></canvas><span>'+m.label+'</span>','data-fx="'+m.id+'"')).join('')+'</div>'+
      '<p id="pcFxTip"></p><div class="pc-sliders">'+inp('Force','强度',0,100,1)+'</div></section>'+
      '<section id="pcWords" hidden><div class="pc-tools">'+btn('sub',icon('plus')+'选字幕')+btn('srt','下载新字幕')+'</div>'+
      '<p id="pcSubTip"></p><div id="pcLines"><div class="pc-subcontrols"><label>字幕样式'+sel('Caption',paint.captions)+'</label>'+
      '<label>强调色<input id="pcColor" type="color"></label></div><div class="pc-sliders">'+inp('Position','位置',15,85,1)+'</div>'+
      '<small id="pcWordHint"></small><label>选一句台词<select id="pcLine"></select></label><p id="pcSentence"></p>'+
      '<div class="pc-tools">'+btn('listen','试听这句')+btn('slow','慢一点')+btn('quick','快一点')+'</div></div></section>'+window.AccentStudio.markup(btn,inp,icon)+'</div></aside>'+
      '<section class="pc-editor"><div class="pc-tools pc-top"><strong>变速曲线</strong><small id="pcNotes"></small><small id="acGuide"></small>'+
      btn('zoom','放大','aria-label="放大播放位置附近的曲线" title="点一次放大，再点回到全片"')+glyph('undo','chevron-left','撤销')+glyph('redo','chevron-right','重做')+btn('add','＋ 加点')+btn('remove','删点')+btn('reset','还原')+'</div>'+
      '<div id="pcGraph"><canvas id="pcPlot" role="img" aria-label="速度曲线。横向是原片时间，纵向是倍速。点选圆点或用下面的控件调整。"></canvas><i id="pcHead"></i></div>'+
      '<div class="pc-tools pc-point">'+glyph('prev','chevron-left','上一个变速点')+'<span id="pcIndex"></span>'+glyph('next','chevron-right','下一个变速点')+
      '<input type="number" id="pcAt" step=".01" inputmode="decimal" aria-label="变速点秒数"><span>秒</span><input id="pcRate" type="range" min=".5" max="2.5" step=".01" aria-label="变速点倍速"><output id="pcSpeed"></output></div>'+window.AccentStudio.controls(btn,icon)+'</section></main>'+
      '<footer><span id="pcStatus" role="status"></span>'+btn('cloud','保存到空间','hidden')+'</footer>'+
      '<div id="pcModal" hidden><div role="group" aria-labelledby="pcHeading"><h3 id="pcHeading"></h3><p id="pcMsg"></p><div id="pcOutput" hidden><label>清晰度<select id="pcQuality"><option value="720">720p</option><option value="1080">1080p</option></select></label><label><input type="checkbox" id="pcAudio" checked>保留主片声音</label><label id="acMixChoice" hidden><input type="checkbox" id="acExport" checked>保留音效和伴音</label></div><progress id="pcProgress" max="100" hidden></progress><div class="pc-tools">'+btn('cancel','取消')+btn('ok','确认','class="pc-primary"')+'</div></div></div>';
    let video=document.createElement('video');
    const canvas=q('#pcVideo'),g=canvas.getContext('2d',{alpha:false}),plot=q('#pcPlot'),cursor=q('#pcSeek');
    let zoom=1,left=0,playId=0;
    let file,src='',duration=0,t=0,selPoint=0,tab=0,line=0,playing=false,raw=false,muted=false,dirty=false,closed=false;
    let state,map,peaks=[],pauses=[],waveController,task,dialog,chooser,frame,until=0,last,focusGroup,slider,drag;
    const undo=[],redo=[];
    const live=()=>!closed&&d.open&&opts.valid();
    const note=(s,bad=false)=>{q('#pcStatus').textContent=s;q('#pcStatus').classList.toggle('bad',bad);};
    const error=e=>{if(live())note(/[\u3400-\u9fff]/.test(e?.message||'')?e.message:'没有处理成功。请检查文件和浏览器支持。',true);};
    let dock,waveReady,readingWave=false,openAccent=!!(opts.accent||opts.audioFile);
    const ac=window.AccentStudio.open({q,all,b,d,note,show,run,live,pause,play,seek,update,error,graph,pane,
      snapshot:()=>({state,map,video,tab,t,muted,raw,playing}),waitWave:()=>waveReady,
      tap:marks=>{
        // A live marker never pauses the video or invalidates the original clock.
        remember();last=null;b('cloud').hidden=true;
        state={...state,marks};point();
        ac.prepare();ac.start(map.outputAt(video.currentTime));
      },
      edited:()=>{raw=false;point();}});
    if(openAccent){
      d.classList.add('pc-welcome-accent');
      q('.pc-intro h3').innerHTML='让镜头<br>跟着声音走';
      q('.pc-intro p').innerHTML='按台词或节拍加效果。<br>拖入视频，还能带上字幕和伴音。';
    }
    function pause(){
      ac.stop();
      playId++;playing=false;cancelAnimationFrame(frame);video.pause();b('play').innerHTML=icon('play');b('play').setAttribute('aria-label','播放');
    }
    function close(){
      if(closed)return;
      dock?.remove();
      closed=true;task?.abort();waveController?.abort();observer.disconnect();resize.disconnect();pause();ac.close();chooser?.close();chooser?.remove();
      video.onseeked=null;video.removeAttribute('src');video.load();if(src)URL.revokeObjectURL(src);
      undo.length=redo.length=0;file=last=map=state=null;
      if(d.open)d.close();d.remove();
      if(origin?.isConnected&&opts.valid())origin.focus({preventScroll:true});
    }
    function show(title,message,ok,action,output=false){
      pause();focusGroup=document.activeElement;dialog=action;q('#pcModal').hidden=false;
      q('main').inert=q('header').inert=q('#pcStart').inert=q('footer').inert=true;
      q('#pcHeading').textContent=title;q('#pcMsg').textContent=message;
      q('#pcProgress').hidden=true;q('#pcOutput').hidden=!output;
      b('ok').textContent=ok||'';b('ok').hidden=!ok;b('cancel').textContent='取消';b('cancel').focus();
    }
    function hide(){
      dialog=null;q('#pcModal').hidden=true;
      q('main').inert=q('header').inert=q('#pcStart').inert=q('footer').inert=false;
      if(focusGroup?.isConnected)focusGroup.focus({preventScroll:true});
    }
    function back(cancel=false){
      if(task)return cancel?task.abort():window.CutDock?.notice();
      if(!q('#pcModal').hidden){hide();return;}
      if(!dirty)return close();
      show('退出节奏剪辑？','没保存的改动会丢失。想下次再改，点取消，再选「收起 → 接着剪 → 存到本机」。','退出',close);
    }
    function download(blob,name){
      const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(blob);a.click();
      setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    }
    function graphSize(){
      const w=plot.clientWidth,h=plot.clientHeight,dx=38,dy=12,span=duration/zoom;
      return {w,h,dx,dy,span,x:t=>dx+(w-dx-14)*(t-left)/span,y:r=>dy+(h-33)*(2.5-r)/2,
        time:x=>clamp(left+(x-dx)/(w-dx-14)*span,left,left+span),rate:y=>clamp(2.5-2*(y-dy)/(h-33),.5,2.5)};
    }
    function graph(){
      if(!map||!live())return;
      const {w,h,dx,x,y,span}=graphSize();
      b('zoom').textContent=zoom>1?'全片':'放大';
      b('zoom').setAttribute('aria-pressed',String(zoom>1));
      b('zoom').setAttribute('aria-label',zoom>1?'查看整条曲线':'放大播放位置附近的曲线');
      if(w<80||h<55)return;
      const scale=Math.min(2,window.devicePixelRatio||1);
      plot.width=Math.round(w*scale);plot.height=Math.round(h*scale);
      const c=plot.getContext('2d');c.scale(scale,scale);
      c.font='11px system-ui';c.textBaseline='middle';c.lineWidth=1;
      if(tab===3){
        ac.draw(c,graphSize(),left,peaks);head();return;
      }
      const bar=(a,b,r,s,stroke)=>{c.strokeStyle=stroke;c.beginPath();c.moveTo(a,b);c.lineTo(r,s);c.stroke();};
      const columns=w<570?4:8;
      c.fillStyle='#a2aec9';c.textAlign='center';
      for(let i=0;i<=columns;i++){
        const time=left+span*i/columns,px=x(time);
        bar(px,8,px,h-19,'#a3b1eb20');
        c.fillText(Number(time.toFixed(span>15?1:2))+'s',Math.min(px,w-20),h-9);
      }
      for(const rate of [2.5,2,1.5,1,.5]){
        if(h<101&&(rate===2||rate===1.5))continue;
        c.fillStyle=rate===1?'#cde6ff':'#9caac5';
        c.fillText(rate.toFixed(1)+'×',16,y(rate));
        bar(dx,y(rate),w-14,y(rate),rate===1?'#c0d8ff5e':'#a3b1eb1a');
      }
      c.save();c.beginPath();c.rect(dx-7,0,w-dx,h-15);c.clip();
      c.fillStyle='#98b6ff38';
      const buckets=Math.floor((w-dx-14)/3);
      for(let i=0;peaks.length&&i<buckets;i++){
        const top=peaks[Math.floor((left+i/buckets*span)/duration*peaks.length)]*(h-33)*.24;
        c.fillRect(dx+i*3,y(1)-top,1.8,top*2);
      }
      for(const p of pauses){c.fillStyle='#ffd47765';c.fillRect(x(p.start),h-19,x(p.end)-x(p.start),2);}
      if(tab===2&&state.cues[line]){
        const r=state.cues[line];c.fillStyle='#f8c76c26';c.fillRect(x(r.start),8,Math.max(2,x(r.end)-x(r.start)),h-27);
      }
      const gradient=c.createLinearGradient(0,8,0,h-14);
      gradient.addColorStop(0,'#60f0c055');gradient.addColorStop(1,'#349dba05');
      c.beginPath();
      for(let i=0;i<=w;i++){
        const v=left+span*i/w;
        c.lineTo(x(v),y(map.speedAt(v)));
      }
      c.strokeStyle='#79f5c6';c.lineWidth=2.35;c.stroke();
      c.lineTo(w-14,h-20);c.lineTo(dx,h-20);c.closePath();c.fillStyle=gradient;c.fill();
      const dot=(p,on)=>{
        c.beginPath();c.arc(x(p.t),y(p.rate),on?6:map.points.length>w/19?2.8:4.2,0,Math.PI*2);
        c.fillStyle=on?'#ffe09e':'#142839';c.strokeStyle=on?'#141623':'#89f9d4';c.lineWidth=1.8;c.fill();c.stroke();
      };
      map.points.forEach((p,i)=>{if(i!==selPoint)dot(p,false);});
      dot(map.points[selPoint],true);c.restore();head();
    }
    function center(){
      left=clamp(t-duration/zoom*.48,0,duration-duration/zoom);
    }
    function head(){
      if(zoom>1&&!drag&&(t<left-.0001||t>left+duration/zoom+.0001)){
        center();graph();return;
      }
      q('#pcHead').style.left=graphSize().x(t)+'px';
    }
    function draw(){
      if(!live()||!map)return;
      const elapsed=map.outputAt(t);
      if(video.readyState>=2){
        if(raw)g.drawImage(video,0,0,canvas.width,canvas.height);
        else paint.render(g,video,t,elapsed,{...state,map});
      }
      head();cursor.value=t;
      q('#pcLive').textContent=raw?'原片 · 1.00×':map.speedAt(t).toFixed(2)+'×';
      q('time').textContent=stamp(raw?t:elapsed)+' / '+stamp(raw?duration:map.length);
    }
    function seek(value){
      t=clamp(value,0,duration);
      if(file)video.currentTime=t;
      draw();
    }
    async function play(a,z){
      if(playing&&a==null)return pause();
      pause();
      const id=playId;
      if(a!=null)seek(a);else if(t>=duration-.026)seek(0);
      until=z??duration;
      video.playbackRate=raw?1:map.speedAt(t);video.preservesPitch=true;
      let prior=0;
      function tick(now){
        if(!playing||!live()||id!==playId)return;
        t=clamp(video.currentTime,0,duration);
        if(t>=until||video.ended){pause();seek(until);return;}
        const r=raw?1:map.speedAt(t);
        if(now-prior>66&&Math.abs(r-video.playbackRate)>.014){video.playbackRate=r;prior=now;}
        ac.tick(map.outputAt(t));draw();frame=requestAnimationFrame(tick);
      }
      playing=true;b('play').innerHTML=icon('pause');b('play').setAttribute('aria-label','暂停');
      try{
        ac.prepare();await video.play();
        if(playing&&id===playId){
          ac.start(map.outputAt(video.currentTime));frame=requestAnimationFrame(tick);
        }
      }
      catch{if(playing&&id===playId){pause();note('浏览器无法播放这个视频，请换 H.264 编码的 MP4。',true);}}
    }
    function point(){
      selPoint=clamp(selPoint,0,map.points.length-1);
      const p=map.points[selPoint],edge=selPoint===0||selPoint===map.points.length-1;
      q('#pcIndex').textContent=(selPoint+1)+' / '+map.points.length;
      q('#pcAt').value=ms(p.t);q('#pcAt').disabled=b('remove').disabled=edge;
      b('prev').disabled=!selPoint;b('next').disabled=selPoint===map.points.length-1;
      q('#pcRate').value=p.rate;q('#pcSpeed').textContent=p.rate.toFixed(2)+'×';
      q('#pcOld').textContent=duration.toFixed(2)+' 秒';q('#pcNew').textContent=map.length.toFixed(2)+' 秒';
      const diff=duration-map.length;
      q('#pcGain').textContent=Math.abs(diff)<.01?'等长':(diff>=0?'省 ':'多 ')+Math.abs(diff).toFixed(1)+' 秒';
      for(const el of all('[data-style]'))el.setAttribute('aria-pressed',String(el.dataset.style===state.preset));
      b('raw').textContent=raw?'看新版':'看原片';b('raw').setAttribute('aria-pressed',String(raw));b('undo').disabled=!undo.length;b('redo').disabled=!redo.length;
      ac.sync();graph();draw();
    }
    function sentence(){
      const r=state.cues[line];if(!r)return;
      q('#pcLine').value=line;
      q('#pcSentence').textContent=r.text+'　·　'+(r.end-r.start).toFixed(2)+' 秒 → '+(map.outputAt(r.end)-map.outputAt(r.start)).toFixed(2)+' 秒';
    }
    function words(){
      const n=state.cues.length,sel=q('#pcLine');
      q('#pcLines').hidden=!n;b('srt').disabled=!n;
      q('#pcSubTip').textContent=n?n+' 句已对齐。改速度会自动更新字幕时间。':'选一份和主片对应的 SRT 或 VTT。可以单独调一句话的快慢，或者给原片加上动态字幕。';
      if(sel._source!==state.cues){
        sel._source=state.cues;sel.replaceChildren();
        state.cues.forEach((r,i)=>sel.add(new Option(stamp(r.start)+'　'+r.text.slice(0,48),i)));
      }
      line=clamp(line,0,Math.max(0,n-1));
      q('#pcColor').disabled=['none','clean'].includes(state.subtitle);
      q('#pcCaption').value=state.subtitle;q('#pcColor').value=state.color;
      q('#pcWordHint').textContent=state.subtitle==='none'?'只调时间，不往视频上写字。':'会把文字写进视频。原片有字幕时请避免叠字。逐字效果按句长估算。';
      sentence();
    }
    function sync(){
      map=pm.create(duration,state.points);
      for(const el of all('[data-pc=look]'))el.setAttribute('aria-pressed',String(el.dataset.fx===state.fx));
      q('#pcFxTip').textContent=paint.effects.find(e=>e.id===state.fx)?.desc||'';
      for(const [id,k] of [['Force','intensity'],['Position','position']]){
        const x=q('#pc'+id);x.value=state[k];x.nextElementSibling.textContent=state[k]+'%';
        x.disabled=k==='intensity'?state.fx==='none':state.subtitle==='none';
      }
      words();point();
    }
    function thumbs(){
      if(!live()||!map||video.readyState<2)return;
      for(const el of all('[data-pc=look]')){
        const tile=el.querySelector('canvas'),p=tile.getContext('2d');
        const k=Math.max(tile.width/video.videoWidth,tile.height/video.videoHeight);
        const src=document.createElement('canvas');src.width=tile.width;src.height=tile.height;
        src.getContext('2d').drawImage(video,(tile.width-video.videoWidth*k)/2,(tile.height-video.videoHeight*k)/2,video.videoWidth*k,video.videoHeight*k);
        paint.render(p,src,t,map.outputAt(t),{...state,marks:[],intensity:85,fx:el.dataset.fx,map,subtitle:'none'});
      }
    }
    function pane(index){
      tab=index;
      for(const el of all('[data-page]'))el.setAttribute('aria-pressed',String(+el.dataset.page===tab));
      ['Tempo','Fx','Words','Accent'].forEach((name,i)=>q('#pc'+name).hidden=i!==tab);
      q('#pcBody').scrollTop=0;
      if(tab===1)thumbs();
      if(tab===2&&state?.cues.length){
        const i=state.cues.findIndex(r=>r.end>t);line=i<0?state.cues.length-1:i;sentence();
      }
      point();
    }
    function remember(){
      undo.push({state,selPoint,dirty});if(undo.length>48)undo.shift();
      redo.length=0;dirty=true;
    }
    function update(changes,i,coalesce=false){
      pause();
      if(changes.points)pm.create(duration,changes.points);
      if(!coalesce)remember();
      last=null;b('cloud').hidden=true;
      raw=false;state={...state,...changes};if(i!=null)selPoint=i;
      // Only one companion recording may be retained besides the current recording.
      if('bed' in changes){
        const retained=new Set(state.bed?[state.bed]:[]);
        for(let j=undo.length-1;j>=0;j--){
          const track=undo[j].state.bed;
          if(track)retained.add(track);
          if(retained.size>2){undo.splice(0,j+1);break;}
        }
      }
      sync();
    }
    function restore(take,put){
      if(!take.length)return;
      last=null;b('cloud').hidden=true;
      pause();put.push({state,selPoint,dirty});({state,selPoint,dirty}=take.pop());raw=false;sync();note('已恢复上一步的剪辑。');
    }
    function changePoint(value,rate=false,merge=false){
      const next=map.points.map(p=>({...p})),p=next[selPoint];
      if(!Number.isFinite(value))throw Error('请输入有效数字。');
      if(rate)p.rate=clamp(value,.5,2.5);
      else{
        if(selPoint===0||selPoint===next.length-1||value<=next[selPoint-1].t||value>=next[selPoint+1].t)throw Error('时间必须在相邻两个点之间。');
        p.t=value;
      }
      update({points:next,preset:''},selPoint,merge);seek(p.t);
    }
    plot.onpointerdown=e=>{
      if(!live()||task||!e.isPrimary||e.button!==0||!map)return;
      pause();
      if(tab===3){drag=ac.pointer(e,plot,graphSize());return;}
      const {x,y,time,rate}=graphSize(),box=plot.getBoundingClientRect();
      const here=e.clientX-box.left;
      const nearest=map.points.reduce((a,p,i)=>{
        const dist=Math.hypot(x(p.t)-here,y(p.rate)-e.clientY+box.top);
        return dist<a.dist?{dist,i}:a;
      },{dist:Infinity});
      const i=nearest.dist<(e.pointerType==='touch'?23:13)?nearest.i:-1;
      if(i>=0){selPoint=i;point();seek(map.points[i].t);}else seek(time(here));
      plot.setPointerCapture(e.pointerId);const start=map.points;
      drag={id:e.pointerId,move:p=>{
        if(!live()||p.pointerId!==e.pointerId)return;
        const pos=time(p.clientX-box.left);
        if(i<0)return seek(pos);
        if(!drag.moved&&Math.hypot(p.clientX-e.clientX,p.clientY-e.clientY)<3)return;
        const next=start.map(p=>({...p}));
        if(i&&i<next.length-1){
          const lo=next[i-1].t+.01,hi=next[i+1].t-.01;
          if(lo<hi)next[i].t=clamp(ms(pos),lo,hi);
        }
        next[i].rate=Math.round(rate(p.clientY-box.top)*100)/100;
        update({points:next,preset:''},i,drag.moved);drag.moved=true;seek(next[i].t);
      }};
    };
    plot.onpointermove=e=>drag?.move(e);
    plot.onlostpointercapture=()=>{drag=null;if(map&&live())head();};
    async function run(label,fn){
      if(task||!live())return;
      const ctl=task=new AbortController(),signal=ctl.signal;
      show(label,'请保持页面打开，处理期间可以取消。');
      const progress=n=>{if(live()&&!signal.aborted){q('#pcProgress').hidden=false;q('#pcProgress').value=n;q('#pcMsg').textContent=label+' · '+Math.floor(n)+'%';}};
      try{await fn(signal,progress);}
      catch(e){if(live()){if(signal.aborted)note('已取消。');else error(e);}}
      finally{if(task===ctl)task=null;if(live())hide();}
    }
    function release(v,url){
      v.onseeked=v.onended=v.onloadeddata=v.onerror=null;v.pause();v.removeAttribute('src');v.load();
      if(url)URL.revokeObjectURL(url);
    }
    function parseSub(data,n){
      const list=window.TranscriptCut.parse(data);
      if(list.some(c=>Math.min(n,c.end)-c.start<.003-1e-8&&c.start<n))throw Error('存在不足 3 毫秒的字幕，请先延长这一句，避免调速后丢失。');
      if(!list.length||list.some(c=>c.start>=n||c.end>n+.05))throw Error('台词时间超出了原片，请换对应的字幕。');
      return list.map(c=>({...c,end:Math.min(n,c.end)}));
    }
    async function cuesOf(sub,n){
      if(typeof sub==='string')return parseSub(sub,n);
      if(!sub?.size||sub.size>1048576)throw Error('字幕文件不能超过 1 MB。');
      return parseSub(await sub.text(),n);
    }
    async function wave(f,signal){
      readingWave=true;
      q('#pcNotes').textContent='读取原声波形…';
      try{
        const sound=await window.PaceExport.readAudio(f,signal);
        if(signal.aborted||!live())return;
        if(!sound){q('#pcNotes').textContent='无原声 · 横轴是原片时间';return;}
        ac.voice(sound);pauses=pm.silences(sound);
        const data=sound.getChannelData(0),right=sound.numberOfChannels>1?sound.getChannelData(1):data,bins=1400,a=new Float32Array(bins);
        for(let i=0;i<data.length;i+=3){
          const k=Math.floor(i/data.length*bins);
          a[k]=Math.max(a[k],Math.abs(data[i]),Math.abs(right[i]));
        }
        const max=Math.max(.001,...a);
        peaks=a.map(x=>Math.sqrt(x/max));graph();
        q('#pcNotes').textContent=pauses.length?'找到 '+pauses.length+' 处安静段 · 横轴为原片时间':'横轴为原片时间 · 拖动圆点调速';
      }catch{if(!signal.aborted&&live())q('#pcNotes').textContent='暂时读不到原声波形';}
      finally{
        // A replaced source can finish decoding after its successor started.
        if(waveController.signal===signal)readingWave=false;
        if(!signal.aborted&&live())for(const el of all('[data-style]'))el.disabled=false;
      }
    }
    async function install(f,sub,signal,draft){
      if(!f?.size||f.size>240*1048576||!/^.+\.(mp4|mov|m4v|webm)$/i.test(f.name))throw Error('请选择 240 MB 以内的 MP4、MOV、M4V 或 WebM。');
      if(f.size<32)throw Error('视频文件不完整，原来的编辑还在。');
      const v=document.createElement('video'),url=URL.createObjectURL(f);
      try{
        v.preload='auto';v.playsInline=true;
        signal.throwIfAborted();
        await new Promise((resolve,reject)=>{
          const abort=()=>finish(signal.reason);
          const timer=setTimeout(()=>finish(Error('读取超时，请换一个视频。')),20000);
          function finish(e){
            clearTimeout(timer);v.onloadeddata=v.onerror=null;signal.removeEventListener('abort',abort);
            if(e)reject(e);else resolve();
          }
          v.onloadeddata=()=>finish();v.onerror=()=>finish(Error('本机打不开这条视频，请换 H.264 视频。'));
          signal.addEventListener('abort',abort,{once:true});v.src=url;
        });
        const n=v.duration;
        const points=pm.preset('normal',n);
        const size=window.MotionExport.size(v.videoWidth,v.videoHeight,720);
        const cues=sub?await cuesOf(sub,n):[];
        let bed=null;
        if(draft){
          if(n!==draft.duration)throw Error('草稿里的时长与原片不符，请检查原片。');
          if(draft.audio){
            const buffer=await window.AccentAudio.decode(draft.audio,signal);
            if(draft.state.offset>=buffer.duration)throw Error('草稿里的伴音起点超出录音长度，请检查伴音。');
            bed={file:draft.audio,name:draft.audio.name,buffer};
          }
        }
        if(!live()||signal.aborted)return;
        release(video,src);video=v;src=url;file=f;zoom=1;left=0;t=0;duration=n;last=null;
        dirty=raw=muted=false;line=selPoint=0;undo.length=redo.length=0;
        b('sound').innerHTML=icon('volume');b('sound').setAttribute('aria-pressed','true');
        q('#pcStart').hidden=true;q('main').hidden=false;d.classList.add('pc-ready');
        q('#pcFile').textContent=f.name;q('#pcFile').title=f.name;b('cloud').hidden=true;
        canvas.width=size.width;canvas.height=size.height;cursor.max=n;
        q('#pcTarget').value=n>=70?60:n>=52?45:n>=36?30:Math.max(.25,Math.round(n*.85*100)/100);
        video.onseeked=()=>{draw();if(tab===1&&!playing)thumbs();};
        video.onended=()=>{pause();t=duration;draw();};
        ac.reset();
        if(draft){
          state={...draft.state,bed};
          ({selPoint,zoom,t,line,muted}=draft);
          video.muted=muted;video.currentTime=t;center();
          b('sound').innerHTML=icon(muted?'mute':'volume');b('sound').setAttribute('aria-pressed',String(!muted));
          ac.restore(draft.accent,bed);
        }else state={points,cues,bed:null,original:100,volume:24,duck:true,offset:0,marks:[],preset:'normal',fx:'none',intensity:55,subtitle:'none',color:'#ffe16d',position:78};
        peaks=[];pauses=[];waveController?.abort();waveController=new AbortController();
        for(const el of all('[data-style]'))el.disabled=['talk','punch'].includes(el.dataset.style);
        sync();pane(draft?.tab??(openAccent?3:0));waveReady=wave(f,waveController.signal);
        if(draft){
          // Switching to the words tab normally follows the playhead. The
          // last selected sentence can differ from the one being previewed.
          line=draft.line;sentence();draw();
          note('已打开本机草稿，点播放继续试听。');return;
        }
        if(openAccent){note('点「帮我排」找重点，也可以在播放位置按 M 加一处效果。');return;}
        note((cues.length?cues.length+' 句台词已对齐。':'')+'先选节奏，再拖动圆点。按空格播放。');
      }finally{if(src!==url)release(v,url);}
    }
    function replace(action){
      if(dirty)show('换视频？','这条视频的编辑不会自动保存，原片不变。','换视频',action);
      else return action();
    }
    function load(f,sub,audio){
      if(!f||!live()||task)return;
      return replace(async()=>{
        openAccent=!!(audio||openAccent||tab===3);
        const old=src;
        await run('打开视频',signal=>install(f,sub,signal));
        if(audio&&live()&&src!==old)await ac.attach(audio);
      });
    }
    function library(save=false){
      if(!opts.pool||task||!live()||chooser?.open)return;
      pause();
      const pool=opts.pool().filter(item=>window.CutSuite.allowed(item.url));
      chooser=window.CutLibrary.open({ctx:opts,live,pool,row:save?last:undefined,
        take:item=>{
          if(!live()||!pool.includes(item))return;
          replace(()=>run('打开站内视频',async signal=>{
            const data=await window.CutSuite.readVideo(item,opts,signal);
            if(live()&&!signal.aborted)await install(data.file,null,signal);
          }));
        },
        saved:()=>{if(live()){last=null;b('cloud').hidden=true;note('已保存到当前空间，原片仍在。');}}
      });
    }
    function intake(list){
      if(!list.length||!live()||task||!q('#pcModal').hidden)return;
      const f=list.find(v=>/\.(mp4|m4v|mov|webm)$/i.test(v.name)),sub=list.find(v=>/\.(srt|vtt)$/i.test(v.name));
      const audio=list.find(v=>/\.(mp3|m4a|wav|aac|ogg|flac)$/i.test(v.name));
      if(f&&list.length===1+Number(!!sub)+Number(!!audio))return load(f,sub,audio);
      if(file&&list.length===1&&audio)return ac.attach(audio);
      if(file&&list.length===1&&sub)return run('核对台词',async signal=>{
        const cues=await cuesOf(sub,duration);
        if(!live()||signal.aborted)return;
        update({cues,subtitle:'none'});pane(tab===3?3:2);
        note('已读入 '+cues.length+' 句。保留当前曲线，重选口播或反转可以按台词重排。');
      });
      note('选一条视频，可再配一份字幕和一条伴音。',true);
    }
    function exportMenu(){
      if(map.length>150.000001)throw Error('调完速度超过 150 秒了。请提高速度，或设定更短的目标时长。');
      raw=false;point();
      q('#pcAudio').checked=q('#acExport').checked=!muted;
      q('#acMixChoice').hidden=!state.bed&&!state.marks.some(m=>m.gain>0);
      show('导出 MP4',map.length.toFixed(2)+' 秒 · '+(state.subtitle==='none'?'不加新字幕':'字幕会写进画面')+'。保留原声时会尽量保持人声的音调。请保持页面打开。','开始导出',encode,true);
    }
    function encode(){
      return run('合成视频',async (signal,progress)=>{
        const mute=!q('#pcAudio').checked,quality=Number(q('#pcQuality').value),style={...state,map};
        const text=state.cues.length?plan.srt(map,state.cues):'';
        const blob=await window.PaceExport.encode(file,{map,mute,quality,signal,progress,
          mix:ac.mix(q('#acExport').checked?style:{...style,bed:null,marks:[]},mute),
          paint:style.fx==='none'&&style.subtitle==='none'&&!style.marks.some(m=>m.power)?undefined:(c,src,t,s)=>paint.render(c,src,t,s,style)});
        if(!live()||signal.aborted)return;
        const label=state.marks.length||state.bed?'卡点版':'节奏版',name=title(file)+'-'+label+'.mp4';
        download(blob,name);
        const saved=window.CutSuite?.keep?.(blob,name,'pace-studio',text);
        last=blob.size<=40*1048576&&opts.saveVersion?{file:new File([blob],name,{type:'video/mp4'}),name:label,series:title(file)}:null;
        b('cloud').hidden=!last;
        note('已导出 '+map.length.toFixed(2)+' 秒。'+(saved?'已放入剪辑台暂存。':'')+(text?'新时间轴的字幕可在「台词」下载。':''));
      });
    }
    function handle(el){
      if(!live())return close();
      const k=el.dataset.pc;
      if(k==='cancel'||k==='exit')return back(k==='cancel');
      if(task)return;
      if(k==='ok'){const act=dialog;hide();return act?.();}
      if(!q('#pcModal').hidden)return;
      if(k==='pick'||k==='change'){pause();q('#pcInput').click();return;}
      if(k==='shelf'||k==='library')return library();
      if(!map)return;
      const r=state.cues[line];
      if(k==='zoom'){
        pause();zoom=zoom>1?1:Math.min(8,Math.max(2,Math.round(duration/7)));center();graph();
        note(zoom>1?'曲线已放大 '+zoom+' 倍。拖动视频进度条，可以跳到别的地方。':'已显示整条曲线。');return;
      }
      if(k.startsWith('ac-')||tab===3&&['add','remove','reset'].includes(k))return ac.handle(k,el);
      if(k==='tab')return pane(+el.dataset.page);
      if(k==='cloud'&&last)return library(true);
      if(k==='export')return exportMenu();
      if(k==='sub'){pause();q('#pcSub').click();return;}
      if(k==='play')return play();
      if(k==='sound'){
        const resume=playing;pause();video.muted=muted=!muted;
        if(resume)play();
        b('sound').innerHTML=icon(muted?'mute':'volume');b('sound').setAttribute('aria-pressed',String(!muted));return;
      }
      if(k==='raw'){
        const resume=playing;pause();raw=!raw;video.playbackRate=raw?1:map.speedAt(t);
        if(resume)play();
        b('raw').setAttribute('aria-pressed',String(raw));b('raw').textContent=raw?'看新版':'看原片';draw();return;
      }
      if(k==='preset'||k==='reset'){
        const preset=el.dataset.style||'normal';
        const points=pm.preset(preset,duration,state.cues,pauses);
        update({points,preset},0);seek(0);
        note(preset==='normal'?'已恢复原速，保留现有画面和字幕。':
          ['punch','talk'].includes(preset)?'按'+(state.cues.length?'台词和':'')+'原声调整了节奏。点播放听听，不满意可以撤销。':'已调整速度，拖动圆点微调。');
        return;
      }
      if(k==='fit'){
        const goal=q('#pcTarget').valueAsNumber;
        const next=plan.fit(map,goal);
        update({points:next,preset:''},selPoint);
        note('已调到 '+map.length.toFixed(2)+' 秒。保留原片每段内容，快慢有变化。');return;
      }
      if(k==='srt'){
        if(state.cues.length)download(new Blob([plan.srt(map,state.cues)],{type:'text/plain;charset=utf-8'}),title(file)+'-节奏版.srt');
        return;
      }
      if(k==='look'){update({fx:el.dataset.fx});return;}
      if(k==='listen'&&r){raw=false;point();return play(r.start,r.end);}
      if((k==='slow'||k==='quick')&&r){
        const mid=(r.start+r.end)/2;
        const rate=clamp(Math.round((map.speedAt(mid)+(k==='slow'?-.12:.12))*100)/100,.5,2.5);
        const points=plan.phrase(map,r.start,r.end,rate);
        const index=points.reduce((a,p,i)=>Math.abs(p.t-r.start)<Math.abs(points[a].t-r.start)?i:a,0);
        update({points,preset:''},index);
        seek(mid);note('这句已调至 '+rate.toFixed(2)+' 倍，前后平滑过渡。');return;
      }
      if(k==='undo')return restore(undo,redo);
      if(k==='redo')return restore(redo,undo);
      if(k==='prev'||k==='next'){
        pause();selPoint+=k==='prev'?-1:1;point();seek(map.points[selPoint].t);return;
      }
      if(k==='add'){
        const {points,index}=plan.key(map,t);
        if(points.length===map.points.length){selPoint=index;point();seek(points[index].t);note('已选中附近的变速点。');return;}
        update({points,preset:''},index);note('拖动圆点或底部滑杆，设置这里的速度。');return;
      }
      if(k==='remove'&&selPoint>0&&selPoint<map.points.length-1){
        update({points:map.points.filter((_,i)=>i!==selPoint),preset:''},selPoint-1);return;
      }
      if(k==='plan'){
        download(new Blob([plan.pack(map,state)],{type:'application/json'}),title(file)+'-节奏曲线.json');
        note('已保存速度、画面和卡点，不含视频、字幕、伴音及混音设置。');return;
      }
      if(k==='apply'){pause();q('#pcData').click();}
    }
    for(const id of ['Input','Sub','Data']){
      q('#pc'+id).onchange=e=>{
        const files=[...e.target.files];e.target.value='';
        if(!files.length||!live()||task)return;
        if(id!=='Data')return intake(files);
        run('打开曲线',async signal=>{
          const data=files[0];
          if(!data.size||data.size>32768)throw Error('请选择 32 KB 以内的 JSON 节奏方案。');
          const result=plan.read(await data.text(),duration);
          if(!live()||signal.aborted)return;
          update({marks:[],...result,preset:''},0);note('已套用速度、效果和 '+state.marks.length+' 处卡点。伴音和字幕开关保持不变。');
        });
      };
    }
    cursor.oninput=()=>{pause();seek(cursor.valueAsNumber);};
    q('#pcAt').onchange=e=>{
      try{changePoint(e.target.valueAsNumber);}catch(err){point();error(err);}
    };
    for(const [id,key] of [['Rate','rate'],['Force','intensity'],['Position','position'],['Color','color']]){
      const el=q('#pc'+id);
      el.oninput=()=>{
        if(!live()||!map||task)return;
        const merge=slider===el;
        if(key==='rate')changePoint(el.valueAsNumber,true,merge);
        else update({[key]:key==='color'?el.value:el.valueAsNumber},null,merge);
        slider=el;
      };
      el.onblur=el.onchange=()=>{slider=null;};
    }
    q('#pcLine').onchange=e=>{
      line=+e.target.value;const r=state.cues[line];
      pause();seek((r.start+r.end)/2);sentence();graph();
    };
    q('#pcCaption').onchange=e=>{
      const r=state.cues[line];if(!r)return;
      update({subtitle:e.target.value});seek((r.start+r.end)/2);
      note(state.subtitle==='none'?'导出时不额外写字。':'字幕会写进视频，原片已有字幕请留意重叠。');
    };
    d.onkeydown=e=>{
      e.stopPropagation();
      if(!map||!q('#pcModal').hidden||e.target.closest('input:not([type=range]),select,textarea'))return;
      if(tab===3&&e.code==='KeyM'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.repeat){
        e.preventDefault();try{ac.handle('add');}catch(err){error(err);}
      }else if(e.target.closest('input'))return;
      else if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='z'){
        e.preventDefault();if(e.shiftKey)restore(redo,undo);else restore(undo,redo);
      }else if(e.code==='Space'&&!e.target.closest('button')){e.preventDefault();play().catch(error);}
      else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
        e.preventDefault();pause();seek(t+(e.shiftKey?1:.04)*(e.key==='ArrowLeft'?-1:1));
      }
    };
    d.onclick=e=>{
      e.stopPropagation();
      const el=e.target.closest('button[data-pc]');if(!el||el.disabled)return;
      try{Promise.resolve(handle(el)).catch(error);}catch(ex){error(ex);}
    };
    d.ondragover=e=>{e.preventDefault();e.stopPropagation();};
    d.ondrop=e=>{e.preventDefault();e.stopPropagation();intake([...e.dataTransfer.files]);};
    d.oncancel=e=>{e.preventDefault();back();};
    d.onclose=()=>{if(!d.open&&!dock?.parked())close();};
    const observer=new MutationObserver(()=>{if(!opts.valid())close();});
    const resize=new ResizeObserver(()=>graph());
    for(const el of [document.body,document.documentElement])observer.observe(el,{attributes:true,attributeFilter:['data-space-changed','data-space-id']});
    document.body.append(d);d.showModal();resize.observe(plot);
    dock=window.CutDock?.attach({
      d,valid:opts.valid,before:b('exit'),title:'节奏剪辑',pause,dispose:close,
      canPark:()=>!!(live()&&file&&map&&!task&&!readingWave&&!drag&&!chooser?.open&&q('#pcModal').hidden),
      dirty:()=>dirty,
      snapshot:async signal=>{
        signal?.throwIfAborted();
        if(closed||!opts.valid()||!map||!file||task||readingWave)throw Error('暂时无法保存，请等原片读完后重试。');
        return window.PaceDraft.pack({file,map,state,t,tab,line,selPoint,zoom,muted,accent:ac.settings()});
      },
      sourceBytes:()=>file.size+(state.bed?.file?.size||0),
      info:()=>({file,name:file?.name,time:t,duration,canvas,
        detail:(map?.points.length||0)+' 个变速点 · '+(state?.marks.length||0)+' 处卡点'}),
      // Keep the selected line, zoom and mix page. Re-entering pane() would reset them.
      refresh:()=>{if(live()&&map){graph();draw();if(tab===1)thumbs();}}
    });
    b('shelf').hidden=b('library').hidden=!opts.pool;
    note('在本机处理，不自动上传。');b('pick').focus();
    if(opts.cutDraft){
      void run('打开本机草稿',signal=>{
        const draft=window.PaceDraft.read(opts.cutDraft);
        return install(draft.file,null,signal,draft);
      });
    }else if(opts.file)load(opts.file,opts.subtitleFile||opts.subtitleText,opts.audioFile);
    return {close};
  }
  return {open,mini,stamp};
})();
